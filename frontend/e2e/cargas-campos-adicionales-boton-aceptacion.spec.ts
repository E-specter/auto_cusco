/**
 * Criterios de aceptación de T-NUC-B3 (lleva T-NUC-P2): el botón «Campos adicionales» de /cargas, en el listón
 * y en el suplente de la consola vacía. Los criterios están numerados en docs/modulos/herramientas/cortes/T-NUC-B3.md.
 *
 * Contra la API falsa de los e2e. Todos los nombres, fechas y campos son sintéticos.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { apiVacia, montarApi, version } from './api-falsa';
import { adicionalFalso, apiAdicionales, manejarAdicionales, type CampoAdicionalFalso } from './api-falsa-adicionales';

const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const RUTA_CAMPOS = '/mapeador/sabana_vencida/campos-adicionales';
const GLOB_CAMPOS = '**/api/mapeador/sabana_vencida/campos-adicionales';
const FECHA = '2026-09-10';
const CARGA_ID = 7;

const ANCHO_MOVIL = 360;
const ANCHO_ESCRITORIO = 1280;
const ALTO_VENTANA = 800;

const CAMPOS = [
  adicionalFalso('ad_zona', 'Zona de cobranza'),
  adicionalFalso('ad_monto_en_mora', 'Monto en mora', { tipo: 'numero', encabezado_origen: 'monto_mora' }),
  adicionalFalso('ad_antiguo', 'Campo antiguo', { tipo: 'fecha', archivado: true }),
];

// Con movimiento reducido cada pantalla llega a su estado final de una vez; así no se mide a mitad de transición.
test.use({ reducedMotion: 'reduce' });

type Idioma = 'es' | 'en';

const TEXTO: Record<Idioma, { titulo: string; abrir: (n: number) => string }> = {
  es: { titulo: 'Campos adicionales', abrir: (n) => `Campos adicionales (${n})` },
  en: { titulo: 'Additional fields', abrir: (n) => `Additional fields (${n})` },
};

interface Ajustes {
  campos?: CampoAdicionalFalso[];
  /** Con una carga de fecha (la consola con la fila de fechas) o sin ninguna (la consola vacía, con el suplente). */
  conFechas?: boolean;
  idioma?: Idioma;
  /** La respuesta de la lista espera a que el test llame a `liberar()`. */
  retener?: boolean;
  /** `error`: la API responde 500. `sin-respuesta`: la conexión se corta. */
  falla?: 'error' | 'sin-respuesta';
}

async function abrirCargas(page: Page, ajustes: Ajustes = {}) {
  const { campos = CAMPOS.map((c) => ({ ...c })), conFechas = true, idioma = 'es', retener = false, falla } = ajustes;
  const adicionales = apiAdicionales(campos);
  adicionales.sinLista = falla === 'error';

  let liberar = () => {};
  const suelta = new Promise<void>((resolver) => {
    liberar = resolver;
  });
  const llegadas = { n: 0 };

  const api = apiVacia();
  api.versiones = conFechas ? [version({ id: CARGA_ID })] : [];
  // Va antes que la lista: deja pasar la petición de los campos, pero antes la retiene si el test lo pide.
  api.manejadores = [
    async (_route, ruta, metodo) => {
      if (ruta === RUTA_CAMPOS && metodo === 'GET') {
        llegadas.n += 1;
        if (retener) await suelta;
      }
      return false;
    },
    manejarAdicionales(adicionales),
  ];

  await page.addInitScript((lang) => localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: lang })), idioma);
  await montarApi(page, api);
  // Una ruta registrada después gana a la de montarApi: así la conexión se corta de verdad.
  if (falla === 'sin-respuesta') await page.route(GLOB_CAMPOS, (route) => route.abort());

  await page.goto('/cargas');
  return { adicionales, liberar, llegadas };
}

/** El botón del listón (criterios 1 a 5). Solo existe con la consola con fechas. */
const liston = (page: Page) => page.locator('.ruler__rail .ruler__adicionales');
/** El suplente de la consola vacía (criterios 1 a 5). */
const suplente = (page: Page) => page.locator('[data-stand-in] [data-stand-in-adicionales]');
const botonAccion = (page: Page) => page.locator('.ruler__action');
const fecha = (page: Page) => page.locator(`[data-date-node="${FECHA}"]`);
const listonInterno = (page: Page) => page.locator('.ruler__rail');
const pistaDeFechas = (page: Page) => page.locator('.ruler__track');

/** Caja de un elemento, con su borde exterior. */
async function cajaExterior(loc: Locator) {
  return loc.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width };
  });
}

/** Caja interior de un contenedor: el área de su relleno, donde el espacio se cuenta desde el borde. */
async function cajaInterior(loc: Locator) {
  return loc.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const izquierda = r.left + el.clientLeft;
    const arriba = r.top + el.clientTop;
    return {
      top: arriba,
      bottom: arriba + el.clientHeight,
      left: izquierda,
      right: izquierda + el.clientWidth,
      width: el.clientWidth,
      contenido: el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
    };
  });
}

async function estilo(loc: Locator, propiedad: string): Promise<string> {
  return loc.evaluate((el, p) => getComputedStyle(el).getPropertyValue(p), propiedad);
}

/**
 * `--space-4` en píxeles, leído del propio token en la página. Es 1.309rem, o sea 20.944 px con la raíz de 16 px:
 * no hay token de 16 px en la escala. El test mide el token y no un número fijo.
 */
async function espacioToken(page: Page): Promise<number> {
  return page.evaluate(() => {
    const sonda = document.createElement('div');
    sonda.style.paddingTop = 'var(--space-4)';
    document.body.append(sonda);
    const px = parseFloat(getComputedStyle(sonda).paddingTop);
    sonda.remove();
    return px;
  });
}

/** Dos medidas en píxeles, con media unidad de margen (el redondeo del navegador). */
function cerca(actual: number, esperado: number, que: string) {
  expect(actual, que).toBeCloseTo(esperado, 0);
}

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(resumen).toEqual([]);
}

async function cambiarIdioma(page: Page, idioma: Idioma) {
  await page.locator(`[data-lang="${idioma}"]`).click();
}

const CON_LISTA = CAMPOS.length;

test.describe('el texto del botón (criterios 1 a 5)', () => {
  test('mientras no llega la lista, el listón dice «Campos adicionales» sin número', async ({ page }) => {
    const { liberar, llegadas } = await abrirCargas(page, { retener: true });
    await expect.poll(() => llegadas.n).toBe(1);

    await expect(liston(page)).toHaveText(TEXTO.es.titulo);

    liberar();
    await expect(liston(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
  });

  test('abrir la gestión mientras no llega la lista no pone número al botón', async ({ page }) => {
    const { liberar, llegadas } = await abrirCargas(page, { retener: true });
    await expect.poll(() => llegadas.n).toBe(1);

    await liston(page).click();
    await expect(liston(page)).toHaveText(TEXTO.es.titulo);

    liberar();
    await expect(liston(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
  });

  test('abrir la gestión con la API de campos caída no pone número al botón', async ({ page }) => {
    await abrirCargas(page, { falla: 'error' });

    await liston(page).click();
    await expect(liston(page)).toHaveText(TEXTO.es.titulo);
  });

  test('mientras no llega la lista, el suplente de la consola vacía dice «Campos adicionales» sin número', async ({ page }) => {
    const { liberar, llegadas } = await abrirCargas(page, { conFechas: false, retener: true });
    await expect.poll(() => llegadas.n).toBe(1);

    await expect(suplente(page)).toHaveText(TEXTO.es.titulo);

    liberar();
    await expect(suplente(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
  });

  test('con la lista, el listón cuenta todos los campos, archivados incluidos', async ({ page }) => {
    await abrirCargas(page);

    await expect(liston(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
  });

  test('con la lista, el suplente de la consola vacía cuenta los campos', async ({ page }) => {
    await abrirCargas(page, { conFechas: false });

    await expect(suplente(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
  });

  test('con cero campos de verdad, el listón dice «(0)»', async ({ page }) => {
    await abrirCargas(page, { campos: [] });

    await expect(liston(page)).toHaveText(TEXTO.es.abrir(0));
  });

  test('con cero campos de verdad, el suplente de la consola vacía dice «(0)»', async ({ page }) => {
    await abrirCargas(page, { campos: [], conFechas: false });

    await expect(suplente(page)).toHaveText(TEXTO.es.abrir(0));
  });

  (['error', 'sin-respuesta'] as const).forEach((falla) => {
    test(`si la API de campos falla (${falla}), el listón dice «Campos adicionales» sin número`, async ({ page }) => {
      await abrirCargas(page, { falla });

      await expect(liston(page)).toHaveText(TEXTO.es.titulo);
    });

    test(`si la API de campos falla (${falla}), el suplente dice «Campos adicionales» sin número`, async ({ page }) => {
      await abrirCargas(page, { falla, conFechas: false });

      await expect(suplente(page)).toHaveText(TEXTO.es.titulo);
    });
  });

  test('en inglés, el listón dice «Additional fields (3)» con la lista', async ({ page }) => {
    await abrirCargas(page, { idioma: 'en' });

    await expect(liston(page)).toHaveText(TEXTO.en.abrir(CON_LISTA));
  });

  test('en inglés, el suplente dice «Additional fields (3)» con la lista', async ({ page }) => {
    await abrirCargas(page, { idioma: 'en', conFechas: false });

    await expect(suplente(page)).toHaveText(TEXTO.en.abrir(CON_LISTA));
  });

  test('en inglés, sin la lista, el listón dice «Additional fields» sin número', async ({ page }) => {
    await abrirCargas(page, { idioma: 'en', falla: 'error' });

    await expect(liston(page)).toHaveText(TEXTO.en.titulo);
  });

  test('en inglés, sin la lista, el suplente dice «Additional fields» sin número', async ({ page }) => {
    await abrirCargas(page, { idioma: 'en', falla: 'error', conFechas: false });

    await expect(suplente(page)).toHaveText(TEXTO.en.titulo);
  });

  test('al pasar de es a en y volver a es, el listón cambia de idioma, con conteo', async ({ page }) => {
    await abrirCargas(page);
    await expect(liston(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));

    await cambiarIdioma(page, 'en');
    await expect(liston(page)).toHaveText(TEXTO.en.abrir(CON_LISTA));

    await cambiarIdioma(page, 'es');
    await expect(liston(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
  });

  test('al pasar de es a en y volver a es, el suplente cambia de idioma, con conteo', async ({ page }) => {
    await abrirCargas(page, { conFechas: false });
    await expect(suplente(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));

    await cambiarIdioma(page, 'en');
    await expect(suplente(page)).toHaveText(TEXTO.en.abrir(CON_LISTA));

    await cambiarIdioma(page, 'es');
    await expect(suplente(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
  });

  test('al pasar de es a en y volver a es, el listón cambia de idioma, sin conteo', async ({ page }) => {
    await abrirCargas(page, { falla: 'error' });
    await expect(liston(page)).toHaveText(TEXTO.es.titulo);

    await cambiarIdioma(page, 'en');
    await expect(liston(page)).toHaveText(TEXTO.en.titulo);

    await cambiarIdioma(page, 'es');
    await expect(liston(page)).toHaveText(TEXTO.es.titulo);
  });

  test('al pasar de es a en y volver a es, el suplente cambia de idioma, sin conteo', async ({ page }) => {
    await abrirCargas(page, { conFechas: false, falla: 'error' });
    await expect(suplente(page)).toHaveText(TEXTO.es.titulo);

    await cambiarIdioma(page, 'en');
    await expect(suplente(page)).toHaveText(TEXTO.en.titulo);

    await cambiarIdioma(page, 'es');
    await expect(suplente(page)).toHaveText(TEXTO.es.titulo);
  });

  test('el texto de cada botón va en su [data-adicionales-n], con data-i18n', async ({ page }) => {
    await abrirCargas(page);
    await expect(liston(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
    await expect(liston(page).locator('[data-adicionales-n]')).toHaveCount(1);
    await expect(liston(page).locator('[data-adicionales-n]')).toHaveAttribute('data-i18n');
    await expect(liston(page).locator('[data-adicionales-n]')).not.toHaveAttribute('data-i18n', '');
  });

  test('el suplente de la consola vacía también va en su [data-adicionales-n], con data-i18n', async ({ page }) => {
    await abrirCargas(page, { conFechas: false });
    await expect(suplente(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
    await expect(suplente(page).locator('[data-adicionales-n]')).toHaveCount(1);
    await expect(suplente(page).locator('[data-adicionales-n]')).toHaveAttribute('data-i18n');
    await expect(suplente(page).locator('[data-adicionales-n]')).not.toHaveAttribute('data-i18n', '');
  });

  test('el HTML servido no trae «Campos adicionales (0)» como texto fijo', async ({ page }) => {
    const respuesta = await page.request.get('/cargas');
    expect(respuesta.ok()).toBe(true);
    const html = await respuesta.text();

    expect(html).not.toContain('Campos adicionales (0)');
    expect(html).not.toContain('Additional fields (0)');
  });
});

test.describe('el espacio del listón (criterios 8 a 12)', () => {
  test(`a ${ANCHO_ESCRITORIO} px: el listón da el espacio con --space-4 y los botones no llevan margen`, async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_ESCRITORIO, height: ALTO_VENTANA });
    await abrirCargas(page);
    await expect(liston(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
    const ESPACIO = await espacioToken(page);

    const rail = listonInterno(page);
    expect(await estilo(rail, 'column-gap')).toBe(`${ESPACIO}px`);
    expect(await estilo(rail, 'row-gap')).toBe(`${ESPACIO}px`);
    expect(await estilo(rail, 'padding-inline-end')).toBe(`${ESPACIO}px`);
    expect(await estilo(liston(page), 'margin-inline-start')).toBe('0px');
    expect(await estilo(liston(page), 'margin-inline-end')).toBe('0px');
    expect(await estilo(botonAccion(page), 'margin-inline-start')).toBe('0px');
    expect(await estilo(botonAccion(page), 'margin-inline-end')).toBe('0px');
  });

  test(`a ${ANCHO_MOVIL} px: el listón da el espacio con --space-4 y los botones no llevan margen`, async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_VENTANA });
    await abrirCargas(page);
    await expect(liston(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
    const ESPACIO = await espacioToken(page);

    const rail = listonInterno(page);
    expect(await estilo(rail, 'column-gap')).toBe(`${ESPACIO}px`);
    expect(await estilo(rail, 'row-gap')).toBe(`${ESPACIO}px`);
    expect(await estilo(rail, 'padding-inline-end')).toBe(`${ESPACIO}px`);
    expect(await estilo(rail, 'padding-block-end')).toBe(`${ESPACIO}px`);
    expect(await estilo(pistaDeFechas(page), 'padding-block-end')).toBe('0px');
    expect(await estilo(liston(page), 'margin-block-end')).toBe('0px');
    expect(await estilo(botonAccion(page), 'margin-block-end')).toBe('0px');
  });

  test(`a ${ANCHO_ESCRITORIO} px: en una sola fila, fechas, --space-4, «Campos adicionales», --space-4, «Subir sábana», --space-4 hasta el borde`, async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_ESCRITORIO, height: ALTO_VENTANA });
    await abrirCargas(page);
    await expect(liston(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
    const ESPACIO = await espacioToken(page);

    const pista = await cajaExterior(pistaDeFechas(page));
    const campos = await cajaExterior(liston(page));
    const subir = await cajaExterior(botonAccion(page));
    const rail = await cajaInterior(listonInterno(page));

    cerca(campos.top, subir.top, 'Campos adicionales y Subir sábana en la misma fila');
    cerca(campos.left - pista.right, ESPACIO, 'fechas → Campos adicionales');
    cerca(subir.left - campos.right, ESPACIO, 'Campos adicionales → Subir sábana');
    cerca(rail.right - subir.right, ESPACIO, 'Subir sábana → borde del listón');
  });

  test(`a ${ANCHO_MOVIL} px: del chip de la fecha a «Campos adicionales» hay --space-4`, async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_VENTANA });
    await abrirCargas(page);
    await expect(liston(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
    const ESPACIO = await espacioToken(page);

    const chip = await cajaExterior(fecha(page));
    const campos = await cajaExterior(liston(page));

    cerca(campos.top - chip.bottom, ESPACIO, 'borde inferior del chip → borde superior de Campos adicionales');
  });

  test(`a ${ANCHO_MOVIL} px: de «Campos adicionales» a «Subir sábana» hay --space-4, y bajo el último botón, --space-4`, async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_VENTANA });
    await abrirCargas(page);
    await expect(liston(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
    const ESPACIO = await espacioToken(page);

    const campos = await cajaExterior(liston(page));
    const subir = await cajaExterior(botonAccion(page));
    const rail = await cajaInterior(listonInterno(page));

    cerca(subir.top - campos.bottom, ESPACIO, 'Campos adicionales → Subir sábana');
    cerca(rail.bottom - subir.bottom, ESPACIO, 'bajo el último botón → borde inferior del listón');
  });

  test(`a ${ANCHO_MOVIL} px: los botones van uno sobre otro, con su ancho natural y el mismo borde derecho`, async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_VENTANA });
    await abrirCargas(page);
    await expect(liston(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
    const ESPACIO = await espacioToken(page);

    const campos = await cajaExterior(liston(page));
    const subir = await cajaExterior(botonAccion(page));
    const rail = await cajaInterior(listonInterno(page));

    // Ya no caben en una fila: «Campos adicionales» arriba y «Subir sábana» abajo.
    expect(campos.top, 'Campos adicionales va arriba').toBeLessThan(subir.top);
    // Alineados al final, con el mismo borde derecho, a --space-4 del borde del listón.
    cerca(campos.right, rail.right - ESPACIO, 'borde derecho de Campos adicionales');
    cerca(subir.right, rail.right - ESPACIO, 'borde derecho de Subir sábana');
    // Ancho natural: ninguno ocupa el ancho del contenido.
    expect(campos.width, 'Campos adicionales no va a lo ancho').toBeLessThan(rail.contenido - ESPACIO);
    expect(subir.width, 'Subir sábana no va a lo ancho').toBeLessThan(rail.contenido - ESPACIO);
  });

  test(`a ${ANCHO_MOVIL} px, en inglés: la misma separación con «Additional fields (3)»`, async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_VENTANA });
    await abrirCargas(page, { idioma: 'en' });
    await expect(liston(page)).toHaveText(TEXTO.en.abrir(CON_LISTA));
    const ESPACIO = await espacioToken(page);

    const chip = await cajaExterior(fecha(page));
    const campos = await cajaExterior(liston(page));
    const subir = await cajaExterior(botonAccion(page));
    const rail = await cajaInterior(listonInterno(page));

    cerca(campos.top - chip.bottom, ESPACIO, 'chip → Additional fields');
    cerca(subir.top - campos.bottom, ESPACIO, 'Additional fields → Subir sábana');
    cerca(rail.bottom - subir.bottom, ESPACIO, 'bajo el último botón');
    cerca(campos.right, rail.right - ESPACIO, 'borde derecho de Additional fields');
    cerca(subir.right, rail.right - ESPACIO, 'borde derecho de Subir sábana');
  });
});

test.describe('la consola de cargas: axe a 360 px (criterio 13)', () => {
  test(`a ${ANCHO_MOVIL} px, con fechas y el listón, sin violaciones en es`, async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_VENTANA });
    await abrirCargas(page);
    await expect(liston(page)).toHaveText(TEXTO.es.abrir(CON_LISTA));
    await sinViolaciones(page);
  });

  test(`a ${ANCHO_MOVIL} px, con fechas y el listón, sin violaciones en en`, async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_VENTANA });
    await abrirCargas(page, { idioma: 'en' });
    await expect(liston(page)).toHaveText(TEXTO.en.abrir(CON_LISTA));
    await sinViolaciones(page);
  });

  test(`a ${ANCHO_MOVIL} px, consola vacía con el suplente, sin violaciones en en`, async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_VENTANA });
    await abrirCargas(page, { idioma: 'en', conFechas: false });
    await expect(suplente(page)).toHaveText(TEXTO.en.abrir(CON_LISTA));
    await sinViolaciones(page);
  });
});

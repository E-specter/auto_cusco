/**
 * Ir y volver a la configuración de WhatsMKT desde la campaña (T-WM-F8, docs/whatsmkt-interfaz.md §5 «Llegar desde la campaña»),
 * end to end against an intercepted API. What is checked: the links that go from the campaign to the settings (one per segment
 * row, the one of the global message, «Configurar el WhatsApp de contacto»), the way back the settings show and what it does with
 * a change not saved, where each `ir` lands, the values that are ignored, and axe in both themes at 1280 and 360 px.
 * The clock is fixed by `montarApiWhatsmkt`. Every text comes from the interface rules; every value is invented; the phones are
 * synthetic (900000xxx).
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';

import { seleccionGuardada } from './api-falsa';
import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt, type CampanaFalsa } from './api-falsa-whatsmkt-campana';
import { mensajesFalsos, montarMensajesWhatsmkt } from './api-falsa-whatsmkt-mensajes';
import { montarSeleccion, seleccionFalsa } from './apoyo-seleccion';

const CAMPANA = '/whatsmkt/campana';
const CONFIGURACION = '/whatsmkt/configuracion';
/** The preview of the lot, with the `/api` the page calls it by (the pathname, not a pattern over the URL). */
const PREVISUALIZACION = '/api/whatsmkt/campanas/previsualizacion';
const SELECCION = 1;
const OTRA_SELECCION = 2;
const CANTIDAD_PREVENTIVA = 1000;
const CANTIDAD_MORA = 500;
const VOLVER_CON_SELECCION = `${CAMPANA}?seleccion=${SELECCION}`;
const SEGMENTOS = [
  { clave: 'preventiva', nombre: 'Preventiva' },
  { clave: '1_a_8', nombre: '1 a 8 días' },
  { clave: '9_a_30', nombre: '9 a 30 días' },
  { clave: '31_a_60', nombre: '31 a 60 días' },
  { clave: '61_a_90', nombre: '61 a 90 días' },
  { clave: '91_a_120', nombre: '91 a 120 días' },
] as const;
const ANCHO_ESCRITORIO = 1280;
const ANCHO_MOVIL = 360;
const ALTO = 900;
const ESCRITORIO = { width: ANCHO_ESCRITORIO, height: ALTO };
const MOVIL = { width: ANCHO_MOVIL, height: ALTO };
const ANCHOS = [
  [`${ANCHO_ESCRITORIO} px`, ESCRITORIO],
  [`${ANCHO_MOVIL} px`, MOVIL],
] as const;
const TEMAS = ['light', 'dark'] as const;
const SIN_DESPLAZAR = 0;
const SIN_DESBORDE = 0;
const RESPUESTA_OK = 200;
/** The weight of `.btn` (ui.css), that the link takes too: the links are not a different kind of button. */
const PESO_DEL_BOTON = '600';
/** Half a pixel: the rendering can round a box by it, nothing more. */
const TOLERANCIA_PX = 0.5;
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const BASE = 'http://localhost';
const TOPE_DE_PRUEBA = '3000';
const DEFINICION_POR_DEFECTO = 11;
const TEXTO_PREVENTIVO = 101;
const TEXTO_TRAMO_2 = 102;
const CAMPANA_FALSA_HTML = '<!doctype html><title>campana</title><p>campana</p>';
const AVISO = {
  es: {
    linea: 'Llegaste desde la campaña. Guarda cada bloque que cambies antes de volver: lo que no guardes se pierde.',
    enlace: 'Volver a la campaña',
  },
  en: {
    linea: 'You came from the campaign. Save each section you change before going back: anything you do not save is lost.',
    enlace: 'Back to the campaign',
  },
};
const CAMBIO_DESCARTAR = 'Hay cambios sin guardar';

/** The campaign's own answer to the settings' way back: the page is not under test here, only where the analyst lands. */
const CAMPANA_DE_MENTIRA = (ruta: Route) => ruta.fulfill({ status: RESPUESTA_OK, contentType: 'text/html', body: CAMPANA_FALSA_HTML });

/** The saved selection the campaign starts with, and a second one to change to. */
const seleccionesFalsas = () =>
  seleccionFalsa({
    selecciones: [
      seleccionGuardada({ id: SELECCION, nombre: 'Preventiva top 1000', cantidad: CANTIDAD_PREVENTIVA }),
      seleccionGuardada({ id: OTRA_SELECCION, nombre: 'Mora alta', cantidad: CANTIDAD_MORA }),
    ],
  });

/** The configuration of a screen already set up: a default definition and a message for the first two ranges. */
function apiConfigurada(): ApiFalsaWhatsmkt {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = DEFINICION_POR_DEFECTO;
  // The WhatsApp every channel shares: a message with the link needs one to be created (W-1).
  api.contacto.whatsapp = '900000123';
  api.segmentos.find((s) => s.clave === 'preventiva')!.texto_guardado_id = TEXTO_PREVENTIVO;
  api.segmentos.find((s) => s.clave === '1_a_8')!.texto_guardado_id = TEXTO_TRAMO_2;
  return api;
}

/** A query of the settings, with each part written the way the browser writes it. */
const consulta = (...partes: string[]) => `?${partes.join('&')}`;
const volverA = (ruta: string) => `volver=${encodeURIComponent(ruta)}`;
const irA = (destino: string) => `ir=${encodeURIComponent(destino)}`;

/** The parts of a link to the settings, read the way the browser reads them. */
function leerEnlace(href: string | null) {
  const url = new URL(href ?? '', BASE);
  return { ruta: url.pathname, volver: url.searchParams.get('volver'), ir: url.searchParams.get('ir') };
}

/** The classes of an element, as a list, so a check does not depend on their order. */
async function clasesDe(enlace: ReturnType<Page['getByRole']>): Promise<string[]> {
  return ((await enlace.getAttribute('class')) ?? '').split(' ').filter((clase) => clase !== '');
}

async function abrirCampana(page: Page, campana: CampanaFalsa = campanaFalsa(), seleccion = seleccionesFalsas()): Promise<void> {
  await montarApiWhatsmkt(page, apiConfigurada());
  await montarCampanaWhatsmkt(page, campana);
  await montarSeleccion(page, seleccion);
  await page.goto(CAMPANA);
  // By its attribute, not by its label, so it also works in English.
  await page.locator('[data-selector-guardada]').selectOption({ label: 'Preventiva top 1000' });
  await expect(page.locator('[data-campana]')).toBeVisible();
}

async function abrirConfiguracion(
  page: Page,
  busqueda: string,
  api: ApiFalsaWhatsmkt = apiConfigurada(),
  segmento: (typeof SEGMENTOS)[number]['clave'] = 'preventiva',
): Promise<ApiFalsaWhatsmkt> {
  await montarApiWhatsmkt(page, api);
  await montarMensajesWhatsmkt(page, mensajesFalsos(), api);
  await page.route(
    (url) => url.pathname === CAMPANA,
    (ruta) => CAMPANA_DE_MENTIRA(ruta),
  );
  await page.goto(`${CONFIGURACION}${busqueda}`);
  // The definition select is enabled once the settings have loaded, in any language.
  await expect(page.locator('#wm-definicion')).toBeEnabled();
  // The message panel shows the segment `ir` asked for (the first one by default) and selects its text once the list has come back: a change
  // made before that is taken for a choice. The text is not fixed here: a segment with no text chosen gets the first one of the list.
  // By position, not by name: the names change with the language.
  const posicion = SEGMENTOS.findIndex((s) => s.clave === segmento);
  await expect(page.locator('[data-segmentos-mensaje] button').nth(posicion)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#wm-mensajes-segmento-texto')).not.toHaveValue('');
  return api;
}

const filaDe = (page: Page, clave: string) => page.locator(`tr[data-segmento="${clave}"]`);
const enlaceDeFila = (page: Page, clave: string) => filaDe(page, clave).getByRole('link', { name: 'Editar en la configuración', exact: true });
const enlacesEditar = (page: Page) => page.getByRole('link', { name: 'Editar en la configuración', exact: true });
const enlaceWhatsapp = (page: Page) => page.getByRole('link', { name: 'Configurar el WhatsApp de contacto', exact: true });
const botonDeSegmento = (page: Page, nombre: string) => page.locator('[data-segmentos-mensaje]').getByRole('button', { name: nombre, exact: true });
const aviso = (page: Page) => page.locator('[data-volver]');
const enlaceAviso = (page: Page) => page.locator('[data-volver-enlace]');
const dialogoDescartar = (page: Page) => page.getByRole('dialog', { name: CAMBIO_DESCARTAR });
const tramo = (page: Page, indice = 0) => page.locator('#wm-msg-segmento-editor').locator(`[data-tramo="${indice}"]`);
const desbordeHorizontal = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const desplazamiento = (page: Page) => page.evaluate(() => window.scrollY);

/** A font as the browser serialises it, measured from a custom property of the page: the link is compared with the same string. */
const fuenteDeVariable = (page: Page, variable: string) =>
  page.evaluate((nombre) => {
    const sonda = document.createElement('span');
    sonda.style.fontFamily = `var(${nombre})`;
    document.body.append(sonda);
    const familia = getComputedStyle(sonda).fontFamily;
    sonda.remove();
    return familia;
  }, variable);

/** The settings' own state of each block that can be changed without saving: a change in it is what the way back asks about. */
const CAMBIOS: ReadonlyArray<{ bloque: string; cambiar: (page: Page) => Promise<unknown> }> = [
  { bloque: 'los horarios', cambiar: (page) => page.locator('#wm-h1-inicio').fill('08:30') },
  { bloque: 'la plantilla del nombre', cambiar: (page) => page.locator('#wm-plantilla').fill('CUZCO_Vencida ({segmento}) whatsapp {fecha_corte} v2') },
  { bloque: 'la definición por defecto', cambiar: (page) => page.locator('#wm-definicion').selectOption({ label: 'Contactos WhatsMKT con apellido' }) },
  { bloque: 'los topes', cambiar: (page) => page.locator('#wm-tope-mensaje').fill('4000') },
  { bloque: 'un mensaje del editor', cambiar: (page) => tramo(page, 0).fill('Hola nuevo') },
];

/** The invalid ways back of §12.1 (a route that leaves the origin, a scheme, a page of another module): the page ignores them and `ir` still counts. */
const VOLVER_INVALIDOS = ['//evil.com', 'https://evil.com/whatsmkt/', 'javascript:alert(1)', '/cartera', '/whatsmkt/../cartera'];

/** The values of `ir` the page does not recognise: the page opens at the top, as before. */
// `segmento:tramo_2` is a key from before T-WM-F11: it is not one of the six ranges any more, so it is ignored like any other.
// `ir=whatsapp` stopped being a destination with T-WM-B17: the number is Datos de contacto's.
const IR_IGNORADOS = ['ir=otro', 'ir=whatsapp', `ir=${encodeURIComponent('segmento:no_existe')}`, `ir=${encodeURIComponent('segmento:tramo_2')}`, 'ir='];

test.describe('la campaña, en modo por segmento', () => {
  SEGMENTOS.forEach(({ clave }) => {
    test(`la fila del segmento ${clave} lleva su «Editar en la configuración», con ir=segmento:${clave} y la vuelta a la campaña`, async ({ page }) => {
      await abrirCampana(page);

      const enlace = enlaceDeFila(page, clave);
      await expect(enlace, `enlace de la fila ${clave}`).toBeVisible();
      await expect
        .poll(async () => leerEnlace(await enlace.getAttribute('href')), { message: `destino del enlace de ${clave}` })
        .toEqual({ ruta: CONFIGURACION, volver: VOLVER_CON_SELECCION, ir: `segmento:${clave}` });
      expect(await clasesDe(enlace), `clases del enlace de ${clave}`).toEqual(expect.arrayContaining(['btn--sm', 'btn--quiet']));
    });
  });

  test('el pie ya no tiene el enlace simple: los enlaces que dicen «Editar en la configuración» son los de las filas', async ({ page }) => {
    await abrirCampana(page);

    await expect(enlacesEditar(page)).toHaveCount(SEGMENTOS.length);
    await expect
      .poll(
        async () => {
          const destinos = await enlacesEditar(page).evaluateAll((elementos) => elementos.map((elemento) => elemento.getAttribute('href')));
          return destinos.map((href) => leerEnlace(href).ir);
        },
        { message: 'ir de cada enlace «Editar en la configuración»' },
      )
      .toEqual(SEGMENTOS.map((s) => `segmento:${s.clave}`));
  });

  test('el enlace de la fila va en la fuente de los textos, no en la mono de la celda, y con el peso del botón', async ({ page }) => {
    await abrirCampana(page);
    const enlace = enlaceDeFila(page, 'preventiva');
    await expect(enlace).toBeVisible();

    const { familia, peso } = await enlace.evaluate((elemento) => ({
      familia: getComputedStyle(elemento).fontFamily,
      peso: getComputedStyle(elemento).fontWeight,
    }));
    expect(familia, 'fuente del enlace de la fila').toBe(await fuenteDeVariable(page, '--font-primary'));
    expect(familia, 'fuente del enlace de la fila, frente a la mono').not.toBe(await fuenteDeVariable(page, '--font-secondary'));
    expect(peso, 'peso del enlace de la fila').toBe(PESO_DEL_BOTON);
  });
});

test.describe('la campaña, en modo global', () => {
  test('el campo del mensaje global lleva su enlace con ir=globales, y es el único que dice «Editar en la configuración»', async ({ page }) => {
    await abrirCampana(page);
    await page.getByRole('button', { name: 'Global' }).click();

    const enlace = page.locator('[data-mensaje-global]').getByRole('link', { name: 'Editar en la configuración', exact: true });
    await expect(enlace).toBeVisible();
    await expect
      .poll(async () => leerEnlace(await enlace.getAttribute('href')), { message: 'destino del enlace del mensaje global' })
      .toEqual({ ruta: CONFIGURACION, volver: VOLVER_CON_SELECCION, ir: 'globales' });
    await expect(enlacesEditar(page), 'enlaces «Editar en la configuración» en modo global').toHaveCount(1);
  });

  test('el enlace del mensaje global va alineado al inicio del campo: su borde izquierdo es el del select y no ocupa todo el ancho', async ({ page }) => {
    await abrirCampana(page);
    await page.getByRole('button', { name: 'Global' }).click();

    const enlace = page.locator('[data-mensaje-global]').getByRole('link', { name: 'Editar en la configuración', exact: true });
    await expect(enlace).toBeVisible();
    const caja = (await enlace.boundingBox())!;
    const cajaDelSelect = (await page.locator('#wm-mensaje-global').boundingBox())!;
    expect(Math.abs(caja.x - cajaDelSelect.x), 'distancia entre el borde izquierdo del enlace y el del select').toBeLessThanOrEqual(TOLERANCIA_PX);
    expect(caja.width, 'ancho del enlace frente al del select').toBeLessThan(cajaDelSelect.width);
  });
});

test.describe('«Configurar el WhatsApp de contacto», en el resumen de la previsualización', () => {
  test('apunta a Datos de contacto (sin ir) y trae a la misma campaña, con su selección', async ({ page }) => {
    await abrirCampana(
      page,
      campanaFalsa({ problemasExtra: [{ codigo: 'sin_whatsapp', detalle: 'Sin WhatsApp', segmento: '1_a_8', parametros: {} }] }),
    );

    await expect(enlaceWhatsapp(page)).toBeVisible();
    await expect
      .poll(async () => leerEnlace(await enlaceWhatsapp(page).getAttribute('href')), { message: 'destino de «Configurar el WhatsApp de contacto»' })
      .toEqual({ ruta: '/contacto', volver: VOLVER_CON_SELECCION, ir: null });
  });
});

test.describe('la configuración abierta desde Datos de contacto', () => {
  test('con volver=/contacto dice los textos de Datos de contacto y su enlace vuelve a /contacto', async ({ page }) => {
    await abrirConfiguracion(page, '?volver=/contacto');

    await expect(aviso(page)).toBeVisible();
    await expect(aviso(page)).toContainText('Llegaste desde Datos de contacto.');
    await expect(aviso(page)).not.toContainText('campaña');
    await expect(enlaceAviso(page)).toHaveText('Volver a Datos de contacto');
    await expect(enlaceAviso(page)).toHaveAttribute('href', '/contacto');
  });

  test('con la ruta de la campaña, dice el aviso de hoy', async ({ page }) => {
    await abrirConfiguracion(page, `?volver=${encodeURIComponent(VOLVER_CON_SELECCION)}`);

    await expect(aviso(page)).toContainText('Llegaste desde la campaña.');
    await expect(aviso(page)).not.toContainText('Datos de contacto');
  });
});

test.describe('con una selección guardada, la vuelta lleva su id', () => {
  const campanaConWhatsapp = () =>
    campanaFalsa({ problemasExtra: [{ codigo: 'sin_whatsapp', detalle: 'Sin WhatsApp', segmento: '1_a_8', parametros: {} }] });

  test('los tres tipos de enlace llevan seleccion=<id> en el volver, en cada modo', async ({ page }) => {
    await abrirCampana(page, campanaConWhatsapp());
    await expect(enlaceWhatsapp(page)).toBeVisible();

    await expect
      .poll(async () => leerEnlace(await enlaceDeFila(page, 'preventiva').getAttribute('href')).volver, { message: 'vuelta del enlace de una fila' })
      .toBe(VOLVER_CON_SELECCION);
    await expect
      .poll(async () => leerEnlace(await enlaceWhatsapp(page).getAttribute('href')).volver, { message: 'vuelta del enlace del WhatsApp' })
      .toBe(VOLVER_CON_SELECCION);
    await page.getByRole('button', { name: 'Global' }).click();
    const enlaceGlobal = page.locator('[data-mensaje-global]').getByRole('link', { name: 'Editar en la configuración', exact: true });
    await expect
      .poll(async () => leerEnlace(await enlaceGlobal.getAttribute('href')).volver, { message: 'vuelta del enlace del mensaje global' })
      .toBe(VOLVER_CON_SELECCION);
  });

  test('una selección que llega por la dirección y se quita de ella sigue en la vuelta', async ({ page }) => {
    await montarApiWhatsmkt(page, apiConfigurada());
    await montarCampanaWhatsmkt(page, campanaFalsa());
    await montarSeleccion(page, seleccionesFalsas());
    await page.goto(`${CAMPANA}?seleccion=${SELECCION}`);
    await expect(page.locator('[data-campana]')).toBeVisible();
    await expect(page).toHaveURL((url) => url.pathname === CAMPANA && url.search === '');

    await expect
      .poll(async () => leerEnlace(await enlaceDeFila(page, '1_a_8').getAttribute('href')).volver, { message: 'vuelta tras limpiar la dirección' })
      .toBe(VOLVER_CON_SELECCION);
  });

  test('al elegir otra selección guardada, la vuelta de los enlaces pasa a su id', async ({ page }) => {
    await abrirCampana(page, campanaFalsa({ problemasExtra: [{ codigo: 'sin_whatsapp', detalle: 'Sin WhatsApp', segmento: '1_a_8', parametros: {} }] }));
    // The link of the problem is drawn with the list, which waits for the preview. Once it is there, the preview of the other selection
    // is held: the links can only change with the selection itself, not with a list that comes back later.
    await expect(enlaceWhatsapp(page)).toBeVisible();
    await page.route(
      (url) => url.pathname === PREVISUALIZACION,
      () => undefined,
    );

    await page.locator('[data-selector-guardada]').selectOption({ label: 'Mora alta' });

    await expect
      .poll(async () => leerEnlace(await enlaceDeFila(page, 'preventiva').getAttribute('href')).volver, { message: 'vuelta tras elegir otra selección' })
      .toBe(`${CAMPANA}?seleccion=${OTRA_SELECCION}`);
    await expect
      .poll(async () => leerEnlace(await enlaceWhatsapp(page).getAttribute('href')).volver, { message: 'vuelta del WhatsApp tras elegir otra selección' })
      .toBe(`${CAMPANA}?seleccion=${OTRA_SELECCION}`);
  });
});

test.describe('la configuración, con el aviso de volver', () => {
  test('con un volver válido muestra el aviso arriba, antes del de las herramientas, con su línea y su enlace', async ({ page }) => {
    await abrirConfiguracion(page, consulta(volverA(VOLVER_CON_SELECCION)));

    await expect(aviso(page)).toBeVisible();
    expect(await clasesDe(aviso(page)), 'clases del aviso de volver').toContain('notice--info');
    await expect(page.locator('[data-volver-linea]')).toHaveText(AVISO.es.linea);
    await expect(enlaceAviso(page)).toHaveText(AVISO.es.enlace);
    await expect(enlaceAviso(page).locator('svg')).toHaveCount(1);
    const posicionAviso = (await aviso(page).boundingBox())!;
    const posicionHerramientas = (await page.locator('[data-herramientas]').boundingBox())!;
    expect(posicionAviso.y, 'el aviso de volver queda arriba del de las herramientas').toBeLessThan(posicionHerramientas.y);
  });

  test('en inglés el aviso y su enlace salen en inglés', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' })));
    await abrirConfiguracion(page, consulta(volverA(VOLVER_CON_SELECCION)));

    await expect(page.locator('[data-volver-linea]')).toHaveText(AVISO.en.linea);
    await expect(enlaceAviso(page)).toHaveText(AVISO.en.enlace);
  });

  test('el texto del aviso cambia al cambiar de idioma sin recargar', async ({ page }) => {
    await abrirConfiguracion(page, consulta(volverA(VOLVER_CON_SELECCION)));
    await expect(enlaceAviso(page)).toHaveText(AVISO.es.enlace);

    await page.locator('[data-lang="en"]').click();

    await expect(page.locator('[data-volver-linea]')).toHaveText(AVISO.en.linea);
    await expect(enlaceAviso(page)).toHaveText(AVISO.en.enlace);
  });

  test('sin cambios sin guardar, el enlace vuelve de una vez a volver tal como llegó, con su selección', async ({ page }) => {
    await abrirConfiguracion(page, consulta(volverA(VOLVER_CON_SELECCION)));

    await enlaceAviso(page).click();

    await page.waitForURL((url) => url.pathname === CAMPANA);
    await expect(dialogoDescartar(page)).toHaveCount(0);
    expect(new URL(page.url()).search, 'la consulta con la que vuelve').toBe(`?seleccion=${SELECCION}`);
  });

  test('con el teclado, el enlace del aviso se activa y vuelve', async ({ page }) => {
    await abrirConfiguracion(page, consulta(volverA(VOLVER_CON_SELECCION)));

    await enlaceAviso(page).focus();
    await page.keyboard.press('Enter');

    await page.waitForURL((url) => url.pathname === CAMPANA);
  });
});

test.describe('con cambios sin guardar, el enlace pide confirmar', () => {
  CAMBIOS.forEach(({ bloque, cambiar }) => {
    test(`con un cambio sin guardar en ${bloque}, el enlace abre la confirmación y no vuelve`, async ({ page }) => {
      await abrirConfiguracion(page, consulta(volverA(VOLVER_CON_SELECCION)));
      await cambiar(page);

      await enlaceAviso(page).click();

      await expect(dialogoDescartar(page), `confirmación con un cambio en ${bloque}`).toBeVisible();
      await expect(dialogoDescartar(page).getByText('Los cambios que no guardaste se pierden.')).toBeVisible();
    });
  });

  test('«Seguir editando» se queda en la configuración con el cambio', async ({ page }) => {
    await abrirConfiguracion(page, consulta(volverA(VOLVER_CON_SELECCION)));
    await page.locator('#wm-tope-mensaje').fill(TOPE_DE_PRUEBA);

    await enlaceAviso(page).click();
    await dialogoDescartar(page).getByRole('button', { name: 'Seguir editando' }).click();

    await expect(dialogoDescartar(page)).toBeHidden();
    await expect(page).toHaveURL((url) => url.pathname === CONFIGURACION);
    await expect(page.locator('#wm-tope-mensaje')).toHaveValue(TOPE_DE_PRUEBA);
  });

  test('«Descartar cambios» vuelve a volver sin guardar nada', async ({ page }) => {
    const api = await abrirConfiguracion(page, consulta(volverA(VOLVER_CON_SELECCION)));
    await page.locator('#wm-tope-mensaje').fill(TOPE_DE_PRUEBA);

    await enlaceAviso(page).click();
    await dialogoDescartar(page).getByRole('button', { name: 'Descartar cambios' }).click();

    await page.waitForURL((url) => url.pathname === CAMPANA);
    expect(api.pedidos.filter((p) => p.metodo === 'PUT' && p.ruta.split('?')[0] === '/whatsmkt/configuracion'), 'pedidos de guardado').toHaveLength(
      SIN_DESPLAZAR,
    );
  });

  test('un bloque guardado deja de contar como cambio: el enlace vuelve directo', async ({ page }) => {
    await abrirConfiguracion(page, consulta(volverA(VOLVER_CON_SELECCION)));
    await page.locator('#wm-tope-mensaje').fill(TOPE_DE_PRUEBA);
    await page.getByRole('button', { name: 'Guardar topes' }).click();
    await expect(page.locator('[data-topes-estado]')).toHaveText('Guardado.');

    await enlaceAviso(page).click();

    await page.waitForURL((url) => url.pathname === CAMPANA);
    await expect(dialogoDescartar(page)).toHaveCount(0);
  });
});

test.describe('un volver inválido', () => {
  VOLVER_INVALIDOS.forEach((volver) => {
    test(`«${volver}» no muestra el aviso, y ir=globales sigue llevando al panel`, async ({ page }) => {
      await abrirConfiguracion(page, consulta(`volver=${encodeURIComponent(volver)}`, irA('globales')));

      await expect(aviso(page), `aviso con volver «${volver}»`).toBeHidden();
      await expect(page.getByRole('heading', { name: 'Mensajes globales', exact: true })).toBeFocused();
    });
  });
});

test.describe('ir= lleva el foco al destino', () => {
  SEGMENTOS.forEach(({ clave, nombre }) => {
    test(`ir=segmento:${clave} deja «Segmentos y mensajes» a la vista, con el foco en su título y el segmento «${nombre}» elegido`, async ({ page }) => {
      await abrirConfiguracion(page, consulta(volverA(VOLVER_CON_SELECCION), irA(`segmento:${clave}`)), undefined, clave);

      await expect(page.locator('#wm-segmentos-title')).toBeFocused();
      await expect(page.locator('#wm-segmentos-title')).toBeInViewport();
      await expect(botonDeSegmento(page, nombre)).toHaveAttribute('aria-pressed', 'true');
    });
  });

  test('ir=globales deja «Mensajes globales» a la vista, con el foco en su título', async ({ page }) => {
    await abrirConfiguracion(page, consulta(volverA(VOLVER_CON_SELECCION), irA('globales')));

    const titulo = page.getByRole('heading', { name: 'Mensajes globales', exact: true });
    await expect(titulo).toBeFocused();
    await expect(titulo).toBeInViewport();
  });
});

test.describe('un ir que no se reconoce se ignora', () => {
  IR_IGNORADOS.forEach((ir) => {
    test(`«${ir}» abre la página arriba, con el aviso si el volver es válido`, async ({ page }) => {
      await abrirConfiguracion(page, consulta(volverA(VOLVER_CON_SELECCION), ir));

      await expect(aviso(page)).toBeVisible();
      await expect(page.locator('#wm-segmentos-title')).not.toBeFocused();
      await expect(page.getByRole('heading', { name: 'Mensajes globales', exact: true })).not.toBeFocused();
      expect(await desplazamiento(page), `desplazamiento con «${ir}»`).toBe(SIN_DESPLAZAR);
    });
  });
});

test.describe('sin volver ni ir, la configuración es la de siempre', () => {
  test('no muestra el aviso, no mueve el foco ni desplaza la página', async ({ page }) => {
    await abrirConfiguracion(page, '');

    await expect(aviso(page)).toBeHidden();
    await expect(page.locator('[data-herramientas]')).toBeVisible();
    await expect(page.locator('#wm-segmentos-title')).not.toBeFocused();
    expect(await desplazamiento(page), 'desplazamiento sin ir').toBe(SIN_DESPLAZAR);
  });
});

test.describe('accesibilidad de la vuelta', () => {
  const sinViolaciones = async (page: Page) => {
    // A preview that is still recalculating is dimmed, and axe would read the dimmed contrast: wait for it, never for a fixed time.
    const previa = page.locator('[data-previa]');
    if ((await previa.count()) > 0) await expect(previa).toHaveAttribute('data-calculando', 'false');
    const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
    const resumen = resultado.violations.map(
      (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => `${n.target.join(' ')} → ${n.failureSummary ?? ''}`).join(' | ')}`,
    );
    expect(resumen).toEqual([]);
    expect(await desbordeHorizontal(page), 'desborde horizontal de la página').toBeLessThanOrEqual(SIN_DESBORDE);
  };

  TEMAS.forEach((tema) => {
    ANCHOS.forEach(([nombreAncho, tamano]) => {
      test.describe(`tema ${tema === 'light' ? 'claro' : 'oscuro'}, ${nombreAncho}`, () => {
        test.beforeEach(async ({ page }) => {
          await page.setViewportSize(tamano);
          await page.addInitScript((elegido) => {
            localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
          }, tema);
        });

        test('configuración con el aviso de volver', async ({ page }) => {
          await abrirConfiguracion(page, consulta(volverA(VOLVER_CON_SELECCION), irA('segmento:1_a_8')), undefined, '1_a_8');
          await expect(aviso(page)).toBeVisible();
          await sinViolaciones(page);
        });

        test('campaña con los enlaces que van a la configuración', async ({ page }) => {
          await abrirCampana(
            page,
            campanaFalsa({ problemasExtra: [{ codigo: 'sin_whatsapp', detalle: 'Sin WhatsApp', segmento: '1_a_8', parametros: {} }] }),
          );
          await expect(enlaceDeFila(page, 'preventiva')).toBeVisible();
          await expect(enlaceWhatsapp(page)).toBeVisible();
          await sinViolaciones(page);
        });
      });
    });
  });
});

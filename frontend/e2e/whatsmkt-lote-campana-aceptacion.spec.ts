/**
 * Aceptacion en pantalla de T-WM-F13, «el lote es una campaña» (docs/whatsmkt-interfaz.md §15, criterios 24 a 28 de docs/modulos/whatsmkt/cortes/T-WM-F13.md).
 * Se escribio desde la regla, contra la API falsa propia de este corte (`api-falsa-whatsmkt-lote-aceptacion.ts`, con los datos de §15.6). Cubre la
 * etiqueta en es y en, el `.segmented` y sus avisos en la previsualizacion, los supervisores una vez, la columna «Segmento», la ficha, el detalle,
 * la lista con su filtro, el prefijo de un problema y axe en claro, oscuro y a 360 px. Telefonos sinteticos (900000xxx).
 *
 * Vocabulario de §16 (ronda r3, RF-WM-55): la campaña es el lote y cada archivo es una carga. Los textos van por §16.4; las pruebas del
 * `.segmented` y de la ficha dicen «carga». Las de la creación, la ficha y el seguimiento de §16.5 van en `whatsmkt-cargas-aceptacion.spec.ts`.
 * La del hint bajo el `.segmented` mide el orden en el DOM (r2): cae si el hint va encima del selector.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiWhatsmkt, montarApiWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt, texto } from './api-falsa-whatsmkt-campana';
import { montarSeguimientoWhatsmkt } from './api-falsa-whatsmkt-seguimiento';
import {
  ETIQUETA_ULTIMA,
  ETIQUETA_UNIDA,
  ETIQUETA_UNO_A_OCHO,
  ID_UNIDA,
  ID_UNO_A_OCHO,
  ID_ULTIMA,
  ID_VIEJA,
  montarLote,
  seguimientoDelLote,
  type LoteFalso,
} from './api-falsa-whatsmkt-lote-aceptacion';
import { montarSeleccion } from './apoyo-seleccion';

type Idioma = 'es' | 'en';
type Tema = 'light' | 'dark';

const RUTA_CAMPANA = '/whatsmkt/campana';
const RUTA_SEGUIMIENTO = '/whatsmkt/seguimiento';
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const LARGO_HTML = 160;
// Uno o mas espacios en blanco: acepta "a  b" y rechaza "ab". Probar: https://regex101.com/?regex=%5Cs%2B&flags=g&testString=a%20%20b%0Aab
const ESPACIOS = /\s+/g;

const ESCRITORIO = 1280;
const MOVIL = 360;
const ALTO = 900;
const DEFINICION_POR_DEFECTO = 11;

// Los textos guardados de la configuracion: el de la unida (101) y la copia de otro id con el mismo texto (102, de 1 a 8 días).
const TEXTO_PREVENTIVO = 101;
const TEXTO_TRAMO_2 = 102;
const TEXTO_OFERTA_OCTUBRE = 103;
const TEXTO_OFERTA_NOVIEMBRE = 104;

// Los lugares de la lista de cada respuesta: la primera campaña, la segunda y la tercera del lote.
const PRIMERA = 0;
const SEGUNDA = 1;
const TERCERA = 2;
const UNA = 1;
const TRES = 3;
const SUPERVISORES = '2';
const SIN_SUPERVISORES = '0';
const TELEFONOS_SEGUNDA = '480';

// Las etiquetas de §15.1 en ingles: Intl.ListFormat sobre las etiquetas de cada rango («31 to 60», «91 to 120 days»).
const UNIDA_EN = 'Preventive and 31 to 60 days';
const UNO_A_OCHO_EN = '1 to 8 days';
const ULTIMA_EN = '61 to 90 and 91 to 120 days';

// Los avisos de §15.7 en es y en.
const UNIDOS_ES = `Una sola carga para ${ETIQUETA_UNIDA}: usan el mismo mensaje.`;
const UNIDOS_EN = `A single load for ${UNIDA_EN}: they use the same message.`;
const SOLO_PRIMERA_ES = 'Sin supervisores: en una campaña van solo en la primera carga';
const SOLO_PRIMERA_EN = 'No supervisors: in a campaign they only go in the first load';
const PREGUNTA_TELEFONOS_ES = '¿Cuántos teléfonos tiene en su Lista de contactos?';
const NOMBRE_EN = `Load name ${UNIDA_EN}:`;
const PROBLEMA_DETALLE = 'El mensaje usa [whatsapp] y no hay WhatsApp de contacto configurado';


test.use({ reducedMotion: 'reduce' });

/** La campaña del lote con la seleccion guardada elegida: la previsualizacion del lote ya esta pedida. */
async function montarCampana(page: Page, idioma: Idioma, tema: Tema = 'light', ancho = ESCRITORIO, lote: LoteFalso = {}): Promise<void> {
  await page.setViewportSize({ width: ancho, height: ALTO });
  await page.addInitScript(
    (valores: { tema: string; idioma: string }) =>
      localStorage.setItem('app:appearance', JSON.stringify({ theme: valores.tema, language: valores.idioma })),
    { tema, idioma },
  );
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = DEFINICION_POR_DEFECTO;
  await montarApiWhatsmkt(page, api);
  await montarCampanaWhatsmkt(
    page,
    campanaFalsa({
      textos: [
        texto(TEXTO_PREVENTIVO, 'Preventivo'),
        texto(TEXTO_TRAMO_2, 'Tramo 2'),
        texto(TEXTO_OFERTA_OCTUBRE, 'Oferta de octubre'),
        texto(TEXTO_OFERTA_NOVIEMBRE, 'Oferta de noviembre'),
      ],
    }),
  );
  await montarSeleccion(page);
  await montarLote(page, lote);
  await page.goto(RUTA_CAMPANA);
  await page.getByLabel(idioma === 'es' ? 'Selección guardada' : 'Saved selection').selectOption({ label: 'Preventiva top 1000' });
  await expect(page.locator('[data-campanas]')).toBeVisible();
}

/** Marca el primer horario y crea el lote: aparece la ficha de cada campaña. */
async function creado(page: Page): Promise<void> {
  await page.locator('[data-franja="horario_1"]').check();
  await expect(page.locator('[data-crear]')).toBeEnabled();
  await page.locator('[data-crear]').click();
  await expect(page.locator('#wm-sec-ficha')).toBeVisible();
}

/** Orden en el DOM del hint de la unida frente al `.segmented` de la ficha y al título «Descarga los archivos». */
async function ordenDelHint(page: Page): Promise<{ trasSelector: boolean; antesDeDescarga: boolean }> {
  const selector = await page.locator('#wm-sec-ficha .segmented').elementHandle();
  const hint = await page.locator('#wm-sec-ficha .field__hint', { hasText: UNIDOS_ES }).elementHandle();
  const descarga = await page.getByRole('heading', { name: 'Descarga los archivos', exact: true }).elementHandle();
  return page.evaluate(
    ([selector, hint, descarga]) => ({
      // Despues del selector y no dentro de el: contains() cubre el caso de un hint anidado.
      trasSelector: !selector.contains(hint) && Boolean(selector.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING),
      antesDeDescarga: Boolean(hint.compareDocumentPosition(descarga) & Node.DOCUMENT_POSITION_FOLLOWING),
    }),
    [selector, hint, descarga],
  );
}

/** El seguimiento del lote, con la vista en el idioma pedido y, si hace falta, la campaña abierta por su enlace. */
async function abrirSeguimiento(page: Page, idioma: Idioma, busqueda = ''): Promise<void> {
  await page.setViewportSize({ width: ESCRITORIO, height: ALTO });
  await page.addInitScript(
    (lengua: string) => localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: lengua })),
    idioma,
  );
  await montarApiWhatsmkt(page, apiWhatsmkt());
  await montarSeguimientoWhatsmkt(page, seguimientoDelLote());
  await page.goto(`${RUTA_SEGUIMIENTO}${busqueda}`);
}

const botonesDelLote = (page: Page) => page.locator('[data-campanas] button');
const aviso = (page: Page, texto: string) => page.locator('.field__hint', { hasText: texto });
const supervision = (page: Page) => page.locator('.stat', { hasText: 'Supervisión' }).locator('.stat__value');
const cabecerasExclusiones = (page: Page) => page.locator('[data-exclusiones] thead th').allTextContents();
const cabecerasDetalle = (page: Page) => page.locator('[data-detalle-exclusiones] thead th').allTextContents();
const filasLista = (page: Page) => page.locator('[data-tabla] tbody tr');

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, LARGO_HTML)} → ${(n.failureSummary ?? '').replace(ESPACIOS, ' ')}`).join(' | ')}`,
  );
  expect(resumen, 'violaciones de axe').toEqual([]);
}

// --- Criterio 24 y 25: la previsualizacion -----------------------------------------------------

test.describe('la previsualización del lote (§15.2)', () => {
  test('es: el lote va en un .segmented en el orden del primer rango, con la etiqueta de cada carga', async ({ page }) => {
    await montarCampana(page, 'es');

    await expect.poll(() => page.locator('[data-campanas]').getAttribute('class'), 'el lote es un .segmented').toContain('segmented');
    await expect(botonesDelLote(page), 'una opcion por campaña').toHaveCount(TRES);
    await expect(botonesDelLote(page).nth(PRIMERA), 'la unida, con sus dos segmentos').toContainText(ETIQUETA_UNIDA);
    await expect(botonesDelLote(page).nth(SEGUNDA), 'la de 1 a 8 días').toContainText(ETIQUETA_UNO_A_OCHO);
    await expect(botonesDelLote(page).nth(TERCERA), 'la unida de la cola').toContainText(ETIQUETA_ULTIMA);
  });

  test('es: el aviso de unión va bajo el nombre solo en la carga con varios segmentos', async ({ page }) => {
    await montarCampana(page, 'es');

    await expect(aviso(page, UNIDOS_ES), 'el aviso de la unida').toBeVisible();
    await botonesDelLote(page).nth(SEGUNDA).click();
    await expect(aviso(page, UNIDOS_ES), 'sin aviso en la de un solo segmento').toBeHidden();
  });

  test('es: los supervisores son 2 en la primera carga y 0 en las demás, y estas lo dicen con su aviso', async ({ page }) => {
    await montarCampana(page, 'es');

    await expect(supervision(page), 'la primera lleva los supervisores').toHaveText(SUPERVISORES);
    await expect(aviso(page, SOLO_PRIMERA_ES), 'la primera no lleva el aviso').toBeHidden();
    await botonesDelLote(page).nth(SEGUNDA).click();
    await expect(supervision(page), 'la segunda no lleva supervisores').toHaveText(SIN_SUPERVISORES);
    await expect(aviso(page, SOLO_PRIMERA_ES), 'la segunda lleva el aviso de §15.2').toBeVisible();
  });

  test('es: «Segmento» va en las exclusiones de la campaña unida, después de «Pagaré», y no en la de un solo segmento', async ({ page }) => {
    await montarCampana(page, 'es');

    const unida = await cabecerasExclusiones(page);
    expect(unida, 'la unida suma la columna Segmento').toContain('Segmento');
    expect(unida.indexOf('Segmento'), 'Segmento va justo después de Pagaré').toBe(unida.indexOf('Pagaré') + UNA);

    await botonesDelLote(page).nth(SEGUNDA).click();
    expect(await cabecerasExclusiones(page), 'la de un solo segmento no repite el valor').not.toContain('Segmento');
  });

  test('en: las etiquetas van en inglés, el nombre de la carga sigue en español y el aviso de unión va en inglés', async ({ page }) => {
    await montarCampana(page, 'en');

    await expect(botonesDelLote(page).nth(PRIMERA), 'la unida, en inglés').toContainText(UNIDA_EN);
    await expect(botonesDelLote(page).nth(SEGUNDA)).toContainText(UNO_A_OCHO_EN);
    await expect(botonesDelLote(page).nth(TERCERA)).toContainText(ULTIMA_EN);
    await expect(aviso(page, UNIDOS_EN), 'el aviso de unión, en inglés').toBeVisible();
    await botonesDelLote(page).nth(SEGUNDA).click();
    await expect(aviso(page, SOLO_PRIMERA_EN), 'el aviso de supervisión 0, en inglés').toBeVisible();
    await botonesDelLote(page).nth(PRIMERA).click();
    // §15.6: el nombre que propone la campaña va con el segmento en español, aunque la interfaz este en inglés.
    await expect(page.getByText(NOMBRE_EN), 'la etiqueta del nombre, en inglés').toBeVisible();
    await expect(page.getByText(ETIQUETA_UNIDA, { exact: false }), 'el nombre con el segmento en español').toBeVisible();
  });
});

// --- Criterio 24 y 26: la ficha y el detalle --------------------------------------------------

test.describe('la ficha y el detalle (§15.4)', () => {
  test('es: la ficha lleva la carga unida con su aviso, y la segunda cuenta sus teléfonos sin supervisores', async ({ page }) => {
    await montarCampana(page, 'es');
    await creado(page);

    await expect(page.locator('#wm-sec-ficha').getByText(ETIQUETA_UNIDA).first(), 'la etiqueta de la unida en la ficha').toBeVisible();
    await expect(page.locator('#wm-sec-ficha .field__hint', { hasText: UNIDOS_ES }), 'el aviso bajo la unida').toBeVisible();
    await page.locator('#wm-sec-ficha .segmented button').nth(SEGUNDA).click();
    await expect(
      page.locator('#wm-sec-ficha .wm-ficha__dato', { hasText: PREGUNTA_TELEFONOS_ES }),
      'la segunda cuenta solo sus productos',
    ).toContainText(TELEFONOS_SEGUNDA);
  });

  test('el hint de la unida va bajo el selector y antes de «Descarga los archivos», y no sale en la de 1 a 8 días', async ({ page }) => {
    await montarCampana(page, 'es');
    await creado(page);
    const hint = page.locator('#wm-sec-ficha .field__hint', { hasText: UNIDOS_ES });
    const botones = page.locator('#wm-sec-ficha .segmented button');
    const enOrden = { trasSelector: true, antesDeDescarga: true };

    await expect(hint, 'el hint de la unida, elegida por defecto').toBeVisible();
    expect(await ordenDelHint(page), 'bajo el .segmented y antes de «Descarga los archivos»').toEqual(enOrden);

    await botones.nth(SEGUNDA).click();
    await expect(hint, 'la de 1 a 8 días, con un solo segmento, no lleva el hint').toBeHidden();

    await botones.nth(PRIMERA).click();
    await expect(hint, 'al volver a la unida, el hint vuelve').toBeVisible();
    expect(await ordenDelHint(page), 'al volver a la unida, sigue en su sitio').toEqual(enOrden);
  });

  test('el detalle de la unida lleva su etiqueta entera y «Segmento» en las exclusiones', async ({ page }) => {
    await abrirSeguimiento(page, 'es', `?campana=${ID_UNIDA}`);

    await expect(page.locator('[data-detalle-titulo]'), 'el título con la etiqueta entera').toHaveText(
      `Carga ${ID_UNIDA} · ${ETIQUETA_UNIDA} · campaña 12`,
    );
    expect(await cabecerasDetalle(page), 'la unida suma Segmento al detalle').toContain('Segmento');
    await expect(aviso(page, SOLO_PRIMERA_ES), 'la unida con supervisión 2 no lleva el aviso').toBeHidden();
  });

  test('el detalle de la carga por segmento sin supervisión lleva el aviso; la carga de antes no', async ({ page }) => {
    await abrirSeguimiento(page, 'es', `?campana=${ID_UNO_A_OCHO}`);
    await expect(aviso(page, SOLO_PRIMERA_ES), 'la de 1 a 8 días, con supervisión 0, lleva el aviso').toBeVisible();
    expect(await cabecerasDetalle(page), 'un solo segmento no suma Segmento').not.toContain('Segmento');

    await abrirSeguimiento(page, 'es', `?campana=${ID_VIEJA}`);
    await expect(aviso(page, SOLO_PRIMERA_ES), 'una carga de antes no lleva el aviso').toBeHidden();
  });

  test('en: el detalle de la unida de la cola va con su etiqueta en inglés', async ({ page }) => {
    await abrirSeguimiento(page, 'en', `?campana=${ID_ULTIMA}`);

    await expect(page.locator('[data-detalle-titulo]'), 'el título en inglés con la etiqueta entera').toContainText(ULTIMA_EN);
  });
});

// --- Criterio 23 y 27: la lista del seguimiento -----------------------------------------------

test.describe('la lista del seguimiento (§15.5)', () => {
  test('la columna lleva la etiqueta entera, y el filtro tiene una opción por segmento', async ({ page }) => {
    await abrirSeguimiento(page, 'es');

    await expect(filasLista(page).filter({ hasText: ETIQUETA_UNIDA }), 'la unida con su etiqueta entera').toHaveCount(UNA);
    await expect(filasLista(page).filter({ hasText: ETIQUETA_ULTIMA }), 'la unida de la cola, entera').toHaveCount(UNA);
    const opciones = await page.locator('#wm-seg-segmento option').allTextContents();
    expect(opciones, 'una opción por segmento de cada carga').toEqual(
      expect.arrayContaining(['Preventiva', '31 a 60 días', '1 a 8 días', '61 a 90 días', '91 a 120 días']),
    );
  });

  test('«91 a 120 días» encuentra la campaña unida de la cola', async ({ page }) => {
    await abrirSeguimiento(page, 'es');

    await page.locator('#wm-seg-segmento').selectOption({ label: '91 a 120 días' });

    await expect(filasLista(page), 'solo la unida que contiene ese rango').toHaveCount(UNA);
    await expect(filasLista(page).first(), 'la unida de la cola').toContainText(ETIQUETA_ULTIMA);
  });

  test('en: la lista muestra la etiqueta en inglés, entera, bajo «Segment»', async ({ page }) => {
    await abrirSeguimiento(page, 'en');

    await expect(page.locator('[data-tabla] th', { hasText: 'Segment' }), 'la cabecera en inglés').toBeVisible();
    await expect(filasLista(page).filter({ hasText: ULTIMA_EN }), 'la unida de la cola en inglés').toHaveCount(UNA);
  });
});

// --- Criterio 24: el prefijo de un problema ---------------------------------------------------

test.describe('los problemas de la previsualización (§15.1)', () => {
  test('el prefijo de un problema de la carga unida lleva su etiqueta entera', async ({ page }) => {
    await montarCampana(page, 'es', 'light', ESCRITORIO, {
      problemas: [{ codigo: 'sin_whatsapp', detalle: PROBLEMA_DETALLE, segmento: 'preventiva', parametros: {} }],
    });

    await expect(page.locator('[data-problemas-lista]'), 'el prefijo con la etiqueta de la unida').toContainText(`${ETIQUETA_UNIDA} · `);
  });
});

// --- Criterio 28: axe ---------------------------------------------------------------------------

test.describe('accesibilidad de la previsualización y la ficha (§15.6)', () => {
  test('axe sin violaciones en claro, con la carga unida elegida', async ({ page }) => {
    await montarCampana(page, 'es', 'light', ESCRITORIO);
    await sinViolaciones(page);
  });

  test('axe sin violaciones en oscuro, con la carga unida elegida', async ({ page }) => {
    await montarCampana(page, 'es', 'dark', ESCRITORIO);
    await sinViolaciones(page);
  });

  test('axe sin violaciones a 360 px, con la carga unida elegida', async ({ page }) => {
    await montarCampana(page, 'es', 'light', MOVIL);
    await sinViolaciones(page);
  });

  test('axe sin violaciones en la ficha del lote', async ({ page }) => {
    await montarCampana(page, 'es', 'light', ESCRITORIO);
    await creado(page);
    await sinViolaciones(page);
  });
});

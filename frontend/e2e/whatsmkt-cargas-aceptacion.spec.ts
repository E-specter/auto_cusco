/**
 * Aceptacion en pantalla de T-WM-F13 r3, «la campaña es el lote y cada archivo es una carga» (docs/whatsmkt-interfaz.md §16.5, RF-WM-55).
 * Se escribio desde la regla, contra la API falsa del lote (`api-falsa-whatsmkt-lote-aceptacion.ts`, con sus campañas de §15.6) y la de la campaña
 * (`api-falsa-whatsmkt-campana.ts`) para una sola carga y el modo global. Cubre la creación (botón, resumen y `.segmented`), la ficha con el número de
 * lote, el seguimiento (panel, columna, filtro, detalle, descartar, restaurar, eliminar, el informe ya importado y el código de descartada) y axe.
 * El barrido de los textos de §16.4 va en Vitest (`frontend/tests/nucleo/whatsmkt-cargas-textos-aceptacion.test.ts`). Telefonos sinteticos (900000xxx).
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiWhatsmkt, errorWhatsmkt, montarApiWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt, texto, type CampanaFalsa } from './api-falsa-whatsmkt-campana';
import { campanaGuardada, informeFalso, montarSeguimientoWhatsmkt, type SeguimientoFalso } from './api-falsa-whatsmkt-seguimiento';
import {
  ETIQUETA_UNIDA,
  ID_UNIDA,
  ID_UNO_A_OCHO,
  ID_VIEJA,
  montarLote,
  seguimientoDelLote,
  type LoteFalso,
} from './api-falsa-whatsmkt-lote-aceptacion';
import { montarSeleccion } from './apoyo-seleccion';

type Idioma = 'es' | 'en';

const RUTA_CAMPANA = '/whatsmkt/campana';
const RUTA_SEGUIMIENTO = '/whatsmkt/seguimiento';
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const LARGO_HTML = 160;
// Uno o mas espacios en blanco: acepta "a  b" y rechaza "ab". Probar: https://regex101.com/?regex=%5Cs%2B&flags=g&testString=a%20%20b%0Aab
const ESPACIOS = /\s+/g;
// Botón de la fila que empieza por "Descartar" (el nombre puede traer más texto). Acepta "Descartar la carga 37" y rechaza "Ver solo la campaña 12".
// Probar: https://regex101.com/?regex=%5EDescartar&flags=g&testString=Descartar%20la%20carga%2037%0AVer%20solo%20la%20campana%2012
const DESCARTAR_FILA = /^Descartar/;
// Botón de la fila que empieza por "Restaurar". Acepta "Restaurar" y rechaza "Descartar".
// Probar: https://regex101.com/?regex=%5ERestaurar&flags=g&testString=Restaurar%0ADescartar
const RESTAURAR_FILA = /^Restaurar/;
// Botón de la fila que empieza por "Eliminar definitivamente". Acepta "Eliminar definitivamente" y rechaza "Eliminar" sola.
// Probar: https://regex101.com/?regex=%5EEliminar%20definitivamente&flags=g&testString=Eliminar%20definitivamente%0AEliminar
const ELIMINAR_FILA = /^Eliminar definitivamente/;

const ESCRITORIO = 1280;
const ALTO = 900;
const DEFINICION_POR_DEFECTO = 11;

// Los textos guardados de la configuracion, como en la aceptacion de §15.
const TEXTO_PREVENTIVO = 101;
const TEXTO_TRAMO_2 = 102;
const TEXTO_OFERTA_OCTUBRE = 103;
const TEXTO_OFERTA_NOVIEMBRE = 104;

// El lote de §15.6 es el 12; la carga global de §16.3 es la 41 del lote 13; la descartada es la 30 del lote 9.
const LOTE = 12;
const ID_GLOBAL = 41;
const LOTE_GLOBAL = 13;
const ID_DESCARTADA = 30;
const LOTE_DESCARTADA = 9;

const TRES = 3;
const CERO = 0;
const CANTIDAD_GLOBAL = 1000;
const CONFLICTO = 409;

// Los textos de §16.4 que estas pruebas leen en la pantalla.
const CREAR_ES = 'Crear campaña';
const CREAR_EN = 'Create campaign';
const RESUMEN_TRES_ES = 'Se creará una campaña con 3 cargas';
const RESUMEN_UNA_ES = 'Se creará una campaña con 1 carga';
const RESUMEN_TRES_EN = 'One campaign with 3 loads will be created';
const CARGAS_ES = 'Cargas de la campaña';
const CARGAS_EN = 'Loads in the campaign';
const CREADAS_TRES_ES = `Se creó la campaña ${LOTE} con ${TRES} cargas.`;
const CREADA_UNA_ES = `Se creó la campaña ${LOTE} con 1 carga. Súbela a WhatsMKT con estos datos.`;
const NOMBRE_CAMPANA_ES = 'Nombre de campaña';
const IR_SEGUIMIENTO_ES = 'Ir al seguimiento de la carga';
const PANEL_CARGAS = 'Cargas';
const COLUMNA_CAMPANA = 'Campaña';
const VER_SOLO_LOTE = `Ver solo la campaña ${LOTE}`;
const ENCABEZADO_CARGA = `Carga ${ID_UNIDA} · ${ETIQUETA_UNIDA} · campaña ${LOTE}`;
const ENCABEZADO_GLOBAL = `Carga ${ID_GLOBAL} · campaña ${LOTE_GLOBAL}`;
const PENDIENTE_ES = 'Cuando la carga se haya enviado';
const TITULO_DESCARTAR = `Descartar la carga ${ID_UNIDA}`;
const AVISO_DESCARTADA = `Se descartó la carga ${ID_UNIDA}.`;
const TITULO_RESTAURAR = `Restaurar la carga ${ID_DESCARTADA}`;
const AVISO_RESTAURADA = `Se restauró la carga ${ID_DESCARTADA}.`;
const TITULO_ELIMINAR = `Eliminar definitivamente la carga ${ID_DESCARTADA}`;
const CUERPO_ELIMINAR = 'Las demás cargas de la campaña, la biblioteca de adjuntos y los mensajes no cambian.';
const AVISO_ELIMINADA = `Se eliminó la carga ${ID_DESCARTADA}.`;
const INFORME_YA_ES = 'Esta carga ya tiene un informe';
const CODIGO_DESCARTADA_ES = 'La carga está descartada. Restáurala primero.';

test.use({ reducedMotion: 'reduce' });

/** La campaña con la seleccion guardada elegida. Con `lote` se monta la API del lote de §15.6; sin él, la de la campaña sola. */
async function montarCampana(page: Page, idioma: Idioma, parcial: Partial<CampanaFalsa> = {}, lote?: LoteFalso): Promise<void> {
  await page.setViewportSize({ width: ESCRITORIO, height: ALTO });
  await page.addInitScript(
    (lengua: string) => localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: lengua })),
    idioma,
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
      ...parcial,
    }),
  );
  await montarSeleccion(page);
  if (lote !== undefined) await montarLote(page, lote);
  await page.goto(RUTA_CAMPANA);
  await page.getByLabel(idioma === 'es' ? 'Selección guardada' : 'Saved selection').selectOption({ label: 'Preventiva top 1000' });
  await expect(page.locator('[data-crear]')).toBeVisible();
}

/** Marca el primer horario y crea: aparece la ficha de las cargas creadas. */
async function creado(page: Page): Promise<void> {
  await page.locator('[data-franja="horario_1"]').check();
  await expect(page.locator('[data-crear]')).toBeEnabled();
  await page.locator('[data-crear]').click();
  await expect(page.locator('#wm-sec-ficha')).toBeVisible();
}

/** El seguimiento del lote, más una carga descartada del lote 9 y la carga global del lote 13 (§16.3). */
function estadoDelSeguimiento(): SeguimientoFalso {
  const estado = seguimientoDelLote();
  estado.campanas.push(
    campanaGuardada(ID_DESCARTADA, {
      nombre: 'CUZCO_Vencida (Preventivo) whatsapp 2026.08.01',
      lote_id: LOTE_DESCARTADA,
      fecha_envio: '2026-09-10',
      descartada_en: '2026-09-12T09:00:00-05:00',
    }),
    campanaGuardada(ID_GLOBAL, {
      nombre: 'CUZCO_Vencida whatsapp global 2026.11.02',
      lote_id: LOTE_GLOBAL,
      fecha_envio: '2026-11-02',
      segmento: null,
      segmento_etiqueta: null,
      segmentos: [],
      cantidad: CANTIDAD_GLOBAL,
    }, { modo: 'global' }),
  );
  return estado;
}

async function abrirSeguimiento(page: Page, estado: SeguimientoFalso, busqueda = ''): Promise<SeguimientoFalso> {
  await page.setViewportSize({ width: ESCRITORIO, height: ALTO });
  await page.addInitScript(
    (lengua: string) => localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: lengua })),
    'es',
  );
  await montarApiWhatsmkt(page, apiWhatsmkt());
  await montarSeguimientoWhatsmkt(page, estado);
  await page.goto(`${RUTA_SEGUIMIENTO}${busqueda}`);
  await expect(page.locator('[data-vista="activas"]')).toContainText('Activas (');
  return estado;
}

const dialogo = (page: Page) => page.locator('[data-dialog="confirmar"]');
const estadoLista = (page: Page) => page.locator('[data-lista-estado]');
const fila = (page: Page, id: number) => page.locator(`tr[data-campana="${id}"]`);
const cabecerasLista = (page: Page) => page.locator('[data-tabla] thead th').allTextContents();

async function elegirInforme(page: Page): Promise<void> {
  await page.locator('#wm-informe').setInputFiles({
    name: 'informe-whatsmkt.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from('contenido sintetico del informe'),
  });
}

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, LARGO_HTML)} → ${(n.failureSummary ?? '').replace(ESPACIOS, ' ')}`).join(' | ')}`,
  );
  expect(resumen, 'violaciones de axe').toEqual([]);
}

// --- §16.1: la creación ---------------------------------------------------------------------------

test.describe('la creación (§16.1)', () => {
  test('es: el botón dice «Crear campaña» también con tres cargas, y el resumen y el selector llevan «cargas»', async ({ page }) => {
    await montarCampana(page, 'es', {}, {});

    await expect(page.locator('[data-crear]'), 'el botón con varias cargas').toHaveText(CREAR_ES);
    await expect(page.getByText(RESUMEN_TRES_ES), 'el resumen cuenta las cargas').toBeVisible();
    await expect(page.getByRole('group', { name: CARGAS_ES, exact: true }), 'el selector se llama «Cargas de la campaña»').toBeVisible();
  });

  test('en: el botón dice «Create campaign» y el resumen «One campaign with 3 loads»', async ({ page }) => {
    await montarCampana(page, 'en', {}, {});

    await expect(page.locator('[data-crear]'), 'el botón en inglés').toHaveText(CREAR_EN);
    await expect(page.getByText(RESUMEN_TRES_EN), 'el resumen en inglés').toBeVisible();
    await expect(page.getByRole('group', { name: CARGAS_EN, exact: true }), 'el selector en inglés').toBeVisible();
  });

  test('es: con un solo segmento, el resumen dice «con 1 carga» y el botón sigue en «Crear campaña»', async ({ page }) => {
    await montarCampana(page, 'es', { conProductos: ['1_a_8'] });

    await expect(page.getByText(RESUMEN_UNA_ES), 'una sola carga, con el mismo vocabulario').toBeVisible();
    await expect(page.locator('[data-crear]')).toHaveText(CREAR_ES);
  });

  test('es: en modo global, el resumen dice «con 1 carga»', async ({ page }) => {
    await montarCampana(page, 'es');

    await page.getByRole('button', { name: 'Global' }).click();
    await page.locator('#wm-mensaje-global').selectOption({ label: 'Oferta de octubre' });

    await expect(page.getByText(RESUMEN_UNA_ES), 'la campaña global es una carga').toBeVisible();
    await expect(page.locator('[data-crear]')).toHaveText(CREAR_ES);
  });
});

// --- §16.2: la ficha ------------------------------------------------------------------------------

test.describe('la ficha «Para subir a WhatsMKT» (§16.2)', () => {
  test('es: con tres cargas, el aviso nombra la campaña por su número de lote', async ({ page }) => {
    await montarCampana(page, 'es', {}, {});
    await creado(page);

    await expect(page.locator('#wm-sec-ficha').getByText(CREADAS_TRES_ES), 'el número de lote, no el de la carga').toBeVisible();
    await expect(page.locator('#wm-sec-ficha').getByText(NOMBRE_CAMPANA_ES, { exact: true }), 'el nombre de campaña sigue igual').toBeVisible();
    await expect(page.locator('#wm-sec-ficha').getByText(IR_SEGUIMIENTO_ES).first(), 'el botón del paso 3 va a la carga').toBeVisible();
  });

  test('es: con una sola carga, el aviso dice «con 1 carga» y «Súbela a WhatsMKT»', async ({ page }) => {
    await montarCampana(page, 'es', {}, { unaCarga: true });
    await creado(page);

    await expect(page.locator('#wm-sec-ficha').getByText(CREADA_UNA_ES), 'el aviso de una sola carga').toBeVisible();
  });
});

// --- §16.3: el seguimiento, las descartadas y el informe ------------------------------------------

test.describe('el seguimiento (§16.3)', () => {
  test('el panel se llama «Cargas», la columna y el filtro «Campaña», y el número de lote lleva a esa campaña', async ({ page }) => {
    await abrirSeguimiento(page, estadoDelSeguimiento());

    await expect(page.getByText(PANEL_CARGAS, { exact: true }).first(), 'el panel «Cargas»').toBeVisible();
    expect(await cabecerasLista(page), 'la columna del lote dice «Campaña»').toContain(COLUMNA_CAMPANA);
    await expect(page.getByLabel(COLUMNA_CAMPANA, { exact: true }), 'el filtro dice «Campaña»').toBeVisible();

    await page.getByRole('button', { name: VER_SOLO_LOTE, exact: true }).first().click();

    await expect(fila(page, ID_UNIDA), 'una carga de la campaña se queda').toBeVisible();
    await expect(fila(page, ID_VIEJA), 'una carga de otra campaña sale de la lista').toHaveCount(CERO);
  });

  test('el detalle de una carga dice «Carga 37 · … · campaña 12»', async ({ page }) => {
    await abrirSeguimiento(page, estadoDelSeguimiento(), `?campana=${ID_UNIDA}`);

    await expect(page.locator('[data-detalle-titulo]'), 'el encabezado del detalle').toHaveText(ENCABEZADO_CARGA);
  });

  test('una carga global dice «Carga 41 · campaña 13», sin segmento', async ({ page }) => {
    await abrirSeguimiento(page, estadoDelSeguimiento(), `?campana=${ID_GLOBAL}`);

    await expect(page.locator('[data-detalle-titulo]'), 'el encabezado de la global').toHaveText(ENCABEZADO_GLOBAL);
  });

  test('el aviso de pendiente habla de «cuando la carga se haya enviado»', async ({ page }) => {
    await abrirSeguimiento(page, estadoDelSeguimiento(), `?campana=${ID_UNIDA}`);

    await expect(page.locator('[data-detalle-pendiente]')).toContainText(PENDIENTE_ES);
  });

  test('descartar pide «Descartar la carga 37», y al aceptar avisa «Se descartó la carga 37.» sin tocar a las demás', async ({ page }) => {
    const estado = await abrirSeguimiento(page, estadoDelSeguimiento());

    await fila(page, ID_UNIDA).getByRole('button', { name: DESCARTAR_FILA }).click();
    await expect(dialogo(page).locator('[data-confirmar-titulo]')).toHaveText(TITULO_DESCARTAR);
    await dialogo(page).getByRole('button', { name: 'Descartar', exact: true }).click();

    await expect(estadoLista(page)).toHaveText(AVISO_DESCARTADA);
    expect(estado.acciones).toEqual([`DESCARTAR ${ID_UNIDA}`]);
    await expect(fila(page, ID_UNO_A_OCHO), 'la otra carga de la campaña sigue activa').toBeVisible();
  });

  test('restaurar pide «Restaurar la carga 30», y al aceptar avisa «Se restauró la carga 30.»', async ({ page }) => {
    await abrirSeguimiento(page, estadoDelSeguimiento(), '?vista=descartadas');

    await fila(page, ID_DESCARTADA).getByRole('button', { name: RESTAURAR_FILA }).click();
    await expect(dialogo(page).locator('[data-confirmar-titulo]')).toHaveText(TITULO_RESTAURAR);
    await dialogo(page).getByRole('button', { name: 'Restaurar', exact: true }).click();

    await expect(estadoLista(page)).toHaveText(AVISO_RESTAURADA);
  });

  test('eliminar pide «Eliminar definitivamente la carga 30», dice que las demás cargas no cambian, y avisa al borrarla', async ({ page }) => {
    const estado = await abrirSeguimiento(page, estadoDelSeguimiento(), '?vista=descartadas');

    await fila(page, ID_DESCARTADA).getByRole('button', { name: ELIMINAR_FILA }).click();
    await expect(dialogo(page).locator('[data-confirmar-titulo]')).toHaveText(TITULO_ELIMINAR);
    await expect(dialogo(page).locator('[data-confirmar-cuerpo]')).toContainText(CUERPO_ELIMINAR);
    await dialogo(page).getByLabel('Entiendo que no se puede deshacer').check();
    await dialogo(page).getByRole('button', { name: 'Eliminar definitivamente' }).click();

    await expect(estadoLista(page)).toHaveText(AVISO_ELIMINADA);
    expect(estado.acciones).toEqual([`ELIMINAR ${ID_DESCARTADA}`]);
  });

  test('importar un informe a una carga que ya lo tiene pide confirmar con «Esta carga ya tiene un informe»', async ({ page }) => {
    const estado = estadoDelSeguimiento();
    const carga = estado.campanas.find((c) => c.resumen.id === ID_UNIDA)!;
    carga.informe = informeFalso(ID_UNIDA);
    carga.resumen.con_informe = true;
    await abrirSeguimiento(page, estado, `?campana=${ID_UNIDA}`);

    await elegirInforme(page);
    await page.getByRole('button', { name: 'Importar informe', exact: true }).click();

    await expect(dialogo(page).locator('[data-confirmar-titulo]'), 'el diálogo del informe, de la carga').toHaveText(INFORME_YA_ES);
  });

  test('si WhatsMKT dice que la carga está descartada, el error sale con su texto de §16.4', async ({ page }) => {
    const estado = estadoDelSeguimiento();
    estado.respuestas.informe = [{ estado: CONFLICTO, cuerpo: errorWhatsmkt('campana_descartada') }];
    await abrirSeguimiento(page, estado, `?campana=${ID_UNIDA}`);

    await elegirInforme(page);
    await page.getByRole('button', { name: 'Importar informe', exact: true }).click();

    await expect(page.locator('[data-informe-error]'), 'el código de carga descartada').toHaveText(CODIGO_DESCARTADA_ES);
  });
});

// --- §16.5: accesibilidad -------------------------------------------------------------------------

test.describe('accesibilidad (§16.5)', () => {
  test('axe sin violaciones en la lista del seguimiento, en claro', async ({ page }) => {
    await abrirSeguimiento(page, estadoDelSeguimiento());
    await sinViolaciones(page);
  });

  test('axe sin violaciones en la ficha de tres cargas, en claro', async ({ page }) => {
    await montarCampana(page, 'es', {}, {});
    await creado(page);
    await sinViolaciones(page);
  });
});

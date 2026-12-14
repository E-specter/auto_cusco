/**
 * The six ranges of the Financial Segment in WhatsMKT (T-WM-F11), end to end, in es and en, in the light and dark themes
 * and at 360 px: the configuration with its six ranges and its hint, `?ir=segmento:` for a range and for an old key, the
 * campaign by segment with six rows, the preview of six campaigns and of the products out of the ranges, the tracking with
 * campaigns from before and after the change, no range key on any screen, no overflow at 360 px, and axe.
 *
 * The routes of the six ranges are the ones of this spec (`montarRangos`), registered after the shared fakes and falling
 * back to them for everything else. Every value is invented and every phone is synthetic (900000xxx).
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';

import { json } from './apoyo';
import { apiWhatsmkt, montarApiWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt } from './api-falsa-whatsmkt-campana';
import { mensajeFalso, mensajesFalsos, montarMensajesWhatsmkt, type MensajesFalsos } from './api-falsa-whatsmkt-mensajes';
import { campanaGuardada, montarSeguimientoWhatsmkt, seguimientoFalso } from './api-falsa-whatsmkt-seguimiento';
import { montarSeleccion } from './apoyo-seleccion';

// The numbers of the fixture, named so the specs read as the criteria do.
const CERO = 0;
const UNO = 1;
const DOS = 2;
const OCHO = 8;
const NUEVE = 9;
const TREINTA = 30;
const TREINTA_Y_UNO = 31;
const SESENTA = 60;
const SESENTA_Y_UNO = 61;
const NOVENTA = 90;
const NOVENTA_Y_UNO = 91;
const CIENTO_VEINTE = 120;
const ANCHO_ESCRITORIO = 1280;
const ANCHO_MOVIL = 360;
const ALTO = 900;
const OK = 200;
const CREADO = 201;
const CANTIDAD_CAMPANA = 100;
const PRODUCTOS_CAMPANA = 90;
const SUPERVISORES = 2;
const DISPONIBLES = 1205;
const SOLICITADOS = 1000;
const FILAS_FUERA = 100;
const TAMANO_ARCHIVO = 18_000;
const DEFINICION_DEFECTO = 11;
const TEXTO_PREVENTIVO = 101;
const TEXTO_TRAMO_2 = 102;
// «Oferta de octubre» (103 de la fake de mensajes) es el mensaje de dos rangos en estas pruebas; 105 es de un solo rango.
const TEXTO_COMPARTIDO = 103;
const TEXTO_CON_ETIQUETA = 105;
const LOTE_NUEVO = 12;
const PRIMERA_CAMPANA_NUEVA = 37;
const CAMPANA_PREVENTIVA = 37;
const CAMPANA_31_A_60 = 35;
const CAMPANA_DE_ANTES = 38;
const NUEVA_9_A_30 = 39;
const NUEVA_31_A_60 = 40;
const LOTE_SEGUIMIENTO = 12;

const CLAVES = ['preventiva', '1_a_8', '9_a_30', '31_a_60', '61_a_90', '91_a_120'] as const;
const IDIOMAS = ['es', 'en'] as const;
const TEMAS = ['light', 'dark'] as const;
const ANCHOS = [ANCHO_ESCRITORIO, ANCHO_MOVIL] as const;
const ES = {
  preventiva: 'Preventiva',
  '1_a_8': '1 a 8 días',
  '9_a_30': '9 a 30 días',
  '31_a_60': '31 a 60 días',
  '61_a_90': '61 a 90 días',
  '91_a_120': '91 a 120 días',
} as const;
const EN = {
  preventiva: 'Preventive',
  '1_a_8': '1 to 8 days',
  '9_a_30': '9 to 30 days',
  '31_a_60': '31 to 60 days',
  '61_a_90': '61 to 90 days',
  '91_a_120': '91 to 120 days',
} as const;
// The limits of each range, as Cartera has them. `desde` null is no lower limit.
const LIMITES = {
  preventiva: { desde: null, hasta: CERO },
  '1_a_8': { desde: UNO, hasta: OCHO },
  '9_a_30': { desde: NUEVE, hasta: TREINTA },
  '31_a_60': { desde: TREINTA_Y_UNO, hasta: SESENTA },
  '61_a_90': { desde: SESENTA_Y_UNO, hasta: NOVENTA },
  '91_a_120': { desde: NOVENTA_Y_UNO, hasta: CIENTO_VEINTE },
} as const;
// Accepts "ver 31_a_60 aquí" (matches) and rejects "31 a 60 días" (the label, no key). Tester with both inputs:
// https://regex101.com/?regex=%5Cb%5Cd%2B_a_%5Cd%2B%5Cb&flags=g&flavor=javascript&testString=ver%2031_a_60%20aqu%C3%AD%0A31%20a%2060%20d%C3%ADas
const CLAVE_DE_RANGO = /\b\d+_a_\d+\b/;
// Accepts "31 a 60 días no tiene un mensaje elegido." (matches) and rejects "Usar este mensaje" (no match). Both languages.
// Tester: https://regex101.com/?regex=no%20tiene%20un%20mensaje%20elegido%7Chas%20no%20message%20chosen&flags=g&flavor=javascript&testString=31%20a%2060%20d%C3%ADas%20no%20tiene%20un%20mensaje%20elegido.%0AUsar%20este%20mensaje
const SIN_MENSAJE = /no tiene un mensaje elegido|has no message chosen/;
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const RUTA_CONFIGURACION = '/whatsmkt/configuracion';
const RUTA_CAMPANA = '/whatsmkt/campana';
const RUTA_SEGUIMIENTO = '/whatsmkt/seguimiento';
const RUTA_PREVIA = '/whatsmkt/campanas/previsualizacion';
const RUTA_CAMPANAS = '/whatsmkt/campanas';
const RUTA_SEGMENTOS = '/whatsmkt/segmentos';
const PREFIJO_API = '/api';

type Idioma = (typeof IDIOMAS)[number];
type Tema = (typeof TEMAS)[number];
type Clave = (typeof CLAVES)[number];

interface Pedido {
  metodo: string;
  ruta: string;
  cuerpo: unknown;
}

export interface RangosFalsos {
  /** The six ranges as `GET /whatsmkt/segmentos` answers them, with the message each one has. */
  segmentos: Array<{ clave: Clave; etiqueta: string; desde: number | null; hasta: number | null; texto_guardado_id: number | null }>;
  /** Ranges without products: they make no campaign. */
  sinProductos: Clave[];
  /** Products out of every campaign, with the code `sin_dias_atraso`. */
  fuera: number;
  /** Problems the preview adds, with the segment they belong to. */
  problemas: Array<{ codigo: string; detalle: string; segmento: string | null; parametros: Record<string, unknown> }>;
  pedidos: Pedido[];
}

export function rangosFalsos(parcial: Partial<RangosFalsos> = {}): RangosFalsos {
  return {
    segmentos: CLAVES.map((clave) => ({
      clave,
      etiqueta: ES[clave],
      desde: LIMITES[clave].desde,
      hasta: LIMITES[clave].hasta,
      texto_guardado_id: null,
    })),
    sinProductos: [],
    fuera: DOS,
    problemas: [],
    pedidos: [],
    ...parcial,
  };
}

function exclusionFuera(fila: number) {
  return {
    codigo: 'sin_dias_atraso',
    fila,
    pagare: `00000000000${String(FILAS_FUERA + fila)}`,
    detalle: 'No cae en ningún rango del Segmento Financiero: no tiene días de atraso, o a la fecha de envío pasa de 120.',
    macro: null,
    etiqueta: null,
  };
}

function previa(entrada: { modo: string }, estado: RangosFalsos) {
  const claves: Array<Clave | null> = entrada.modo === 'global' ? [null] : CLAVES.filter((c) => !estado.sinProductos.includes(c));
  return {
    campanas: claves.map((clave) => ({
      segmento: clave,
      etiqueta_segmento: clave === null ? null : ES[clave],
      segmento_desde: clave === null ? null : LIMITES[clave].desde,
      segmento_hasta: clave === null ? null : LIMITES[clave].hasta,
      segmentos: clave === null ? [] : [{ clave, etiqueta: ES[clave], desde: LIMITES[clave].desde, hasta: LIMITES[clave].hasta }],
      cantidad: CANTIDAD_CAMPANA,
      productos: PRODUCTOS_CAMPANA,
      supervisores: SUPERVISORES,
      cabeceras: [
        { nombre: 'número', etiqueta: 'Número con prefijo' },
        { nombre: '[$MARCRO1$]', etiqueta: 'Nombres del titular' },
      ],
      total_exclusiones: CERO,
      exclusiones: [],
      muestra: [{ supervision: false, celdas: ['900000001', 'Maria'] }],
      mensaje: { texto_guardado_id: TEXTO_PREVENTIVO, nombre: 'Preventivo', version: UNO, deshabilitado: false },
      mensaje_ejemplo: 'Hola Maria',
    })),
    problemas: estado.problemas,
    disponibles: DISPONIBLES,
    solicitados: SOLICITADOS,
    total_exclusiones: CERO,
    total_exclusiones_sin_campana: estado.fuera,
    exclusiones_sin_campana: Array.from({ length: estado.fuera }, (_, i) => exclusionFuera(i + UNO)),
  };
}

function creadas(entrada: { modo: string }, estado: RangosFalsos) {
  return previa(entrada, estado).campanas.map((campana, i) => {
    const nombre = `CUZCO_Vencida (${campana.etiqueta_segmento ?? 'global'}) whatsapp 2026.10.16`;
    return {
      id: PRIMERA_CAMPANA_NUEVA + i,
      lote_id: LOTE_NUEVO,
      nombre,
      segmento: campana.segmento,
      segmento_etiqueta: campana.etiqueta_segmento,
      segmento_desde: campana.segmento_desde,
      segmento_hasta: campana.segmento_hasta,
      segmentos: campana.segmentos,
      archivo: { nombre: `${nombre}.xlsx`, tamano: TAMANO_ARCHIVO, filas: campana.cantidad },
      ficha: {
        nombre,
        fecha_envio: '2026-10-16',
        horarios: [{ nombre: 'horario_1', inicio: '08:00', fin: '14:00' }],
        lo_antes_posible: false,
        pais: 'Perú',
        foto_id: null,
        cantidad: campana.cantidad,
        tipo_envio: 'solo_texto',
        adjunto_id: null,
        etiqueta_vcard: null,
        mensaje: 'Hola Maria, INFO por https://wa.me/+51900000123',
        avisos: [],
      },
    };
  });
}

/**
 * The routes of the six ranges. Registered AFTER the shared fakes (`montarApiWhatsmkt`, `montarCampanaWhatsmkt`, ...), so
 * they answer first and fall back (`route.fallback()`) for everything else.
 */
export async function montarRangos(page: Page, estado: RangosFalsos): Promise<void> {
  await page.route(`**${PREFIJO_API}/**`, async (route: Route) => {
    const pedido = route.request();
    const ruta = new URL(pedido.url()).pathname.slice(PREFIJO_API.length);
    const metodo = pedido.method();
    const texto = pedido.postData();
    const cuerpo: unknown = texto ? JSON.parse(texto) : null;

    if (ruta === RUTA_SEGMENTOS && metodo === 'GET') return json(route, OK, estado.segmentos);
    if (ruta === RUTA_SEGMENTOS && metodo === 'PUT') {
      estado.pedidos.push({ metodo, ruta, cuerpo });
      (cuerpo as Array<{ clave: Clave; texto_guardado_id: number | null }>).forEach((entrada) => {
        const segmento = estado.segmentos.find((s) => s.clave === entrada.clave);
        if (segmento) segmento.texto_guardado_id = entrada.texto_guardado_id;
      });
      return json(route, OK, estado.segmentos);
    }
    if (ruta === RUTA_PREVIA && metodo === 'POST') {
      estado.pedidos.push({ metodo, ruta, cuerpo });
      return json(route, OK, previa(cuerpo as { modo: string }, estado));
    }
    if (ruta === RUTA_CAMPANAS && metodo === 'POST') {
      estado.pedidos.push({ metodo, ruta, cuerpo });
      return json(route, CREADO, creadas(cuerpo as { modo: string }, estado));
    }
    return route.fallback();
  });
}

/** The configured screens: a default definition, the saved texts and the six ranges from `montarRangos`. */
// The width is a parameter: a viewport set by the test before this call would be overwritten by the desktop one.
async function montarConfigurado(
  page: Page,
  idioma: Idioma,
  tema: Tema | null,
  rangos = rangosFalsos(),
  ancho: number = ANCHO_ESCRITORIO,
  mensajes: MensajesFalsos = mensajesFalsos(),
): Promise<RangosFalsos> {
  await page.setViewportSize({ width: ancho, height: ALTO });
  await page.addInitScript(
    ([elegido, lengua]) => {
      localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido ?? 'light', language: lengua }));
    },
    [tema, idioma] as const,
  );
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = DEFINICION_DEFECTO;
  await montarApiWhatsmkt(page, api);
  await montarCampanaWhatsmkt(page, campanaFalsa());
  await montarSeleccion(page);
  // Registered after the campaign's fake, which answers `/textos-guardados` its own way (`deshabilitados=true` gives it no
  // texts): the messages' list is the one the configuration and the campaign's message select read.
  await montarMensajesWhatsmkt(page, mensajes, api);
  await montarRangos(page, rangos);
  return rangos;
}

/**
 * The six ranges with the saved texts the given ranges take. The ranges come from the shared fake (`apiWhatsmkt`), so their names
 * and limits are the ones the other specs read; only the message of each range is set here.
 */
function rangosConTexto(textos: Partial<Record<Clave, number>>): RangosFalsos {
  const segmentos = apiWhatsmkt().segmentos.map((s) => ({ ...s, texto_guardado_id: textos[s.clave as Clave] ?? null }));
  return rangosFalsos({ segmentos: segmentos as RangosFalsos['segmentos'] });
}

const etiquetas = (idioma: Idioma) => (idioma === 'es' ? ES : EN);

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => `${n.target.join(' ')} → ${n.failureSummary ?? ''}`).join(' | ')}`,
  );
  expect(resumen).toEqual([]);
}

const desborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/**
 * The labels appear in the container in the order given: each one comes after the one before it. The labels are drawn
 * after the lists arrive, so it waits for all of them before it reads the text.
 */
async function enOrden(contenedor: ReturnType<Page['locator']>, nombres: readonly string[]): Promise<void> {
  await expect
    .poll(async () => {
      const texto = await contenedor.innerText();
      return nombres.every((n) => texto.includes(n));
    }, { message: `faltan etiquetas en el contenedor: ${nombres.join(', ')}` })
    .toBe(true);
  const texto = await contenedor.innerText();
  const posiciones = nombres.map((n) => texto.indexOf(n));
  expect(posiciones).toEqual([...posiciones].sort((a, b) => a - b));
}

/** The chosen element lies whole inside its box, with a pixel of slack for the borders (§13.4). */
async function dentroDeLaCaja(caja: ReturnType<Page['locator']>, elegido: ReturnType<Page['locator']>): Promise<void> {
  const cajaBox = await caja.boundingBox();
  const elegidoBox = await elegido.boundingBox();
  const izquierda = cajaBox?.x ?? Number.NaN;
  const derecha = izquierda + (cajaBox?.width ?? Number.NaN);
  expect(elegidoBox?.x ?? Number.NaN).toBeGreaterThanOrEqual(izquierda - UNO);
  expect((elegidoBox?.x ?? Number.NaN) + (elegidoBox?.width ?? Number.NaN)).toBeLessThanOrEqual(derecha + UNO);
}

/** The labels of a `.segmented` lie in one row: the same top edge for all of them. */
async function enUnaFila(page: Page, segmentado: string, nombres: readonly string[]): Promise<void> {
  // Each label is measured once it is drawn: a box measured too early has no position yet.
  await Promise.all(nombres.map((nombre) => expect(page.locator(segmentado).getByText(nombre, { exact: true }).first()).toBeVisible()));
  const cajas = await Promise.all(
    nombres.map((nombre) => page.locator(segmentado).getByText(nombre, { exact: true }).first().boundingBox()),
  );
  const tops = cajas.map((caja) => Math.round(caja?.y ?? Number.NaN));
  expect(new Set(tops).size, `${segmentado} en dos filas: ${tops.join(', ')}`).toBe(UNO);
}

const seleccionar = (page: Page, idioma: Idioma) =>
  page.getByLabel(idioma === 'es' ? 'Selección guardada' : 'Saved selection').selectOption({ label: 'Preventiva top 1000' });

/** The campaign screen with the saved selection chosen: the preview of the six ranges is asked for. */
async function preparadaLaCampana(page: Page, idioma: Idioma): Promise<void> {
  await page.goto(RUTA_CAMPANA);
  await seleccionar(page, idioma);
  await expect(page.locator('tr[data-segmento]')).toHaveCount(CLAVES.length);
}

/** Puts a range on a campaign of the fake, with its label and its limits, as the tracking shows them after the change. */
function ponerRango(resumen: Record<string, unknown>, clave: Clave) {
  Object.assign(resumen, {
    segmento: clave,
    segmento_etiqueta: ES[clave],
    segmento_desde: LIMITES[clave].desde,
    segmento_hasta: LIMITES[clave].hasta,
    segmentos: [{ clave, etiqueta: ES[clave], desde: LIMITES[clave].desde, hasta: LIMITES[clave].hasta }],
  });
}

/**
 * The tracking list of the shared fake. Campaign 38 is from before the change (`tramo_2`, no limits). Campaign 37 is
 * Preventiva and 35 is 31 a 60 días, from after it. Two campaigns of this spec are added: 39 (9 a 30 días) and 40
 * (31 a 60 días). With `todosRangos` every campaign with a segment is a range, so there is one kind only.
 */
function seguimientoCon(opciones: { todosRangos?: boolean } = {}) {
  const estado = seguimientoFalso();
  const porId = (id: number) => estado.campanas.find((c) => c.resumen.id === id);
  if (opciones.todosRangos) {
    estado.campanas.forEach((c) => {
      if (c.resumen.segmento !== null) ponerRango(c.resumen, '9_a_30');
    });
    return estado;
  }
  const antes = porId(CAMPANA_DE_ANTES);
  if (antes) {
    Object.assign(antes.resumen, {
      segmento: 'tramo_2',
      segmento_etiqueta: 'Tramo 2',
      segmento_desde: null,
      segmento_hasta: null,
      segmentos: [{ clave: 'tramo_2', etiqueta: 'Tramo 2', desde: null, hasta: null }],
    });
  }
  const preventiva = porId(CAMPANA_PREVENTIVA);
  if (preventiva) ponerRango(preventiva.resumen, 'preventiva');
  const treinta = porId(CAMPANA_31_A_60);
  if (treinta) ponerRango(treinta.resumen, '31_a_60');
  const nueva9 = campanaGuardada(NUEVA_9_A_30, { lote_id: LOTE_SEGUIMIENTO, nombre: 'CUZCO_Vencida (9 a 30 días) whatsapp 2026.10.16' });
  ponerRango(nueva9.resumen, '9_a_30');
  const nueva31 = campanaGuardada(NUEVA_31_A_60, { lote_id: LOTE_SEGUIMIENTO, nombre: 'CUZCO_Vencida (31 a 60 días) whatsapp 2026.10.16' });
  ponerRango(nueva31.resumen, '31_a_60');
  estado.campanas.push(nueva9, nueva31);
  return estado;
}

IDIOMAS.forEach((idioma) => {
  const t = etiquetas(idioma);
  const nombresDeRango = CLAVES.map((c) => t[c]);
  const sinMensaje = (rango: Clave) =>
    idioma === 'es' ? `${t[rango]} no tiene un mensaje elegido.` : `${t[rango]} has no message chosen.`;

  test.describe(`WhatsMKT, rangos, ${idioma}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((lengua) => {
        localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: lengua }));
      }, idioma);
    });

    // Criterio 15: la configuracion muestra los seis rangos, sin tabla, con el hint nuevo.
    test('configuración: seis rangos en orden con las etiquetas de Cartera, sin tabla ni «Guardar segmentos»', async ({ page }) => {
      const rangos = await montarConfigurado(page, idioma, null);
      await page.goto(RUTA_CONFIGURACION);

      await expect(page.locator('[data-segmentos-mensaje]')).toBeVisible();
      await enOrden(page.locator('[data-segmentos-mensaje]'), nombresDeRango);
      expect(rangos.segmentos.map((s) => s.clave)).toEqual([...CLAVES]);
      await expect(page.locator('[data-segmentos-tabla]')).toHaveCount(CERO);
      await expect(page.getByRole('button', { name: idioma === 'es' ? 'Guardar segmentos' : 'Save segments' })).toHaveCount(CERO);
      await expect(
        page.locator('.field__hint').filter({
          hasText: idioma === 'es' ? 'Son los rangos del Segmento Financiero' : 'These are the Financial Segment ranges',
        }),
      ).toBeVisible();
    });

    test('configuración: «Usar como mensaje de {segmento}» guarda el mensaje de ese rango', async ({ page }) => {
      const rangos = await montarConfigurado(page, idioma, null);
      await page.goto(RUTA_CONFIGURACION);
      // The panel is ready when its component says so (`data-montado`) and its list has the text to choose.
      await expect(page.locator('#wm-mensajes-segmento[data-montado]')).toBeAttached();
      const textos = page.locator('#wm-mensajes-segmento-texto');
      await expect(textos.locator(`option[value="${TEXTO_TRAMO_2}"]`)).toHaveCount(UNO);
      // The segment is chosen first: the button links the text chosen in the component to the segment that is open.
      await page.locator('[data-segmentos-mensaje]').getByText(t['31_a_60'], { exact: true }).click();
      await textos.selectOption(String(TEXTO_TRAMO_2));
      await page
        .getByRole('button', { name: idioma === 'es' ? `Usar como mensaje de ${t['31_a_60']}` : `Use as the message for ${t['31_a_60']}` })
        .click();

      await expect
        .poll(() =>
          rangos.pedidos.some(
            (p) =>
              p.metodo === 'PUT' &&
              JSON.stringify(p.cuerpo).includes('"clave":"31_a_60"') &&
              JSON.stringify(p.cuerpo).includes(`"texto_guardado_id":${TEXTO_TRAMO_2}`),
          ),
        )
        .toBe(true);
    });

    // Diseño r1: la opción de un texto de varios rangos los nombra todos, en el orden de los rangos, separados por coma.
    test('configuración: la opción de un texto de dos rangos los nombra a los dos, en orden', async ({ page }) => {
      await montarConfigurado(page, idioma, null, rangosConTexto({ '9_a_30': TEXTO_COMPARTIDO, '91_a_120': TEXTO_COMPARTIDO }));
      await page.goto(RUTA_CONFIGURACION);
      await expect(page.locator('#wm-mensajes-segmento[data-montado]')).toBeAttached();
      const opcion = page.locator(`#wm-mensajes-segmento [data-textos-select] option[value="${TEXTO_COMPARTIDO}"]`);
      await expect(opcion).toHaveCount(UNO);

      await page.locator('[data-segmentos-mensaje]').getByRole('button', { name: t['9_a_30'], exact: true }).click();
      await expect(page.locator('#wm-mensajes-segmento [data-textos-select]')).toHaveValue(String(TEXTO_COMPARTIDO));
      await expect(opcion).toHaveText(
        idioma === 'es' ? 'Oferta de octubre · 9 a 30 días, 91 a 120 días' : 'Oferta de octubre · 9 to 30 days, 91 to 120 days',
      );
    });

    // Diseño r1: el nombre de un texto de un solo rango lleva la etiqueta de ese rango tras «·», salvo que el nombre ya sea esa etiqueta.
    test('configuración: un texto de un solo rango con otro nombre lleva la etiqueta tras «·»', async ({ page }) => {
      await montarConfigurado(page, idioma, null, rangosConTexto({ '9_a_30': TEXTO_COMPARTIDO }));
      await page.goto(RUTA_CONFIGURACION);
      await expect(page.locator('#wm-mensajes-segmento[data-montado]')).toBeAttached();
      const opcion = page.locator(`#wm-mensajes-segmento [data-textos-select] option[value="${TEXTO_COMPARTIDO}"]`);
      await expect(opcion).toHaveCount(UNO);

      await expect(opcion).toHaveText(idioma === 'es' ? 'Oferta de octubre · 9 a 30 días' : 'Oferta de octubre · 9 to 30 days');
    });

    test('configuración: un texto de un solo rango cuyo nombre es su etiqueta va sin sufijo', async ({ page }) => {
      // The name is the label of the range in the language of the screen: the option repeats nothing.
      const mensajes = mensajesFalsos();
      mensajes.textos.textos.push(mensajeFalso(TEXTO_CON_ETIQUETA, t['9_a_30'], ['Hola [$MACRO1$], ponte al día.']));
      await montarConfigurado(page, idioma, null, rangosConTexto({ '9_a_30': TEXTO_CON_ETIQUETA }), ANCHO_ESCRITORIO, mensajes);
      await page.goto(RUTA_CONFIGURACION);
      await expect(page.locator('#wm-mensajes-segmento[data-montado]')).toBeAttached();
      const opcion = page.locator(`#wm-mensajes-segmento [data-textos-select] option[value="${TEXTO_CON_ETIQUETA}"]`);
      await expect(opcion).toHaveCount(UNO);

      await expect(opcion).toHaveText(t['9_a_30']);
    });

    // Diseño r1: tras elegir un rango, el foco queda en su botón del .segmented (el que tiene aria-pressed="true").
    test('configuración: al elegir un rango con el ratón, el foco queda en su botón', async ({ page }) => {
      await montarConfigurado(page, idioma, null);
      await page.goto(RUTA_CONFIGURACION);
      await expect(page.locator('#wm-mensajes-segmento[data-montado]')).toBeAttached();

      await page.locator('[data-segmentos-mensaje]').getByRole('button', { name: t['31_a_60'], exact: true }).click();

      const elegido = page.locator('[data-segmentos-mensaje] [aria-pressed="true"]');
      await expect(elegido).toHaveText(t['31_a_60']);
      await expect(elegido).toBeFocused();
    });

    test('configuración: al elegir un rango con el teclado, el foco queda en su botón', async ({ page }) => {
      await montarConfigurado(page, idioma, null);
      await page.goto(RUTA_CONFIGURACION);
      await expect(page.locator('#wm-mensajes-segmento[data-montado]')).toBeAttached();

      const boton = page.locator('[data-segmentos-mensaje]').getByRole('button', { name: t['31_a_60'], exact: true });
      await boton.focus();
      await page.keyboard.press('Enter');

      const elegido = page.locator('[data-segmentos-mensaje] [aria-pressed="true"]');
      await expect(elegido).toHaveText(t['31_a_60']);
      await expect(elegido).toBeFocused();
    });

    // Criterio 16: ?ir=segmento: llega a un rango de seis; una clave vieja se ignora.
    test('configuración: ?ir=segmento:31_a_60 llega a ese rango, y ?ir=segmento:tramo_2 se ignora', async ({ page }) => {
      await montarConfigurado(page, idioma, null);

      await page.goto(`${RUTA_CONFIGURACION}?ir=segmento:31_a_60`);
      await expect(page.getByText(sinMensaje('31_a_60'))).toBeVisible();

      // The jump runs once the panels are up: the focus is the tell of a jump that was not ignored.
      // Ignored: the page stays on its first range (Preventiva, with no message), and the focus does not go to the segments.
      await page.goto(`${RUTA_CONFIGURACION}?ir=segmento:tramo_2`);
      await expect(page.locator('#wm-mensajes-segmento[data-montado]')).toBeAttached();
      await expect(page.getByText(sinMensaje('preventiva'))).toBeVisible();
      await expect(page.getByText(sinMensaje('31_a_60'))).toHaveCount(CERO);
      await expect(page.locator('#wm-segmentos-title')).not.toBeFocused();
    });

    // Criterio 17: la campana por segmento, con seis filas y sin «Días de atraso».
    test('campaña: «Por segmento» tiene seis filas en orden, sin la columna de días, y el lote en un .segmented', async ({ page }) => {
      await montarConfigurado(page, idioma, null);
      await preparadaLaCampana(page, idioma);

      await expect(page.getByText(idioma === 'es' ? 'Días de atraso' : 'Days overdue', { exact: true })).toHaveCount(CERO);
      // The table «Por segmento»: one row per range, its label in the row header.
      const filas = page.locator('tr[data-segmento]');
      await expect(filas).toHaveCount(CLAVES.length);
      expect(await filas.evaluateAll((trs) => trs.map((tr) => tr.getAttribute('data-segmento')))).toEqual([...CLAVES]);
      expect(await filas.locator('th').evaluateAll((ths) => ths.map((th) => th.textContent?.trim()))).toEqual(nombresDeRango);
      // The batch: a `.segmented` of six campaigns, one per range, in the order of the ranges.
      const lote = page.locator('[data-campanas]');
      await expect.poll(() => lote.getAttribute('class')).toContain('segmented');
      await expect(lote.locator('button')).toHaveCount(CLAVES.length);
      await enOrden(lote, nombresDeRango);
    });

    test('campaña: el prefijo de un problema lleva la etiqueta del rango', async ({ page }) => {
      await montarConfigurado(
        page,
        idioma,
        null,
        rangosFalsos({ problemas: [{ codigo: 'sin_whatsapp', detalle: 'Sin WhatsApp', segmento: '1_a_8', parametros: {} }] }),
      );
      await preparadaLaCampana(page, idioma);

      await expect(page.locator('[data-problemas-lista]')).toContainText(`${t['1_a_8']} · `);
    });

    test('campaña: el nombre por segmento lleva la etiqueta en su idioma, y el nombre que se crea lleva la de español', async ({
      page,
    }) => {
      const rangos = await montarConfigurado(page, idioma, null);
      await preparadaLaCampana(page, idioma);

      // The name's label is the one of the campaign open in the batch: the one of 31 a 60 días.
      await page.locator('[data-campanas] button', { hasText: t['31_a_60'] }).click();
      await expect(page.locator('[data-nombre-rotulo]')).toHaveText(
        idioma === 'es' ? `Nombre de la carga ${t['31_a_60']}:` : `Load name ${t['31_a_60']}:`,
      );
      await expect(page.locator('[data-nombre-resultante]')).toContainText(ES['31_a_60']);
      await page.locator('[data-franja="horario_1"]').check();
      await page.locator('[data-crear]').click();

      await expect
        .poll(() =>
          rangos.pedidos.some(
            (p) => p.ruta === RUTA_CAMPANAS && p.metodo === 'POST' && JSON.stringify(p.cuerpo).includes(ES['31_a_60']),
          ),
        )
        .toBe(true);
      expect(JSON.stringify(rangos.pedidos.at(-UNO)?.cuerpo)).not.toContain(EN['31_a_60']);
    });

    // Criterio 18: sin_dias_atraso como «Fuera de los rangos», con su detalle y el hint nuevo.
    test('previsualización: los productos fuera de los rangos, con su motivo y su hint', async ({ page }) => {
      await montarConfigurado(page, idioma, null);
      await preparadaLaCampana(page, idioma);

      const fuera = page.locator('[data-fuera]');
      await expect(fuera).toBeVisible();
      await expect(page.locator('[data-fuera-titulo]')).toContainText(idioma === 'es' ? 'Productos fuera de la campaña' : 'Products outside the campaign');
      // Each product of the section: its motive is «Fuera de los rangos» and its detail the new one.
      await expect(fuera.locator('tbody tr')).toHaveCount(DOS);
      await expect(fuera.locator('tbody tr').first()).toContainText(idioma === 'es' ? 'Fuera de los rangos' : 'Outside the ranges');
      await expect(fuera).toContainText(idioma === 'es' ? 'No cae en ningún rango del Segmento Financiero' : 'It falls in no Financial Segment range');
      await expect(fuera).toContainText(idioma === 'es' ? 'no caen en ningún rango del Segmento Financiero' : 'fall in no Financial Segment range');
    });

    // Criterio 19: el seguimiento con campanas de antes y de ahora.
    test('seguimiento: «Tramo 2» igual en los dos idiomas, y los rangos con sus etiquetas de Cartera', async ({ page }) => {
      await montarApiWhatsmkt(page, apiWhatsmkt());
      await montarSeguimientoWhatsmkt(page, seguimientoCon());
      await page.goto(RUTA_SEGUIMIENTO);

      await expect(page.locator(`tr[data-campana="${CAMPANA_DE_ANTES}"]`)).toContainText('Tramo 2');
      await expect(page.locator(`tr[data-campana="${NUEVA_9_A_30}"]`)).toContainText(t['9_a_30']);
    });

    test('seguimiento: el filtro va con dos optgroup si hay campañas de los dos tipos', async ({ page }) => {
      await montarApiWhatsmkt(page, apiWhatsmkt());
      await montarSeguimientoWhatsmkt(page, seguimientoCon());
      await page.goto(RUTA_SEGUIMIENTO);

      const grupos = page.locator('#wm-seg-segmento optgroup');
      await expect(grupos).toHaveCount(DOS);
      await expect(grupos.nth(CERO)).toHaveAttribute('label', idioma === 'es' ? 'Segmento Financiero' : 'Financial Segment');
      await expect(grupos.nth(UNO)).toHaveAttribute('label', idioma === 'es' ? 'Segmentos anteriores' : 'Earlier segments');
    });

    test('seguimiento: el filtro no tiene grupos si las campañas son de un solo tipo', async ({ page }) => {
      await montarApiWhatsmkt(page, apiWhatsmkt());
      await montarSeguimientoWhatsmkt(page, seguimientoCon({ todosRangos: true }));
      await page.goto(RUTA_SEGUIMIENTO);

      await expect(page.locator('#wm-seg-segmento optgroup')).toHaveCount(CERO);
    });

    test('seguimiento: filtrar por una etiqueta de antes muestra solo esas campañas', async ({ page }) => {
      await montarApiWhatsmkt(page, apiWhatsmkt());
      await montarSeguimientoWhatsmkt(page, seguimientoCon());
      await page.goto(RUTA_SEGUIMIENTO);

      await page.locator('#wm-seg-segmento').selectOption('tramo_2');

      await expect(page.locator(`tr[data-campana="${CAMPANA_DE_ANTES}"]`)).toBeVisible();
      await expect(page.locator(`tr[data-campana="${CAMPANA_PREVENTIVA}"]`)).toHaveCount(CERO);
      await expect(page.locator(`tr[data-campana="${NUEVA_9_A_30}"]`)).toHaveCount(CERO);
    });

    test('seguimiento: el encabezado del detalle lleva la etiqueta, en una campaña de antes y en una nueva', async ({ page }) => {
      await montarApiWhatsmkt(page, apiWhatsmkt());
      await montarSeguimientoWhatsmkt(page, seguimientoCon());

      await page.goto(`${RUTA_SEGUIMIENTO}?campana=${CAMPANA_DE_ANTES}`);
      await expect(page.locator('[data-detalle-titulo]')).toContainText('Tramo 2');
      await page.goto(`${RUTA_SEGUIMIENTO}?campana=${NUEVA_9_A_30}`);
      await expect(page.locator('[data-detalle-titulo]')).toContainText(t['9_a_30']);
    });

    // Criterio 20: ninguna clave de rango a la vista.
    test('ninguna clave de rango aparece en configuración, campaña ni seguimiento', async ({ page }) => {
      await montarConfigurado(page, idioma, null);
      await page.goto(RUTA_CONFIGURACION);
      await expect(page.locator('[data-segmentos-mensaje]')).toBeVisible();
      expect(await page.locator('body').innerText()).not.toMatch(CLAVE_DE_RANGO);

      await preparadaLaCampana(page, idioma);
      expect(await page.locator('body').innerText()).not.toMatch(CLAVE_DE_RANGO);

      await montarApiWhatsmkt(page, apiWhatsmkt());
      await montarSeguimientoWhatsmkt(page, seguimientoCon());
      await page.goto(RUTA_SEGUIMIENTO);
      await expect(page.locator(`tr[data-campana="${NUEVA_9_A_30}"]`)).toBeVisible();
      expect(await page.locator('body').innerText()).not.toMatch(CLAVE_DE_RANGO);
    });

    // Criterio 21: a 360 px, sin desbordar, con el .segmented en una fila y la sexta elegida entera dentro.
    test('a 360 px: configuración y campaña no desbordan, el .segmented no se parte, y la sexta queda entera', async ({ page }) => {
      await montarConfigurado(page, idioma, null, rangosFalsos(), ANCHO_MOVIL);

      await page.goto(RUTA_CONFIGURACION);
      await expect(page.locator('[data-segmentos-mensaje]')).toBeVisible();
      expect(await desborde(page)).toBeLessThanOrEqual(CERO);
      await enUnaFila(page, '[data-segmentos-mensaje]', nombresDeRango);
      // The event is dispatched, not clicked: a click makes Playwright scroll the element into view by itself, and that
      // would hide a box that does not bring the chosen range into sight (§13.4).
      const sexta = page.locator('[data-segmentos-mensaje] button', { hasText: t['91_a_120'] });
      await sexta.dispatchEvent('click');
      await expect(sexta).toHaveAttribute('aria-pressed', 'true');
      await dentroDeLaCaja(page.locator('[data-segmentos-mensaje]'), sexta);

      await preparadaLaCampana(page, idioma);
      expect(await desborde(page)).toBeLessThanOrEqual(CERO);
    });

    test('a 360 px: la sexta campaña del lote queda entera dentro de su .segmented', async ({ page }) => {
      await montarConfigurado(page, idioma, null, rangosFalsos(), ANCHO_MOVIL);
      await preparadaLaCampana(page, idioma);

      const lote = page.locator('[data-campanas]');
      await expect(lote.locator('button')).toHaveCount(CLAVES.length);
      // The same as above, for the batch: dispatched, so the box has to scroll on its own.
      const sexta = lote.locator('button', { hasText: t['91_a_120'] });
      await sexta.dispatchEvent('click');
      await expect(sexta).toHaveAttribute('aria-pressed', 'true');
      await dentroDeLaCaja(lote, sexta);
      expect(await desborde(page)).toBeLessThanOrEqual(CERO);
    });

    test('a 360 px: la ficha del lote creado no desborda la página', async ({ page }) => {
      await montarConfigurado(page, idioma, null, rangosFalsos(), ANCHO_MOVIL);
      await preparadaLaCampana(page, idioma);
      await page.locator('[data-franja="horario_1"]').check();
      await expect(page.locator('[data-crear]')).toBeEnabled();

      await page.locator('[data-crear]').click();

      await expect(page.locator('#wm-sec-ficha')).toBeVisible();
      expect(await desborde(page)).toBeLessThanOrEqual(CERO);
    });
  });
});

// Criterio 22: axe en claro, oscuro y 360, en la configuracion y en la previsualizacion de seis campanas.
TEMAS.forEach((tema) => {
  ANCHOS.forEach((ancho) => {
    test.describe(`WhatsMKT rangos, axe, ${tema === 'light' ? 'claro' : 'oscuro'}, ${ancho} px`, () => {
      test.use({ reducedMotion: 'reduce' });

      test('configuración con los seis rangos', async ({ page }) => {
        await montarConfigurado(page, 'es', tema, rangosFalsos(), ancho);
        await page.goto(RUTA_CONFIGURACION);
        await expect(page.locator('[data-segmentos-mensaje]')).toBeVisible();

        await sinViolaciones(page);
      });

      test('previsualización de seis campañas', async ({ page }) => {
        await montarConfigurado(page, 'es', tema, rangosFalsos(), ancho);
        await preparadaLaCampana(page, 'es');

        await sinViolaciones(page);
      });
    });
  });
});

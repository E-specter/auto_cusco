/**
 * T-NUC-F1, pantalla /cartera: el panel «Segmentación» abre por el segmento calculado (RF-26).
 *
 * Criterios 12 a 18 de docs/modulos/herramientas/cortes/T-NUC-F1.md, y las pruebas mínimas de
 * docs/cartera-interfaz.md §1.7. La respuesta falsa de /cartera/resumen y /cartera/segmentacion
 * es de este archivo: no depende de api-falsa.ts, que cambia en el mismo corte. Todo es sintético.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';

// La pantalla no tiene animaciones que el análisis de contraste deba esperar.
test.use({ reducedMotion: 'reduce' });

const FECHA = '2026-09-10';
const CALCULADO = '@segmento_calculado';
const SEGMENTO_FINANCIERO = 'segmento_financiero';
const PREFIJO_API = '/api';
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const OK = 200;
const NO_ENCONTRADO = 404;
const CIEN = 100;
const LIMITE = 50;
const SEIS_RANGOS = 6;
const OCHO_FILAS = 8;
const ANCHO_MOVIL = 360;
const ALTO_MOVIL = 800;
const ANCHO_ESCRITORIO = 1280;
const TOLERANCIA_PX = 1;
const NIVEL_TITULO_PANEL = 2;

const OCHO = 8;
const NUEVE = 9;
const TREINTA = 30;
const TREINTA_Y_UNO = 31;
const SESENTA = 60;
const SESENTA_Y_UNO = 61;
const NOVENTA = 90;
const NOVENTA_Y_UNO = 91;
const CIENTO_VEINTE = 120;

const HINT_ES =
  'Se calcula con los días de atraso de la sábana a la fecha de corte; no es el campo «Segmento financiero de la sábana». Las cargas usan los mismos rangos, con los días ajustados a su fecha de envío.';
const HINT_EN =
  'Calculated from the days overdue in the source file on the cut-off date; it is not the "Financial segment from the source file" field. Loads use the same ranges, with the days adjusted to their send date.';
const VACIO_ES = 'Elige un segmento o un campo para ver cuentas y capital por cada valor.';
const VACIO_EN = 'Choose a segment or a field to see accounts and capital for each value.';

const ETIQUETAS_RANGOS_ES = [
  'Preventiva',
  '1 a 8 días',
  '9 a 30 días',
  '31 a 60 días',
  '61 a 90 días',
  '91 a 120 días',
];
const ETIQUETAS_RANGOS_EN = [
  'Preventive',
  '1 to 8 days',
  '9 to 30 days',
  '31 to 60 days',
  '61 to 90 days',
  '91 to 120 days',
];

interface GrupoFalso {
  valor: string;
  cuentas: number;
  capital: string;
  desde: number | null;
  hasta: number | null;
}

interface Escenario {
  /** Hay productos de más de 120 días y sin dato de días de atraso en el universo. */
  conFuera: boolean;
}

function grupo(valor: string, cuentas: number, desde: number | null, hasta: number | null): GrupoFalso {
  return { valor, cuentas, capital: cuentas === 0 ? '0' : '1500.00', desde, hasta };
}

// Preventiva y 9 a 30 con una cuenta; los demás rangos en cero, para que se vean en la tabla.
const RANGOS_CALCULADO: GrupoFalso[] = [
  grupo('preventiva', 1, null, 0),
  grupo('1_a_8', 0, 1, OCHO),
  grupo('9_a_30', 1, NUEVE, TREINTA),
  grupo('31_a_60', 0, TREINTA_Y_UNO, SESENTA),
  grupo('61_a_90', 0, SESENTA_Y_UNO, NOVENTA),
  grupo('91_a_120', 0, NOVENTA_Y_UNO, CIENTO_VEINTE),
];

const FUERA_DE_RANGO: GrupoFalso[] = [
  grupo('mas_de_120', 1, null, null),
  grupo('sin_dato', 1, null, null),
];

const GRUPOS_CAMPO: GrupoFalso[] = [
  { valor: '1. Preventiva', cuentas: 1, capital: '1500.00', desde: null, hasta: null },
  { valor: '7. Mas de 120', cuentas: 1, capital: '300.00', desde: null, hasta: null },
];

const VERSION = {
  id: 1,
  fecha_corte: FECHA,
  version: 1,
  estado: 'terminada',
  vigente: true,
  nombre_archivo: 'SABANA_SINTETICA.xlsx',
  tamano_bytes: 1,
  hoja: 'VENCIDA',
  creado_en: '2026-09-10T08:15:00-05:00',
  procesado_en: '2026-09-10T08:15:04-05:00',
  huella_formato: 'aaaa1111',
  filas_total: 1,
  filas_ingestadas: 1,
  incidencias_error: 0,
  incidencias_advertencia: 0,
  incidencias_info: 0,
  motivo_fallo: null,
};

const CAMPO_BASE = { adicional: false, etiqueta: null, archivado: false };
const CAMPOS = {
  pagare: { ...CAMPO_BASE, tipo: 'texto', operadores: ['igual', 'contiene'] },
  segmento_financiero: { ...CAMPO_BASE, tipo: 'texto', operadores: ['igual', 'contiene'] },
  region: { ...CAMPO_BASE, tipo: 'texto', operadores: ['igual', 'contiene'] },
  dias_atraso: { ...CAMPO_BASE, tipo: 'numero', operadores: ['igual', 'mayor', 'menor', 'entre'] },
  saldo_capital_pendiente: { ...CAMPO_BASE, tipo: 'numero', operadores: ['mayor', 'menor'] },
  monto_cuota: { ...CAMPO_BASE, tipo: 'numero', operadores: ['mayor', 'menor'] },
};

function gruposPara(segmento: string, escenario: Escenario): GrupoFalso[] {
  if (segmento === CALCULADO) {
    return escenario.conFuera ? [...RANGOS_CALCULADO, ...FUERA_DE_RANGO] : RANGOS_CALCULADO;
  }
  if (segmento === SEGMENTO_FINANCIERO) return GRUPOS_CAMPO;
  return [];
}

function resumen(url: URL, escenario: Escenario) {
  const segmento = url.searchParams.get('segmento');
  const grupos = segmento ? gruposPara(segmento, escenario) : null;
  const cuentas = (grupos ?? []).reduce((suma, g) => suma + g.cuentas, 0);
  return {
    disponibles: cuentas,
    solicitados: null,
    suficiente: true,
    universo: {
      metricas: {
        cuentas,
        capital_total: '1500.00',
        cuota_minima: '100.00',
        cuota_maxima: '100.00',
        cuentas_por_segmento: {},
        adicionales: {},
      },
      segmentacion: segmento ? { campo: segmento, grupos: gruposPara(segmento, escenario) } : null,
    },
    seleccion: null,
  };
}

function respuestaFalsa(ruta: string, url: URL, escenario: Escenario): { estado: number; cuerpo: unknown } {
  if (ruta === '/health') return { estado: OK, cuerpo: { api: true, database: true, ok: true } };
  if (ruta === '/cargas') return { estado: OK, cuerpo: [VERSION] };
  if (ruta === '/cartera/campos') return { estado: OK, cuerpo: CAMPOS };
  if (ruta === '/cartera/valores') {
    const campo = url.searchParams.get('campo') ?? '';
    return { estado: OK, cuerpo: { campo, umbral: CIEN, ofrece_lista: false, valores: [] } };
  }
  if (ruta === '/cartera/resumen') return { estado: OK, cuerpo: resumen(url, escenario) };
  if (ruta === '/cartera/segmentacion') {
    const campo = url.searchParams.get('campo') ?? '';
    return { estado: OK, cuerpo: { campo, grupos: gruposPara(campo, escenario) } };
  }
  if (ruta === '/cartera') {
    return { estado: OK, cuerpo: { total: 0, limite: LIMITE, desplazamiento: 0, suficiente: false, productos: [] } };
  }
  if (ruta === '/selecciones') return { estado: OK, cuerpo: [] };
  if (ruta === '/selecciones/revision') return { estado: OK, cuerpo: { aplicable: true, problemas: [] } };
  return { estado: NO_ENCONTRADO, cuerpo: { detail: `Sin respuesta falsa para ${ruta}` } };
}

/** Responde la API de /cartera con este escenario y devuelve las URL que pidió la página. */
async function montarCartera(page: Page, escenario: Escenario = { conFuera: false }): Promise<URL[]> {
  const pedidos: URL[] = [];
  await page.route('**/api/**', (route: Route) => {
    const url = new URL(route.request().url());
    pedidos.push(url);
    const ruta = url.pathname.slice(PREFIJO_API.length);
    const { estado, cuerpo } = respuestaFalsa(ruta, url, escenario);
    return route.fulfill({ status: estado, contentType: 'application/json', body: JSON.stringify(cuerpo) });
  });
  return pedidos;
}

async function idioma(page: Page, elegido: 'es' | 'en'): Promise<void> {
  await page.addInitScript((lengua) => {
    localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: lengua }));
  }, elegido);
}

async function temaYIdioma(page: Page, tema: 'light' | 'dark'): Promise<void> {
  await page.addInitScript((elegido) => {
    localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
  }, tema);
}

/** La tabla de la segmentación: la que tiene una fila con esa etiqueta de cabecera. */
function tablaCon(page: Page, etiqueta: string) {
  return page.locator('table').filter({ has: page.getByRole('rowheader', { name: etiqueta, exact: true }) });
}

/** La fila de la tabla cuyo nombre accesible contiene la etiqueta de su cabecera. */
function filaDe(tabla: ReturnType<typeof tablaCon>, etiqueta: string) {
  return tabla.getByRole('row', { name: etiqueta });
}

function selectorDeSegmento(page: Page) {
  return page.locator('select[data-segmento]');
}

/** El id del hint y lo que el select declara en aria-describedby, separado por espacios. */
async function descritoPor(selector: ReturnType<typeof selectorDeSegmento>): Promise<string[]> {
  const atributo = (await selector.getAttribute('aria-describedby')) ?? '';
  return atributo.split(' ');
}

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumenViolaciones = resultado.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(resumenViolaciones).toEqual([]);
}

test.describe('segmento calculado en /cartera', () => {
  test('al abrir, «Segmentar por» tiene el segmento calculado y es la segunda opción', async ({ page }) => {
    await montarCartera(page);
    await page.goto('/cartera');

    await expect(page.getByLabel('Segmentar por', { exact: true })).toHaveValue(CALCULADO);
    const opciones = selectorDeSegmento(page).locator('option');
    await expect(opciones.nth(0)).toHaveAttribute('value', '');
    await expect(opciones.nth(1)).toHaveAttribute('value', CALCULADO);
    await expect(opciones.nth(1)).toHaveText('Segmento Financiero');
    await expect(selectorDeSegmento(page).locator(`optgroup option[value="${CALCULADO}"]`)).toHaveCount(0);
  });

  test('la tabla muestra los seis rangos en orden, también los que tienen 0 cuentas', async ({ page }) => {
    await montarCartera(page);
    await page.goto('/cartera');

    const tabla = tablaCon(page, 'Preventiva');
    await expect(tabla.getByRole('rowheader')).toHaveText(ETIQUETAS_RANGOS_ES);
    await expect(tabla.getByRole('rowheader')).toHaveCount(SEIS_RANGOS);
    await expect(filaDe(tabla, '1 a 8 días').getByRole('cell', { name: '0', exact: true }).first()).toBeVisible();
  });

  test('con productos de más de 120 días y sin dato, las dos filas salen al final y en ese orden', async ({ page }) => {
    await montarCartera(page, { conFuera: true });
    await page.goto('/cartera');

    const tabla = tablaCon(page, 'Preventiva');
    await expect(tabla.getByRole('rowheader')).toHaveText([
      ...ETIQUETAS_RANGOS_ES,
      'Más de 120 días',
      'Sin dato de días de atraso',
    ]);
    await expect(tabla.getByRole('rowheader')).toHaveCount(OCHO_FILAS);
  });

  test('sin productos fuera de rango, las dos filas no aparecen', async ({ page }) => {
    await montarCartera(page);
    await page.goto('/cartera');

    const tabla = tablaCon(page, 'Preventiva');
    await expect(tabla.getByRole('rowheader', { name: 'Más de 120 días', exact: true })).toHaveCount(0);
    await expect(tabla.getByRole('rowheader', { name: 'Sin dato de días de atraso', exact: true })).toHaveCount(0);
  });

  test('el hint se ve y está en aria-describedby con el calculado; con otro campo, no', async ({ page }) => {
    await montarCartera(page);
    await page.goto('/cartera');

    const hint = page.locator('.field__hint').filter({ hasText: HINT_ES });
    await expect(hint).toBeVisible();
    const id = await hint.getAttribute('id');
    expect(id).toBeTruthy();
    expect(await descritoPor(selectorDeSegmento(page))).toContain(id);

    await selectorDeSegmento(page).selectOption(SEGMENTO_FINANCIERO);
    await expect(hint).toBeHidden();
    expect(await descritoPor(selectorDeSegmento(page))).not.toContain(id);
  });

  test('elegir segmento_financiero agrupa por ese campo; volver al calculado vuelve a los rangos', async ({ page }) => {
    const pedidos = await montarCartera(page);
    await page.goto('/cartera');

    await selectorDeSegmento(page).selectOption(SEGMENTO_FINANCIERO);
    await expect(tablaCon(page, '1. Preventiva').getByRole('rowheader')).toHaveText([
      '1. Preventiva',
      '7. Mas de 120',
    ]);
    await expect
      .poll(() => pedidos.some((u) => (u.searchParams.get('segmento') ?? u.searchParams.get('campo')) === SEGMENTO_FINANCIERO))
      .toBe(true);

    await selectorDeSegmento(page).selectOption(CALCULADO);
    await expect(tablaCon(page, 'Preventiva').getByRole('rowheader')).toHaveText(ETIQUETAS_RANGOS_ES);
  });

  test('con «Sin segmentar» se muestra el texto de elegir un segmento', async ({ page }) => {
    await montarCartera(page);
    await page.goto('/cartera');

    await selectorDeSegmento(page).selectOption('');
    await expect(page.getByText(VACIO_ES)).toBeVisible();
  });

  test('en inglés, las etiquetas, el hint y la opción salen de las claves', async ({ page }) => {
    await idioma(page, 'en');
    await montarCartera(page, { conFuera: true });
    await page.goto('/cartera');

    await expect(selectorDeSegmento(page).locator('option').nth(1)).toHaveText('Financial Segment');
    await expect(page.locator('.field__hint').filter({ hasText: HINT_EN })).toBeVisible();
    await expect(tablaCon(page, 'Preventive').getByRole('rowheader')).toHaveText([
      ...ETIQUETAS_RANGOS_EN,
      'More than 120 days',
      'Days overdue missing',
    ]);

    await selectorDeSegmento(page).selectOption('');
    await expect(page.getByText(VACIO_EN)).toBeVisible();
  });
});

test.describe('accesibilidad de la segmentación por el calculado', () => {
  (['light', 'dark'] as const).forEach((tema) => {
    test(`axe sin violaciones con las dos filas fuera de rango, tema ${tema}`, async ({ page }) => {
      await temaYIdioma(page, tema);
      await montarCartera(page, { conFuera: true });
      await page.goto('/cartera');
      await expect(tablaCon(page, 'Preventiva')).toBeVisible();
      await expect(page.locator('.field__hint').filter({ hasText: HINT_ES })).toBeVisible();

      await sinViolaciones(page);
    });
  });

  test('a 360 px: sin desbordar la página y sin violaciones', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await montarCartera(page, { conFuera: true });
    await page.goto('/cartera');
    await expect(tablaCon(page, 'Preventiva')).toBeVisible();

    const desborde = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(desborde).toBeLessThanOrEqual(0);
    await sinViolaciones(page);
  });
});

// Criterios 19 y 20 (disposicion del panel). Escritas antes de la entrega del dev: suponen que
// el label «Segmentar por» es un <label> con ese texto, y que el titulo del panel es su h2.
type Caja = { x: number; y: number; width: number; height: number };

async function cajaDe(elemento: Locator): Promise<Caja> {
  await expect(elemento).toBeVisible();
  const medida = await elemento.boundingBox();
  if (!medida) throw new Error('El elemento visible no tiene caja');
  return medida;
}

/** Donde empieza el texto de un elemento, no su caja: el padding del hint y de las celdas cuenta. */
async function inicioDelTexto(elemento: Locator): Promise<number> {
  await expect(elemento).toBeVisible();
  return elemento.evaluate((nodo: Element) => {
    const rango = document.createRange();
    rango.selectNodeContents(nodo);
    return rango.getBoundingClientRect().left;
  });
}

function tituloDelPanel(page: Page) {
  return page.getByRole('heading', { name: 'Segmentación', exact: true, level: NIVEL_TITULO_PANEL });
}

test.describe('disposición del segmento en /cartera (criterios 19 y 20)', () => {
  test('a 360 px, «Segmentar por» queda bajo el título, con el label arriba y el select a todo el ancho', async ({
    page,
  }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await montarCartera(page);
    await page.goto('/cartera');

    const titulo = await cajaDe(tituloDelPanel(page));
    const etiqueta = await cajaDe(page.locator('label', { hasText: 'Segmentar por' }));
    const select = await cajaDe(selectorDeSegmento(page));

    expect(select.y).toBeGreaterThanOrEqual(titulo.y + titulo.height - TOLERANCIA_PX);
    expect(etiqueta.y + etiqueta.height).toBeLessThanOrEqual(select.y + TOLERANCIA_PX);
    // El título es bloque y ocupa el ancho del cuerpo (sin el padding del panel).
    expect(select.width).toBeGreaterThanOrEqual(titulo.width - TOLERANCIA_PX);
  });

  test('a 1280 px, «Segmentar por» queda a la derecha del título, en su misma fila', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_ESCRITORIO, height: ALTO_MOVIL });
    await montarCartera(page);
    await page.goto('/cartera');

    const titulo = await cajaDe(tituloDelPanel(page));
    const select = await cajaDe(selectorDeSegmento(page));

    expect(select.y).toBeLessThan(titulo.y + titulo.height);
    expect(select.x).toBeGreaterThan(titulo.x);
  });

  [ANCHO_ESCRITORIO, ANCHO_MOVIL].forEach((ancho) => {
    test(`a ${ancho} px, el texto del hint empieza donde el del título y el de la primera columna de la tabla`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: ancho, height: ALTO_MOVIL });
      await montarCartera(page);
      await page.goto('/cartera');

      const titulo = await inicioDelTexto(tituloDelPanel(page));
      const hint = await inicioDelTexto(page.locator('#segmento-hint'));
      const tabla = await inicioDelTexto(
        tablaCon(page, 'Preventiva').getByRole('rowheader', { name: 'Preventiva', exact: true }),
      );

      expect(Math.abs(hint - titulo)).toBeLessThanOrEqual(TOLERANCIA_PX);
      expect(Math.abs(hint - tabla)).toBeLessThanOrEqual(TOLERANCIA_PX);
    });
  });
});

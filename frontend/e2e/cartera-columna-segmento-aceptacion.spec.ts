/**
 * T-NUC-F5, pantalla /cartera: la tabla «Productos de la selección» abre con el segmento calculado.
 *
 * Criterios 7 a 15 de docs/modulos/herramientas/cortes/T-NUC-F5.md, y las pruebas mínimas de
 * docs/cartera-interfaz.md §2.6. La respuesta falsa de /cartera es de este archivo: cada fila trae
 * sus días de atraso y la clave `@segmento_calculado` tal como la da el contrato. No depende de
 * api-falsa.ts, que cambia en el mismo corte. Todo es sintético.
 *
 * Supuesto de la elección guardada: `cartera:columnas` es un arreglo JSON con las claves de las
 * columnas en orden. Si la pantalla la guarda de otra forma, fallan los criterios 10 y 12.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page, type Route } from '@playwright/test';

// La pantalla no tiene animaciones que el análisis de contraste deba esperar.
test.use({ reducedMotion: 'reduce' });

const CALCULADO = '@segmento_calculado';
const SEGMENTO_FINANCIERO = 'segmento_financiero';
const DIAS_ATRASO = 'dias_atraso';
const PAGARE = 'pagare';
const CLAVE_COLUMNAS = 'cartera:columnas';
const PREFIJO_API = '/api';
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const OK = 200;
const NO_ENCONTRADO = 404;
const LIMITE = 50;
const CIEN = 100;
const ANCHO_MOVIL = 360;
const ALTO_MOVIL = 800;
const COLUMNA_PAGARE = 0;
const COLUMNA_SEGMENTO = 1;
const DESBORDE_NULO = 0;

const DIAS_NEGATIVO = -1;
const DIAS_OCHO = 8;
const DIAS_NUEVE = 9;
const DIAS_CIENTO_VEINTE = 120;
const DIAS_CIENTO_VEINTIUNO = 121;

const SALDO = '1500.00';
const CUOTA = '100.00';
const REGION = 'SINT REGION';
const SEGMENTO_FIN = 'SINT SEGMENTO';
const FECHA = '2026-09-10';

const BOTON_COLUMNAS_ES = 'Columnas';
const CASILLA_PAGARE_ES = 'Pagaré';
const CASILLA_CALCULADO_ES = 'Segmento por días de atraso';
const CASILLA_SEGMENTO_FIN_ES = 'Segmento financiero';

const ALINEACIONES_IZQUIERDA = ['left', 'start'];

// Cabeceras por defecto, en el orden de criterio 7.
const CABECERAS_ES = [
  'Pagaré',
  'Segmento por días de atraso',
  'Días de atraso',
  'Saldo de capital pendiente',
  'Monto de la cuota',
];
const CABECERAS_SIN_CALCULADO_ES = ['Pagaré', 'Días de atraso', 'Saldo de capital pendiente', 'Monto de la cuota'];
const CABECERAS_EN = [
  'Promissory note',
  'Segment by days overdue',
  'Days overdue',
  'Outstanding principal',
  'Instalment amount',
];

const HINT_ES =
  'Según los días de atraso de la sábana a la fecha de corte. Las cargas usan los mismos rangos, con los días ajustados a su fecha de envío.';

interface FilaFalsa {
  pagare: string;
  dias: number | null;
  /** Clave del rango, como la da el contrato (`@segmento_calculado`). */
  clave: string;
  es: string;
  en: string;
}

// Un producto por cada caso de la prueba mínima: 0, -1, 8, 9, 120, 121 y sin dato.
const FILAS: FilaFalsa[] = [
  { pagare: 'SINT-CERO', dias: 0, clave: 'preventiva', es: 'Preventiva', en: 'Preventive' },
  { pagare: 'SINT-MENOS', dias: DIAS_NEGATIVO, clave: 'preventiva', es: 'Preventiva', en: 'Preventive' },
  { pagare: 'SINT-OCHO', dias: DIAS_OCHO, clave: '1_a_8', es: '1 a 8 días', en: '1 to 8 days' },
  { pagare: 'SINT-NUEVE', dias: DIAS_NUEVE, clave: '9_a_30', es: '9 a 30 días', en: '9 to 30 days' },
  {
    pagare: 'SINT-CIENTO-VEINTE',
    dias: DIAS_CIENTO_VEINTE,
    clave: '91_a_120',
    es: '91 a 120 días',
    en: '91 to 120 days',
  },
  {
    pagare: 'SINT-CIENTO-VEINTIUNO',
    dias: DIAS_CIENTO_VEINTIUNO,
    clave: 'mas_de_120',
    es: 'Más de 120 días',
    en: 'More than 120 days',
  },
  { pagare: 'SINT-SIN-DATO', dias: null, clave: 'sin_dato', es: 'Sin dato de días de atraso', en: 'Days overdue missing' },
];

const PAGARE_PRIMERO = FILAS[0].pagare;

const CAMPO_BASE = { adicional: false, etiqueta: null, archivado: false };
const CAMPOS = {
  pagare: { ...CAMPO_BASE, tipo: 'texto', operadores: ['igual', 'contiene'] },
  segmento_financiero: { ...CAMPO_BASE, tipo: 'texto', operadores: ['igual', 'contiene'] },
  region: { ...CAMPO_BASE, tipo: 'texto', operadores: ['igual', 'contiene'] },
  dias_atraso: { ...CAMPO_BASE, tipo: 'numero', operadores: ['igual', 'mayor', 'menor', 'entre'] },
  saldo_capital_pendiente: { ...CAMPO_BASE, tipo: 'numero', operadores: ['mayor', 'menor'] },
  monto_cuota: { ...CAMPO_BASE, tipo: 'numero', operadores: ['mayor', 'menor'] },
};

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
  filas_total: FILAS.length,
  filas_ingestadas: FILAS.length,
  incidencias_error: 0,
  incidencias_advertencia: 0,
  incidencias_info: 0,
  motivo_fallo: null,
};

const PRODUCTOS = FILAS.map((fila) => ({
  pagare: fila.pagare,
  region: REGION,
  segmento_financiero: SEGMENTO_FIN,
  dias_atraso: fila.dias,
  saldo_capital_pendiente: SALDO,
  monto_cuota: CUOTA,
  [CALCULADO]: fila.clave,
}));

const PAGINA = {
  total: PRODUCTOS.length,
  limite: LIMITE,
  desplazamiento: 0,
  suficiente: true,
  productos: PRODUCTOS,
};

function respuestaFalsa(ruta: string, url: URL): { estado: number; cuerpo: unknown } {
  if (ruta === '/health') return { estado: OK, cuerpo: { api: true, database: true, ok: true } };
  if (ruta === '/cargas') return { estado: OK, cuerpo: [VERSION] };
  if (ruta === '/cartera/campos') return { estado: OK, cuerpo: CAMPOS };
  if (ruta === '/cartera/valores') {
    const campo = url.searchParams.get('campo') ?? '';
    return { estado: OK, cuerpo: { campo, umbral: CIEN, ofrece_lista: false, valores: [] } };
  }
  if (ruta === '/cartera/resumen') {
    const segmento = url.searchParams.get('segmento');
    const cuentas = PRODUCTOS.length;
    return {
      estado: OK,
      cuerpo: {
        disponibles: cuentas,
        solicitados: null,
        suficiente: true,
        universo: {
          metricas: {
            cuentas,
            capital_total: SALDO,
            cuota_minima: CUOTA,
            cuota_maxima: CUOTA,
            cuentas_por_segmento: {},
            adicionales: {},
          },
          segmentacion: segmento ? { campo: segmento, grupos: [] } : null,
        },
        seleccion: null,
      },
    };
  }
  if (ruta === '/cartera/segmentacion') {
    const campo = url.searchParams.get('campo') ?? '';
    return { estado: OK, cuerpo: { campo, grupos: [] } };
  }
  if (ruta === '/cartera') return { estado: OK, cuerpo: PAGINA };
  if (ruta === '/selecciones') return { estado: OK, cuerpo: [] };
  if (ruta === '/selecciones/revision') return { estado: OK, cuerpo: { aplicable: true, problemas: [] } };
  return { estado: NO_ENCONTRADO, cuerpo: { detail: `Sin respuesta falsa para ${ruta}` } };
}

/** Responde la API de /cartera con las filas del escenario. */
async function montarCartera(page: Page): Promise<void> {
  await page.route('**/api/**', (route: Route) => {
    const url = new URL(route.request().url());
    const ruta = url.pathname.slice(PREFIJO_API.length);
    const { estado, cuerpo } = respuestaFalsa(ruta, url);
    return route.fulfill({ status: estado, contentType: 'application/json', body: JSON.stringify(cuerpo) });
  });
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

/** Deja guardada la elección de columnas antes de que cargue la página. */
async function elegirColumnasGuardadas(page: Page, columnas: string[]): Promise<void> {
  await page.addInitScript(
    (guardado: { clave: string; valor: string }) => localStorage.setItem(guardado.clave, guardado.valor),
    { clave: CLAVE_COLUMNAS, valor: JSON.stringify(columnas) },
  );
}

/** La tabla de productos: la que tiene la fila del primer pagaré (no la de la segmentación). */
function tablaDeProductos(page: Page) {
  return page.getByRole('table').filter({ hasText: PAGARE_PRIMERO });
}

function cabeceras(tabla: ReturnType<typeof tablaDeProductos>) {
  return tabla.getByRole('columnheader');
}

/** La fila cuyo nombre accesible contiene el pagaré (substring; los pagarés no se contienen). */
function filaDe(tabla: ReturnType<typeof tablaDeProductos>, pagare: string) {
  return tabla.getByRole('row', { name: pagare });
}

function celdaDe(fila: ReturnType<typeof filaDe>, indice: number) {
  return fila.locator('td, th').nth(indice);
}

/** El control de «Columnas» es el `summary` del `details[data-columnas]` de cartera.astro (no es un role=button). */
async function abrirColumnas(page: Page): Promise<void> {
  await page.locator('[data-columnas] > summary').filter({ hasText: BOTON_COLUMNAS_ES }).click();
}

function casilla(page: Page, nombre: string) {
  return page.getByRole('checkbox', { name: nombre, exact: true });
}

/** Los nombres de todas las casillas de la página, en orden de documento. */
async function nombresDeCasillas(page: Page): Promise<string[]> {
  return page
    .getByRole('checkbox')
    .evaluateAll((casillas) =>
      casillas.map((elemento) => (elemento as HTMLInputElement).labels?.[0]?.textContent?.trim() ?? ''),
    );
}

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumenViolaciones = resultado.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(resumenViolaciones).toEqual([]);
}

test.describe('segmento calculado en la tabla de productos de /cartera', () => {
  test('sin elección guardada, las cabeceras son las de por defecto y no hay segmento financiero', async ({ page }) => {
    await montarCartera(page);
    await page.goto('/cartera');

    const tabla = tablaDeProductos(page);
    await expect(cabeceras(tabla)).toHaveText(CABECERAS_ES);
    await expect(tabla.getByRole('columnheader', { name: CASILLA_SEGMENTO_FIN_ES, exact: true })).toHaveCount(0);
  });

  test('cada celda del segmento corresponde a los días de su fila', async ({ page }) => {
    await montarCartera(page);
    await page.goto('/cartera');

    const tabla = tablaDeProductos(page);
    await Promise.all(
      FILAS.map(async (fila) => {
        await expect(celdaDe(filaDe(tabla, fila.pagare), COLUMNA_SEGMENTO)).toHaveText(fila.es);
      }),
    );
  });

  test('la celda del segmento va alineada a la izquierda', async ({ page }) => {
    await montarCartera(page);
    await page.goto('/cartera');

    const tabla = tablaDeProductos(page);
    await Promise.all(
      FILAS.map(async (fila) => {
        const celda = celdaDe(filaDe(tabla, fila.pagare), COLUMNA_SEGMENTO);
        await expect(celda).toBeVisible();
        // Criterio 9: la celda no lleva la clase numérica, que la alinearía a la derecha.
        const clases = ((await celda.getAttribute('class')) ?? '').split(' ');
        expect(clases).not.toContain('num');
        const alineacion = await celda.evaluate((elemento) => getComputedStyle(elemento).textAlign);
        expect(ALINEACIONES_IZQUIERDA).toContain(alineacion);
      }),
    );
  });

  test('con una elección guardada que incluye segmento_financiero, la tabla muestra esa elección tal cual', async ({
    page,
  }) => {
    await elegirColumnasGuardadas(page, [PAGARE, SEGMENTO_FINANCIERO, DIAS_ATRASO]);
    await montarCartera(page);
    await page.goto('/cartera');

    await expect(cabeceras(tablaDeProductos(page))).toHaveText([
      CASILLA_PAGARE_ES,
      CASILLA_SEGMENTO_FIN_ES,
      'Días de atraso',
    ]);
  });

  test('en «Columnas», la casilla del segmento calculado va tras Pagaré y está marcada', async ({ page }) => {
    await montarCartera(page);
    await page.goto('/cartera');
    await abrirColumnas(page);

    await expect(casilla(page, CASILLA_CALCULADO_ES)).toBeChecked();
    const nombres = await nombresDeCasillas(page);
    expect(nombres).toContain(CASILLA_PAGARE_ES);
    expect(nombres).toContain(CASILLA_CALCULADO_ES);
    expect(nombres.indexOf(CASILLA_CALCULADO_ES)).toBe(nombres.indexOf(CASILLA_PAGARE_ES) + 1);
  });

  test('la casilla de segmento_financiero está desmarcada y se puede marcar', async ({ page }) => {
    await montarCartera(page);
    await page.goto('/cartera');
    await abrirColumnas(page);

    await expect(casilla(page, CASILLA_SEGMENTO_FIN_ES)).not.toBeChecked();
    await casilla(page, CASILLA_SEGMENTO_FIN_ES).check();
    await expect(
      tablaDeProductos(page).getByRole('columnheader', { name: CASILLA_SEGMENTO_FIN_ES, exact: true }),
    ).toHaveCount(1);
  });

  test('desmarcar el segmento calculado lo quita, se recuerda al recargar, y volver a marcarlo lo pone segundo', async ({
    page,
  }) => {
    await montarCartera(page);
    await page.goto('/cartera');
    await abrirColumnas(page);

    await casilla(page, CASILLA_CALCULADO_ES).uncheck();
    await expect(cabeceras(tablaDeProductos(page))).toHaveText(CABECERAS_SIN_CALCULADO_ES);

    await page.reload();
    await expect(cabeceras(tablaDeProductos(page))).toHaveText(CABECERAS_SIN_CALCULADO_ES);

    await abrirColumnas(page);
    await casilla(page, CASILLA_CALCULADO_ES).check();
    // Criterio 12: vuelve segundo. El orden de las demás columnas no se fija aquí (sigue el de «Columnas»).
    const cabs = cabeceras(tablaDeProductos(page));
    await expect(cabs).toHaveCount(CABECERAS_ES.length);
    await expect(cabs.nth(COLUMNA_SEGMENTO)).toHaveText(CASILLA_CALCULADO_ES);
  });

  test('«Ordenar por» no ofrece el segmento calculado', async ({ page }) => {
    await montarCartera(page);
    await page.goto('/cartera');

    const orden = page.getByLabel('Ordenar por', { exact: true });
    await expect(orden).toBeVisible();
    // Control: la misma lista sí ofrece los días de atraso, así que el selector es el correcto.
    await expect(orden.locator(`option[value="${DIAS_ATRASO}"]`)).toHaveCount(1);
    await expect(orden.locator(`option[value="${CALCULADO}"]`)).toHaveCount(0);
  });

  test('en inglés, cabeceras, etiquetas y valores salen de las claves', async ({ page }) => {
    await idioma(page, 'en');
    await montarCartera(page);
    await page.goto('/cartera');

    const tabla = tablaDeProductos(page);
    await expect(cabeceras(tabla)).toHaveText(CABECERAS_EN);
    await Promise.all(
      FILAS.map(async (fila) => {
        await expect(celdaDe(filaDe(tabla, fila.pagare), COLUMNA_SEGMENTO)).toHaveText(fila.en);
      }),
    );
    await expect(tabla.getByText('Preventiva', { exact: true })).toHaveCount(0);
    await expect(tabla.getByText('Más de 120 días', { exact: true })).toHaveCount(0);
  });
});

test.describe('accesibilidad de la tabla de productos de /cartera', () => {
  (['light', 'dark'] as const).forEach((tema) => {
    test(`axe sin violaciones con la tabla por defecto, tema ${tema}`, async ({ page }) => {
      await temaYIdioma(page, tema);
      await montarCartera(page);
      await page.goto('/cartera');
      await expect(cabeceras(tablaDeProductos(page))).toHaveText(CABECERAS_ES);

      await sinViolaciones(page);
    });
  });

  test('a 360 px, la página no se desborda, la tabla se desplaza en su caja y no hay violaciones', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await montarCartera(page);
    await page.goto('/cartera');
    const tabla = tablaDeProductos(page);
    await expect(cabeceras(tabla)).toHaveText(CABECERAS_ES);

    const desborde = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(desborde).toBeLessThanOrEqual(DESBORDE_NULO);

    const desplazaEnSuCaja = await tabla.evaluate((elemento: Element) =>
      Array.from(document.querySelectorAll('*'))
        .filter((nodo) => nodo !== elemento && nodo.contains(elemento))
        .some((nodo) => ['auto', 'scroll'].includes(getComputedStyle(nodo).overflowX)),
    );
    expect(desplazaEnSuCaja).toBe(true);

    await sinViolaciones(page);
  });
});

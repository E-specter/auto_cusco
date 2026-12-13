/**
 * Aceptacion de T-NUC-F6, criterios 11 a 18 (frontend), y las pruebas minimas de
 * docs/cartera-interfaz.md §3.4 y docs/cargas-interfaz.md §4.3 (con su retoque de 360 px).
 *
 * Contra la API falsa de los e2e (api-falsa.ts, api-falsa-mowa-mes.ts, api-falsa-definiciones.ts).
 * Los textos esperados se copian a mano de leader_designer: una prueba que leyera solo los JSON de
 * i18n no vería un texto mal puesto en los dos idiomas a la vez.
 *
 * Solo datos sinteticos: ningun nombre, documento ni telefono real.
 */
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { PeticionCampanaEntrada } from '../src/lib/api-mowa-mes';
import { apiVacia, montarApi, version, type ApiFalsa } from './api-falsa';
import { apiDefiniciones, definicionFalsa, manejadorDefiniciones } from './api-falsa-definiciones';
import { apiMowaMes, montarApiMowaMes, previsualizacionCampanaSintetica, type ApiFalsaMowaMes } from './api-falsa-mowa-mes';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';
import { montarSeleccion, seleccionFalsa } from './apoyo-seleccion';

test.use({ timezoneId: 'America/Lima' });

const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const ANCHO_MOVIL = 360;
const ANCHO_ESCRITORIO = 1280;
const ANCHOS = [ANCHO_ESCRITORIO, ANCHO_MOVIL] as const;
const TEMAS = ['light', 'dark'] as const;
const ALTO = 900;
const INDICE_CALCULADO = 1;
const VERSION_ID = 7;
const FILA_INCIDENCIA = 12;
const DIAS_ARCHIVO = 45;
const DIAS_CALCULADOS = 47;
const CANTIDAD_MUESTRA = 1000;
const LARGO_UNO = 40;
const PROPORCION_DETALLE = 0.8;
const CERO = 0;
const ESTADO_OK = 200;
const UNO = 1;
const NO_CUADRA = 'dias_atraso_no_cuadra';
const SERVIDOR = `dias_atraso ${DIAS_ARCHIVO}; a la fecha de corte van ${DIAS_CALCULADOS} dias`;

/** Textos de leader_designer: docs/cartera-interfaz.md §3.2 y docs/cargas-interfaz.md §4.2. */
const TEXTOS = {
  es: {
    'cartera.segmentos.calculado': 'Segmento Financiero',
    'cartera.segmentos.calculado.hint':
      'Se calcula con los días de atraso de la sábana a la fecha de corte; no es el campo «Segmento financiero de la sábana». Las cargas usan los mismos rangos, con los días ajustados a su fecha de envío.',
    'columnas.segmentacion.calculado': 'Segmento Financiero',
    'mowaMes.campana.muestra.col.segmento': 'Segmento Financiero',
    'campo.segmento_financiero': 'Segmento financiero de la sábana',
    'incidencia.dias_atraso_no_cuadra':
      'No cuadra con el vencimiento de la cuota: a la fecha de corte van {calculados} días. El Segmento Financiero usa el valor del archivo.',
  },
  en: {
    'cartera.segmentos.calculado': 'Financial Segment',
    'cartera.segmentos.calculado.hint':
      'Calculated from the days overdue in the source file on the cut-off date; it is not the "Financial segment from the source file" field. Loads use the same ranges, with the days adjusted to their send date.',
    'columnas.segmentacion.calculado': 'Financial Segment',
    'mowaMes.campana.muestra.col.segmento': 'Financial Segment',
    'campo.segmento_financiero': 'Financial segment from the source file',
    'incidencia.dias_atraso_no_cuadra':
      'Does not match the instalment due date: {calculados} days by the cut-off date. The Financial Segment uses the value in the file.',
  },
} as const;

/** Nombres viejos que no pueden aparecer en ninguna pantalla (criterio 16). Sin regex: subcadenas exactas. */
const VIEJOS_COMPLETOS = ['Segmento por días de atraso', 'Segmento financiero calculado', 'Segment by days overdue'];

/**
 * «Segmento financiero» a secas: cada aparicion debe ir seguida de « de la sábana» (el campo nuevo).
 * «Segmento Financiero» (calculado, con mayuscula) no cuenta: la comparacion es sensible a mayusculas.
 */
function textosViejos(texto: string): string[] {
  const viejos = VIEJOS_COMPLETOS.filter((viejo) => texto.includes(viejo));
  const campoSinNombre = texto
    .split('Segmento financiero')
    .slice(1)
    .filter((resto) => !resto.startsWith(' de la sábana'));
  const inglesSinNombre = texto
    .split('Financial segment')
    .slice(1)
    .filter((resto) => !resto.startsWith(' from the source file'));
  return [...viejos, ...campoSinNombre.map(() => 'Segmento financiero'), ...inglesSinNombre.map(() => 'Financial segment')];
}

type Idioma = keyof typeof TEXTOS;
type Tema = (typeof TEMAS)[number];

async function preferencias(page: Page, tema: Tema = 'light', idioma: Idioma = 'es'): Promise<void> {
  await page.addInitScript(
    ([t, l]) => localStorage.setItem('app:appearance', JSON.stringify({ theme: t, language: l })),
    [tema, idioma] as const,
  );
}

async function abrirCartera(page: Page, api: ApiFalsa = apiVacia()): Promise<void> {
  await montarApi(page, { ...api, versiones: [version()] });
  await page.goto('/cartera');
  await expect(page.locator('[data-disponibles]')).toHaveText('3,200');
}

async function abrirColumnasDeCartera(page: Page): Promise<void> {
  await page.locator('[data-columnas] > summary').filter({ hasText: 'Columnas' }).click();
}

const selectorDeSegmento = (page: Page) => page.locator('select[data-segmento]');

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(resumen).toEqual([]);
}

/** Texto de la pagina sin scripts ni estilos; lo oculto tambien cuenta. */
async function textoDePagina(page: Page): Promise<string> {
  return page.evaluate(() => {
    const copia = document.body.cloneNode(true) as HTMLElement;
    copia.querySelectorAll('script, style, template').forEach((n) => n.remove());
    return copia.textContent ?? '';
  });
}

function entradaMinima(): PeticionCampanaEntrada {
  return {
    fecha_corte: '2026-09-13',
    filtros: [],
    cantidad: CANTIDAD_MUESTRA,
    seleccion_id: UNO,
    tipo_carga: 'masiva',
    salida: 'numero_largo',
    herramientas: { keyword: false, respuesta_automatica: false, blacklist_indecopi: false, speech_optimizado: false },
    programacion: 'hora_determinada',
    envios: ['2026-09-14T09:00:00-05:00'],
  };
}

/** Columnas de una definicion: abre el criterio de segmentacion de /columnas. */
async function abrirSegmentacionDeColumnas(page: Page): Promise<void> {
  const definiciones = apiDefiniciones();
  definiciones.definiciones.push(definicionFalsa({ id: UNO, nombre: 'SMS preventivo' }));
  const api = { ...apiVacia(), manejadores: [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(definiciones)] };
  await montarApi(page, api);
  await page.goto('/columnas');
  await page.getByLabel('Definición guardada').selectOption(String(UNO));
  await page.getByText('Segmentación', { exact: true }).click();
  await page.getByLabel('Segmentar las columnas').check();
}

// ---- Criterio 11: «Segmento Financiero» en /cartera --------------------------------------------------------

test.describe('criterio 11: el calculado se llama «Segmento Financiero» en /cartera', () => {
  test('«Segmentar por» tiene «Segmento Financiero» como segunda opción y es la elegida', async ({ page }) => {
    await preferencias(page, 'light', 'es');
    await abrirCartera(page);

    await expect(selectorDeSegmento(page)).toHaveValue('@segmento_calculado');
    await expect(selectorDeSegmento(page).locator('option').nth(INDICE_CALCULADO)).toHaveText(
      TEXTOS.es['cartera.segmentos.calculado'],
    );
  });

  test('la cabecera de la columna de segmento en la tabla de productos dice «Segmento Financiero»', async ({ page }) => {
    await preferencias(page, 'light', 'es');
    await abrirCartera(page);

    await expect(page.getByRole('columnheader', { name: TEXTOS.es['cartera.segmentos.calculado'], exact: true })).toHaveCount(UNO);
  });

  test('su casilla en «Columnas» dice «Segmento Financiero» y viene marcada', async ({ page }) => {
    await preferencias(page, 'light', 'es');
    await abrirCartera(page);
    await abrirColumnasDeCartera(page);

    await expect(page.getByRole('checkbox', { name: TEXTOS.es['cartera.segmentos.calculado'], exact: true })).toBeChecked();
  });

  test('el hint nuevo se ve mientras el calculado está elegido', async ({ page }) => {
    await preferencias(page, 'light', 'es');
    await abrirCartera(page);

    await expect(page.locator('#segmento-hint')).toHaveText(TEXTOS.es['cartera.segmentos.calculado.hint']);
  });

  test('en inglés, la opción, la cabecera y el hint salen de las claves en inglés', async ({ page }) => {
    await preferencias(page, 'light', 'en');
    await abrirCartera(page);

    await expect(selectorDeSegmento(page).locator('option').nth(INDICE_CALCULADO)).toHaveText(
      TEXTOS.en['cartera.segmentos.calculado'],
    );
    await expect(page.getByRole('columnheader', { name: TEXTOS.en['cartera.segmentos.calculado'], exact: true })).toHaveCount(UNO);
    await expect(page.locator('#segmento-hint')).toHaveText(TEXTOS.en['cartera.segmentos.calculado.hint']);
  });
});

// ---- Criterio 12: el campo de la sábana se llama «Segmento financiero de la sábana» ------------------------

test.describe('criterio 12: el campo segmento_financiero se llama «Segmento financiero de la sábana»', () => {
  const CAMPO = TEXTOS.es['campo.segmento_financiero'];

  test('aparece en «Segmentar por», después del calculado y en su lugar alfabético', async ({ page }) => {
    await preferencias(page, 'light', 'es');
    await abrirCartera(page);

    const valores = await selectorDeSegmento(page)
      .locator('option')
      .evaluateAll((opciones) => opciones.map((o) => ({ valor: (o as HTMLOptionElement).value, texto: o.textContent?.trim() ?? '' })));
    const indiceCampo = valores.findIndex((o) => o.valor === 'segmento_financiero');
    expect(valores[indiceCampo]?.texto).toBe(CAMPO);
    expect(indiceCampo).toBeGreaterThan(INDICE_CALCULADO);
  });

  test('aparece en «Ordenar por» con su nombre nuevo', async ({ page }) => {
    await preferencias(page, 'light', 'es');
    await abrirCartera(page);

    await expect(page.getByLabel('Ordenar por', { exact: true }).locator('option[value="segmento_financiero"]')).toHaveText(CAMPO);
  });

  test('aparece en «Columnas», sin marcar por defecto, con su nombre nuevo', async ({ page }) => {
    await preferencias(page, 'light', 'es');
    await abrirCartera(page);
    await abrirColumnasDeCartera(page);

    await expect(page.getByRole('checkbox', { name: CAMPO, exact: true })).not.toBeChecked();
  });

  test('en inglés, el campo sale con su clave en inglés', async ({ page }) => {
    await preferencias(page, 'light', 'en');
    await abrirCartera(page);

    await expect(selectorDeSegmento(page).locator('option[value="segmento_financiero"]')).toHaveText(
      TEXTOS.en['campo.segmento_financiero'],
    );
  });
});

// ---- Criterio 13: /columnas y la muestra de MOWA MES -------------------------------------------------------

test.describe('criterio 13: el criterio de /columnas y la muestra de MOWA MES', () => {
  test('el criterio calculado dice «Segmento Financiero», sale de su clave y cambia con el idioma', async ({ page }) => {
    await preferencias(page, 'light', 'es');
    await abrirSegmentacionDeColumnas(page);

    const opcion = page.locator('#cl-criterio option[value="calculado"]');
    await expect(opcion).toHaveText(TEXTOS.es['columnas.segmentacion.calculado']);
    await expect(opcion).toHaveAttribute('data-i18n', 'columnas.segmentacion.calculado');

    await page.getByRole('button', { name: 'EN', exact: true }).click();
    await expect(opcion).toHaveText(TEXTOS.en['columnas.segmentacion.calculado']);
  });

  type PrevisualizacionFalsa = ReturnType<typeof previsualizacionCampanaSintetica>;
  type MapaCampana = PrevisualizacionFalsa['productos_por_segmento'];
  type SegmentoMuestra = PrevisualizacionFalsa['muestra'][number]['segmento'];
  const ETIQUETA_SELECCION = { es: 'Selección guardada', en: 'Saved selection' } as const;
  const DESDE_CONOCIDO = 9;
  const HASTA_CONOCIDO = 30;
  const DESDE_DEL_MAPA = 10;
  const HASTA_DEL_MAPA = 45;
  const MAPA_RANGOS: MapaCampana = [
    { segmento: 'preventiva', etiqueta: 'Preventiva', desde: null, hasta: 0, cantidad: 1 },
    { segmento: '9_a_30', etiqueta: '9 a 30', desde: DESDE_CONOCIDO, hasta: HASTA_CONOCIDO, cantidad: 1 },
  ];

  /** Abre la muestra de una campaña con las filas dadas y el mapa de productos_por_segmento que las rotula. */
  async function abrirMuestraDeSegmentos(
    page: Page,
    idioma: Idioma,
    mapa: MapaCampana,
    segmentos: ReadonlyArray<SegmentoMuestra>,
  ): Promise<void> {
    const api: ApiFalsaMowaMes = apiMowaMes();
    api.respuestas.previsualizarCampana = [
      {
        estado: ESTADO_OK,
        cuerpo: previsualizacionCampanaSintetica(entradaMinima(), {
          productos_cargados: segmentos.length,
          supervision_cargados: CERO,
          total_cargados: segmentos.length,
          productos_por_segmento: [...mapa],
          muestra: segmentos.map((segmento, i) => ({
            numero: `90000020${i + 1}`,
            mensaje: 'Mensaje sintetico',
            dni: `0000000${i + 1}`,
            supervision: false,
            pagare: '000000000000000900',
            segmento,
            largo: LARGO_UNO,
            advertencias: [],
          })),
        }),
      },
    ];
    await preferencias(page, 'light', idioma);
    await montarApiMowaMes(page, api);
    await montarSeleccion(page, seleccionFalsa());
    await page.goto('/mowa-mes/campana');
    await page.getByLabel(ETIQUETA_SELECCION[idioma]).selectOption({ label: 'Preventiva top 1000' });
  }

  const celdasDeSegmento = (page: Page, idioma: Idioma) =>
    page.locator(`.mm-muestra__tabla tbody td[data-etiqueta="${TEXTOS[idioma]['mowaMes.campana.muestra.col.segmento']}"]`);

  test('en la muestra de una campaña de MOWA MES, el segmento sale de los rangos de Cartera: «Preventiva» y «9 a 30 días»', async ({
    page,
  }) => {
    await abrirMuestraDeSegmentos(page, 'es', MAPA_RANGOS, ['9_a_30', 'preventiva']);

    await expect(page.locator('.mm-muestra__tabla thead')).toContainText(TEXTOS.es['mowaMes.campana.muestra.col.segmento']);
    await expect(celdasDeSegmento(page, 'es')).toHaveText(['9 a 30 días', 'Preventiva']);
  });

  test('en inglés, la muestra sale con los rangos en inglés: «Preventive» y «9 to 30 days», nunca la clave', async ({ page }) => {
    await abrirMuestraDeSegmentos(page, 'en', MAPA_RANGOS, ['9_a_30', 'preventiva']);

    await expect(page.locator('.mm-muestra__tabla thead')).toContainText(TEXTOS.en['mowaMes.campana.muestra.col.segmento']);
    await expect(celdasDeSegmento(page, 'en')).toHaveText(['9 to 30 days', 'Preventive']);
  });

  test('la etiqueta sale de desde y hasta del mapa, no de la clave; sin segmento, «—»', async ({ page }) => {
    // La clave dice 9_a_30, pero el mapa trae otros límites: el rango con el que se rotula es el del mapa.
    const mapa: MapaCampana = [{ segmento: '9_a_30', etiqueta: '9 a 30', desde: DESDE_DEL_MAPA, hasta: HASTA_DEL_MAPA, cantidad: 1 }];
    await abrirMuestraDeSegmentos(page, 'es', mapa, ['9_a_30', null]);

    await expect(celdasDeSegmento(page, 'es')).toHaveText(['10 a 45 días', '—']);
  });
});

// ---- Criterios 14 y 15: la advertencia en /cargas ----------------------------------------------------------

function advertencia(parametros?: Record<string, number> | null) {
  return {
    fila: FILA_INCIDENCIA,
    columna: 'dias_atraso',
    codigo: NO_CUADRA,
    severidad: 'advertencia' as const,
    detalle: SERVIDOR,
    valor_original: String(DIAS_ARCHIVO),
    parametros,
  };
}

async function abrirCargas(
  page: Page,
  parametros: Record<string, number> | null | undefined,
  opciones: { idioma?: Idioma; tema?: Tema } = {},
): Promise<void> {
  await preferencias(page, opciones.tema ?? 'light', opciones.idioma ?? 'es');
  const api: ApiFalsa = {
    ...apiVacia(),
    versiones: [version({ id: VERSION_ID, incidencias_advertencia: UNO, incidencias_error: CERO, incidencias_info: CERO })],
    incidencias: [advertencia(parametros)],
  };
  await montarApi(page, api);
  await page.goto('/cargas');
  await expect(filaDeNoCuadra(page)).toHaveCount(UNO);
}

const filaDeNoCuadra = (page: Page) => page.locator('tbody tr').filter({ hasText: NO_CUADRA });
/** La tabla de Incidencias: la que tiene la columna «Valor original» (hay otras tablas apilables en la página). */
const tablaDeIncidencias = (page: Page) => page.locator('table').filter({ has: page.locator('td[data-etiqueta="Valor original"]') });
/** El contador «Advertencias» del resumen: su valor, leído de la celda con severidad advertencia. */
const cuentaDeAdvertencias = (page: Page) =>
  page.locator('.summary__stat[data-severity="advertencia"]').filter({ hasText: 'Advertencias' }).locator('.stat__value');

test.describe('criterio 14: la advertencia de días de atraso en Incidencias', () => {
  test('la fila lleva severidad «Advertencia», el valor del archivo y los días calculados en el detalle', async ({ page }) => {
    await abrirCargas(page, { calculados: DIAS_CALCULADOS });

    await expect(filaDeNoCuadra(page).locator('.tag--advertencia')).toHaveText('Advertencia');
    // La celda de «Valor» lleva solo el valor del archivo, con nombre exacto (no «145» ni «45 días»).
    await expect(filaDeNoCuadra(page).getByRole('cell', { name: String(DIAS_ARCHIVO), exact: true })).toHaveCount(UNO);
    await expect(filaDeNoCuadra(page)).toContainText(
      `a la fecha de corte van ${DIAS_CALCULADOS} días. El Segmento Financiero usa el valor del archivo.`,
    );
    await expect(filaDeNoCuadra(page)).not.toContainText('{calculados}');
  });

  test('en inglés el detalle sale de la clave, con los mismos días', async ({ page }) => {
    await abrirCargas(page, { calculados: DIAS_CALCULADOS }, { idioma: 'en' });

    await expect(filaDeNoCuadra(page)).toContainText(
      `${DIAS_CALCULADOS} days by the cut-off date. The Financial Segment uses the value in the file.`,
    );
  });

  test('cuenta en «Advertencias» del resumen y entra en su filtro', async ({ page }) => {
    await abrirCargas(page, { calculados: DIAS_CALCULADOS });

    await expect(cuentaDeAdvertencias(page)).toHaveText(String(UNO));
    await page.getByRole('button', { name: 'Advertencia', exact: true }).click();
    await expect(filaDeNoCuadra(page)).toBeVisible();
    await expect(page.getByText('1 incidencia', { exact: true })).toBeVisible();
  });
});

test.describe('criterio 15: sin los parametros, el detalle del servidor y ningun marcador', () => {
  const casos: Array<[string, Record<string, number> | null]> = [
    ['parametros null', null],
    ['parametros sin «calculados»', { otro: UNO }],
  ];
  casos.forEach(([caso, parametros]) => {
    test(`${caso}: se muestra el detalle del servidor y no un {calculados} literal`, async ({ page }) => {
      await abrirCargas(page, parametros);

      await expect(filaDeNoCuadra(page)).toContainText(SERVIDOR);
      await expect(filaDeNoCuadra(page)).not.toContainText('{');
    });
  });
});

// ---- Criterio 16: ninguna pantalla muestra los nombres viejos ----------------------------------------------

test.describe('criterio 16: ningun texto viejo en las pantallas', () => {
  test('/cartera, con el calculado y «Columnas» abiertos', async ({ page }) => {
    await preferencias(page, 'light', 'es');
    await abrirCartera(page);
    await abrirColumnasDeCartera(page);

    expect(textosViejos(await textoDePagina(page))).toEqual([]);
  });

  test('/columnas, con el criterio de segmentación', async ({ page }) => {
    await preferencias(page, 'light', 'es');
    await abrirSegmentacionDeColumnas(page);

    expect(textosViejos(await textoDePagina(page))).toEqual([]);
  });

  test('/cargas, con la advertencia de días de atraso', async ({ page }) => {
    await abrirCargas(page, { calculados: DIAS_CALCULADOS });

    expect(textosViejos(await textoDePagina(page))).toEqual([]);
  });
});

// ---- Criterio 17: las pruebas de docs/cartera-interfaz.md §3.4 y docs/cargas-interfaz.md §4.3 --------------

test.describe('criterio 17, §3.4: las claves de texto tienen el texto de leader_designer', () => {
  const idiomas: Idioma[] = ['es', 'en'];
  idiomas.forEach((idioma) => {
    test(`${idioma}.json tiene el texto de leader_designer en cada clave de §3.2 y de §4.2`, async () => {
      const textos = JSON.parse(readFileSync(join(process.cwd(), 'src', 'i18n', `${idioma}.json`), 'utf8')) as Record<
        string,
        string
      >;
      Object.entries(TEXTOS[idioma]).forEach(([clave, esperado]) => {
        expect(textos[clave], clave).toBe(esperado);
      });
    });
  });
});

test.describe('criterio 17, §4.3: la advertencia en Incidencias y el segmento de su fila', () => {
  test('la advertencia entra en el filtro y en el conteo del resumen', async ({ page }) => {
    await abrirCargas(page, { calculados: DIAS_CALCULADOS });

    await expect(cuentaDeAdvertencias(page)).toHaveText(String(UNO));
    await page.getByRole('button', { name: 'Advertencia', exact: true }).click();
    await expect(filaDeNoCuadra(page)).toHaveCount(UNO);
  });

  test('el segmento de esa fila sale de sus 45 días, no de los 47 del detalle', async ({ page }) => {
    // El frontend muestra la clave de rango que da el backend; el criterio 7 lo prueba la prueba de backend.
    // Con 45 días en el archivo la clave es 31_a_60 y su etiqueta «31 a 60 días»; un calculo con los 47
    // del detalle cambiaria la etiqueta a la de otro rango si la clave se recalculara en el frontend.
    const pagare = '000000000000000045';
    const api: ApiFalsa = {
      ...apiVacia(),
      versiones: [version()],
      productos: [
        {
          pagare,
          segmento_financiero: '1. Preventiva',
          '@segmento_calculado': '31_a_60',
          region: 'REGION SINTETICA',
          dias_atraso: DIAS_ARCHIVO,
          saldo_capital_pendiente: '1500.50',
          monto_cuota: '120.00',
        },
      ],
    };
    await preferencias(page, 'light', 'es');
    await montarApi(page, api);
    await page.goto('/cartera');
    await expect(page.locator('[data-disponibles]')).toHaveText('3,200');

    const fila = page.getByRole('row', { name: pagare });
    await expect(fila).toContainText('31 a 60 días');
    await expect(fila).toContainText(String(DIAS_ARCHIVO));
  });
});

test.describe('criterio 17, §4.3: sin el dato estructurado se ve el detalle del servidor', () => {
  test('una incidencia sin parametros muestra el detalle de la API, no un marcador', async ({ page }) => {
    await abrirCargas(page, null);

    await expect(filaDeNoCuadra(page)).toContainText(SERVIDOR);
    await expect(filaDeNoCuadra(page)).not.toContainText('{calculados}');
  });
});

// ---- Criterio 18: axe en los estados nuevos, en claro, oscuro y 360 px -------------------------------------

TEMAS.forEach((tema) => {
  ANCHOS.forEach((ancho) => {
    test.describe(`criterio 18: axe en ${tema} a ${ancho} px`, () => {
      test.use({ viewport: { width: ancho, height: ALTO } });

      test('/cartera con la segmentación por defecto', async ({ page }) => {
        await preferencias(page, tema, 'es');
        await abrirCartera(page);

        await expect(selectorDeSegmento(page)).toHaveValue('@segmento_calculado');
        await sinViolaciones(page);
      });

      test('Incidencias con la advertencia dias_atraso_no_cuadra', async ({ page }) => {
        await abrirCargas(page, { calculados: DIAS_CALCULADOS }, { tema });

        await sinViolaciones(page);
      });
    });
  });
});

// ---- Retoque de 360 px (leader_designer r1): «Columnas» de /cartera en una columna dentro del viewport -----

test.describe('retoque a 360 px: «Columnas» de /cartera va en una columna dentro del viewport', () => {
  test.use({ viewport: { width: ANCHO_MOVIL, height: ALTO } });

  test('la caja de «Columnas» no pasa del ancho del viewport y sus casillas van alineadas', async ({ page }) => {
    await preferencias(page, 'light', 'es');
    await abrirCartera(page);
    await abrirColumnasDeCartera(page);

    const caja = await page.locator('[data-columnas]').boundingBox();
    expect(caja!.x).toBeGreaterThanOrEqual(CERO);
    expect(caja!.x + caja!.width).toBeLessThanOrEqual(ANCHO_MOVIL + UNO);

    const posiciones = await page
      .locator('[data-columnas-lista] .columnas__opcion')
      .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
    expect(new Set(posiciones).size, `casillas en columnas distintas: ${posiciones.join(',')}`).toBe(UNO);
  });
});

// ---- Retoque de 360 px (designer §4.3, R2): Incidencias apiladas con la etiqueta de cada campo -----------

test.describe('retoque a 360 px: Incidencias se apila con la etiqueta de cada campo (designer §4.3)', () => {
  test.use({ viewport: { width: ANCHO_MOVIL, height: ALTO } });

  test('a 360 la tabla es apilable, cada campo lleva su etiqueta y no hay desborde horizontal', async ({ page }) => {
    await abrirCargas(page, { calculados: DIAS_CALCULADOS });

    expect(await tablaDeIncidencias(page).getAttribute('class')).toContain('table--apilable');
    const valor = filaDeNoCuadra(page).locator('td[data-etiqueta="Valor original"]');
    await expect(valor).toHaveText(String(DIAS_ARCHIVO));
    await expect(valor).toBeVisible();
    // Apilado: el campo «Valor original» queda debajo del primero de la fila, no a su lado.
    const primera = await filaDeNoCuadra(page).locator('td').first().boundingBox();
    const deValor = await valor.boundingBox();
    expect(deValor!.y).toBeGreaterThan(primera!.y);

    const pagina = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      cliente: document.documentElement.clientWidth,
    }));
    expect(pagina.scroll).toBeLessThanOrEqual(pagina.cliente);
  });

  test('el detalle mide el ancho de la ficha, no el de una columna', async ({ page }) => {
    await abrirCargas(page, { calculados: DIAS_CALCULADOS });

    const detalle = await filaDeNoCuadra(page).locator('td[data-etiqueta="Detalle"]').boundingBox();
    const ficha = await tablaDeIncidencias(page).boundingBox();
    expect(detalle!.width).toBeGreaterThan(ficha!.width * PROPORCION_DETALLE);
  });
});

test.describe('retoque a 1280 px: la tabla de Incidencias sigue en columnas', () => {
  test.use({ viewport: { width: ANCHO_ESCRITORIO, height: ALTO } });

  test('a 1280 las celdas de la fila van en una misma línea, con sus cabeceras de columna', async ({ page }) => {
    await abrirCargas(page, { calculados: DIAS_CALCULADOS });

    await expect(page.getByRole('columnheader', { name: 'Valor original', exact: true })).toBeVisible();
    const primera = await filaDeNoCuadra(page).locator('td').first().boundingBox();
    const deValor = await filaDeNoCuadra(page).locator('td[data-etiqueta="Valor original"]').boundingBox();
    expect(Math.round(deValor!.y)).toBe(Math.round(primera!.y));
  });
});

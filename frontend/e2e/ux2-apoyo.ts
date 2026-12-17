/**
 * Apoyo de las pruebas de aceptación de T-UX-2 (herramientas): los textos de las reglas, la API falsa de Generar
 * carga y de Sábanas, y las comprobaciones que repiten los tres specs `ux2-*-aceptacion.spec.ts`. No registra
 * pruebas. Datos sintéticos: nada de esto sale de un archivo real.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

import { apiVacia, montarApi, seleccionGuardada, version, type ApiFalsa } from './api-falsa';
import { apiArchivosCarga, manejadorArchivosCarga, type ApiFalsaArchivosCarga } from './api-falsa-archivos-carga';
import { apiDefiniciones, definicionFalsa, manejadorDefiniciones, type ApiFalsaDefiniciones } from './api-falsa-definiciones';

export type Idioma = 'es' | 'en';
export type Tema = 'light' | 'dark';

// ---- Medidas y datos sintéticos -------------------------------------------------------------------------------

export const RUTA_GENERAR = '/generar-carga';
export const ID_SELECCION = 1;
export const NOMBRE_SELECCION = 'Preventiva top 500';
/** The id the shared fake gives a selection saved from Cartera (`POST /selecciones` without a script). */
export const ID_SELECCION_NUEVA = 99;
/** An id no selection has: the fake only knows `ID_SELECCION`. */
export const ID_INEXISTENTE = 42;
export const ID_DEFINICION = 7;
export const NOMBRE_DEFINICION = 'SMS preventivo';
export const FECHA_CORTE = '2026-09-10';
/** The cut-off date in the application's format, Spanish (`format.ts`). */
export const FECHA_CORTE_ES = '10 set. 2026';
export const CANTIDAD = 500;
export const DIAS_DEL_FILTRO = 30;
/** Versions the fake definition has: enough to show the numbering. */
export const VERSIONES_DE_LA_DEFINICION = 4;

/** Phone and desktop widths the rules name (360 and 1280 px). */
export const ANCHO_MOVIL = 360;
export const ANCHO_ESCRITORIO = 1280;
export const ALTO_VENTANA = 800;
/** Sub-pixel rounding of the layout boxes. */
export const TOLERANCIA_PX = 1;
export const NIVEL_TITULO = 2;

/** The combinations the rules ask axe to pass: light and dark, at 360 and 1280 px. */
export const COMBINACIONES = [
  { tema: 'light', ancho: ANCHO_MOVIL },
  { tema: 'light', ancho: ANCHO_ESCRITORIO },
  { tema: 'dark', ancho: ANCHO_MOVIL },
  { tema: 'dark', ancho: ANCHO_ESCRITORIO },
] as const;

export const REGLAS_AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

// ---- Textos de las reglas (es / en) ---------------------------------------------------------------------------

/** `generar-carga-interfaz.md` §1, §3 and §1.1, and `cartera-interfaz.md` §0. Copied, not invented. */
export const TEXTOS = {
  generar: {
    todaLaCarteraEs: 'Toda la cartera del día (sin filtros)',
    todaLaCarteraEn: "The whole day's portfolio (no filters)",
    nuevaEs: 'Nueva, sin guardar',
    /** Fragment of `generar.linea.exacta` with the origin «toda la cartera», Spanish. */
    origenTodaEs: 'de toda la cartera del día, sin filtros en',
    origenTodaEn: "of the whole day's portfolio, with no filters",
    /** Fragment of `generar.linea.exacta` with the origin «la selección», Spanish. */
    origenSeleccionEs: `de la selección «${NOMBRE_SELECCION}»`,
    origenSeleccionEn: `of the selection “${NOMBRE_SELECCION}”`,
    barraEs: 'Generar y descargar',
    barraEn: 'Generate and download',
    introEs:
      'Arma el archivo que sale hacia una plataforma con una selección guardada y una definición de columnas. Revisa la vista previa antes de generarlo.',
    introEn:
      'Build the file that goes out to a platform from a saved selection and a column definition. Check the preview before generating it.',
    tituloDialogoEs: '¿Generar con toda la cartera del día?',
    tituloDialogoEn: "Generate with the whole day's portfolio?",
    confirmarEs: 'Generar con toda la cartera',
    cancelarEs: 'Cancelar',
    /** `cuerpo.uno` with the rule's text; the `{n}` is the count of the line. */
    cuerpoEs: `No elegiste una selección guardada. El archivo llevará 500 filas de toda la cartera del ${FECHA_CORTE_ES}, sin filtros.`,
    /** The `hasta` variant, with the same count, the same date and the segment note. */
    cuerpoHastaEs: `No elegiste una selección guardada. El archivo llevará hasta 500 filas de toda la cartera del ${FECHA_CORTE_ES}, sin filtros; los productos sin segmento quedan fuera.`,
    /** The singular form («1 fila»), with the same frame. */
    cuerpoUnoEs: `No elegiste una selección guardada. El archivo llevará 1 fila de toda la cartera del ${FECHA_CORTE_ES}, sin filtros.`,
    editarEs: 'Editar en Cartera',
    editarEn: 'Edit in Portfolio',
    etiquetaSeleccionEs: 'Selección guardada',
    etiquetaSeleccionEn: 'Saved selection',
    etiquetaDefinicionEs: 'Definición guardada',
    etiquetaDefinicionEn: 'Saved definition',
    noExisteEs: 'La selección que abriste ya no existe. Arma una nueva o elige otra de la lista.',
  },
  cartera: {
    usarEnEs: 'Usar esta selección en:',
    hintGuardarEs: 'Guarda los cambios para usar esta selección en una carga o una campaña.',
    introEs: 'Arma la selección del día y guárdala para usarla en una carga o una campaña.',
    introEn: "Build the day's selection and save it to use in a load or a campaign.",
  },
  sabanas: {
    tituloPestanaEs: 'Sábanas — auto_cusco',
    irEs: 'Ir a Sábanas',
    irEn: 'Go to Sheets',
    sinFechasCuerpoEs: 'La cartera de un día sale de su sábana vigente. Sube la del día en Sábanas y vuelve aquí.',
  },
} as const;

/** Where the saved-selection links are compared from: only the path and the query matter. */
const ORIGEN = 'http://prueba.local';

/** The URL a link points to, read as the browser would: the path and its query, nothing else. */
export function destino(href: string | null): URL {
  return new URL(href ?? '', ORIGEN);
}

// ---- Preferencias del idioma y del tema -------------------------------------------------------------------------

/** Sets the appearance before the page loads, the way the app keeps it (`app:appearance`). */
export async function fijarApariencia(page: Page, apariencia: { theme?: Tema; language?: Idioma }): Promise<void> {
  await page.addInitScript((valor) => {
    localStorage.setItem('app:appearance', JSON.stringify(valor));
  }, apariencia);
}

// ---- API falsa de Generar carga ---------------------------------------------------------------------------------

export interface FakeGenerar {
  base: ApiFalsa;
  cargas: ApiFalsaArchivosCarga;
}

const SEGMENTACION_EXCLUIR = { criterio: { tipo: 'campo' as const, campo: 'segmento_financiero' }, politica: 'excluir' as const };
const PAGARES_SIN_SEGMENTO = ['9000002', '9000003', '9000004'];
const FILA_DE_LA_PRIMERA_EXCLUSION = 2;

type Definicion = ReturnType<typeof definicionFalsa>;

/** The same definition, with its versions segmented and leaving out the products with no segment. */
function conSegmentacion(definicion: Definicion): Definicion {
  return {
    ...definicion,
    versiones: definicion.versiones.map((v) => ({ ...v, contenido: { ...v.contenido, segmentacion: SEGMENTACION_EXCLUIR } })),
  };
}

/**
 * The fakes of Generar carga: the base (the selector and the cut-off), the saved definitions and `/archivos-carga`.
 * `conSeleccion` gives one saved selection; `sinSegmento` makes the definition leave out three products, so the line
 * says «hasta» (`generar.linea.hasta`).
 */
export function fakeGenerar(opciones: { conSeleccion?: boolean; sinSegmento?: boolean } = {}): FakeGenerar {
  const base = apiVacia();
  base.versiones = [version({ fecha_corte: FECHA_CORTE, vigente: true })];
  base.selecciones = opciones.conSeleccion ? [seleccionGuardada({ id: ID_SELECCION, nombre: NOMBRE_SELECCION })] : [];

  const definicion = definicionFalsa({ id: ID_DEFINICION, nombre: NOMBRE_DEFINICION, versiones: VERSIONES_DE_LA_DEFINICION });
  const definiciones: ApiFalsaDefiniciones = apiDefiniciones();
  definiciones.definiciones = [opciones.sinSegmento ? conSegmentacion(definicion) : definicion];

  const cargas = apiArchivosCarga();
  if (opciones.sinSegmento) {
    cargas.segmentadas = [ID_DEFINICION];
    cargas.exclusiones = PAGARES_SIN_SEGMENTO.map((pagare, i) => ({
      fila: FILA_DE_LA_PRIMERA_EXCLUSION + i,
      pagare,
      codigo: 'sin_segmento' as const,
      detalle: 'El producto no cae en ningún segmento',
    }));
    cargas.excluidosEnLaCarga = PAGARES_SIN_SEGMENTO.length;
  }

  base.manejadores = [manejadorDefiniciones(definiciones), manejadorArchivosCarga(cargas)];
  return { base, cargas };
}

/** Mounts the fakes and opens Generar carga (or `ruta`), waiting for the content to be on screen. */
export async function abrirGenerar(page: Page, fake: FakeGenerar, ruta: string = RUTA_GENERAR): Promise<void> {
  await montarApi(page, fake.base);
  await page.goto(ruta);
  await expect(page.locator('[data-contenido]')).toBeVisible();
}

/** The downloads Generar carga sent: the `POST /archivos-carga`, and no preview. */
export const descargas = (cargas: ApiFalsaArchivosCarga) =>
  cargas.pedidos.filter((p) => p.ruta === '/archivos-carga' && p.metodo === 'POST');

export const barra = (page: Page) => page.locator('[data-generar]');
export const linea = (page: Page) => page.locator('[data-linea]');
/** Only the Spanish label: the English one is not in the rules, so no English test needs the amount. */
export const cantidadA = (page: Page) => page.getByLabel('Cantidad a generar');
export const resultadoExito = (page: Page) => page.locator('[data-resultado-exito]');

/** The label of the saved-selection control, in the language the test runs in. */
export const selectorDeSeleccion = (page: Page, lengua: Idioma = 'es'): Locator =>
  page.getByLabel(lengua === 'es' ? TEXTOS.generar.etiquetaSeleccionEs : TEXTOS.generar.etiquetaSeleccionEn);

/** Chooses the saved definition of the fake and waits for its version to appear. */
export async function elegirDefinicion(page: Page, lengua: Idioma = 'es'): Promise<void> {
  const etiqueta = lengua === 'es' ? TEXTOS.generar.etiquetaDefinicionEs : TEXTOS.generar.etiquetaDefinicionEn;
  await page.getByLabel(etiqueta).selectOption({ label: NOMBRE_DEFINICION });
  await expect(page.getByLabel(lengua === 'es' ? 'Versión' : 'Version', { exact: true })).toBeVisible();
}

/** The preview has its sample on screen: the button can be pressed. */
export async function conPreviaLista(page: Page): Promise<void> {
  await expect(page.locator('[data-previa-contenido]')).toBeVisible();
}

/** The dialog of §1.1, found by its title (its accessible name). */
export const dialogoDeConfirmar = (page: Page) => page.getByRole('dialog', { name: TEXTOS.generar.tituloDialogoEs });

// ---- Axe -------------------------------------------------------------------------------------------------------

/**
 * No WCAG violation in the page as it stands. A preview that is still recalculating is dimmed, and axe would read the
 * dimmed contrast, so the check waits for it to be up to date first.
 */
export async function sinViolaciones(page: Page): Promise<void> {
  const previa = page.locator('[data-previa]');
  if ((await previa.count()) > 0) await expect(previa).toHaveAttribute('data-calculando', 'false');
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS_AXE).analyze();
  const resumen = resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(resumen).toEqual([]);
}

/** The box of an element in the page: where it starts and how wide and tall it is, to compare two elements. */
export async function caja(locator: Locator): Promise<{ x: number; y: number; ancho: number; alto: number }> {
  const medida = await locator.boundingBox();
  expect(medida, 'el elemento debe tener caja').not.toBeNull();
  return { x: medida?.x ?? 0, y: medida?.y ?? 0, ancho: medida?.width ?? 0, alto: medida?.height ?? 0 };
}

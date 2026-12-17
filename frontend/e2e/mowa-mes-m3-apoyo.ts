/**
 * Apoyo de las pruebas de aceptación de M-3 (la configuración de MOWA MES, un panel por tema): abrir la pantalla con su
 * API falsa, los textos de las reglas por idioma, los tres paneles con su formulario, su pie y su botón, el cuerpo de
 * los `PUT` y las medidas que repiten las pruebas. No registra pruebas. Datos sintéticos: teléfonos 900000xxx.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';

import { json } from './apoyo';
import { apiMowaMes, PLANTILLA_POR_DEFECTO, type ApiFalsaMowaMes } from './api-falsa-mowa-mes';
import { montarConfiguracion, type ApiFalsaSpeechV2 } from './api-falsa-speech-v2';
import type { ApiFalsaTextoEnriquecido } from './api-falsa-texto-enriquecido';
import { aVista, enSecuencia, recorrerSinTapar } from './p1-apoyo';
import { fijarApariencia, TOLERANCIA_PX, type Idioma, type Tema } from './ux2-apoyo';

export type { Idioma, Tema } from './ux2-apoyo';
export { aVista, enSecuencia, recorrerSinTapar } from './p1-apoyo';

export type Panel = 'speech' | 'plantilla' | 'limites';
export type Campo = 'limite' | 'registros' | 'bytes' | 'tarifa' | 'plantilla';
export type PedidoApi = ApiFalsaMowaMes['pedidos'][number];

export interface Contexto {
  api: ApiFalsaMowaMes;
  v2: ApiFalsaSpeechV2;
  motor: ApiFalsaTextoEnriquecido;
}

export interface Apertura {
  /** La ruta con su consulta, por ejemplo `?volver=/contacto`. */
  ruta?: string;
  idioma?: Idioma;
  tema?: Tema;
  /** Cambia la API antes de cargar la pantalla. */
  ajustar?: (api: ApiFalsaMowaMes) => void;
  /** La API no responde: la pantalla queda sin conexión, y no se espera a que cargue. */
  sinRed?: boolean;
}

// ---- Medidas y datos sintéticos ---------------------------------------------------------------------------------

export const RUTA = '/mowa-mes/configuracion';
export const RUTA_CAMPANA = '/mowa-mes/campana';
export const SITIO_AJENO = 'https://evil.example';
export const IDIOMAS: readonly Idioma[] = ['es', 'en'];
export const TEMAS: readonly Tema[] = ['light', 'dark'];
export const ANCHO_MOVIL = 360;
export const ANCHO_ESCRITORIO = 1280;
export const ALTO = 800;
/**
 * Alto de ventana para las pruebas del pie fijo. Con menos alto, el formulario de cada panel pasa de la ventana y su
 * pie queda fuera de la vista: así el pie se pega, y la prueba mira algo que de verdad lo tapa.
 */
export const ALTO_PIE_MOVIL = 400;
export const ALTO_PIE_ESCRITORIO = 320;
export const SEGMENTOS = 6;
export const LIMITE_GUARDADO = 2_500_000;
export const REGISTROS_GUARDADOS = 50_000;
/** Un valor escrito que es válido (el máximo es 50 000) y distinto del guardado: la pantalla no lo frena. */
export const REGISTROS_ACEPTADOS = '40000';
export const BYTES_GUARDADOS = 2_000_000;
export const TARIFA_GUARDADA = 0.02;
export const PLANTILLA_NUEVA = 'mowa_m3_{campana}_{archivo}_de_{total}';
export const PANELES: readonly Panel[] = ['speech', 'plantilla', 'limites'];
export const REGLAS_AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
export const BYTES_POR_MB = 1_000_000;

// ---- Textos de las reglas (es / en) ------------------------------------------------------------------------------

/** Copiados de `mowa-mes-interfaz.md` §0.4 y de las claves ya existentes que el corte no cambia. */
export const TEXTOS = {
  es: {
    titulo: 'Configuración de MOWA MES',
    speech: 'Speech por segmento',
    plantilla: 'Nombre de los archivos',
    limites: 'Límites y costo',
    plataforma: 'Plataforma',
    guardarPlataforma: 'Guardar plataforma',
    herramientas: 'Supervisores, Calendario laboral y Datos de contacto tienen su propia pantalla:',
    nombres: { supervisores: 'Supervisores', calendario: 'Calendario laboral', contacto: 'Datos de contacto' },
    columnas: 'Columnas de carga',
    guardar: 'Guardar',
    descartar: 'Descartar cambios',
    sinCambios: 'Sin cambios',
    cambios: 'Cambios sin guardar',
    guardado: /^Guardado \d{1,2}:\d{2}$/,
    otroPanel: 'Hay otro panel con cambios sin guardar',
    indiceCambios: '(cambios sin guardar)',
    enEstaPagina: 'En esta página',
    dialogoTitulo: 'Hay cambios sin guardar',
    dialogoMantener: 'Seguir editando',
    dialogoConfirmar: 'Descartar cambios',
    rangoMb: 'El tamaño por archivo va de 0.1 a 2 MB.',
    hintMb: 'Entre 0.1 y 2 MB. Ahora: 2 MB.',
    volverContacto:
      'Llegaste desde Datos de contacto. Guarda lo que cambies antes de volver: lo que no guardes se pierde.',
    volverContactoEnlace: 'Volver a Datos de contacto',
    volverCampana:
      'Llegaste desde la campaña. Guarda cada bloque que cambies antes de volver: lo que no guardes se pierde.',
    volverCampanaEnlace: 'Volver a la campaña',
    cambioVersion:
      'Tienes cambios sin guardar en esta versión. Guárdalos o descártalos antes de cambiar de versión.',
    sinWhatsapp:
      'Sin WhatsApp de contacto, los segmentos del speech que lo usan no se pueden generar. Agrégalo en Datos de contacto.',
  },
  en: {
    titulo: 'MOWA MES settings',
    speech: 'Speech by segment',
    plantilla: 'File names',
    limites: 'Limits and cost',
    plataforma: 'Platform',
    guardarPlataforma: 'Save platform',
    herramientas: 'Supervisors, Working calendar and Contact details have their own screens:',
    nombres: { supervisores: 'Supervisors', calendario: 'Working calendar', contacto: 'Contact details' },
    columnas: 'Load columns',
    guardar: 'Save',
    descartar: 'Discard changes',
    sinCambios: 'No changes',
    cambios: 'Unsaved changes',
    guardado: /^Saved \d{1,2}:\d{2}$/,
    otroPanel: 'Another panel has unsaved changes',
    indiceCambios: '(unsaved changes)',
    enEstaPagina: 'On this page',
    dialogoTitulo: 'There are unsaved changes',
    dialogoMantener: 'Keep editing',
    dialogoConfirmar: 'Discard changes',
    rangoMb: 'Size per file ranges from 0.1 to 2 MB.',
    hintMb: 'Between 0.1 and 2 MB. Now: 2 MB.',
    volverContacto:
      "You came from Contact details. Save what you change before going back: anything you don't save is lost.",
    volverContactoEnlace: 'Back to Contact details',
    volverCampana:
      'You came from the campaign. Save each section you change before going back: anything you do not save is lost.',
    volverCampanaEnlace: 'Back to the campaign',
    cambioVersion: 'This version has unsaved changes. Save or discard them before switching versions.',
    sinWhatsapp:
      'Without a contact WhatsApp, the speech segments that use it cannot be generated. Add it in Contact details.',
  },
} as const;

// ---- Localizadores -----------------------------------------------------------------------------------------------

const FORMULARIO: Record<Panel, string> = {
  speech: '[data-form-speech]',
  plantilla: '[data-form-plantilla]',
  limites: '[data-form-limites]',
};
const H2: Record<Panel, string> = {
  speech: 'mm-speech-title',
  plantilla: 'mm-plantilla-title',
  limites: 'mm-limites-title',
};
const GUARDAR: Record<Panel, string> = {
  speech: '[data-speech-guardar]',
  plantilla: '[data-plantilla-guardar]',
  limites: '[data-limites-guardar]',
};
const DESCARTAR: Record<Panel, string> = {
  speech: '[data-speech-descartar]',
  plantilla: '[data-plantilla-descartar]',
  limites: '[data-limites-descartar]',
};
const ERROR_GENERAL: Record<Panel, string> = {
  speech: '#mm-speech-error',
  plantilla: '[data-plantilla-error-guardar]',
  limites: '[data-limites-error]',
};
const CAMPO: Record<Campo, string> = {
  limite: '#mm-limite',
  registros: '#mm-registros',
  bytes: '#mm-bytes',
  tarifa: '#mm-tarifa',
  plantilla: '#mm-plantilla',
};

export const formulario = (page: Page, p: Panel): Locator => page.locator(FORMULARIO[p]);
export const pieDe = (page: Page, p: Panel): Locator => formulario(page, p).locator('.pie-guardado');
export const estadoDe = (page: Page, p: Panel): Locator => pieDe(page, p).locator('[role="status"]');
export const botonGuardar = (page: Page, p: Panel): Locator => page.locator(GUARDAR[p]);
export const botonDescartar = (page: Page, p: Panel): Locator => page.locator(DESCARTAR[p]);
export const titulo = (page: Page, p: Panel): Locator => page.locator(`#${H2[p]}`);
export const enlaceIndice = (page: Page, p: Panel): Locator => page.locator(`nav[data-indice] a[href="#${H2[p]}"]`);
export const errorGeneral = (page: Page, p: Panel): Locator => page.locator(ERROR_GENERAL[p]);
export const campo = (page: Page, c: Campo): Locator => page.locator(CAMPO[c]);
export const segmentos = (page: Page): Locator => page.locator('#mm-speech-v2 [data-segmento-botones] button');
export const editorDelSegmento = (page: Page): Locator => page.locator('#mm-speech-v2').getByRole('textbox').last();
export const selectorDeVersion = (page: Page): Locator => page.locator('#mm-version');
export const avisoVuelta = (page: Page): Locator => page.locator('[data-volver]');
export const enlaceVuelta = (page: Page): Locator => page.locator('[data-volver-enlace]');
export const avisoHerramientas = (page: Page): Locator => page.locator('[data-herramientas]');
export const enlacesDeHerramientas = (page: Page): Locator => page.locator('[data-herramientas] a');
export const dialogoDeSalida = (page: Page): Locator => page.locator('dialog[data-dialog="descartar"]');

// ---- Pedidos a la API --------------------------------------------------------------------------------------------

export const pedidos = (api: ApiFalsaMowaMes, metodo: string, ruta: string = RUTA): PedidoApi[] =>
  api.pedidos.filter((p) => p.metodo === metodo && p.ruta === ruta);

/** El cuerpo del último pedido de la lista. Falla si no hay ninguno, para que una prueba no pase en vacío. */
export function ultimo(lista: PedidoApi[], que: string): Record<string, unknown> {
  const ultimoPedido = lista[lista.length - 1];
  if (ultimoPedido === undefined) throw new Error(`No hay ${que}`);
  return ultimoPedido.cuerpo as Record<string, unknown>;
}

export const ultimoPut = (api: ApiFalsaMowaMes): Record<string, unknown> => ultimo(pedidos(api, 'PUT'), 'ningún PUT');

export const clavesDe = (cuerpo: Record<string, unknown>): string[] => Object.keys(cuerpo).sort();

export async function esperarPuts(api: ApiFalsaMowaMes, cuantos: number): Promise<void> {
  await expect.poll(() => pedidos(api, 'PUT').length).toBe(cuantos);
}

// ---- Apertura ----------------------------------------------------------------------------------------------------

/** Espera a que la pantalla esté cargada: el título, el límite guardado, los seis segmentos y los tres pies. */
export async function esperarCargada(page: Page, idioma: Idioma = 'es'): Promise<void> {
  await expect(page.getByRole('heading', { name: TEXTOS[idioma].titulo, level: 1 })).toBeVisible();
  await expect(campo(page, 'limite')).toHaveValue(String(LIMITE_GUARDADO));
  await expect(segmentos(page)).toHaveCount(SEGMENTOS);
  await enSecuencia(PANELES, async (p) => {
    await expect(estadoDe(page, p)).toHaveText(TEXTOS[idioma].sinCambios);
  });
}

/** Abre la configuración con toda su API falsa. Antes de cargar, fija la apariencia. */
export async function abrir(page: Page, opciones: Apertura = {}): Promise<Contexto> {
  const idioma = opciones.idioma ?? 'es';
  const api = apiMowaMes();
  opciones.ajustar?.(api);
  if (opciones.sinRed) api.sinRed = true;
  await fijarApariencia(page, { language: idioma, theme: opciones.tema ?? 'light' });
  const { v2, motor } = await montarConfiguracion(page, api);
  await page.goto(`${RUTA}${opciones.ruta ?? ''}`);
  if (opciones.sinRed) {
    await expect(page.locator('#mm-offline-title')).toBeVisible();
  } else {
    await esperarCargada(page, idioma);
  }
  return { api, v2, motor };
}

/** Si el pie del panel lleva `data-cambios`. Solo el primer panel con cambios lo lleva: es el que se pega. */
export const tieneCambiosMarcados = (page: Page, p: Panel): Promise<boolean> =>
  pieDe(page, p).evaluate((nodo) => nodo.hasAttribute('data-cambios'));

// ---- Acciones ----------------------------------------------------------------------------------------------------

/**
 * Elige el segmento de esa posición (0 a 5) con el control que se ve a ese ancho: los botones, o el selector, que es el
 * único visible por debajo de 48rem (`variantes-segmento.css`). Las opciones del selector siguen el mismo orden.
 */
export async function elegirSegmento(page: Page, indice: number): Promise<void> {
  const boton = segmentos(page).nth(indice);
  if (await boton.isVisible()) {
    await boton.click();
    return;
  }
  await page.locator('#mm-speech-v2 [data-segmento-select]').selectOption({ index: indice });
}

/** El editor del speech ya terminó de revisar lo escrito: el pie puede leer si hay un problema, y el guardado puede salir. */
export async function esperarEditorListo(page: Page): Promise<void> {
  await expect(page.locator('#mm-speech-v2')).toHaveAttribute('data-pendiente', 'false');
}

/** Cambia el segmento 9 a 30 del speech (el original admite un cambio y se guarda como versión nueva). */
export async function escribirEnSegmento(page: Page, texto = ', pague ya y evite el cobro.'): Promise<void> {
  await elegirSegmento(page, 2);
  await editorDelSegmento(page).fill(texto);
}

/** Lleva el título del panel al principio de la ventana. */
export async function irAlPanel(page: Page, p: Panel): Promise<void> {
  await titulo(page, p).evaluate((nodo) => nodo.scrollIntoView({ block: 'start' }));
}

/** Una respuesta de la API que el test fija: el estado, y el cuerpo que el módulo devuelve. */
export function responderConfiguracion(api: ApiFalsaMowaMes, respuestas: Array<{ estado: number; cuerpo?: unknown }>): void {
  api.respuestas.guardarConfiguracion = respuestas;
}

/**
 * Retiene la primera petición `metodo` que llegue a `patron` hasta que el test llame a `liberar`. Un `route` registrado
 * después del de la API falsa corre antes, y `fallback` pasa la petición a la API falsa cuando se libera.
 */
export async function retenerPeticion(
  page: Page,
  patron: string,
  metodo: string,
): Promise<{ llego: Promise<void>; liberar: () => void }> {
  let marcarLlego: () => void = () => undefined;
  const llego = new Promise<void>((resolver) => {
    marcarLlego = () => resolver();
  });
  let soltar: () => void = () => undefined;
  const suelta = new Promise<void>((resolver) => {
    soltar = () => resolver();
  });
  await page.route(patron, async (ruta) => {
    if (ruta.request().method() !== metodo) return ruta.fallback();
    marcarLlego();
    await suelta;
    return ruta.fallback();
  });
  return { llego, liberar: soltar };
}

/** Retiene el primer `PUT` de la configuración (el guardado de «Nombre» y de «Límites»). */
export const retenerPut = (page: Page): Promise<{ llego: Promise<void>; liberar: () => void }> =>
  retenerPeticion(page, '**/api/mowa-mes/configuracion', 'PUT');

/** Un 500 en el GET de la configuración, para la prueba de la pantalla que no pudo leerse. */
export async function fallarLecturaDeConfiguracion(page: Page): Promise<void> {
  await page.route('**/api/mowa-mes/configuracion', async (ruta) => {
    if (ruta.request().method() !== 'GET') return ruta.fallback();
    return json(ruta, 500, { detail: 'Error interno' });
  });
}

/** Las preguntas del navegador (alert, confirm, beforeunload) que la página hace. Las descarta para quedarse. */
export function vigilarPreguntas(page: Page): string[] {
  const tipos: string[] = [];
  page.on('dialog', (pregunta) => {
    tipos.push(pregunta.type());
    void pregunta.dismiss();
  });
  return tipos;
}

// ---- Medidas -----------------------------------------------------------------------------------------------------

/** Si el pie de un panel está pegado al borde inferior de la ventana (`position: sticky`, con su caja en el fondo). */
export async function pegadoAlBorde(page: Page, p: Panel): Promise<boolean> {
  const pie = pieDe(page, p);
  const posicion = await pie.evaluate((nodo) => getComputedStyle(nodo).position);
  const caja = await pie.boundingBox();
  const alto = page.viewportSize()?.height ?? 0;
  return posicion === 'sticky' && caja !== null && Math.abs(caja.y + caja.height - alto) <= TOLERANCIA_PX;
}

/** El pie no está fijo: sin cambios, no se pega. */
export const pieSinFijar = (page: Page, p: Panel): Promise<boolean> =>
  pieDe(page, p).evaluate((nodo) => {
    const posicion = getComputedStyle(nodo).position;
    return posicion !== 'sticky' && posicion !== 'fixed';
  });

/** El ancho que sobra de la página: 0 o menos si no hay desplazamiento lateral. */
export const desbordeHorizontal = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Tabula por el formulario de un panel desde su primer campo, con el pie fijo a la vista, y mide los focos. */
export async function tabularSinTapar(page: Page, p: Panel): Promise<number> {
  const selector = FORMULARIO[p];
  const antes = await page.evaluate((sel) => {
    const elementos = Array.from(
      document.querySelectorAll<HTMLElement>(`${sel} input, ${sel} select, ${sel} textarea, ${sel} button`),
    ).filter((el) => !el.closest('.pie-guardado') && !(el as HTMLButtonElement).disabled);
    elementos[0]?.focus();
    return elementos.length;
  }, selector);
  return recorrerSinTapar(page, 'Tab', Math.max(antes - 1, 0), pieDe(page, p), '.pie-guardado');
}

/** Axe con las reglas WCAG 2 A y AA, las mismas de `accesibilidad.spec.ts`. */
export async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS_AXE).analyze();
  expect(
    resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

/** Los bytes que el campo debe mostrar para un tamaño en bytes: el valor exacto en MB, con punto. */
export const textoMb = (bytes: number): string => String(bytes / BYTES_POR_MB);

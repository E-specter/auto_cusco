/**
 * Apoyo de las pruebas de aceptación de T-UX-2-CO-1 (`/columnas`, motor-texto-enriquecido-interfaz.md §15).
 *
 * Escrito desde el corte y la regla, sin leer la implementación. Los textos de cada idioma son los de la
 * tabla §15.5 y los de `columnas.*` que ya existían. Todos los datos son sintéticos.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, type Locator, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import {
  apiDefiniciones,
  contenidoSintetico,
  definicionFalsa,
  manejadorDefiniciones,
  type ApiFalsaDefiniciones,
  type DefinicionFalsa,
} from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

export const RUTA = '/columnas';
export const ALTO = 800;
export const ANCHO_MOVIL = 360;
export const ANCHO_ESCRITORIO = 1280;
/** El área táctil mínima que el corte pide para cada botón de la fila (criterio 11). */
export const MINIMO_TACTIL = 44;
/** Margen en píxeles para medidas que el navegador redondea. */
export const TOLERANCIA_PX = 2;
/** Con la tabla apilada, la celda ocupa casi todo el ancho de la pantalla. */
export const FRACCION_APILADA = 0.7;
export const ESTADO_INVALIDO = 400;
export const DOS = 2;
export const DOS_VERSIONES = 2;
/** Posición de cada columna de `COLUMNAS_BASE` y `COLUMNAS_CON_VACIA` (0 es la primera). */
export const TELEFONO = 0;
export const MENSAJE = 1;
export const VACIA = 2;
/** Botones de una fila: el resumen de Contenido y sus cinco acciones (Editar, subir, bajar, duplicar, quitar). */
export const BOTONES_DE_FILA = 6;
export const PREFIJO_DETALLE = 'cl-detalle-';
export const TEXTO_LARGO = 'MAYUSCULASQUENOCABENENUNRENGLONDELATABLAAPILADA';

type Version = DefinicionFalsa['versiones'][number];
type Columna = Version['contenido']['columnas'][number];
export type Nodos = Columna['expresion']['nodos'];
export type Idioma = 'es' | 'en';
export type Tema = 'light' | 'dark';

export const variable = (nombre: string): Nodos[number] => ({ tipo: 'variable', nombre, funciones: [], obligatoria: false });
export const texto = (valor: string): Nodos[number] => ({ tipo: 'texto', valor });

export interface ColumnaFalsa {
  nombre: string;
  nodos: Nodos;
  /** Variantes por segmento, cada una con su contenido. */
  variantes?: Array<{ segmento: string; nodos: Nodos }>;
}

export const COLUMNAS_BASE: ColumnaFalsa[] = [
  { nombre: 'telefono', nodos: [variable('telefono')] },
  { nombre: 'mensaje', nodos: [texto('Te recordamos tu cuota')] },
];

export const COLUMNAS_CON_VACIA: ColumnaFalsa[] = [...COLUMNAS_BASE, { nombre: 'vacia', nodos: [] }];

const SEGMENTACION: Version['contenido']['segmentacion'] = {
  criterio: {
    tipo: 'calculado',
    variable_dias: 'dias_atraso',
    tabla: [
      { clave: 'a', etiqueta: 'Tramo A', desde: null, hasta: null },
      { clave: 'b', etiqueta: 'Tramo B', desde: null, hasta: null },
    ],
  },
  politica: 'excluir',
};

/** Una definición guardada (id 1) con las columnas dadas en cada una de sus versiones. */
export function definicionCon(
  columnas: ColumnaFalsa[],
  opciones: { versiones?: number; segmentada?: boolean } = {},
): DefinicionFalsa {
  const { versiones = 1, segmentada = false } = opciones;
  const base = definicionFalsa({ id: 1, nombre: 'SMS preventivo', versiones });
  const [plantilla] = contenidoSintetico().columnas;
  const cols = columnas.map((c, orden) => ({
    ...plantilla,
    orden,
    nombre: c.nombre,
    expresion: { nodos: c.nodos },
    variantes: (c.variantes ?? []).map((v) => ({ segmento: v.segmento, expresion: { nodos: v.nodos } })),
  }));
  return {
    ...base,
    versiones: base.versiones.map((v) => ({
      ...v,
      contenido: { ...v.contenido, columnas: cols, segmentacion: segmentada ? SEGMENTACION : null },
    })),
  };
}

/**
 * Los textos de la pantalla en cada idioma (§15.5). `resumen` y los de acción llevan el nombre de la columna,
 * como el nombre accesible de cada control.
 */
export interface Textos {
  titulo: string;
  definicion: string;
  version: string;
  /** El resumen de la columna «mensaje» tal como lo ve quien la lee. */
  textoMensaje: string;
  resumen: (texto: string, nombre: string) => string;
  editar: (nombre: string) => string;
  cerrar: (nombre: string) => string;
  ver: (nombre: string) => string;
  subir: (nombre: string) => string;
  bajar: (nombre: string) => string;
  duplicar: (nombre: string) => string;
  quitar: (nombre: string) => string;
  agregarA: (nombre: string) => string;
  variantes: (n: number) => string;
  corto: { editar: string; cerrar: string; ver: string; agregar: string; vacio: string };
}

export const TEXTOS: Record<Idioma, Textos> = {
  es: {
    titulo: 'Columnas de carga',
    definicion: 'Definición guardada',
    version: 'Versión',
    textoMensaje: 'Texto: Te recordamos tu cuota',
    resumen: (texto, nombre) => `${texto}, contenido de ${nombre}`,
    editar: (nombre) => `Editar ${nombre}`,
    cerrar: (nombre) => `Cerrar ${nombre}`,
    ver: (nombre) => `Ver ${nombre}`,
    subir: (nombre) => `Subir ${nombre}`,
    bajar: (nombre) => `Bajar ${nombre}`,
    duplicar: (nombre) => `Duplicar ${nombre}`,
    quitar: (nombre) => `Quitar ${nombre}`,
    agregarA: (nombre) => `Agregar contenido a ${nombre}`,
    variantes: (n) => `${n} variantes`,
    corto: { editar: 'Editar', cerrar: 'Cerrar', ver: 'Ver', agregar: 'Agregar contenido', vacio: 'Sin contenido' },
  },
  en: {
    titulo: 'Load columns',
    definicion: 'Saved definition',
    version: 'Version',
    textoMensaje: 'Text: Te recordamos tu cuota',
    resumen: (texto, nombre) => `${texto}, content of ${nombre}`,
    editar: (nombre) => `Edit ${nombre}`,
    cerrar: (nombre) => `Close ${nombre}`,
    ver: (nombre) => `View ${nombre}`,
    subir: (nombre) => `Move ${nombre} up`,
    bajar: (nombre) => `Move ${nombre} down`,
    duplicar: (nombre) => `Duplicate ${nombre}`,
    quitar: (nombre) => `Remove ${nombre}`,
    agregarA: (nombre) => `Add content to ${nombre}`,
    variantes: (n) => `${n} variants`,
    corto: { editar: 'Edit', cerrar: 'Close', ver: 'View', agregar: 'Add content', vacio: 'No content' },
  },
};

/** Monta la API falsa y abre `/columnas` con el idioma y el tema pedidos. */
export async function abrir(
  page: Page,
  api: ApiFalsaDefiniciones,
  opciones: { idioma?: Idioma; tema?: Tema } = {},
): Promise<void> {
  const idioma = opciones.idioma ?? 'es';
  const tema = opciones.tema ?? 'light';
  await page.addInitScript(
    (ajuste: { idioma: string; tema: string }) => {
      localStorage.setItem('app:appearance', JSON.stringify({ language: ajuste.idioma, theme: ajuste.tema }));
    },
    { idioma, tema },
  );
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(api)];
  await montarApi(page, base);
  await page.goto(RUTA);
  await expect(page.getByRole('heading', { name: TEXTOS[idioma].titulo, level: 1 })).toBeVisible();
}

export interface Arranque {
  columnas?: ColumnaFalsa[];
  idioma?: Idioma;
  tema?: Tema;
  versiones?: number;
  segmentada?: boolean;
  /** La versión que se mira. Con dos o más, una que no es la vigente se ve en solo lectura. */
  version?: string;
}

/** Abre `/columnas` con la definición guardada 1 ya elegida (y su versión, si se pide). */
export async function arrancar(page: Page, arranque: Arranque = {}): Promise<void> {
  const idioma = arranque.idioma ?? 'es';
  const api = apiDefiniciones();
  api.definiciones.push(
    definicionCon(arranque.columnas ?? COLUMNAS_BASE, { versiones: arranque.versiones, segmentada: arranque.segmentada }),
  );
  await abrir(page, api, { idioma, tema: arranque.tema });
  await page.getByLabel(TEXTOS[idioma].definicion).selectOption('1');
  if (arranque.version !== undefined) {
    await page.getByLabel(TEXTOS[idioma].version, { exact: true }).selectOption(arranque.version);
  }
}

/** El resumen de Contenido de la columna en `indice` (0 es la primera). */
export const celdaContenido = (page: Page, indice: number): Locator =>
  page.locator('td[data-celda="contenido"] button').nth(indice);

/** «Editar» con la fila cerrada y «Cerrar» con la fila abierta: es el mismo control. */
export const botonAbrir = (page: Page, T: Textos, nombre: string): Locator =>
  page
    .getByRole('button', { name: T.editar(nombre), exact: true })
    .or(page.getByRole('button', { name: T.cerrar(nombre), exact: true }));

/** Las acciones de la fila de `nombre` (la caja que contiene «Editar»). */
export const accionesDe = (page: Page, T: Textos, nombre: string): Locator =>
  botonAbrir(page, T, nombre).locator('xpath=..').getByRole('button');

/** El color que la hoja de estilos da a un token, medido con una sonda en la propia página. */
export const colorDeToken = (page: Page, token: string): Promise<string> =>
  page.evaluate((nombre: string) => {
    const sonda = document.createElement('span');
    sonda.style.color = `var(${nombre})`;
    document.body.append(sonda);
    const color = getComputedStyle(sonda).color;
    sonda.remove();
    return color;
  }, token);

/** Los colores calculados del elemento y de sus descendientes: un texto puede llevar el color en un hijo. */
export const coloresDe = (loc: Locator): Promise<string[]> =>
  loc.evaluate((el: Element) => [el, ...Array.from(el.querySelectorAll('*'))].map((n) => getComputedStyle(n).color));

/** Una propiedad calculada del elemento. */
export const estiloDe = (loc: Locator, propiedad: string): Promise<string> =>
  loc.evaluate((el: Element, prop: string) => getComputedStyle(el).getPropertyValue(prop), propiedad);

/** Alguno del elemento o de sus descendientes tiene la propiedad con ese valor (un subrayado puede ir en un hijo). */
export const alguno = (loc: Locator, propiedad: string, valor: string): Promise<boolean> =>
  loc.evaluate(
    (el: Element, [prop, val]: string[]) =>
      [el, ...Array.from(el.querySelectorAll('*'))].some((n) => getComputedStyle(n).getPropertyValue(prop).includes(val)),
    [propiedad, valor],
  );

/** Si el elemento lleva todas esas clases. */
export const tieneClases = (loc: Locator, clases: string[]): Promise<boolean> =>
  loc.evaluate((el: Element, lista: string[]) => lista.every((c) => el.classList.contains(c)), clases);

/** El trazo de un icono en la página: el primer `path` del `svg` del botón. */
export const trazoDe = (svg: Locator): Promise<string> =>
  svg.evaluate((el: Element) => el.querySelector('path')?.getAttribute('d') ?? '');

/** El primer trazo del icono lucide que la página inlinea, leído del archivo que lo define (Icon.astro). */
export function primerTrazoDe(icono: string): string {
  const archivo = path.resolve('node_modules/lucide-static/icons', `${icono}.svg`);
  return readFileSync(archivo, 'utf8').split(' d="')[1].split('"')[0];
}

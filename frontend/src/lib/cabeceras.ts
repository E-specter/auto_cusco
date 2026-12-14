/**
 * The headers that changed between two versions (V-9), drawn as DOM. The backend decides what counts as
 * added, removed or renamed, and whether only the order changed; this only reads and lays it out.
 *
 * Every header goes in as text, as the file spells it, in the mono face.
 */
import type { ComparacionCabeceras } from './api';
import { t } from './i18n';

const GRUPOS = ['agregadas', 'quitadas'] as const;

/**
 * The names between « · », with a no-break space before each dot: a line can only break after it, so a
 * « · » never opens a line at 360 px.
 */
const SEPARADOR = ' · ';

// The two markers of the sentence, kept by the split: "{antes} pasó a {ahora}" holds both; "Agregadas ({n})" none.
const MARCAS = /(\{antes\}|\{ahora\})/;

export interface ParteDeRenombrada {
  texto: string;
  /** A header name (drawn in mono) or the sentence around it. */
  nombre: boolean;
}

/** The sentence «{antes} pasó a {ahora}» cut into its names and its words, in the order the language says them. */
export function partesDeRenombrada(plantilla: string, antes: string, ahora: string): ParteDeRenombrada[] {
  return plantilla
    .split(MARCAS)
    .filter((parte) => parte !== '')
    .map((parte) => {
      if (parte === '{antes}') return { texto: antes, nombre: true };
      if (parte === '{ahora}') return { texto: ahora, nombre: true };
      return { texto: parte, nombre: false };
    });
}

function nombre(texto: string): HTMLSpanElement {
  const nodo = document.createElement('span');
  nodo.className = 'mono cabeceras__nombre';
  nodo.textContent = texto;
  return nodo;
}

function grupo(clave: string, n: number, contenido: HTMLElement): HTMLElement {
  const bloque = document.createElement('div');
  bloque.className = 'cabeceras__grupo';
  bloque.dataset.cabecerasGrupo = clave;
  const etiqueta = document.createElement('p');
  etiqueta.className = 'cabeceras__etiqueta';
  etiqueta.textContent = t(`console.cabeceras.${clave}`, { n });
  bloque.append(etiqueta, contenido);
  return bloque;
}

function listaSeparada(nombres: string[]): HTMLElement {
  const lista = document.createElement('p');
  lista.className = 'cabeceras__lista';
  nombres.forEach((texto, indice) => {
    if (indice > 0) lista.append(SEPARADOR);
    lista.append(nombre(texto));
  });
  return lista;
}

function listaDeRenombradas(renombradas: ComparacionCabeceras['renombradas']): HTMLElement {
  const lista = document.createElement('ul');
  lista.className = 'cabeceras__lista cabeceras__renombradas';
  const plantilla = t('console.cabeceras.renombrada');
  renombradas.forEach(({ antes, ahora }) => {
    const linea = document.createElement('li');
    partesDeRenombrada(plantilla, antes, ahora).forEach((parte) =>
      linea.append(parte.nombre ? nombre(parte.texto) : parte.texto),
    );
    lista.append(linea);
  });
  return lista;
}

/**
 * What changed, or `null` when nothing did: the three groups (only the ones with something), or the line
 * that says only the order moved. The order is never mentioned next to groups.
 */
export function pintarDetalle(comparacion: ComparacionCabeceras): HTMLElement | null {
  const grupos = [
    ...GRUPOS.filter((clave) => comparacion[clave].length > 0).map((clave) =>
      grupo(clave, comparacion[clave].length, listaSeparada(comparacion[clave])),
    ),
    ...(comparacion.renombradas.length > 0
      ? [grupo('renombradas', comparacion.renombradas.length, listaDeRenombradas(comparacion.renombradas))]
      : []),
  ];

  if (grupos.length === 0 && comparacion.solo_orden) {
    const linea = document.createElement('p');
    linea.className = 'muted';
    linea.textContent = t('console.cabeceras.soloOrden');
    return linea;
  }
  if (grupos.length === 0) return null;

  const detalle = document.createElement('div');
  detalle.className = 'cabeceras__grupos';
  detalle.append(...grupos);
  return detalle;
}

/** One comparison of the summary: its title and what changed, or the muted line when nothing did. */
export function pintarComparacion(comparacion: ComparacionCabeceras, titulo: string): HTMLElement {
  const bloque = document.createElement('div');
  bloque.className = 'cabeceras__frente';
  const encabezado = document.createElement('p');
  encabezado.className = 'cabeceras__frente-titulo';
  encabezado.textContent = titulo;

  const iguales = document.createElement('p');
  iguales.className = 'muted';
  iguales.textContent = t('console.cabeceras.iguales');

  bloque.append(encabezado, pintarDetalle(comparacion) ?? iguales);
  return bloque;
}

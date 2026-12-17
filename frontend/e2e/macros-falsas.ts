/**
 * The rule of the backend that turns the message of the editor into plain text with `[$MACROn$]` and the columns that adds (`resolver_macros`,
 * T-WM-B11), written once for the fake API and for the tests that compare it with the notice of the editor. A pure function: no network, no browser.
 *
 * - `macroN` and `[whatsapp]` pass as they are.
 * - Any other variable goes to the first column whose only content is exactly that variable (same functions and same mark of required: no
 *   mark and `obligatoria: false` are the same), with no variants and no default value; with none, it is a new column at the end (`macro` = its position without the number, `columna` = macro + 1, the number being the 1).
 * - A variable repeated in the same message reuses the column it just added, and that is not «reusada»: only the columns the definition already had.
 */
// No import from `src/`: the loader of Playwright cannot read the dictionaries (JSON) those modules bring in.
/** WhatsMKT takes up to this many macros per message (RF-WM-47); the same number as `MAXIMO_MACROS` of the app. */
export const MAXIMO_MACROS = 5;
const PREFIJO_MACRO = 'macro';

/** The `n` of `macroN` written by hand, or `null` when the name is not one (`macro3` is 3, `macro0` and `macrofoo` are not). */
function numeroDeMacro(nombre: string): number | null {
  const n = Number(nombre.slice(PREFIJO_MACRO.length));
  return nombre.startsWith(PREFIJO_MACRO) && Number.isInteger(n) && n > 0 ? n : null;
}

/** A variable with its functions, as a node of the expression carries it. */
export interface PiezaFalsa {
  nombre: string;
  funciones: unknown[];
  /** The mark of required of the node; absent is `false`. */
  obligatoria?: boolean;
}

/** A column after the number: its label and what it holds (`null`: a compound column, which no variable reuses). */
export interface ColumnaFalsa {
  etiqueta: string | null;
  pieza: PiezaFalsa | null;
}

export type NodoPedido = { tipo: 'texto'; valor: string } | { tipo: 'variable'; nombre: string; funciones?: unknown[]; obligatoria?: boolean };

export interface ColumnaDeResumenFalsa {
  macro: number;
  columna: number;
  etiqueta: string | null;
}

export interface ResueltoFalso {
  texto: string;
  /** The definition's columns with the new ones at the end. */
  columnas: ColumnaFalsa[];
  nuevas: ColumnaDeResumenFalsa[];
  reusadas: ColumnaDeResumenFalsa[];
  /** How many different macros the text uses, `macroN` written by hand included. */
  macros: number;
}

const MARCADOR_WHATSAPP = '[whatsapp]';
const VARIABLE_WHATSAPP = 'whatsapp';

const claveDe = (pieza: PiezaFalsa): string => JSON.stringify([pieza.nombre, pieza.funciones, Boolean(pieza.obligatoria)]);
const mismaPieza = (a: PiezaFalsa, b: PiezaFalsa): boolean => claveDe(a) === claveDe(b);

/** What saving `nodos` does to `columnas`; `etiquetas` is the label of each new column by the index of its node. */
export function resolverMacrosFalso(columnas: readonly ColumnaFalsa[], nodos: readonly NodoPedido[], etiquetas: Readonly<Record<string, string>> = {}): ResueltoFalso {
  const originales = columnas.length;
  const actuales = [...columnas];
  const nuevas: ColumnaDeResumenFalsa[] = [];
  const reusadas = new Map<number, ColumnaDeResumenFalsa>();
  const usadas = new Set<number>();
  const partes = nodos.map((nodo, indice) => {
    if (nodo.tipo === 'texto') return nodo.valor;
    if (nodo.nombre === VARIABLE_WHATSAPP) return MARCADOR_WHATSAPP;
    const escrita = numeroDeMacro(nodo.nombre);
    if (escrita !== null) {
      usadas.add(escrita);
      return `[$MACRO${escrita}$]`;
    }
    const pieza: PiezaFalsa = { nombre: nodo.nombre, funciones: nodo.funciones ?? [], ...(nodo.obligatoria ? { obligatoria: true } : {}) };
    const lugar = actuales.findIndex((columna) => columna.pieza !== null && mismaPieza(columna.pieza, pieza));
    // `macro` is the place of the column without the number, so the first of the list is the macro 1.
    const macro = lugar < 0 ? actuales.length + 1 : lugar + 1;
    if (lugar < 0) {
      const etiqueta = etiquetas[String(indice)] ?? null;
      actuales.push({ etiqueta, pieza });
      nuevas.push({ macro, columna: macro + 1, etiqueta });
    } else if (macro <= originales && !reusadas.has(macro)) {
      reusadas.set(macro, { macro, columna: macro + 1, etiqueta: actuales[lugar].etiqueta });
    }
    usadas.add(macro);
    return `[$MACRO${macro}$]`;
  });
  return { texto: partes.join(''), columnas: actuales, nuevas, reusadas: [...reusadas.values()], macros: usadas.size };
}

/** True when the text has more macros than WhatsMKT takes (the backend refuses the message with `demasiadas_macros`). */
export const pasaDelTope = (resuelto: Pick<ResueltoFalso, 'macros'>): boolean => resuelto.macros > MAXIMO_MACROS;

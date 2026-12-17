/**
 * The macros of a WhatsMKT message with the variables of the portfolio and their functions (T-WM-F5, docs/whatsmkt-interfaz.md §17.3 to §17.5).
 *
 * The saved message stays plain text with `[$MACROn$]` (RF-WM-17); the editor works with an expression whose pills are the variables of the
 * portfolio, and the backend turns each one into the macro of a column of the default definition that carries exactly that, or into a new
 * column (`resolver_macros`, RF-WM-46). Everything here is the client's reading of that rule, so the editor can say what saving will do
 * (the number each pill shows, the notice after a change, the count against the limit of 5): a test compares it with the backend's summary,
 * because the notice and the summary can never say different things.
 *
 * Pure: no DOM, no `fetch`. Two numbers are never mixed: `macro` is the `n` of `[$MACROn$]` in the definition, and `columna` is its position
 * in the load columns, counting `número` as the first (`macro + 1`); the notices and the summary talk about `columna`.
 */

import { resumenFunciones } from './editor-texto';
import type { Expresion, LlamadaFuncion, Nodo } from './expresion';
import { largoDelMensaje, partesDeLaVista, type ParteDeLaVista } from './whatsmkt-mensaje';
import { VARIABLE_WHATSAPP, expresionDeMensaje, numeroDeMacro, textoDeMensaje } from './whatsmkt-mensaje-expresion';

/** A function of a pill, with its arguments. */
export type Funcion = LlamadaFuncion;
export type NodoVariable = Extract<Nodo, { tipo: 'variable' }>;
type VariableConFunciones = { nombre: string; funciones: readonly Funcion[]; obligatoria?: boolean };

/** What WhatsMKT admits in one message (RF-WM-47). */
export const MAXIMO_MACROS = 5;

/** A macro of the saved default definition. */
export interface MacroDeDefinicion {
  /** The `n` of `[$MACROn$]` in the definition. */
  macro: number;
  /** Its position in the load columns, counting `número` as the first (`macro + 1`). */
  columna: number;
  etiqueta: string | null;
  /** The variable with its functions and its mark of required when the column is reusable (a direct variable, no text and no fixed value); `null` otherwise. */
  variable: { nombre: string; funciones: Funcion[]; obligatoria?: boolean } | null;
}

export type Aviso =
  | { clave: 'whatsmkt.aviso.reusa'; n: number; expresion: NodoVariable }
  | { clave: 'whatsmkt.aviso.nueva'; expresion: NodoVariable }
  | { clave: 'whatsmkt.aviso.repetida'; expresion: NodoVariable }
  | { clave: 'whatsmkt.aviso.quitada'; n: number; expresion: NodoVariable }
  | { clave: 'whatsmkt.aviso.sexta'; n: number };

export type AvisoDelCambio = Aviso | { clave: 'whatsmkt.aviso.anterior'; n: number };

// ---- What a pill is --------------------------------------------------------------------------------------------

/** What makes two variables the same column: the variable, its functions in order with their arguments, and the mark of required (no mark is `false`: the backend compares the whole node). */
const claveDe = (variable: VariableConFunciones): string =>
  JSON.stringify([variable.nombre, variable.funciones.map((f) => [f.nombre, f.args]), Boolean(variable.obligatoria)]);

const esVariable = (nodo: Nodo): nodo is NodoVariable => nodo.tipo === 'variable';
/** The variables of an expression that are macros or columns to be: not the link of WhatsApp, which is no column. */
const piezasDe = (expresion: Expresion): NodoVariable[] => expresion.nodos.filter(esVariable).filter((nodo) => nodo.nombre !== VARIABLE_WHATSAPP);

/** The saved column that carries exactly this variable with these functions, the one of the lowest macro; `null` when a new one goes. */
export function columnaQueReusa(variable: VariableConFunciones, macros: readonly MacroDeDefinicion[]): MacroDeDefinicion | null {
  const clave = claveDe(variable);
  const iguales = macros.filter((macro) => macro.variable !== null && claveDe(macro.variable) === clave);
  return iguales.reduce<MacroDeDefinicion | null>((menor, macro) => (menor === null || macro.macro < menor.macro ? macro : menor), null);
}

/** The saved macro a piece stands for: the one it names (`macroN`) or the one that is already the column of its variable; `null` for a pending one. */
export function macroGuardada(nodo: NodoVariable, macros: readonly MacroDeDefinicion[]): MacroDeDefinicion | null {
  const escrita = numeroDeMacro(nodo.nombre);
  return escrita === null ? columnaQueReusa(nodo, macros) : (macros.find((macro) => macro.macro === escrita) ?? null);
}

/**
 * Who a piece is in the message: a saved macro by its number (so `macro3` and the pill of its column are the same), a pending one by its
 * expression. Two pieces with the same identity are the same macro for the count, the numbering and the «repeated» notice.
 */
function identidad(nodo: NodoVariable, macros: readonly MacroDeDefinicion[]): string {
  const escrita = numeroDeMacro(nodo.nombre);
  if (escrita !== null) return `macro:${escrita}`;
  const guardada = columnaQueReusa(nodo, macros);
  return guardada ? `macro:${guardada.macro}` : `pendiente:${claveDe(nodo)}`;
}

/** Per node of the expression: its number in the file (order of appearance, from 1), or `null` for text, `[whatsapp]` and a macro the definition lacks. */
export function numerosPorAparicion(expresion: Expresion, macros: readonly MacroDeDefinicion[]): (number | null)[] {
  const numeros = new Map<string, number>();
  return expresion.nodos.map((nodo) => {
    if (!esVariable(nodo) || nodo.nombre === VARIABLE_WHATSAPP) return null;
    const escrita = numeroDeMacro(nodo.nombre);
    if (escrita !== null && !macros.some((macro) => macro.macro === escrita)) return null;
    const id = identidad(nodo, macros);
    if (!numeros.has(id)) numeros.set(id, numeros.size + 1);
    return numeros.get(id) ?? null;
  });
}

/** The distinct macros of the message: the saved ones by number, the pending ones by expression; `[whatsapp]` is none. */
export function contarMacros(expresion: Expresion, macros: readonly MacroDeDefinicion[]): number {
  return new Set(piezasDe(expresion).map((nodo) => identidad(nodo, macros))).size;
}

/** The variables of the portfolio that have no column yet: the ones saving adds to the definition, with the index of their node in the expression. */
export function pendientesDelMensaje(expresion: Expresion, macros: readonly MacroDeDefinicion[]): Array<{ nodo: number; pieza: NodoVariable }> {
  return expresion.nodos.flatMap((nodo, indice) =>
    esVariable(nodo) && nodo.nombre !== VARIABLE_WHATSAPP && numeroDeMacro(nodo.nombre) === null && columnaQueReusa(nodo, macros) === null ? [{ nodo: indice, pieza: nodo }] : [],
  );
}

/**
 * The text the message has today: every piece that already has a column is its `[$MACROn$]` (the pill of a reusable column and the macro written by
 * number alike) and `[whatsapp]` stays. A pending piece has no number yet and says nothing: saving asks the backend, which adds its column.
 * With `conPendientes`, each pending piece is the marker the save would write (`resolver_macros`): the first distinct one is the next after the
 * definition's last macro, the second the one after that, and a repeated one the same; that is the text the counter measures.
 */
export function textoDeColumnas(expresion: Expresion, macros: readonly MacroDeDefinicion[], conPendientes = false): string {
  const numerosDeLasPendientes = new Map<string, number>();
  return textoDeMensaje({
    nodos: expresion.nodos.map((nodo): Nodo => {
      if (!esVariable(nodo) || nodo.nombre === VARIABLE_WHATSAPP) return nodo;
      const guardada = macroGuardada(nodo, macros);
      if (guardada) return { tipo: 'variable', nombre: `macro${guardada.macro}`, funciones: [] };
      if (!conPendientes || numeroDeMacro(nodo.nombre) !== null) return nodo;
      const clave = claveDe(nodo);
      if (!numerosDeLasPendientes.has(clave)) numerosDeLasPendientes.set(clave, macros.length + numerosDeLasPendientes.size + 1);
      return { tipo: 'variable', nombre: `macro${numerosDeLasPendientes.get(clave)}`, funciones: [] };
    }),
  });
}

/** The length of the message as it will be saved (RF-WM-26, DU-WM-3): its text, each pill as its `[$MACROn$]`, the pending ones too, and `[whatsapp]` as 26. */
export function largoGuardado(expresion: Expresion, macros: readonly MacroDeDefinicion[]): number {
  return largoDelMensaje(textoDeColumnas(expresion, macros, true));
}

// ---- The notice after a change ---------------------------------------------------------------------------------

/** What is in `a` and not in `b`, piece by piece (one `b` takes away one `a`): what an edit added or removed. */
function restantes(a: readonly NodoVariable[], b: readonly NodoVariable[]): NodoVariable[] {
  const disponibles = b.map(claveDe);
  return a.filter((nodo) => {
    const lugar = disponibles.indexOf(claveDe(nodo));
    if (lugar < 0) return true;
    disponibles.splice(lugar, 1);
    return false;
  });
}

/** Whether an edit added or removed a macro (a piece, or the same piece with other functions): typing text, the link of WhatsApp and moving pieces are not. */
export function cambiaronLasMacros(antes: Expresion, despues: Expresion): boolean {
  const piezasAntes = piezasDe(antes);
  const piezasDespues = piezasDe(despues);
  return restantes(piezasDespues, piezasAntes).length > 0 || restantes(piezasAntes, piezasDespues).length > 0;
}

/**
 * What to say after a change of the expression (§17.4 and §17.5), or nothing. A new piece says what saving will do with it (it uses a
 * column, adds one, or repeats one of this message); a changed one says that too and that the column it left does not change; the last
 * piece of a saved column that goes says the column stays. Typing text, moving pieces and the link of WhatsApp say nothing, and a macro
 * written by number creates no column. `n` is always the `columna`, never the `macro`.
 */
export function avisosDelCambio(antes: Expresion, despues: Expresion, macros: readonly MacroDeDefinicion[]): AvisoDelCambio[] {
  const piezasAntes = piezasDe(antes);
  const piezasDespues = piezasDe(despues);
  const agregadas = restantes(piezasDespues, piezasAntes);
  const quitadas = restantes(piezasAntes, piezasDespues);
  if (agregadas.length === 0 && quitadas.length === 0) return [];

  const total = contarMacros(despues, macros);
  if (total > MAXIMO_MACROS) return [{ clave: 'whatsmkt.aviso.sexta', n: total }];

  // What the message already had, and then what each new piece brings: the second of two equal ones repeats the first.
  const vistas = new Set(piezasAntes.map((pieza) => identidad(pieza, macros)));
  const avisos: AvisoDelCambio[] = agregadas.flatMap((pieza): AvisoDelCambio[] => {
    const id = identidad(pieza, macros);
    const yaEsta = vistas.has(id);
    vistas.add(id);
    // A macro written by number creates no column: it says nothing.
    if (numeroDeMacro(pieza.nombre) !== null) return [];
    if (yaEsta) return [{ clave: 'whatsmkt.aviso.repetida', expresion: pieza }];
    const guardada = columnaQueReusa(pieza, macros);
    return [guardada ? { clave: 'whatsmkt.aviso.reusa', n: guardada.columna, expresion: pieza } : { clave: 'whatsmkt.aviso.nueva', expresion: pieza }];
  });
  const columnasQueSeFueron = quitadas.flatMap((pieza) => {
    const guardada = macroGuardada(pieza, macros);
    return guardada ? [{ pieza, guardada }] : [];
  });
  // A changed piece leaves its column as it was; a removed one, if it was the last of its column, says the column stays.
  columnasQueSeFueron.forEach(({ pieza, guardada }) => {
    if (agregadas.length > 0) avisos.push({ clave: 'whatsmkt.aviso.anterior', n: guardada.columna });
    else if (!piezasDespues.some((otra) => identidad(otra, macros) === identidad(pieza, macros))) {
      avisos.push({ clave: 'whatsmkt.aviso.quitada', n: guardada.columna, expresion: pieza });
    }
  });
  return avisos;
}

// ---- Opening a saved message -----------------------------------------------------------------------------------

/** The saved text as the expression of the editor: each reusable `[$MACROn$]` is the pill of its variable with its functions. Nothing is written. */
export function expresionConColumnas(texto: string, macros: readonly MacroDeDefinicion[]): Expresion {
  return {
    nodos: expresionDeMensaje(texto).nodos.map((nodo) => {
      if (!esVariable(nodo) || numeroDeMacro(nodo.nombre) === null) return nodo;
      const variable = macros.find((macro) => `macro${macro.macro}` === nodo.nombre)?.variable;
      return variable ? { tipo: 'variable', nombre: variable.nombre, funciones: structuredClone(variable.funciones), ...(variable.obligatoria ? { obligatoria: true } : {}) } : nodo;
    }),
  };
}

/**
 * What `piezaAlInsertar` of the editor answers when the person chooses a macro in «Columnas del archivo»: a reusable column enters as the pill of its
 * variable, with its functions and its mark, a copy, as when a saved message is opened (§17.2); anything else (a compound column, a macro the definition
 * lacks, a variable of the portfolio, the link) is `null` and the chosen variable enters as it is.
 */
export function piezaDeMacro(nombre: string, macros: readonly MacroDeDefinicion[]): NodoVariable | null {
  const escrita = numeroDeMacro(nombre);
  const variable = escrita === null ? undefined : macros.find((macro) => macro.macro === escrita)?.variable;
  return variable
    ? { tipo: 'variable', nombre: variable.nombre, funciones: structuredClone(variable.funciones), ...(variable.obligatoria ? { obligatoria: true } : {}) }
    : null;
}

/**
 * «Así lo verá el cliente» with the pieces that have no column yet (§17.13): each one is its name between brackets and muted, in its place (the form of
 * «(sin WhatsApp configurado)»), never a value of the example, which comes from another record. The rest is the preview of always.
 */
export function partesDeLaVistaConPendientes(
  expresion: Expresion,
  macros: readonly MacroDeDefinicion[],
  valoresDeLaFila: ReadonlyArray<string | null>,
  whatsapp: string | null,
  sinWhatsapp: string,
  nombreDeLaPieza: (pieza: NodoVariable) => string,
): ParteDeLaVista[] {
  const pendientes = new Set(pendientesDelMensaje(expresion, macros).map(({ nodo }) => nodo));
  const partes: ParteDeLaVista[] = [];
  let tramo: Nodo[] = [];
  const cerrarTramo = (): void => {
    if (tramo.length > 0) partes.push(...partesDeLaVista(textoDeColumnas({ nodos: tramo }, macros), valoresDeLaFila, whatsapp, sinWhatsapp));
    tramo = [];
  };
  expresion.nodos.forEach((nodo, indice) => {
    if (!pendientes.has(indice) || !esVariable(nodo)) {
      tramo.push(nodo);
      return;
    }
    cerrarTramo();
    partes.push({ texto: `(${nombreDeLaPieza(nodo)})`, apagado: true });
  });
  cerrarTramo();
  return partes;
}

/** The columns of a saved definition as macros: the first is the number (fixed), and the others are numbered from 1 by position (RF-WM-11). */
export function macrosDeLaDefinicionGuardada(
  columnas: ReadonlyArray<{
    expresion: { nodos: ReadonlyArray<Nodo> };
    variantes: readonly unknown[];
    valor_por_defecto: string | null;
    etiqueta: string | null;
  }>,
): MacroDeDefinicion[] {
  return columnas.slice(1).map((columna, indice) => {
    const [unica, ...resto] = columna.expresion.nodos;
    const reusable = unica !== undefined && esVariable(unica) && resto.length === 0 && columna.variantes.length === 0 && columna.valor_por_defecto === null;
    const macro = indice + 1;
    return {
      macro,
      columna: macro + 1,
      etiqueta: columna.etiqueta?.trim() ? columna.etiqueta.trim() : null,
      variable: reusable ? { nombre: unica.nombre, funciones: structuredClone(unica.funciones), ...(unica.obligatoria ? { obligatoria: true } : {}) } : null,
    };
  });
}

/**
 * The name of a pill the way a screen reader gets it and the way the column is labelled (§13.5 of the engine, §17.4): the name of the variable
 * and each of its functions, «Nombres del titular, mayúsculas, primeros caracteres 8». Without «Abre sus funciones»: that belongs to the pill.
 */
export function nombreAccesibleDePieza(
  pieza: NodoVariable,
  nombreVariable: (nombre: string) => string,
  nombreFuncion: (nombre: string) => string,
): string {
  const funciones = pieza.funciones.map((funcion) => resumenFunciones([funcion], nombreFuncion, nombreVariable));
  return [nombreVariable(pieza.nombre), ...funciones].join(', ');
}

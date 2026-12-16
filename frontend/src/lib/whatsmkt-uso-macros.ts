/**
 * Which messages use each macro of the default definition (T-WM-F6, docs/whatsmkt-interfaz.md §17.8).
 *
 * `GET /whatsmkt/mensajes/uso-macros` says, per `n`, the messages that carry `[$MACROn$]`; the `n` is a POSITION, so it only means something
 * against the definition the screen shows (the saved one): the rows are the macros of that definition, in its order, and an `n` it does not have
 * gives no row. Pure: the words are the screen's.
 */

import type { components } from './contrato-api';
import { nombreAccesibleDePieza, type MacroDeDefinicion } from './whatsmkt-mensaje-macros';

export type UsoMacros = components['schemas']['UsoMacroWhatsmktRespuesta'];
export type MensajeDeUso = components['schemas']['MensajeUsoMacroWhatsmktRespuesta'];

export interface FilaDeUso {
  /** The `n` of `[$MACROn$]`, as the definition numbers it. */
  n: number;
  /**
   * What names the column after «MACROn ·»: its label, else (a column that is one variable alone) the name its pill has, else `null` and
   * the row is the marker alone, as the catalogue of the editor calls it.
   */
  etiqueta: string | null;
  /** In the order the API gives them, enabled or not. */
  mensajes: MensajeDeUso[];
}

export function filasDeUsoDeMacros(
  macros: readonly MacroDeDefinicion[],
  uso: readonly UsoMacros[],
  nombreVariable: (nombre: string) => string,
  nombreFuncion: (nombre: string) => string,
): FilaDeUso[] {
  return macros.map((macro) => ({
    n: macro.macro,
    etiqueta: macro.etiqueta ?? (macro.variable ? nombreAccesibleDePieza({ tipo: 'variable', ...macro.variable }, nombreVariable, nombreFuncion) : null),
    mensajes: uso.find((entrada) => entrada.n === macro.macro)?.mensajes ?? [],
  }));
}

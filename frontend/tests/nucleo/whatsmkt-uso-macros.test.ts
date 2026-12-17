import { describe, expect, it } from 'vitest';

import type { MacroDeDefinicion } from '../../src/lib/whatsmkt-mensaje-macros';
import { filasDeUsoDeMacros } from '../../src/lib/whatsmkt-uso-macros';

const UNO = 1;
const TRES = 3;
const SIETE = 7;

// The example of the corte: titular (1, labelled), a reusable column without label (2), and a compound one without label (3).
const MACROS: MacroDeDefinicion[] = [
  { macro: UNO, columna: 2, etiqueta: 'Nombres del titular', variable: { nombre: 'titular', funciones: [] } },
  { macro: 2, columna: TRES, etiqueta: null, variable: { nombre: 'cuota', funciones: [{ nombre: 'mayusculas', args: [] }] } },
  { macro: TRES, columna: 4, etiqueta: null, variable: null },
];
const nombreVariable = (nombre: string): string => `V:${nombre}`;
const nombreFuncion = (nombre: string): string => `F:${nombre}`;
const mensaje = (id: number, nombre: string, deshabilitado = false) => ({ id, nombre, deshabilitado });

describe('filasDeUsoDeMacros', () => {
  it('da una fila por macro de la definición, en su orden, con los mensajes de su n', () => {
    const uso = [
      { n: TRES, mensajes: [mensaje(UNO, 'Preventivo')] },
      { n: UNO, mensajes: [mensaje(UNO, 'Preventivo'), mensaje(2, 'Tramo 1 a 8', true)] },
    ];

    const filas = filasDeUsoDeMacros(MACROS, uso, nombreVariable, nombreFuncion);

    expect(filas.map((f) => f.n)).toEqual([UNO, 2, TRES]);
    expect(filas[0].mensajes.map((m) => m.nombre)).toEqual(['Preventivo', 'Tramo 1 a 8']);
    expect(filas[0].mensajes.map((m) => m.deshabilitado)).toEqual([false, true]);
    expect(filas[1].mensajes).toEqual([]);
    expect(filas[2].mensajes.map((m) => m.nombre)).toEqual(['Preventivo']);
  });

  it('un n del uso que la definición no tiene no da fila', () => {
    const filas = filasDeUsoDeMacros(MACROS, [{ n: SIETE, mensajes: [mensaje(UNO, 'Huérfano')] }], nombreVariable, nombreFuncion);

    expect(filas.map((f) => f.n)).toEqual([UNO, 2, TRES]);
    expect(filas.every((f) => f.mensajes.length === 0)).toBe(true);
  });

  it('nombra con la etiqueta; sin etiqueta, una reusable por el nombre de su pieza y una compuesta por nada', () => {
    const filas = filasDeUsoDeMacros(MACROS, [], nombreVariable, nombreFuncion);

    expect(filas[0].etiqueta).toBe('Nombres del titular');
    expect(filas[1].etiqueta).toBe('V:cuota, f:mayusculas');
    expect(filas[2].etiqueta).toBeNull();
  });
});

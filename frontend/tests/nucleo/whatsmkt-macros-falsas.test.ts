/**
 * The rule of the backend written in `e2e/macros-falsas.ts` (what the fake API answers) and the notice of the editor (`avisosDelCambio`) say the
 * same thing: the column a new piece reuses, the ones it adds. If they drifted, a spec would pass against a fake that tells the person one thing
 * while the editor said another. Every value is invented.
 */
import { describe, expect, it } from 'vitest';

import { resolverMacrosFalso, type ColumnaFalsa, type NodoPedido } from '../../e2e/macros-falsas';
import type { Expresion, LlamadaFuncion } from '../../src/lib/expresion';
import { avisosDelCambio, type MacroDeDefinicion } from '../../src/lib/whatsmkt-mensaje-macros';

const DOS = 2;
const TRES = 3;
const CUATRO = 4;
const MAYUSCULAS: LlamadaFuncion = { nombre: 'mayusculas', args: [] };

// The definition of the fake: the titular in the macro 1 (column 2) and the saldo in the macro 2 (column 3).
const COLUMNAS: ColumnaFalsa[] = [
  { etiqueta: 'Nombres del titular', pieza: { nombre: 'titular', funciones: [] } },
  { etiqueta: null, pieza: { nombre: 'saldo_capital_pendiente', funciones: [] } },
];
const DEFINICION: MacroDeDefinicion[] = COLUMNAS.map((columna, indice) => ({
  macro: indice + 1,
  columna: indice + DOS,
  etiqueta: columna.etiqueta,
  variable: columna.pieza ? { nombre: columna.pieza.nombre, funciones: [] } : null,
}));

const texto = (valor: string): NodoPedido => ({ tipo: 'texto', valor });
const variable = (nombre: string, funciones: LlamadaFuncion[] = []): NodoPedido => ({ tipo: 'variable', nombre, funciones });
const comoExpresion = (nodos: NodoPedido[]): Expresion =>
  ({ nodos: nodos.map((nodo) => (nodo.tipo === 'texto' ? nodo : { ...nodo, funciones: nodo.funciones ?? [], obligatoria: Boolean(nodo.obligatoria) })) }) as unknown as Expresion;

const CASOS: ReadonlyArray<{ nombre: string; nodos: NodoPedido[]; reusadas: number[]; nuevas: number }> = [
  { nombre: 'el saldo reusa la columna 3', nodos: [texto('Saldo '), variable('saldo_capital_pendiente')], reusadas: [TRES], nuevas: 0 },
  { nombre: 'la cuota es una columna nueva', nodos: [texto('Cuota '), variable('monto_cuota')], reusadas: [], nuevas: 1 },
  { nombre: 'la cuota dos veces: una nueva y la segunda la repite', nodos: [variable('monto_cuota'), texto(' y '), variable('monto_cuota')], reusadas: [], nuevas: 1 },
  { nombre: 'una mezcla de reusa y nueva', nodos: [variable('titular'), texto(' '), variable('monto_cuota')], reusadas: [DOS], nuevas: 1 },
  { nombre: 'el titular con una función no reusa la columna 2', nodos: [variable('titular', [MAYUSCULAS])], reusadas: [], nuevas: 1 },
];

describe('la regla de la API falsa y el aviso del editor dicen lo mismo', () => {
  CASOS.forEach((caso) => {
    it(caso.nombre, () => {
      const resuelto = resolverMacrosFalso(COLUMNAS, caso.nodos);
      const avisos = avisosDelCambio(comoExpresion([]), comoExpresion(caso.nodos), DEFINICION);

      expect(resuelto.reusadas.map((columna) => columna.columna)).toEqual(caso.reusadas);
      expect(resuelto.nuevas).toHaveLength(caso.nuevas);
      expect(avisos.flatMap((aviso) => (aviso.clave === 'whatsmkt.aviso.reusa' ? [aviso.n] : []))).toEqual(caso.reusadas);
      expect(avisos.filter((aviso) => aviso.clave === 'whatsmkt.aviso.nueva')).toHaveLength(caso.nuevas);
    });
  });

  it('una columna nueva es la macro siguiente a las que hay, y su columna es la macro más uno', () => {
    const resuelto = resolverMacrosFalso(COLUMNAS, [variable('monto_cuota')], { '0': 'Monto de la cuota' });

    expect(resuelto.texto).toBe('[$MACRO3$]');
    expect(resuelto.nuevas).toEqual([{ macro: TRES, columna: CUATRO, etiqueta: 'Monto de la cuota' }]);
    expect(resuelto.columnas).toHaveLength(TRES);
  });

  it('macroN y [whatsapp] pasan tal cual y no agregan nada', () => {
    const resuelto = resolverMacrosFalso(COLUMNAS, [variable('macro9'), texto(' '), variable('whatsapp')]);

    expect(resuelto.texto).toBe('[$MACRO9$] [whatsapp]');
    expect([resuelto.nuevas, resuelto.reusadas]).toEqual([[], []]);
  });
});

describe('la marca obligatoria cuenta para reusar, como en el backend (§17.3)', () => {
  const marcada = (nombre: string): NodoPedido => ({ tipo: 'variable', nombre, funciones: [], obligatoria: true });
  const COLUMNAS_MARCADAS: ColumnaFalsa[] = [
    { etiqueta: 'Nombres del titular', pieza: { nombre: 'titular', funciones: [], obligatoria: true } },
    { etiqueta: null, pieza: { nombre: 'saldo_capital_pendiente', funciones: [] } },
  ];
  const DEFINICION_MARCADA: MacroDeDefinicion[] = [
    { macro: 1, columna: DOS, etiqueta: 'Nombres del titular', variable: { nombre: 'titular', funciones: [], obligatoria: true } },
    { macro: DOS, columna: TRES, etiqueta: null, variable: { nombre: 'saldo_capital_pendiente', funciones: [] } },
  ];

  it('el titular sin marcar no reusa la columna marcada: es una columna nueva, y el editor avisa lo mismo', () => {
    const nodos = [variable('titular')];
    const resuelto = resolverMacrosFalso(COLUMNAS_MARCADAS, nodos);

    expect(resuelto.reusadas).toEqual([]);
    expect(resuelto.nuevas).toHaveLength(1);
    expect(avisosDelCambio(comoExpresion([]), comoExpresion(nodos), DEFINICION_MARCADA).map((aviso) => aviso.clave)).toEqual(['whatsmkt.aviso.nueva']);
  });

  it('el titular marcado reusa la columna marcada, y el editor avisa lo mismo', () => {
    const nodos = [marcada('titular')];
    const resuelto = resolverMacrosFalso(COLUMNAS_MARCADAS, nodos);

    expect(resuelto.reusadas.map((columna) => columna.columna)).toEqual([DOS]);
    expect(resuelto.nuevas).toHaveLength(0);
    expect(avisosDelCambio(comoExpresion([]), comoExpresion(nodos), DEFINICION_MARCADA).map((aviso) => aviso.clave)).toEqual(['whatsmkt.aviso.reusa']);
  });

  it('el saldo marcado no reusa la columna del saldo sin marca; sin marca y obligatoria false son lo mismo', () => {
    expect(resolverMacrosFalso(COLUMNAS_MARCADAS, [marcada('saldo_capital_pendiente')]).nuevas).toHaveLength(1);
    expect(resolverMacrosFalso(COLUMNAS_MARCADAS, [{ tipo: 'variable', nombre: 'saldo_capital_pendiente', funciones: [], obligatoria: false }]).nuevas).toHaveLength(0);
    expect(resolverMacrosFalso(COLUMNAS_MARCADAS, [variable('saldo_capital_pendiente')]).nuevas).toHaveLength(0);
  });

  it('la columna nueva que agrega una píldora marcada nace marcada, y la siguiente marcada la reusa', () => {
    const resuelto = resolverMacrosFalso(COLUMNAS_MARCADAS, [marcada('monto_cuota'), marcada('monto_cuota')]);

    expect(resuelto.nuevas).toHaveLength(1);
    expect(resuelto.columnas[COLUMNAS_MARCADAS.length].pieza?.obligatoria).toBe(true);
    expect(resuelto.texto).toBe('[$MACRO3$][$MACRO3$]');
  });
});

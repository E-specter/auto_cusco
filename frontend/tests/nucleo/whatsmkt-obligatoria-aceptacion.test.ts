/**
 * Aceptación de T-WM-F5, criterio 4 y B-10, lógica pura: la marca `obligatoria` distingue dos columnas con la misma variable (docs/modulos/whatsmkt/
 * cortes/T-WM-F5.md y docs/whatsmkt-interfaz.md §17.3). Una columna marcada no la reusa una variable sin marca, y al revés; «ausente» y `false`
 * son lo mismo. El cruce final compara la API falsa de los e2e (`macros-falsas.ts`) con la regla de `_reusable` del backend
 * (`backend/app/core/services/plataformas/whatsmkt/macros.py`): la columna reusa cuando su expresión es igual al nodo entero, marca incluida,
 * sin variantes y sin valor por defecto. Ese backend lo cubre su pytest del criterio 6 de T-WM-B10; aquí se cruza con el mismo caso.
 *
 * Los valores son inventados. Las firmas son las del corte, contra `lib/whatsmkt-mensaje-macros.ts`.
 */
import { describe, expect, it } from 'vitest';

import type { Expresion, Nodo } from '../../src/lib/expresion';
import { resolverMacrosFalso, type ColumnaFalsa, type NodoPedido } from '../../e2e/macros-falsas';
import {
  avisosDelCambio,
  columnaQueReusa,
  contarMacros,
  expresionConColumnas,
  numerosPorAparicion,
  type MacroDeDefinicion,
} from '../../src/lib/whatsmkt-mensaje-macros';

const UNO = 1;
const DOS = 2;
const TRES = 3;

/** Una variable del titular. «Ausente» es no pasar la marca; `false` la pasa explícita. */
const variable = (nombre: string, obligatoria?: boolean): Nodo =>
  obligatoria === undefined ? { tipo: 'variable', nombre, funciones: [] } : { tipo: 'variable', nombre, funciones: [], obligatoria };
const expresion = (...nodos: Nodo[]): Expresion => ({ nodos });

/** La columna 2 de la definición (macro 1): el titular con la marca de obligatorio. */
const MARCADA: MacroDeDefinicion = {
  macro: UNO,
  columna: DOS,
  etiqueta: 'Nombres del titular',
  variable: { nombre: 'titular', funciones: [], obligatoria: true },
};
/** La columna 3 (macro 2): el mismo titular, sin marca. */
const SIN_MARCA: MacroDeDefinicion = {
  macro: DOS,
  columna: TRES,
  etiqueta: 'Titular',
  variable: { nombre: 'titular', funciones: [] },
};

describe('criterio 4 y B-10: la columna que reusa una variable distingue la marca', () => {
  it('una variable marcada reusa la columna marcada, aunque la sin marca venga antes en la lista', () => {
    expect(columnaQueReusa({ nombre: 'titular', funciones: [], obligatoria: true }, [SIN_MARCA, MARCADA])).toEqual(MARCADA);
  });

  it('una variable sin marca no reusa la columna marcada, y la marcada no reusa la columna sin marca', () => {
    expect(columnaQueReusa({ nombre: 'titular', funciones: [] }, [MARCADA])).toBeNull();
    expect(columnaQueReusa({ nombre: 'titular', funciones: [], obligatoria: true }, [SIN_MARCA])).toBeNull();
  });

  it('«ausente» y `false` son lo mismo: cualquiera de los dos reusa la columna sin marca, y se reusan entre sí', () => {
    const ausente = { nombre: 'titular', funciones: [] };
    const falsa = { nombre: 'titular', funciones: [], obligatoria: false };
    expect(columnaQueReusa(ausente, [SIN_MARCA])).toEqual(SIN_MARCA);
    expect(columnaQueReusa(falsa, [SIN_MARCA])).toEqual(SIN_MARCA);
    const columnaFalsa: MacroDeDefinicion = { ...SIN_MARCA, variable: { nombre: 'titular', funciones: [], obligatoria: false } };
    expect(columnaQueReusa(ausente, [columnaFalsa])).toEqual(columnaFalsa);
  });

  it('dos píldoras del mismo titular, una marcada y otra no, cuentan dos macros y tienen dos números', () => {
    const texto = expresion(variable('titular', true), variable('titular'));
    const macros = [MARCADA, SIN_MARCA];
    expect(numerosPorAparicion(texto, macros), 'la marcada es la 1 y la otra la 2').toEqual([UNO, DOS]);
    expect(contarMacros(texto, macros), 'el tope cuenta las dos').toBe(DOS);
  });

  it('el aviso de insertar la variable sin marca junto a una columna marcada es aviso.nueva, no aviso.reusa', () => {
    const avisos = avisosDelCambio(expresion(), expresion(variable('titular')), [MARCADA]);
    expect(avisos.map((aviso) => aviso.clave)).toEqual(['whatsmkt.aviso.nueva']);
  });

  it('insertar la marcada con la columna marcada da aviso.reusa con su columna, que es la 2', () => {
    const avisos = avisosDelCambio(expresion(), expresion(variable('titular', true)), [MARCADA]);
    expect(avisos).toEqual([{ clave: 'whatsmkt.aviso.reusa', n: DOS, expresion: variable('titular', true) }]);
  });

  it('abrir un mensaje guardado con una columna marcada da la pieza marcada, y con una columna sin marca, la pieza sin marca', () => {
    const marcada = expresionConColumnas('[$MACRO1$]', [MARCADA]);
    expect(marcada.nodos).toMatchObject([{ tipo: 'variable', nombre: 'titular', obligatoria: true }]);
    const sinMarca = expresionConColumnas('[$MACRO2$]', [SIN_MARCA]);
    expect(sinMarca.nodos[0], 'sin marca: ausente o false').toMatchObject({ tipo: 'variable', nombre: 'titular' });
    expect((sinMarca.nodos[0] as { obligatoria?: boolean }).obligatoria ?? false).toBe(false);
  });
});

describe('B-10: la API falsa (macros-falsas.ts) compara la marca como el backend (_reusable)', () => {
  /** La definición de este caso: el titular marcado (macro 1, columna 2) y el titular sin marca (macro 2, columna 3). */
  const COLUMNAS: ColumnaFalsa[] = [
    { etiqueta: 'Nombres del titular', pieza: { nombre: 'titular', funciones: [], obligatoria: true } },
    { etiqueta: 'Titular', pieza: { nombre: 'titular', funciones: [] } },
  ];

  it('un nodo marcado reusa la columna marcada, con su número y su columna', () => {
    const pedido: NodoPedido[] = [{ tipo: 'variable', nombre: 'titular', funciones: [], obligatoria: true }];
    const resuelto = resolverMacrosFalso(COLUMNAS, pedido);
    expect(resuelto.reusadas).toEqual([{ macro: UNO, columna: DOS, etiqueta: 'Nombres del titular' }]);
    expect(resuelto.nuevas).toEqual([]);
    expect(resuelto.texto).toBe('[$MACRO1$]');
  });

  it('un nodo sin marca reusa la columna sin marca, y no la marcada', () => {
    const pedido: NodoPedido[] = [{ tipo: 'variable', nombre: 'titular', funciones: [] }];
    const resuelto = resolverMacrosFalso(COLUMNAS, pedido);
    expect(resuelto.reusadas).toEqual([{ macro: DOS, columna: TRES, etiqueta: 'Titular' }]);
    expect(resuelto.nuevas).toEqual([]);
  });

  it('«ausente» y `false` dan lo mismo en la falsa: reusan la columna sin marca', () => {
    const ausente: NodoPedido[] = [{ tipo: 'variable', nombre: 'titular', funciones: [] }];
    const falso: NodoPedido[] = [{ tipo: 'variable', nombre: 'titular', funciones: [], obligatoria: false }];
    expect(resolverMacrosFalso(COLUMNAS, falso)).toEqual(resolverMacrosFalso(COLUMNAS, ausente));
  });

  it('una variable marcada que solo tiene columna sin marca es una columna nueva al final (macro 2, columna 3)', () => {
    const SOLO_SIN_MARCA: ColumnaFalsa[] = [{ etiqueta: 'Titular', pieza: { nombre: 'titular', funciones: [] } }];
    const pedido: NodoPedido[] = [{ tipo: 'variable', nombre: 'titular', funciones: [], obligatoria: true }];
    const resuelto = resolverMacrosFalso(SOLO_SIN_MARCA, pedido);
    expect(resuelto.reusadas).toEqual([]);
    expect(resuelto.nuevas).toHaveLength(UNO);
    expect(resuelto.nuevas[0]).toMatchObject({ macro: DOS, columna: TRES });
    expect(resuelto.texto).toBe('[$MACRO2$]');
  });

  it('dos nodos del titular, uno marcado y otro sin marca, son dos macros distintas en el conteo de la falsa', () => {
    const pedido: NodoPedido[] = [
      { tipo: 'variable', nombre: 'titular', funciones: [], obligatoria: true },
      { tipo: 'variable', nombre: 'titular', funciones: [] },
    ];
    const resuelto = resolverMacrosFalso(COLUMNAS, pedido);
    expect(resuelto.macros, 'dos macros distintas').toBe(DOS);
    expect(resuelto.texto, 'sin texto entre los nodos, no hay espacio').toBe('[$MACRO1$][$MACRO2$]');
  });
});

/**
 * The summary line of a saved selection (docs/interfaz-comun.md 3.7): the filters and the products, joined by « · ».
 * Every value is synthetic.
 */
import { afterEach, describe, expect, it } from 'vitest';

import type { Campos } from '../../src/lib/api';
import { resumenDeSeleccion, seleccionVacia, type FiltroBorrador, type SeleccionBorrador } from '../../src/lib/seleccion';
import { setLanguageForTests } from './idioma';

const campos = {
  dias_atraso: { etiqueta: 'Días de atraso' },
  saldo: {},
} as unknown as Campos;

const filtro = (campo: string): FiltroBorrador => ({ campo, operador: 'mayor', valores: ['1'] });

function seleccion(parcial: Partial<SeleccionBorrador>): SeleccionBorrador {
  return { ...seleccionVacia(), ...parcial };
}

afterEach(() => setLanguageForTests('es'));

describe('resumenDeSeleccion, en español', () => {
  it('sin filtros ni cantidad dice todos los productos', () => {
    expect(resumenDeSeleccion(seleccionVacia(), campos)).toBe('Sin filtros · todos los productos');
  });

  it('con 1 filtro usa el singular y, sin cantidad, todos los que cumplen', () => {
    expect(resumenDeSeleccion(seleccion({ filtros: [filtro('saldo')] }), campos)).toBe('1 filtro · todos los que cumplen');
  });

  it('con 2 filtros usa el plural', () => {
    expect(resumenDeSeleccion(seleccion({ filtros: [filtro('saldo'), filtro('dias_atraso')] }), campos)).toBe(
      '2 filtros · todos los que cumplen',
    );
  });

  it('con cantidad y orden descendente nombra el campo con su etiqueta del catálogo', () => {
    const s = seleccion({
      filtros: [filtro('saldo'), filtro('saldo'), filtro('saldo')],
      cantidad: 500,
      orden: { campo: 'dias_atraso', descendente: true },
    });

    expect(resumenDeSeleccion(s, campos)).toBe('3 filtros · primeros 500 por Días de atraso, de mayor a menor');
  });

  it('con orden ascendente dice de menor a mayor', () => {
    const s = seleccion({ cantidad: 20, orden: { campo: 'dias_atraso', descendente: false } });

    expect(resumenDeSeleccion(s, campos)).toBe('Sin filtros · primeros 20 por Días de atraso, de menor a mayor');
  });

  it('con cantidad y sin orden ordena por pagaré', () => {
    expect(resumenDeSeleccion(seleccion({ cantidad: 20 }), campos)).toBe('Sin filtros · primeros 20 por pagaré');
  });

  it('con cantidad 1 dice el primero', () => {
    const s = seleccion({ cantidad: 1, orden: { campo: 'dias_atraso', descendente: true } });

    expect(resumenDeSeleccion(s, campos)).toBe('Sin filtros · el primero por Días de atraso, de mayor a menor');
  });

  it('la cantidad lleva el formato del idioma', () => {
    expect(resumenDeSeleccion(seleccion({ cantidad: 1500 }), campos)).toBe('Sin filtros · primeros 1,500 por pagaré');
  });

  it('un campo sin etiqueta en el catálogo sale con su nombre legible', () => {
    const s = seleccion({ cantidad: 5, orden: { campo: 'saldo', descendente: true } });

    expect(resumenDeSeleccion(s, campos)).toContain('por saldo, de mayor a menor');
  });
});

describe('resumenDeSeleccion, en inglés', () => {
  it('lo dice todo en inglés, con el formato del idioma', () => {
    setLanguageForTests('en');
    const s = seleccion({
      filtros: [filtro('saldo'), filtro('saldo')],
      cantidad: 1500,
      orden: { campo: 'dias_atraso', descendente: false },
    });

    expect(resumenDeSeleccion(s, campos)).toBe('2 filters · first 1,500 by Días de atraso, smallest first');
    expect(resumenDeSeleccion(seleccionVacia(), campos)).toBe('No filters · all products');
    expect(resumenDeSeleccion(seleccion({ filtros: [filtro('saldo')], cantidad: 1 }), campos)).toBe(
      '1 filter · the first one by promissory note',
    );
  });
});

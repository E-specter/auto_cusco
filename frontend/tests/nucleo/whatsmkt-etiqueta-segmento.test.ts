/**
 * The label of a WhatsMKT segment (T-WM-F11, criterion 23): the six ranges of the Financial Segment read their text from
 * Cartera's keys, from their limits; a segment of before the change keeps the label it was saved with, with no limits;
 * and no segment at all gives an empty text. The real `t` answers in es and en; a spy records which keys are asked.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { t } from '../../src/lib/i18n';
import { etiquetaDeSegmento } from '../../src/lib/whatsmkt';
import { setLanguageForTests } from './idioma';

const UNO = 1;
const OCHO = 8;
const NUEVE = 9;
const TREINTA = 30;
const CERO = 0;

const PREVENTIVA = { clave: 'preventiva', etiqueta: 'Preventiva', desde: null, hasta: CERO };
const DE_9_A_30 = { clave: '9_a_30', etiqueta: '9 a 30 días', desde: NUEVE, hasta: TREINTA };
const DE_1_A_8 = { clave: '1_a_8', etiqueta: '1 a 8 días', desde: UNO, hasta: OCHO };
const TRAMO_2_DE_ANTES = { clave: 'tramo_2', etiqueta: 'Tramo 2', desde: null, hasta: null };

beforeAll(() => setLanguageForTests('es'));
afterEach(() => setLanguageForTests('es'));

/** The real `t`, with the keys it was asked for recorded in `claves`. */
function espiaDeT(claves: string[]): typeof t {
  return ((clave, parametros) => {
    claves.push(clave);
    return t(clave, parametros);
  }) as typeof t;
}

describe('etiquetaDeSegmento: los seis rangos y las claves de antes', () => {
  it('preventiva es la etiqueta de Cartera, en español y en inglés', () => {
    expect(etiquetaDeSegmento(PREVENTIVA, t)).toBe('Preventiva');
    setLanguageForTests('en');
    expect(etiquetaDeSegmento(PREVENTIVA, t)).toBe('Preventive');
  });

  it('un rango con límites dice «desde a hasta días», en español y en inglés', () => {
    expect(etiquetaDeSegmento(DE_9_A_30, t)).toBe('9 a 30 días');
    setLanguageForTests('en');
    expect(etiquetaDeSegmento(DE_9_A_30, t)).toBe('9 to 30 days');
  });

  it('un rango sale de sus límites y no de la etiqueta guardada', () => {
    expect(etiquetaDeSegmento({ ...DE_1_A_8, etiqueta: 'texto viejo' }, t)).toBe('1 a 8 días');
  });

  it('una clave de antes (sin límites) muestra la etiqueta guardada, igual en los dos idiomas', () => {
    expect(etiquetaDeSegmento(TRAMO_2_DE_ANTES, t)).toBe('Tramo 2');
    setLanguageForTests('en');
    expect(etiquetaDeSegmento(TRAMO_2_DE_ANTES, t)).toBe('Tramo 2');
  });

  it('sin segmento, o con clave nula, el texto es vacío', () => {
    expect(etiquetaDeSegmento(null, t)).toBe('');
    expect(etiquetaDeSegmento({ ...PREVENTIVA, clave: null }, t)).toBe('');
  });

  it('pide a Cartera las claves de rango, y ninguna clave propia de WhatsMKT', () => {
    const claves: string[] = [];
    etiquetaDeSegmento(PREVENTIVA, espiaDeT(claves));
    etiquetaDeSegmento(DE_9_A_30, espiaDeT(claves));
    etiquetaDeSegmento(TRAMO_2_DE_ANTES, espiaDeT(claves));

    expect(claves).toContain('cartera.segmentos.rango.preventiva');
    expect(claves).toContain('cartera.segmentos.rango.dias');
    expect(claves.filter((c) => c.startsWith('whatsmkt.'))).toEqual([]);
  });
});

/**
 * The label of a WhatsMKT segment (T-WM-F11, criterion 23): the six ranges of the Financial Segment read their text from
 * Cartera's keys, from their limits; a segment of before the change keeps the label it was saved with, with no limits;
 * and no segment at all gives an empty text. The real `t` answers in es and en; a spy records which keys are asked.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { t } from '../../src/lib/i18n';
import { etiquetaDeSegmento, etiquetaDeSegmentos, nombreDeSegmentos } from '../../src/lib/whatsmkt';
import { setLanguageForTests } from './idioma';

const UNO = 1;
const OCHO = 8;
const NUEVE = 9;
const TREINTA = 30;
const CERO = 0;

const PREVENTIVA = { clave: 'preventiva', etiqueta: 'Preventiva', desde: null, hasta: CERO };
const DE_9_A_30 = { clave: '9_a_30', etiqueta: '9 a 30 días', desde: NUEVE, hasta: TREINTA };
const DE_1_A_8 = { clave: '1_a_8', etiqueta: '1 a 8 días', desde: UNO, hasta: OCHO };
const DE_31_A_60 = { clave: '31_a_60', etiqueta: '31 a 60 días', desde: 31, hasta: 60 };
const DE_61_A_90 = { clave: '61_a_90', etiqueta: '61 a 90 días', desde: 61, hasta: 90 };
const DE_91_A_120 = { clave: '91_a_120', etiqueta: '91 a 120 días', desde: 91, hasta: 120 };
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

describe('etiquetaDeSegmentos: varios segmentos en una campaña (§15.1)', () => {
  const TRES = [DE_31_A_60, DE_61_A_90, DE_91_A_120];

  it('en español: la etiqueta de los del backend, con «días» una sola vez al final', () => {
    expect(etiquetaDeSegmentos([PREVENTIVA, DE_31_A_60], t)).toBe('Preventiva y 31 a 60 días');
    expect(etiquetaDeSegmentos(TRES, t)).toBe('31 a 60, 61 a 90 y 91 a 120 días');
  });

  it('en inglés: la enumeración del idioma, con la coma de Intl antes de «and»', () => {
    setLanguageForTests('en');

    expect(etiquetaDeSegmentos([PREVENTIVA, DE_31_A_60], t)).toBe('Preventive and 31 to 60 days');
    expect(etiquetaDeSegmentos(TRES, t)).toBe('31 to 60, 61 to 90, and 91 to 120 days');
  });

  it('no resume rangos seguidos, y los que no lo son van en el orden que llegan', () => {
    expect(etiquetaDeSegmentos([DE_9_A_30, DE_61_A_90], t)).toBe('9 a 30 y 61 a 90 días');
    expect(etiquetaDeSegmentos([DE_1_A_8, DE_9_A_30, DE_31_A_60, DE_61_A_90, DE_91_A_120], t)).toBe(
      '1 a 8, 9 a 30, 31 a 60, 61 a 90 y 91 a 120 días',
    );
  });

  it('con uno solo, es la etiqueta de siempre; sin ninguno, vacío', () => {
    expect(etiquetaDeSegmentos([DE_9_A_30], t)).toBe('9 a 30 días');
    expect(etiquetaDeSegmentos([PREVENTIVA], t)).toBe('Preventiva');
    expect(etiquetaDeSegmentos([], t)).toBe('');
  });

  it('una clave de antes (sin límites) va con la etiqueta que se guardó', () => {
    expect(etiquetaDeSegmentos([TRAMO_2_DE_ANTES, DE_9_A_30], t)).toBe('Tramo 2 y 9 a 30 días');
  });

  it('la forma corta de un rango sale de su clave de texto, que existe en los dos idiomas', () => {
    const claves: string[] = [];
    etiquetaDeSegmentos(TRES, espiaDeT(claves));

    expect(claves).toContain('whatsmkt.segmentos.rangoCorto');
    expect(claves.filter((c) => c === 'cartera.segmentos.rango.dias')).toHaveLength(1);
  });
});

describe('nombreDeSegmentos: la variable {segmento} del nombre, siempre en español (§15.1)', () => {
  it('es la misma forma que arma el backend, también con la interfaz en inglés', () => {
    setLanguageForTests('en');

    expect(nombreDeSegmentos([PREVENTIVA, DE_31_A_60])).toBe('Preventiva y 31 a 60 días');
    expect(nombreDeSegmentos([DE_31_A_60, DE_61_A_90, DE_91_A_120])).toBe('31 a 60, 61 a 90 y 91 a 120 días');
  });

  it('con uno solo es su etiqueta guardada, y sin ninguno, vacío', () => {
    expect(nombreDeSegmentos([DE_9_A_30])).toBe('9 a 30 días');
    expect(nombreDeSegmentos([])).toBe('');
  });
});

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

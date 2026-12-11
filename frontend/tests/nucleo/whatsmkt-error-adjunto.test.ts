/** T-WM-F7: the text of an attachment refusal leaves no `{parametro}` unfilled. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { CodigoWhatsmkt, ErrorWhatsmkt } from '../../src/lib/api-whatsmkt';
import { textoDeErrorAdjunto } from '../../src/lib/whatsmkt';
import { setLanguageForTests } from './idioma';

beforeAll(() => setLanguageForTests('es'));
afterEach(() => setLanguageForTests('es'));

function cuerpo(codigo: CodigoWhatsmkt, parcial: Partial<ErrorWhatsmkt> = {}): ErrorWhatsmkt {
  return { detail: 'motivo del servidor', codigo, horarios: null, variable: null, segmento: null, fila: null, desde: null, hasta: null, peso: null, maximo: null, tipo: null, ancho: null, alto: null, ...parcial };
}

const completos: ErrorWhatsmkt[] = [
  cuerpo('foto_medidas', { ancho: 640, alto: 480 }),
  cuerpo('foto_peso', { peso: 2_500_000 }),
  cuerpo('adjunto_peso', { peso: 20_000_000, maximo: 16_000_000, tipo: 'video' }),
];

describe('errores de adjunto sin parámetros sin llenar', () => {
  it('foto_medidas dice las medidas que mandó el servidor, en cada idioma', () => {
    expect(textoDeErrorAdjunto(completos[0])).toBe('La foto mide 640 × 480 píxeles: tiene que medir 200 × 200.');
    setLanguageForTests('en');
    expect(textoDeErrorAdjunto(completos[0])).toContain('640 × 480');
  });

  it('ningún código de adjunto con parámetros deja una llave, en es ni en en', () => {
    for (const idioma of ['es', 'en'] as const) {
      setLanguageForTests(idioma);
      for (const error of completos) expect(textoDeErrorAdjunto(error), `${idioma} ${error.codigo}`).not.toMatch(/[{}]/);
    }
  });

  it('si el servidor no manda un parámetro, cae a su detail y no muestra la llave', () => {
    expect(textoDeErrorAdjunto(cuerpo('foto_medidas', { ancho: 640 }))).toBe('motivo del servidor');
    expect(textoDeErrorAdjunto(cuerpo('adjunto_peso', { peso: 300_000 }))).toBe('motivo del servidor');
  });
});

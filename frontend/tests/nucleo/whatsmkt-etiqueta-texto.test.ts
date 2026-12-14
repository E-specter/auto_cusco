/**
 * The option of a saved text in the panels of messages (T-WM-F11, retoque 1 of the design round): the name, plus the ranges the text is the
 * message of, ALL of them, in the order of the ranges and in the language of the screen. A text that is the message of one range whose label
 * is already its name goes without a suffix.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { t } from '../../src/lib/i18n';
import { etiquetaDeTexto } from '../../src/lib/whatsmkt';
import { setLanguageForTests } from './idioma';

const PREVENTIVO = 101;
const TRAMO_2 = 102;
const OFERTA = 103;
const SIN_MENSAJE = 999;

/** A range of the Financial Segment from its key («9_a_30»); `texto` is the saved text that is its message. */
const rango = (clave: string, texto: number | null) => {
  const [desde, hasta] = clave.split('_a_').map(Number);
  return { clave, etiqueta: `${desde} a ${hasta} días`, desde, hasta, texto_guardado_id: texto };
};

const RANGOS = [
  { clave: 'preventiva', etiqueta: 'Preventiva', desde: null, hasta: 0, texto_guardado_id: PREVENTIVO },
  rango('1_a_8', TRAMO_2),
  rango('9_a_30', OFERTA),
  rango('31_a_60', null),
  rango('61_a_90', null),
  rango('91_a_120', OFERTA),
];

beforeAll(() => setLanguageForTests('es'));
afterEach(() => setLanguageForTests('es'));

describe('etiquetaDeTexto', () => {
  it('un texto de varios rangos los nombra todos, en el orden de los rangos y separados por coma', () => {
    expect(etiquetaDeTexto({ id: OFERTA, nombre: 'Oferta de octubre' }, RANGOS, t)).toBe('Oferta de octubre · 9 a 30 días, 91 a 120 días');
  });

  it('el orden es el de los rangos, no el de quien se eligió primero', () => {
    const alReves = [...RANGOS].reverse();

    expect(etiquetaDeTexto({ id: OFERTA, nombre: 'Oferta de octubre' }, alReves, t)).toBe('Oferta de octubre · 91 a 120 días, 9 a 30 días');
  });

  it('un texto de un solo rango lleva su etiqueta', () => {
    expect(etiquetaDeTexto({ id: TRAMO_2, nombre: 'Tramo 2' }, RANGOS, t)).toBe('Tramo 2 · 1 a 8 días');
  });

  it('un texto de un solo rango cuyo nombre ya es la etiqueta va sin sufijo', () => {
    expect(etiquetaDeTexto({ id: PREVENTIVO, nombre: 'Preventiva' }, RANGOS, t)).toBe('Preventiva');
  });

  it('un texto que no es mensaje de ningún rango va con su nombre', () => {
    expect(etiquetaDeTexto({ id: SIN_MENSAJE, nombre: 'Aviso de pago' }, RANGOS, t)).toBe('Aviso de pago');
  });

  it('las etiquetas salen en el idioma de la interfaz', () => {
    setLanguageForTests('en');

    expect(etiquetaDeTexto({ id: OFERTA, nombre: 'Oferta de octubre' }, RANGOS, t)).toBe('Oferta de octubre · 9 to 30 days, 91 to 120 days');
    expect(etiquetaDeTexto({ id: PREVENTIVO, nombre: 'Preventive' }, RANGOS, t)).toBe('Preventive');
  });
});

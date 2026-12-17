/**
 * The contact WhatsApp rules (W-1): they live in `lib/contacto.ts`, shared by Datos de contacto and the block of a campaign,
 * and `lib/whatsmkt.ts` still hands them out for whoever imported them from there.
 */
import { describe, expect, it } from 'vitest';

import { whatsappAEnviar, whatsappValido } from '../../src/lib/contacto';
import * as deWhatsmkt from '../../src/lib/whatsmkt';

describe('whatsappValido', () => {
  it.each(['', '   ', '900000123', ' 900000123 '])('acepta «%s»: vacío es válido y un número de 9 dígitos con 9 delante también', (texto) => {
    expect(whatsappValido(texto)).toBe(true);
  });

  it.each(['800000123', '90000012', '9000001234', '90000012a', '+51900000123'])('rechaza «%s»', (texto) => {
    expect(whatsappValido(texto)).toBe(false);
  });
});

describe('whatsappAEnviar', () => {
  it('recorta el número, y lo vacío es null para quitarlo', () => {
    expect(whatsappAEnviar(' 900000123 ')).toBe('900000123');
    expect(whatsappAEnviar('  ')).toBeNull();
  });
});

it('lib/whatsmkt.ts reexporta las mismas funciones', () => {
  expect(deWhatsmkt.whatsappValido).toBe(whatsappValido);
  expect(deWhatsmkt.whatsappAEnviar).toBe(whatsappAEnviar);
});

/**
 * Criterio de W-1 que toca el núcleo del frontend: `whatsappValido` y `whatsappAEnviar` viven ahora en `lib/contacto.ts`, y
 * `lib/whatsmkt.ts` los reexporta sin copiarlos. Escrito desde el corte `docs/modulos/whatsmkt/cortes/W-1.md`, sin leer la
 * solución. La firma de `requisitosDeCampana` no está en el corte, así que aquí no se prueba.
 */
import { describe, expect, it } from 'vitest';

import * as contacto from '../../src/lib/contacto';
import * as whatsmkt from '../../src/lib/whatsmkt';

describe('W-1: el número se valida en lib/contacto.ts y lib/whatsmkt.ts lo reexporta', () => {
  it('whatsappValido y whatsappAEnviar son las mismas funciones que en lib/contacto.ts', () => {
    expect(whatsmkt.whatsappValido).toBe(contacto.whatsappValido);
    expect(whatsmkt.whatsappAEnviar).toBe(contacto.whatsappAEnviar);
  });

  it('un número válido son 9 dígitos que empiezan por 9', () => {
    expect(contacto.whatsappValido('900000111')).toBe(true);
    expect(contacto.whatsappValido('900000222')).toBe(true);
  });

  it.each(['800000000', '9000000', '9000000012', '90000000a'])('%s no es un número válido', (numero) => {
    expect(contacto.whatsappValido(numero)).toBe(false);
  });
});

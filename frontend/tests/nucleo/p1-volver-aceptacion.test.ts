/**
 * Criterios 18 y 19 de P-1 (Marco): `/generar-carga` entra en `volverValido` como ruta exacta, con su consulta; lo que
 * no es esa ruta se ignora, y `origenDeVolver` la reconoce como `generar-carga`. Los canales y `/contacto` siguen como hoy.
 */
import { describe, expect, it } from 'vitest';

import { origenDeVolver, volverValido } from '../../src/lib/volver';

const ORIGEN = 'http://localhost:4321';

describe('P-1 criterio 18: volverValido acepta /generar-carga como ruta exacta', () => {
  it('acepta /generar-carga y /generar-carga?x=1, con su consulta', () => {
    expect(volverValido('/generar-carga', ORIGEN)).toBe('/generar-carga');
    expect(volverValido('/generar-carga?x=1', ORIGEN)).toBe('/generar-carga?x=1');
    expect(volverValido(`${ORIGEN}/generar-carga`, ORIGEN)).toBe('/generar-carga');
  });

  it.each([
    '/generar-cargas',
    '/generar-carga/',
    '/generar-carga/x',
    '/generar-carga/../cartera',
    '//evil.example/generar-carga',
    'https://evil.example/generar-carga',
    'javascript:alert(1)',
  ])('ignora %s', (volver) => {
    expect(volverValido(volver, ORIGEN)).toBeNull();
  });

  it('los canales y /contacto siguen como hoy, y /contactos sigue fuera', () => {
    expect(volverValido('/mowa-mes/campana', ORIGEN)).toBe('/mowa-mes/campana');
    expect(volverValido('/whatsmkt/campana', ORIGEN)).toBe('/whatsmkt/campana');
    expect(volverValido('/contacto', ORIGEN)).toBe('/contacto');
    expect(volverValido('/contactos', ORIGEN)).toBeNull();
  });
});

describe('P-1 criterio 19: origenDeVolver para generar-carga', () => {
  it('da generar-carga para las dos rutas que pasan', () => {
    expect(origenDeVolver('/generar-carga')).toBe('generar-carga');
    expect(origenDeVolver('/generar-carga?x=1')).toBe('generar-carga');
  });

  it('sigue dando lo de hoy para el resto, y no adivina', () => {
    expect(origenDeVolver('/whatsmkt/campana')).toBe('whatsmkt');
    expect(origenDeVolver('/mowa-mes/campana')).toBe('mowa-mes');
    expect(origenDeVolver('/contacto')).toBe('contacto');
    expect(origenDeVolver('/generar-cargas')).toBeNull();
    expect(origenDeVolver('/generar-carga/x')).toBeNull();
  });
});

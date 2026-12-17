/**
 * Criterios 1 y 2 de T-HI-F28 (docs/modulos/herramientas/cortes/T-HI-F28.md): `/contacto` es un destino de vuelta,
 * como ruta exacta y con su consulta. Las rutas de los canales siguen como hoy. Son pruebas de la lógica pura de
 * `src/lib/volver.ts`; no leen la implementación.
 */
import { describe, expect, it } from 'vitest';

import { origenDeVolver, volverValido } from '../../src/lib/volver';

const ORIGEN = 'http://localhost:4321';
const CANAL_WM = '/whatsmkt/campana';
const CANAL_MOWA = '/mowa-mes/campana';

describe('criterio 1: volverValido acepta /contacto como ruta exacta', () => {
  it('pasa /contacto y /contacto?x=1, con su consulta', () => {
    expect(volverValido('/contacto', ORIGEN)).toBe('/contacto');
    expect(volverValido('/contacto?x=1', ORIGEN)).toBe('/contacto?x=1');
  });

  it('no pasa las rutas parecidas ni las de otro origen', () => {
    const rechazadas = [
      '/contactos',
      '/contacto/',
      '/contacto/x',
      '/contacto/../cartera',
      '//evil.example/contacto',
      'https://evil.example/contacto',
    ];
    rechazadas.forEach((ruta) => {
      expect(volverValido(ruta, ORIGEN), ruta).toBeNull();
    });
  });

  it('las rutas de los canales siguen como hoy', () => {
    expect(volverValido(CANAL_WM, ORIGEN)).toBe(CANAL_WM);
    expect(volverValido(`${CANAL_MOWA}?x=1`, ORIGEN)).toBe(`${CANAL_MOWA}?x=1`);
    expect(volverValido('/whatsmkt/configuracion', ORIGEN)).toBe('/whatsmkt/configuracion');
  });
});

describe('criterio 2: origenDeVolver da contacto para /contacto', () => {
  it('devuelve contacto para /contacto y /contacto?x=1', () => {
    expect(origenDeVolver('/contacto')).toBe('contacto');
    expect(origenDeVolver('/contacto?x=1')).toBe('contacto');
  });

  it('devuelve lo de hoy para los canales y null para lo ajeno', () => {
    expect(origenDeVolver(CANAL_WM)).toBe('whatsmkt');
    expect(origenDeVolver('/mowa-mes/configuracion')).toBe('mowa-mes');

    const ajenas = ['/contactos', '/contacto/', '/cartera'];
    ajenas.forEach((ruta) => {
      expect(origenDeVolver(ruta), ruta).toBeNull();
    });
  });
});

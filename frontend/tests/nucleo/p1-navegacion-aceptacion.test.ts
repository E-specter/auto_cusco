/**
 * Criterio 1 de P-1 (Marco), en su parte de datos: `NAVEGACION` tiene las secciones flujo, canales, consultas y
 * herramientas, en ese orden, y Consultas no tiene entradas todavía. Lo que se ve en la barra (los dos «|») va en
 * `e2e/p1-barra-aceptacion.spec.ts`.
 */
import { describe, expect, it } from 'vitest';

import { NAVEGACION } from '../../src/lib/navegacion';

describe('P-1 criterio 1: las secciones de la barra', () => {
  it('son flujo, canales, consultas y herramientas, en ese orden', () => {
    expect(NAVEGACION.map((seccion) => seccion.id)).toEqual(['flujo', 'canales', 'consultas', 'herramientas']);
  });

  it('Consultas tiene su clave y no tiene entradas', () => {
    const consultas = NAVEGACION.find((seccion) => seccion.id === 'consultas');

    expect(consultas).toBeDefined();
    expect(consultas?.i18n).toBe('nav.seccion.consultas');
    expect(consultas?.entradas).toEqual([]);
  });
});

/**
 * Aceptación de T-HI-F23 (docs/modulos/herramientas/cortes/T-HI-F23.md), criterios 1 a 3: qué texto muestra
 * `textoDeProblema` para cada código. Es lógica pura, sin DOM. El idioma es el de por defecto (español); los
 * criterios 4 y 5, con el cambio de idioma, están en `e2e/hi-f23-aceptacion.spec.ts`, porque `setLanguage` necesita
 * el documento.
 *
 * El texto esperado de una clave sale de `es.json`, la misma fuente que usa la pantalla: lo que se prueba es que se
 * elija esa clave y no el `detalle` del servidor.
 */
import { describe, expect, it } from 'vitest';

import es from '../../src/i18n/es.json';
import { textoDeProblema } from '../../src/lib/plataformas-texto';

const DETALLE = 'Frase del servidor que no debe verse';

describe('T-HI-F23: el texto de un problema por su código', () => {
  it('1: un código con clave se muestra con el texto de esa clave, y no con el detalle del servidor', () => {
    expect(textoDeProblema({ codigo: 'variable_desconocida', detalle: DETALLE, nombre: null })).toBe(
      es['textoEnriquecido.codigo.variable_desconocida'],
    );
    expect(textoDeProblema({ codigo: 'tipo_incompatible', detalle: DETALLE, nombre: null })).toBe(
      es['textoEnriquecido.codigo.tipo_incompatible'],
    );
    expect(textoDeProblema({ codigo: 'variable_desconocida', detalle: DETALLE, nombre: null })).not.toBe(DETALLE);
  });

  it('2: un código sin clave se muestra con su detalle, tal cual', () => {
    expect(textoDeProblema({ codigo: 'codigo_sin_clave' as never, detalle: DETALLE, nombre: null })).toBe(DETALLE);
  });

  it('3: un plataforma_* sigue con el texto de su clave y el nombre de la columna en su lugar', () => {
    expect(textoDeProblema({ codigo: 'plataforma_columna_fija_ausente', detalle: DETALLE, nombre: 'destino' })).toBe(
      'Falta la columna fija «destino» de la plataforma. Agrégala en su posición.',
    );
  });
});

/**
 * Aceptación de T-HI-F23, criterio 6 (docs/modulos/herramientas/cortes/T-HI-F23.md): un problema con código
 * `definicion_invalida` se muestra con su `detalle`, tal cual, y no con el texto de
 * `textoEnriquecido.codigo.definicion_invalida`. Sin `detalle` (cadena vacía), se muestra el texto de esa clave.
 *
 * Es lógica pura: `textoDeProblema`, sin DOM. El control `variable_desconocida` sigue traducido por su clave
 * (criterio 1). El criterio 6 en la pantalla está en `e2e/hi-f23-definicion-invalida.spec.ts`.
 *
 * El texto de la clave sale de `es.json`, la misma fuente que usa la pantalla.
 */
import { describe, expect, it } from 'vitest';

import es from '../../src/i18n/es.json';
import { textoDeProblema } from '../../src/lib/plataformas-texto';

const DETALLE = 'Frase del servidor para definicion_invalida que no debe verse';
const SIN_DETALLE = '';
const SIN_NOMBRE = null;

const CLAVE_DEFINICION_INVALIDA = 'textoEnriquecido.codigo.definicion_invalida';
const CLAVE_VARIABLE_DESCONOCIDA = 'textoEnriquecido.codigo.variable_desconocida';

describe('T-HI-F23 criterio 6: un problema definicion_invalida se muestra con su detalle', () => {
  it('6: con detalle, se muestra el detalle tal cual, y no el texto de su clave', () => {
    const texto = textoDeProblema({ codigo: 'definicion_invalida', detalle: DETALLE, nombre: SIN_NOMBRE });

    expect(texto).toBe(DETALLE);
    expect(texto).not.toBe(es[CLAVE_DEFINICION_INVALIDA]);
  });

  it('6: sin detalle (cadena vacía), se muestra el texto de la clave textoEnriquecido.codigo.definicion_invalida', () => {
    expect(textoDeProblema({ codigo: 'definicion_invalida', detalle: SIN_DETALLE, nombre: SIN_NOMBRE })).toBe(
      es[CLAVE_DEFINICION_INVALIDA],
    );
  });

  it('control: variable_desconocida con detalle sigue mostrando el texto de su clave, no el detalle', () => {
    expect(textoDeProblema({ codigo: 'variable_desconocida', detalle: DETALLE, nombre: SIN_NOMBRE })).toBe(
      es[CLAVE_VARIABLE_DESCONOCIDA],
    );
  });
});

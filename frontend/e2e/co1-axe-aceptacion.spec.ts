/**
 * Criterio 13 de T-UX-2-CO-1: axe (WCAG 2.0 y 2.1, A y AA) sin fallos en `/columnas` con una fila abierta, en
 * claro y en oscuro, a 360 y a 1280 px. La fila se abre por «Editar» y por el resumen de Contenido, que son
 * los dos disparadores del corte (motor-texto-enriquecido-interfaz.md §15.6).
 *
 * Escrito desde el corte y la regla, sin leer la implementación. Los datos son sintéticos.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import {
  ALTO,
  ANCHO_ESCRITORIO,
  ANCHO_MOVIL,
  arrancar,
  botonAbrir,
  celdaContenido,
  MENSAJE,
  TEXTOS,
  type Tema,
} from './co1-apoyo';

const T = TEXTOS.es;
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const TEMAS: Tema[] = ['light', 'dark'];
const ANCHOS = [
  { nombre: '360 px', ancho: ANCHO_MOVIL },
  { nombre: '1280 px', ancho: ANCHO_ESCRITORIO },
];
const DISPARADORES = [
  { nombre: 'Editar', pulsar: (page: Page) => botonAbrir(page, T, 'mensaje') },
  { nombre: 'el resumen de Contenido', pulsar: (page: Page) => celdaContenido(page, MENSAJE) },
];

// Con movimiento reducido, cada pantalla llega a su estado final de una vez: así el contraste no se mide a
// medio aparecer. Es un modo que el producto soporta.
test.use({ reducedMotion: 'reduce' });

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map(
    (violacion) => `${violacion.id} (${violacion.impact}): ${violacion.nodes.map((nodo) => nodo.target.join(' ')).join(', ')}`,
  );
  expect(resumen).toEqual([]);
}

TEMAS.forEach((tema) => {
  ANCHOS.forEach((ancho) => {
    DISPARADORES.forEach((disparador) => {
      test(`tema ${tema}, ${ancho.nombre}, fila abierta con ${disparador.nombre}: sin fallos de axe`, async ({ page }) => {
        await page.setViewportSize({ width: ancho.ancho, height: ALTO });
        await arrancar(page, { tema });

        await disparador.pulsar(page).click();

        await expect(page.locator('#columna-editor')).toBeVisible();
        await sinViolaciones(page);
      });
    });
  });
});

/**
 * Criterio 13 de T-HI-F28 (docs/modulos/herramientas/cortes/T-HI-F28.md): axe (WCAG 2.0 y 2.1, A y AA) sin fallos en
 * `/contacto` con el aviso de vuelta a un canal visible, en claro y en oscuro, a 360 y a 1280 px. Igual que
 * `hi-f27-contacto-axe-aceptacion.spec.ts`, pero para el aviso. El número es sintético (900000xxx).
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiContacto, montarApiContacto } from './api-falsa-contacto-hi-f27';

const NUMERO = '900000123';
const RUTA = `/contacto?volver=${encodeURIComponent('/whatsmkt/configuracion')}`;
const TITULO = 'Datos de contacto';
const NIVEL_TITULO = 1;
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const ANCHO_MOVIL = 360;
const ANCHO_ESCRITORIO = 1280;
const ALTO = 900;

const TEMAS = [
  { nombre: 'claro', valor: 'light' },
  { nombre: 'oscuro', valor: 'dark' },
];
const ANCHOS = [
  { nombre: '360 px', ancho: ANCHO_MOVIL },
  { nombre: '1280 px', ancho: ANCHO_ESCRITORIO },
];

// Con movimiento reducido, cada pantalla llega a su estado final de una vez: así el contraste no se mide a medio aparecer.
test.use({ reducedMotion: 'reduce' });

async function preparar(page: Page, tema: string): Promise<void> {
  await page.addInitScript((elegido) => {
    localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
  }, tema);
}

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map(
    (violacion) => `${violacion.id} (${violacion.impact}): ${violacion.nodes.map((nodo) => nodo.target.join(' ')).join(', ')}`,
  );
  expect(resumen).toEqual([]);
}

TEMAS.forEach((tema) => {
  ANCHOS.forEach((ancho) => {
    test(`aviso de volver, tema ${tema.nombre}, ${ancho.nombre}: sin fallos de axe`, async ({ page }) => {
      await page.setViewportSize({ width: ancho.ancho, height: ALTO });
      await preparar(page, tema.valor);
      await montarApiContacto(page, apiContacto({ whatsapp: NUMERO }));
      const cargada = page.waitForResponse(
        (respuesta) => respuesta.request().method() === 'GET' && new URL(respuesta.url()).pathname === '/api/contacto',
      );
      await page.goto(RUTA);
      await cargada;
      await expect(page.getByRole('heading', { name: TITULO, level: NIVEL_TITULO })).toBeVisible();
      await expect(page.locator('[data-volver]')).toBeVisible();

      await sinViolaciones(page);
    });
  });
});

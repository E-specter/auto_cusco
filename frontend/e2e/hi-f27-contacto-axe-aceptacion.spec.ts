/**
 * Accesibilidad automatizada de `/contacto` (T-HI-F27, criterio 16): axe (WCAG 2.0 y 2.1, A y AA) sin
 * fallos en claro y oscuro, con y sin número, a 360 y a 1280 px; y con el desplegable Herramientas
 * abierto, a 360 y a 1280. Igual que `accesibilidad.spec.ts`, pero en este archivo propio.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiContacto, montarApiContacto } from './api-falsa-contacto-hi-f27';

const RUTA = '/contacto';
const TITULO = 'Datos de contacto';
const NUMERO = '900000123';
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const ANCHO_MOVIL = 360;
const ANCHO_ESCRITORIO = 1280;
const ALTO = 900;
const NIVEL_TITULO = 1;

const TEMAS = [
  { nombre: 'claro', valor: 'light' },
  { nombre: 'oscuro', valor: 'dark' },
];
const ANCHOS = [
  { nombre: '360 px', ancho: ANCHO_MOVIL },
  { nombre: '1280 px', ancho: ANCHO_ESCRITORIO },
];
const CON_NUMERO = [
  { nombre: 'con número', valor: NUMERO },
  { nombre: 'sin número', valor: null },
];

// Con movimiento reducido, cada pantalla llega a su estado final de una vez: así el contraste no se
// mide a medio aparecer. Es un modo que el producto soporta.
test.use({ reducedMotion: 'reduce' });

async function preparar(page: Page, tema: string): Promise<void> {
  await page.addInitScript((elegido) => {
    localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
  }, tema);
}

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map(
    (violacion) =>
      `${violacion.id} (${violacion.impact}): ${violacion.nodes.map((nodo) => nodo.target.join(' ')).join(', ')}`,
  );
  expect(resumen).toEqual([]);
}

TEMAS.forEach((tema) => {
  ANCHOS.forEach((ancho) => {
    CON_NUMERO.forEach((numero) => {
      test(`tema ${tema.nombre}, ${ancho.nombre}, ${numero.nombre}: sin fallos de axe`, async ({ page }) => {
        await page.setViewportSize({ width: ancho.ancho, height: ALTO });
        await preparar(page, tema.valor);
        await montarApiContacto(page, apiContacto({ whatsapp: numero.valor }));
        await page.goto(RUTA);
        await expect(page.getByRole('heading', { name: TITULO, level: NIVEL_TITULO })).toBeVisible();

        await sinViolaciones(page);
      });
    });
  });
});

ANCHOS.forEach((ancho) => {
  test(`Herramientas abierto, ${ancho.nombre}: sin fallos de axe`, async ({ page }) => {
    await page.setViewportSize({ width: ancho.ancho, height: ALTO });
    await preparar(page, 'light');
    await montarApiContacto(page, apiContacto({ whatsapp: NUMERO }));
    await page.goto(RUTA);
    await expect(page.getByRole('heading', { name: TITULO, level: NIVEL_TITULO })).toBeVisible();
    await page.locator('[data-modulo="herramientas"]').getByRole('button', { name: 'Herramientas', exact: true }).click();
    await expect(page.locator('[data-modulo="herramientas"] .nav__item').first()).toBeVisible();

    await sinViolaciones(page);
  });
});

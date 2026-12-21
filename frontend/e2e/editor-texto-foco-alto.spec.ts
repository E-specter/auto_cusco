/**
 * T-HI-F24: el foco al repintar las piezas y el alto de la línea del editor común, en
 * `/pruebas/editor-texto`. Todo es sintético.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

test.use({ reducedMotion: 'reduce' });

const muchas = (n: number) => ({
  nodos: Array.from({ length: n }, (_, i) => [
    { tipo: 'texto', valor: `Texto ${i} ` },
    { tipo: 'variable', nombre: 'titular', funciones: [{ nombre: 'primeros', args: [8] }] },
  ]).flat(),
});

async function abrir(page: Page, expresion: unknown, extra = '') {
  const api = apiVacia();
  api.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia())];
  await montarApi(page, api);
  await page.goto(`/pruebas/editor-texto?componente=editor&expresion=${encodeURIComponent(JSON.stringify(expresion))}${extra}`);
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
}

const editor = (page: Page) => page.locator('#editor-prueba');
const repintar = (page: Page) =>
  page.evaluate(() => (window as unknown as { controladorPrueba: { repintarPiezas(): void } }).controladorPrueba.repintarPiezas());

test.describe('el foco al repintar las piezas', () => {
  test('con el foco en un control del panel, queda en el equivalente del panel rehecho', async ({ page }) => {
    await abrir(page, muchas(1));
    await editor(page).getByRole('button', { name: /^Variable Titular/ }).first().click();
    const campo = editor(page).getByRole('textbox', { name: 'Cantidad de caracteres' });
    await campo.focus();
    await repintar(page);
    await expect(editor(page).getByRole('textbox', { name: 'Cantidad de caracteres' })).toBeFocused();
    await expect(editor(page).getByRole('button', { name: /^Variable Titular/ }).first()).toHaveAttribute('aria-expanded', 'true');
  });

  test('un botón del panel (Cerrar) conserva el foco y nunca cae a body', async ({ page }) => {
    await abrir(page, muchas(1), '&ganchos=sinFunciones');
    await editor(page).getByRole('button', { name: /^Variable Titular/ }).first().click();
    await editor(page).getByRole('button', { name: 'Cerrar' }).focus();
    await page.evaluate(() => {
      const w = window as unknown as { controladorPrueba: { repintarPiezas(): void } };
      w.controladorPrueba.repintarPiezas();
    });
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
  });

  test('con el foco fuera del panel no lo mueve, y sin panel abierto no abre ninguno', async ({ page }) => {
    await abrir(page, muchas(1));
    const tramo = editor(page).getByRole('textbox', { name: 'Texto al inicio' });
    await tramo.focus();
    await repintar(page);
    await expect(tramo).toBeFocused();
    await expect(editor(page).locator('.editor-texto__panel')).toHaveCount(0);
  });
});

test.describe('el alto de la línea', () => {
  const tope = (page: Page) =>
    page.evaluate(() => {
      const linea = document.querySelector<HTMLElement>('#editor-prueba .editor-texto__linea')!;
      const sonda = (css: string) => {
        const d = document.createElement('div');
        d.style.cssText = `position:absolute;visibility:hidden;block-size:${css}`;
        linea.appendChild(d);
        const h = d.getBoundingClientRect().height;
        d.remove();
        return h;
      };
      const estilo = getComputedStyle(linea);
      const diez = sonda('10lh') + 2 * parseFloat(estilo.paddingTop);
      return { max: parseFloat(estilo.maxHeight), diez, mitad: window.innerHeight / 2 };
    });

  test('el tope es el mayor entre 10 líneas y la mitad de la ventana', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await abrir(page, muchas(30));
    const a = await tope(page);
    expect(Math.abs(a.max - Math.max(a.diez, a.mitad))).toBeLessThanOrEqual(2);
    await page.setViewportSize({ width: 360, height: 300 });
    const b = await tope(page);
    expect(Math.abs(b.max - Math.max(b.diez, b.mitad))).toBeLessThanOrEqual(2);
    expect(b.max).toBeGreaterThan(b.mitad + 1);
  });

  test('enfocar con el teclado una píldora fuera de la vista de la caja la muestra entera', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await abrir(page, muchas(30));
    const ultima = editor(page).getByRole('button', { name: /^Variable Titular/ }).last();
    await ultima.focus();
    const dentro = await page.evaluate(() => {
      const linea = document.querySelector('#editor-prueba .editor-texto__linea')!.getBoundingClientRect();
      const botones = document.querySelectorAll('#editor-prueba [data-pieza]');
      const p = botones[botones.length - 1].getBoundingClientRect();
      return p.top >= linea.top - 1 && p.bottom <= linea.bottom + 1;
    });
    expect(dentro).toBe(true);
  });
});

/**
 * T-HI-F30, criterio 11: el verde de acción como texto (`--color-accent-text`) llega a AA sobre el fondo y la superficie, en los dos temas.
 * Se mide en el navegador, con los colores ya calculados. Todo es sintético.
 */
import { expect, test } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

const TEMAS = ['light', 'dark'] as const;
const FONDOS = ['--color-bg', '--color-surface'] as const;
/** AA para texto normal (WCAG 1.4.3). */
const MINIMO_AA = 4.5;

for (const tema of TEMAS) {
  test(`11: el verde de acción llega a AA sobre el fondo y la superficie, tema ${tema}`, async ({ page }) => {
    await page.addInitScript((elegido) => {
      localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
    }, tema);
    const api = apiVacia();
    api.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia())];
    await montarApi(page, api);
    await page.goto('/pruebas/editor-texto?componente=editor');
    await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');

    const medidas = await page.evaluate((fondos) => {
      const rgb = (css: string): number[] => {
        const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
        c.fillStyle = css;
        c.fillRect(0, 0, 1, 1);
        return [...c.getImageData(0, 0, 1, 1).data];
      };
      const lum = ([r, g, b]: number[]) => {
        const lin = (v: number) => ((v / 255) <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
        return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      };
      const raiz = getComputedStyle(document.documentElement);
      const texto = rgb(raiz.getPropertyValue('--color-accent-text').trim());
      return fondos.map((f) => {
        const [alto, bajo] = [lum(texto), lum(rgb(raiz.getPropertyValue(f).trim()))].sort((a, b) => b - a);
        return { fondo: f, contraste: (alto + 0.05) / (bajo + 0.05) };
      });
    }, [...FONDOS]);

    for (const m of medidas) {
      console.log(`verde-de-accion ${tema} ${m.fondo}: ${m.contraste.toFixed(2)}`);
      expect(m.contraste, `${tema} sobre ${m.fondo}`).toBeGreaterThanOrEqual(MINIMO_AA);
    }
  });
}

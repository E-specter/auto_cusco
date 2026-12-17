/**
 * Aceptación de T-HI-F22, criterio 35: axe sin violaciones en `/pruebas/editor-texto?…&ganchos=1`, con una
 * insignia en error, el aviso `warning` y el contador extra en error, en tema claro, oscuro y a 360 px
 * (docs/motor-texto-enriquecido-interfaz.md §14.3). Las reglas son las mismas que `accesibilidad.spec.ts`.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const ANCHO_MOVIL = 360;
const ALTO_MOVIL = 640;
const AVISO = 'Aviso de prueba de la pantalla';
const EXTRA = 'Extra de prueba';
const TEMAS = ['light', 'dark'] as const;
const ETIQUETA_TEMA: Record<(typeof TEMAS)[number], string> = { light: 'claro', dark: 'oscuro' };

/**
 * Tres píldoras: la tercera es la que lleva la insignia en error (`ganchos=1` la marca desde la tercera,
 * «error: k > 2»). Todo el texto es sintético.
 */
const TRES_PIEZAS = {
  nodos: [
    { tipo: 'texto', valor: 'A ' },
    { tipo: 'variable', nombre: 'titular', funciones: [] },
    { tipo: 'texto', valor: ' B ' },
    { tipo: 'variable', nombre: 'telefono', funciones: [] },
    { tipo: 'texto', valor: ' C ' },
    { tipo: 'variable', nombre: 'saldo_capital_pendiente', funciones: [] },
    { tipo: 'texto', valor: ' D' },
  ],
};

/** Espera a que la vista previa tenga resultado y pone el estado de la prueba: aviso y contador en error. */
async function prepararEstado(page: Page): Promise<void> {
  await expect(page.locator('#editor-prueba [data-resultado]')).not.toHaveText('');
  await page.evaluate(
    ({ aviso, extra }) => {
      const controlador = (
        window as unknown as {
          controladorPrueba: {
            fijarAviso(a: { texto: string; nivel: 'hint' | 'warning' }): void;
            fijarContadorExtra(c: { texto: string; error: boolean }): void;
          };
        }
      ).controladorPrueba;
      controlador.fijarAviso({ texto: aviso, nivel: 'warning' });
      controlador.fijarContadorExtra({ texto: extra, error: true });
    },
    { aviso: AVISO, extra: EXTRA },
  );
}

async function abrirEstado(page: Page, tema: (typeof TEMAS)[number]): Promise<void> {
  await page.addInitScript((elegido) => {
    localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
  }, tema);
  const api = apiVacia();
  const motor = apiTextoEnriquecidoVacia();
  api.manejadores = [manejarTextoEnriquecido(motor)];
  await montarApi(page, api);
  const consulta = new URLSearchParams({ componente: 'editor', ganchos: '1', expresion: JSON.stringify(TRES_PIEZAS) });
  await page.goto(`/pruebas/editor-texto?${consulta}`);
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
  await prepararEstado(page);
}

/** Lo que axe reporta, con el nodo para encontrarlo. Vacío es que no hay nada que corregir. */
async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(resumen, 'axe no encuentra violaciones en el editor con ganchos').toEqual([]);
}

test.describe('editor con ganchos: insignia en error, aviso y contador extra', () => {
  test.use({ reducedMotion: 'reduce' });

  TEMAS.forEach((tema) => {
    test(`tema ${ETIQUETA_TEMA[tema]}: sin violaciones de axe`, async ({ page }) => {
      await abrirEstado(page, tema);
      await sinViolaciones(page);
    });

    test(`tema ${ETIQUETA_TEMA[tema]} a 360 px: sin violaciones de axe`, async ({ page }) => {
      await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
      await abrirEstado(page, tema);
      await sinViolaciones(page);
    });
  });
});

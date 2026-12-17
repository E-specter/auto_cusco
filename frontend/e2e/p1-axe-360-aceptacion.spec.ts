/**
 * Criterio 22 de P-1 (Marco): axe sin violaciones en `/pruebas/marco` (con cambios en dos paneles, con `?barra=1` y con
 * `?canal=1`) y en `/contacto` sin API, en claro y en oscuro, a 360 y a 1280 px; y ninguna de esas páginas se desplaza
 * de lado a 360. Contra la página de prueba y la API falsa de Datos de contacto. Datos sintéticos (900000xxx).
 */
import { expect, test, type Page } from '@playwright/test';

import { apiContacto, montarApiContacto } from './api-falsa-contacto-hi-f27';
import {
  PANEL_DOS,
  PANEL_UNO,
  PIE,
  TEXTO_DOS,
  TEXTO_UNO,
  abrirMarco,
  escribir,
  esperarPies,
  estadoDe,
  panel,
  pie,
  tieneCambios,
} from './p1-apoyo';
import { ALTO_VENTANA, ANCHO_MOVIL, COMBINACIONES, fijarApariencia, sinViolaciones } from './ux2-apoyo';

const CASOS_MARCO = [
  { nombre: 'con cambios en dos paneles', consulta: '', conCambios: true },
  { nombre: 'con la barra de acción', consulta: '?barra=1', conCambios: false },
  { nombre: 'con el canal', consulta: '?canal=1', conCambios: false },
];

const vista = (page: Page, ancho: number) => page.setViewportSize({ width: ancho, height: ALTO_VENTANA });

/** Hay desplazamiento de lado si el contenido es más ancho que la ventana. */
const desbordaDeLado = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

test.describe('axe (criterio 22)', () => {
  COMBINACIONES.forEach(({ tema, ancho }) => {
    CASOS_MARCO.forEach((caso) => {
      test(`/pruebas/marco ${caso.nombre}, ${tema} a ${ancho} px: sin violaciones`, async ({ page }) => {
        await vista(page, ancho);
        await abrirMarco(page, { consulta: caso.consulta, tema });

        if (caso.conCambios) {
          await esperarPies(page);
          await escribir(panel(page, PANEL_UNO), TEXTO_UNO);
          await escribir(panel(page, PANEL_DOS), TEXTO_DOS);
          await expect.poll(() => tieneCambios(pie(page, PANEL_UNO))).toBe(true);
          // Solo el primer pie con cambios lleva data-cambios: el segundo muestra su estado.
          await expect(estadoDe(pie(page, PANEL_DOS))).toHaveText(PIE.es.cambios);
        }

        await sinViolaciones(page);
      });
    });

    test(`/contacto sin API, ${tema} a ${ancho} px: sin violaciones`, async ({ page }) => {
      await vista(page, ancho);
      await fijarApariencia(page, { theme: tema, language: 'es' });
      await montarApiContacto(page, apiContacto({ sinRed: true }));
      await page.goto('/contacto');
      await expect(page.locator('[data-offline]')).toBeVisible();

      await sinViolaciones(page);
    });
  });
});

test.describe('a 360 px no se desplaza de lado (criterio 22)', () => {
  CASOS_MARCO.forEach((caso) => {
    test(`/pruebas/marco ${caso.nombre}`, async ({ page }) => {
      await vista(page, ANCHO_MOVIL);
      await abrirMarco(page, { consulta: caso.consulta });
      if (caso.conCambios) {
        await esperarPies(page);
        await escribir(panel(page, PANEL_UNO), TEXTO_UNO);
        await expect.poll(() => tieneCambios(pie(page, PANEL_UNO))).toBe(true);
      }

      expect(await desbordaDeLado(page)).toBe(false);
    });
  });

  test('/contacto sin API', async ({ page }) => {
    await vista(page, ANCHO_MOVIL);
    await fijarApariencia(page, { language: 'es' });
    await montarApiContacto(page, apiContacto({ sinRed: true }));
    await page.goto('/contacto');
    await expect(page.locator('[data-offline]')).toBeVisible();

    expect(await desbordaDeLado(page)).toBe(false);
  });
});

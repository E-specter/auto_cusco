/**
 * M-3, accesibilidad, ancho de 360 y variables de la plantilla: axe en claro y oscuro, a 360 y a 1280, con cambios en
 * dos paneles y con la pregunta de salida abierta; sin desborde horizontal a 360; y la plantilla muestra sus variables
 * y un ejemplo que se rehace al escribir. Criterios 28 y 30 de `docs/modulos/mowa_mes/cortes/M-3.md`. Teléfonos
 * sintéticos (900000xxx).
 */
import { expect, test } from '@playwright/test';

import { VARIABLES_PLANTILLA } from './api-falsa-mowa-mes';
import {
  abrir,
  ALTO,
  ANCHO_ESCRITORIO,
  ANCHO_MOVIL,
  campo,
  desbordeHorizontal,
  dialogoDeSalida,
  enlacesDeHerramientas,
  PLANTILLA_NUEVA,
  sinViolaciones,
  TEMAS,
} from './mowa-mes-m3-apoyo';

test.use({ reducedMotion: 'reduce' });

const ANCHOS = [ANCHO_MOVIL, ANCHO_ESCRITORIO] as const;

// ---- Criterio 28 ------------------------------------------------------------------------------------------------

TEMAS.forEach((tema) => {
  ANCHOS.forEach((ancho) => {
    test(`criterio 28: ${tema} a ${ancho} px, con cambios en dos paneles, no tiene violaciones de axe`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: ALTO });
      await abrir(page, { tema });

      await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
      await campo(page, 'limite').fill('2400000');

      await sinViolaciones(page);
    });

    test(`criterio 28: ${tema} a ${ancho} px, con la pregunta de salida abierta, no tiene violaciones de axe`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: ALTO });
      await abrir(page, { tema, ruta: '?volver=/contacto' });
      await campo(page, 'limite').fill('2400000');

      await enlacesDeHerramientas(page).first().click();
      await expect(dialogoDeSalida(page)).toBeVisible();

      await sinViolaciones(page);
    });
  });
});

test('criterio 28: a 360 px, con cambios, la pantalla no tiene desborde horizontal', async ({ page }) => {
  await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO });
  await abrir(page);
  await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
  await campo(page, 'limite').fill('2400000');

  expect(await desbordeHorizontal(page)).toBeLessThanOrEqual(0);
});

test('criterio 28: a 360 px, sin cambios, la pantalla no tiene desborde horizontal', async ({ page }) => {
  await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO });
  await abrir(page);

  expect(await desbordeHorizontal(page)).toBeLessThanOrEqual(0);
});

// ---- Criterio 30 ------------------------------------------------------------------------------------------------

test('criterio 30: la plantilla muestra sus variables como botones con texto', async ({ page }) => {
  await abrir(page);

  const variables = page.locator('[data-plantilla-variables] > *');
  await expect(variables).toHaveCount(VARIABLES_PLANTILLA.length);
  const textos = await variables.allTextContents();
  textos.forEach((texto) => expect(texto.trim()).not.toBe(''));
});

test('criterio 30: el ejemplo de la plantilla cambia al escribir, y muestra el texto escrito', async ({ page }) => {
  await abrir(page);
  const ejemplo = page.locator('[data-plantilla-ejemplo]');
  const antes = await ejemplo.textContent();

  await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);

  await expect(ejemplo).not.toHaveText(antes ?? '');
  await expect(ejemplo).toContainText('mowa_m3_');
});

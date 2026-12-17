/**
 * Criterio 22 de P-5-6: axe sin violaciones, en claro y oscuro, a 360 y a 1280, en Cartera y en Generar carga (sin
 * definiciones, con la vista previa lista y con un resultado de éxito). A 360 nada desborda. Con 1280 la barra de Cartera
 * no se ve (criterio 3), así que axe se pasa sin ella. Datos sintéticos.
 */
import { expect, test, type Page } from '@playwright/test';

import { desbordeHorizontal } from './p2-apoyo';
import {
  RUTA_CARTERA,
  abrirCartera,
  abrirListo,
  apiCartera,
  barraDeResultado,
  botonGenerar,
  fakeSinDefiniciones,
  guardadaVacia,
  resultadoDeGenerar,
} from './p56-apoyo';
import {
  ALTO_VENTANA,
  ANCHO_MOVIL,
  COMBINACIONES,
  ID_SELECCION,
  abrirGenerar,
  fakeGenerar,
  fijarApariencia,
  sinViolaciones,
} from './ux2-apoyo';

/** Pone el tamaño y la apariencia de la combinación antes de cargar la página. */
async function preparar(page: Page, tema: 'light' | 'dark', ancho: number): Promise<void> {
  await page.setViewportSize({ width: ancho, height: ALTO_VENTANA });
  await fijarApariencia(page, { theme: tema });
}

/**
 * A 360 nada desborda en horizontal; a 1280 no se comprueba, porque el criterio habla solo de 360. El helper devuelve
 * `scrollWidth - clientWidth`, que es negativo cuando no hay desborde: lo que se afirma es que no sea positivo.
 */
async function sinDesbordeA(page: Page, ancho: number): Promise<void> {
  if (ancho === ANCHO_MOVIL) expect(await desbordeHorizontal(page)).toBeLessThanOrEqual(0);
}

COMBINACIONES.forEach(({ tema, ancho }) => {
  test(`criterio 22, ${tema} a ${ancho} px: Cartera sin violaciones; con la barra a la vista solo a 360`, async ({ page }) => {
    await preparar(page, tema, ancho);
    await abrirCartera(page, apiCartera({ selecciones: [guardadaVacia()] }), `${RUTA_CARTERA}?seleccion=${ID_SELECCION}`);

    if (ancho === ANCHO_MOVIL) await expect(barraDeResultado(page)).toBeVisible();
    else await expect(barraDeResultado(page)).toBeHidden();
    await sinViolaciones(page);
    await sinDesbordeA(page, ancho);
  });

  test(`criterio 22, ${tema} a ${ancho} px: Generar carga sin definiciones, sin violaciones y sin desbordes`, async ({ page }) => {
    await preparar(page, tema, ancho);
    await abrirGenerar(page, fakeSinDefiniciones());

    await sinViolaciones(page);
    await sinDesbordeA(page, ancho);
  });

  test(`criterio 22, ${tema} a ${ancho} px: Generar carga con la vista previa lista, sin violaciones y sin desbordes`, async ({ page }) => {
    await preparar(page, tema, ancho);
    await abrirListo(page, fakeGenerar({ conSeleccion: true }));

    await sinViolaciones(page);
    await sinDesbordeA(page, ancho);
  });

  test(`criterio 22, ${tema} a ${ancho} px: Generar carga con un resultado de éxito, sin violaciones y sin desbordes`, async ({ page }) => {
    await preparar(page, tema, ancho);
    await abrirListo(page, fakeGenerar({ conSeleccion: true }));
    await Promise.all([page.waitForEvent('download'), botonGenerar(page).click()]);
    await expect(resultadoDeGenerar(page)).toBeVisible();

    await sinViolaciones(page);
    await sinDesbordeA(page, ancho);
  });
});

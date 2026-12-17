/**
 * Criterio 16 de P-2 (Piezas de canal): axe sin violaciones en la página de prueba (con los requisitos que faltan y con
 * todo listo) y en Generar carga con su selección, en claro y en oscuro, a 360 y a 1280 px; y nada desborda a 360 px.
 * Además, las dos campañas (MOWA MES y WhatsMKT) a 360 px, en claro y en oscuro, por lo que pidió el dueño. Datos sintéticos.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  RUTA_CAMPANA_MOWA,
  botonDePrueba,
  desbordeHorizontal,
  montarAmbas,
  montarPrueba,
  montarWhatsmkt,
  mundoMowa,
  resumenDeLaLista,
  RUTA_GENERAR,
} from './p2-apoyo';
import {
  ALTO_VENTANA,
  ANCHO_MOVIL,
  COMBINACIONES,
  ID_SELECCION,
  TOLERANCIA_PX,
  abrirGenerar,
  fakeGenerar,
  fijarApariencia,
  sinViolaciones,
} from './ux2-apoyo';

const RUTA_GENERAR_CON_SELECCION = `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`;

/** A 360 px no puede haber nada que desborde la página: la barra horizontal sería un fallo de la rejilla. */
async function sinDesbordarAl(page: Page, ancho: number): Promise<void> {
  if (ancho !== ANCHO_MOVIL) return;
  expect(await desbordeHorizontal(page)).toBeLessThanOrEqual(TOLERANCIA_PX);
}

COMBINACIONES.forEach(({ tema, ancho }) => {
  test.describe(`en ${tema === 'dark' ? 'oscuro' : 'claro'} a ${ancho} px`, () => {
    test('la página de prueba con los requisitos que faltan: sin violaciones de WCAG AA', async ({ page }) => {
      await fijarApariencia(page, { language: 'es', theme: tema });
      await page.setViewportSize({ width: ancho, height: ALTO_VENTANA });
      await montarPrueba(page);

      await sinViolaciones(page);
      await sinDesbordarAl(page, ancho);
    });

    test('la página de prueba con todo listo: sin violaciones de WCAG AA', async ({ page }) => {
      await fijarApariencia(page, { language: 'es', theme: tema });
      await page.setViewportSize({ width: ancho, height: ALTO_VENTANA });
      await montarPrueba(page);
      await botonDePrueba(page, 'supervisores').click();
      await botonDePrueba(page, 'mensaje').click();
      await expect(resumenDeLaLista(page)).toHaveText('Todo listo para crear');

      await sinViolaciones(page);
      await sinDesbordarAl(page, ancho);
    });

    test('Generar carga con su selección: sin violaciones de WCAG AA', async ({ page }) => {
      await fijarApariencia(page, { language: 'es', theme: tema });
      await page.setViewportSize({ width: ancho, height: ALTO_VENTANA });
      await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), RUTA_GENERAR_CON_SELECCION);

      await sinViolaciones(page);
      await sinDesbordarAl(page, ancho);
    });
  });
});

// Lo que pidió el dueño además del criterio 16: las dos campañas, a 360 px, en claro y en oscuro.
COMBINACIONES.filter(({ ancho }) => ancho === ANCHO_MOVIL).forEach(({ tema }) => {
  test.describe(`las campañas en ${tema === 'dark' ? 'oscuro' : 'claro'} a ${ANCHO_MOVIL} px`, () => {
    test('la campaña de MOWA MES: sin violaciones de WCAG AA', async ({ page }) => {
      await fijarApariencia(page, { language: 'es', theme: tema });
      await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_VENTANA });
      await montarAmbas(page, mundoMowa());
      await page.goto(RUTA_CAMPANA_MOWA);
      await expect(page.getByRole('heading', { name: 'Campaña de MOWA MES', level: 1 })).toBeVisible();

      await sinViolaciones(page);
      await sinDesbordarAl(page, ANCHO_MOVIL);
    });

    test('la campaña de WhatsMKT: sin violaciones de WCAG AA', async ({ page }) => {
      await fijarApariencia(page, { language: 'es', theme: tema });
      await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_VENTANA });
      await montarWhatsmkt(page);

      await sinViolaciones(page);
      await sinDesbordarAl(page, ANCHO_MOVIL);
    });
  });
});

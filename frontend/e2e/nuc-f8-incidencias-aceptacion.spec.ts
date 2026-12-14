/**
 * T-NUC-P1 dentro de T-NUC-F8 (criterio 25): el panel «Incidencias» de /cargas cuadra con los conteos del
 * resumen de cada versión, con la API falsa común (`e2e/api-falsa.ts`). Todo es sintético.
 */
import { expect, test } from '@playwright/test';

import { apiVacia, montarApi, version } from './api-falsa';
import { fijarAjuste, texto } from './api-falsa-partes-aceptacion';

const IDIOMA = 'es' as const;
const NINGUNO = 0;
const ID_VERSION = 7;

test.describe('T-NUC-P1: el panel de incidencias cuadra con el resumen', () => {
  test('25: con la API falsa común, el total del panel es la suma de errores, advertencias e informativas del resumen', async ({ page }) => {
    const versionFalsa = version({ id: ID_VERSION });
    const total = versionFalsa.incidencias_error + versionFalsa.incidencias_advertencia + versionFalsa.incidencias_info;
    const api = apiVacia();
    api.versiones = [versionFalsa];
    await fijarAjuste(page, IDIOMA);
    await montarApi(page, api);

    await page.goto('/cargas');

    await expect(page.getByText(texto(IDIOMA, 'console.incidencias.count', { total }), { exact: true })).toBeVisible();
    await expect(page.getByText(texto(IDIOMA, 'console.incidencias.emptyAll'), { exact: true })).toHaveCount(NINGUNO);
  });

  test('25b: el filtro de errores cuenta los errores que el resumen cuenta', async ({ page }) => {
    const versionFalsa = version({ id: ID_VERSION });
    const api = apiVacia();
    api.versiones = [versionFalsa];
    await fijarAjuste(page, IDIOMA);
    await montarApi(page, api);

    await page.goto('/cargas');
    await page.getByRole('button', { name: 'Error', exact: true }).click();

    await expect(
      page.getByText(texto(IDIOMA, 'console.incidencias.count', { total: versionFalsa.incidencias_error }), { exact: true }),
    ).toBeVisible();
  });

  test('25c: con cero incidencias en el resumen, el panel dice que la versión se procesó sin ninguna', async ({ page }) => {
    const sinIncidencias = version({ id: ID_VERSION, incidencias_error: 0, incidencias_advertencia: 0, incidencias_info: 0 });
    const api = apiVacia();
    api.versiones = [sinIncidencias];
    await fijarAjuste(page, IDIOMA);
    await montarApi(page, api);

    await page.goto('/cargas');

    await expect(page.getByText(texto(IDIOMA, 'console.incidencias.emptyAll'), { exact: true })).toBeVisible();
  });
});

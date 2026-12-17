/**
 * Criterios de aceptación 20 a 23 de T-UX-2 (Sábanas y textos), y el 25 para `/cargas`: la barra, la portada y el aviso
 * de Cartera dicen «Sábanas»; la pestaña de `/cargas`; el número de versiones bajo cada fecha del listón, sin «v»; y el
 * aviso de filas no guardadas en singular y en plural. Contra la API falsa; datos sintéticos.
 */
import { expect, test } from '@playwright/test';

import { apiVacia, montarApi, version, type ApiFalsa } from './api-falsa';
import { COMBINACIONES, ALTO_VENTANA, TEXTOS, fijarApariencia, sinViolaciones } from './ux2-apoyo';

const FECHA_A = '2026-09-10';
const FECHA_B = '2026-09-09';
const ID_VIGENTE = 1;
const ID_SEGUNDA_DE_LA_FECHA = 2;
const ID_DE_OTRA_FECHA = 3;
const NUMERO_DE_LA_SEGUNDA = 2;
/** The fake's version has 1 500 products and keeps 1 498 by default: its discarded rows are the total minus the kept. */
const FILAS_TOTAL = 1500;
const FILAS_NO_GUARDADAS_UNA = 1;
const FILAS_NO_GUARDADAS_TRES = 3;
const FILAS_GUARDADAS_UNA_NO = FILAS_TOTAL - FILAS_NO_GUARDADAS_UNA;
const FILAS_GUARDADAS_TRES_NO = FILAS_TOTAL - FILAS_NO_GUARDADAS_TRES;

/** The three versions of the listón: two of one date (one current, one not), and one of another date. */
function conListon(api: ApiFalsa, versiones: ApiFalsa['versiones']): ApiFalsa {
  return { ...api, versiones };
}

test.describe('criterio 20: «Sábanas» en la barra, la portada y el aviso de Cartera', () => {
  test('la barra dice «Sábanas» y lleva a /cargas; en en, «Sheets»', async ({ page }) => {
    await montarApi(page, apiVacia());
    await page.goto('/cartera');
    await expect(page.getByRole('link', { name: 'Sábanas', exact: true })).toHaveAttribute('href', '/cargas');

    await fijarApariencia(page, { language: 'en' });
    await page.goto('/cartera');
    await expect(page.getByRole('link', { name: 'Sheets', exact: true })).toHaveAttribute('href', '/cargas');
  });

  test('la portada dice «Ir a Sábanas»', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version({ id: ID_VIGENTE, fecha_corte: FECHA_A })];
    await montarApi(page, api);

    await page.goto('/');

    await expect(page.getByRole('link', { name: TEXTOS.sabanas.irEs, exact: true })).toHaveAttribute('href', '/cargas');
  });

  test('el aviso de Cartera sin fechas dice «Ir a Sábanas» y el cuerpo nuevo', async ({ page }) => {
    await montarApi(page, apiVacia());

    await page.goto('/cartera');

    await expect(page.getByRole('heading', { name: 'Todavía no hay cartera que seleccionar.' })).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: TEXTOS.sabanas.irEs, exact: true })).toHaveAttribute('href', '/cargas');
    await expect(page.getByText(TEXTOS.sabanas.sinFechasCuerpoEs, { exact: true })).toBeVisible();
  });
});

test.describe('criterio 21: la pestaña de /cargas', () => {
  test('se llama «Sábanas — auto_cusco»', async ({ page }) => {
    await montarApi(page, apiVacia());

    await page.goto('/cargas');

    await expect(page).toHaveTitle(TEXTOS.sabanas.tituloPestanaEs);
  });
});

test.describe('criterio 22: el número de versiones bajo cada fecha', () => {
  test('bajo cada fecha va el número sin «v», con su nombre accesible «N versiones» o «1 versión»', async ({ page }) => {
    const api = conListon(apiVacia(), [
      version({ id: ID_VIGENTE, fecha_corte: FECHA_A, version: 1, vigente: true }),
      version({ id: ID_SEGUNDA_DE_LA_FECHA, fecha_corte: FECHA_A, version: NUMERO_DE_LA_SEGUNDA, vigente: false }),
      version({ id: ID_DE_OTRA_FECHA, fecha_corte: FECHA_B, version: 1, vigente: true }),
    ]);
    await montarApi(page, api);

    await page.goto('/cargas');

    await expect(page.getByLabel('2 versiones', { exact: true })).toBeVisible();
    await expect(page.getByLabel('1 versión', { exact: true })).toBeVisible();
    await expect(page.getByText('v1', { exact: true })).toHaveCount(0);
    await expect(page.getByText('v2', { exact: true })).toHaveCount(0);
  });
});

test.describe('criterio 23: el aviso de filas no guardadas concuerda en número', () => {
  test('con una fila dice «1 fila no se guardó.»', async ({ page }) => {
    const api = conListon(apiVacia(), [version({ filas_ingestadas: FILAS_GUARDADAS_UNA_NO })]);
    await montarApi(page, api);

    await page.goto('/cargas');

    await expect(page.getByText('1 fila no se guardó.', { exact: true })).toBeVisible();
  });

  test('con más de una dice «3 filas no se guardaron.»', async ({ page }) => {
    const api = conListon(apiVacia(), [version({ filas_ingestadas: FILAS_GUARDADAS_TRES_NO })]);
    await montarApi(page, api);

    await page.goto('/cargas');

    await expect(page.getByText('3 filas no se guardaron.', { exact: true })).toBeVisible();
  });

  test('en en, «1 row was not saved.» con una fila', async ({ page }) => {
    await fijarApariencia(page, { language: 'en' });
    const api = conListon(apiVacia(), [version({ filas_ingestadas: FILAS_GUARDADAS_UNA_NO })]);
    await montarApi(page, api);

    await page.goto('/cargas');

    await expect(page.getByText('1 row was not saved.', { exact: true })).toBeVisible();
  });

  test('en en, «3 rows were not saved.» con más de una', async ({ page }) => {
    await fijarApariencia(page, { language: 'en' });
    const api = conListon(apiVacia(), [version({ filas_ingestadas: FILAS_GUARDADAS_TRES_NO })]);
    await montarApi(page, api);

    await page.goto('/cargas');

    await expect(page.getByText('3 rows were not saved.', { exact: true })).toBeVisible();
  });
});

test.describe('criterio 25: axe en /cargas con el listón', () => {
  test.use({ reducedMotion: 'reduce' });

  COMBINACIONES.forEach(({ tema, ancho }) => {
    test(`${tema === 'light' ? 'claro' : 'oscuro'} a ${ancho} px`, async ({ page }) => {
      await fijarApariencia(page, { theme: tema, language: 'es' });
      await page.setViewportSize({ width: ancho, height: ALTO_VENTANA });
      const api = conListon(apiVacia(), [
        version({ id: ID_VIGENTE, fecha_corte: FECHA_A, version: 1, vigente: true }),
        version({ id: ID_SEGUNDA_DE_LA_FECHA, fecha_corte: FECHA_A, version: NUMERO_DE_LA_SEGUNDA, vigente: false }),
      ]);
      await montarApi(page, api);
      await page.goto('/cargas');
      await expect(page.getByLabel('2 versiones', { exact: true })).toBeVisible();

      await sinViolaciones(page);
    });
  });
});

/**
 * T-MM-F14: the MOWA MES configuration screen without the notice that pointed at
 * the supervisors and the working calendar. Both have their own screens now and
 * the menu keeps the two links; the content of the screen must not repeat them.
 *
 * Criteria 1, 2, 3, 7, 8, 9 and 10 of docs/modulos/mowa_mes/cortes/T-MM-F14.md. The
 * dictionary and the stylesheet checks (4, 5 and 6) are in
 * frontend/tests/nucleo/mowa-mes-configuracion-sin-aviso.test.ts. Every number is
 * synthetic (900000xxx; ids de MES 990000xxx).
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiMowaMes } from './api-falsa-mowa-mes';
import { montarConfiguracion } from './api-falsa-speech-v2';

const RUTA = '/mowa-mes/configuracion';

// The same rules the rest of the suite uses (accesibilidad.spec.ts).
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

// The speech editor shows one button per segment: six of them in the fixture.
const SEGMENTOS = 6;
// The menu lists the two screens: at least one link to each, once per list it appears in.
const ENLACES_EN_EL_MENU = 2;
const ANCHO_MOVIL = 360;
const ALTO_MOVIL = 800;
const ANCHO_ESCRITORIO = 1280;
const ALTO_ESCRITORIO = 900;
// The Plataforma card: five fields in its grid (monthly limit, rows, bytes, rate, file name). T-MM-F20 took the WhatsApp out.
const TARJETA_PLATAFORMA = 'section[aria-labelledby="mm-plataforma-title"]';
const CAMPOS_PLATAFORMA = 5;
const COLUMNAS_PLATAFORMA = 3;

const segmentos = (page: Page) => page.locator('#mm-speech-v2 [data-segmento-botones] button');

/** The appearance is read before the first paint: set it before the page loads. */
async function preferencias(page: Page, tema: 'light' | 'dark', idioma: 'es' | 'en'): Promise<void> {
  await page.addInitScript(
    (elegido) => {
      localStorage.setItem('app:appearance', JSON.stringify(elegido));
    },
    { theme: tema, language: idioma },
  );
}

/** The screen with its whole API, loaded: the speech editor shows its six segments. */
async function abrir(page: Page): Promise<void> {
  await montarConfiguracion(page, apiMowaMes());
  await page.goto(RUTA);
  await expect(segmentos(page)).toHaveCount(SEGMENTOS);
}

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(resumen).toEqual([]);
}

test.describe('sin el aviso de las pantallas que se mudaron', () => {
  test('en español no hay aviso ni su texto (criterio 1)', async ({ page }) => {
    await preferencias(page, 'light', 'es');
    await montarConfiguracion(page, apiMowaMes());
    await page.goto(RUTA);
    await expect(page.getByRole('heading', { name: 'Configuración de MOWA MES' })).toBeVisible();
    await expect(segmentos(page)).toHaveCount(SEGMENTOS);

    await expect(page.locator('[data-pantallas-nuevas]')).toHaveCount(0);
    await expect(
      page.getByText('Los supervisores y el calendario laboral ahora tienen su propia pantalla', { exact: false }),
    ).toHaveCount(0);
  });

  test('en inglés tampoco está el aviso (criterio 2)', async ({ page }) => {
    await preferencias(page, 'light', 'en');
    await montarConfiguracion(page, apiMowaMes());
    await page.goto(RUTA);
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(segmentos(page)).toHaveCount(SEGMENTOS);

    await expect(page.locator('[data-pantallas-nuevas]')).toHaveCount(0);
    // The English wording of the notice as it was on main (en.json, mowaMes.config.pantallasNuevas), whole.
    await expect(
      page.getByText('Supervisors and the working calendar now have their own screens:', { exact: false }),
    ).toHaveCount(0);
  });

  test('el contenido de la configuración no enlaza a supervisores ni a calendario; el menú sí (criterio 3)', async ({
    page,
  }) => {
    await preferencias(page, 'light', 'es');
    await abrir(page);

    const menu = page.getByRole('navigation', { name: 'Secciones' });
    await menu.getByRole('button', { name: 'Herramientas' }).click();
    await expect(menu.getByRole('link', { name: 'Supervisores' })).toHaveAttribute('href', '/supervisores');
    await expect(menu.getByRole('link', { name: 'Calendario laboral' })).toHaveAttribute('href', '/calendario');

    // Every link to the two screens on the page must be one of the menu's: none in the content.
    const enElMenu = menu.locator('a[href="/supervisores"], a[href="/calendario"]');
    const enLaPagina = page.locator('a[href="/supervisores"], a[href="/calendario"]');
    expect(await enElMenu.count()).toBeGreaterThanOrEqual(ENLACES_EN_EL_MENU);
    await expect(enLaPagina).toHaveCount(await enElMenu.count());
  });

  test('los paneles de plataforma y el speech cargan con sus valores (criterio 7)', async ({ page }) => {
    await preferencias(page, 'light', 'es');
    await abrir(page);

    await expect(page.getByLabel('Límite mensual de SMS')).toHaveValue('2500000');
    await expect(page.getByLabel('Filas por archivo', { exact: true })).toHaveValue('50000');
    await expect(page.getByRole('button', { name: 'Guardar plataforma' })).toBeVisible();
    await expect(page.locator('[data-speech-inmutable]')).toBeVisible();
  });
});

test.describe('la configuración sin violaciones de accesibilidad', () => {
  test.use({ reducedMotion: 'reduce' });

  (['light', 'dark'] as const).forEach((tema) => {
    test(`tema ${tema === 'light' ? 'claro' : 'oscuro'}, sin el aviso (criterio 8)`, async ({ page }) => {
      await preferencias(page, tema, 'es');
      await abrir(page);
      await expect(page.getByRole('heading', { name: 'Configuración de MOWA MES' })).toBeVisible();
      await sinViolaciones(page);
    });
  });
});

test('la configuración a 360 px no tiene desplazamiento lateral (criterio 9)', async ({ page }) => {
  await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
  await preferencias(page, 'light', 'es');
  await abrir(page);
  await expect(page.getByRole('heading', { name: 'Configuración de MOWA MES' })).toBeVisible();

  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(desborde).toBeLessThanOrEqual(0);
});

test.describe('plataforma dentro de su tarjeta (criterio 10)', () => {
  test('a 360, ningún campo de Plataforma sobresale de su tarjeta (criterio 10)', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await preferencias(page, 'light', 'es');
    await abrir(page);

    await expect(page.locator(`${TARJETA_PLATAFORMA} .mm-plataforma > .field`)).toHaveCount(CAMPOS_PLATAFORMA);
    // Px that each field and each input of the card runs past the card's right edge; 0 when it stays inside.
    const sobras = await page.evaluate((tarjeta) => {
      const borde = document.querySelector(tarjeta)!.getBoundingClientRect().right;
      const elementos = document.querySelectorAll(`${tarjeta} .mm-plataforma > .field, ${tarjeta} .mm-plataforma input`);
      return Array.from(elementos, (el) => Math.max(0, el.getBoundingClientRect().right - borde));
    }, TARJETA_PLATAFORMA);
    expect(sobras.length).toBeGreaterThanOrEqual(CAMPOS_PLATAFORMA);
    expect(sobras.filter((sobra) => sobra > 0)).toEqual([]);
  });

  test('a 1280, el panel de Plataforma sigue con tres columnas (criterio 10)', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_ESCRITORIO, height: ALTO_ESCRITORIO });
    await preferencias(page, 'light', 'es');
    await abrir(page);

    const campos = page.locator(`${TARJETA_PLATAFORMA} .mm-plataforma > .field`);
    await expect(campos).toHaveCount(CAMPOS_PLATAFORMA);
    // Distinct x positions where the fields start: one per column.
    const izquierdas = await campos.evaluateAll((lista) => lista.map((campo) => Math.round(campo.getBoundingClientRect().left)));
    expect(new Set(izquierdas).size).toBe(COLUMNAS_PLATAFORMA);
    // And the grid declares the same number of tracks.
    const pistas = await page
      .locator(`${TARJETA_PLATAFORMA} .mm-plataforma`)
      .evaluate((grilla) => getComputedStyle(grilla).gridTemplateColumns.split(' ').length);
    expect(pistas).toBe(COLUMNAS_PLATAFORMA);
  });
});

/**
 * T-MM-F14: the MOWA MES configuration screen without the notice that pointed at
 * the supervisors and the working calendar. Both have their own screens now and
 * the menu keeps the two links; the content of the screen must not repeat them.
 *
 * Criteria 1, 2, 3, 7, 8, 9 and 10 of docs/modulos/mowa_mes/cortes/T-MM-F14.md. The
 * dictionary and the stylesheet checks (4, 5 and 6) are in
 * frontend/tests/nucleo/mowa-mes-configuracion-sin-aviso.test.ts. Every number is
 * synthetic (900000xxx; ids de MES 990000xxx).
 *
 * Ajustado por M-3 (docs/modulos/mowa_mes/cortes/M-3.md): el criterio 3 ya no pide que el contenido no enlace a esas
 * pantallas, sino que solo lo haga desde el aviso de herramientas, con vuelta. El criterio 7 mira los paneles nuevos
 * (Límites y costo, con sus campos). El criterio 10 deja de mirar la tarjeta de Plataforma, que M-3 quita: su
 * comprobación de tres columnas a 1280 se retiró, y la de 360 pasa a los campos de Límites y costo.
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
// Los campos del panel Límites y costo de M-3: el límite, las filas, los bytes (en MB) y la tarifa.
const CAMPOS_LIMITES = ['#mm-limite', '#mm-registros', '#mm-bytes', '#mm-tarifa'];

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

  test('el contenido enlaza a supervisores y calendario solo desde el aviso de herramientas, con vuelta; el menú sigue con sus dos enlaces (criterio 3)', async ({
    page,
  }) => {
    await preferencias(page, 'light', 'es');
    await abrir(page);

    const menu = page.getByRole('navigation', { name: 'Secciones' });
    await menu.getByRole('button', { name: 'Herramientas' }).click();
    await expect(menu.getByRole('link', { name: 'Supervisores' })).toHaveAttribute('href', '/supervisores');
    await expect(menu.getByRole('link', { name: 'Calendario laboral' })).toHaveAttribute('href', '/calendario');

    // Los enlaces a las dos pantallas que no son del menú: todos están en el aviso de herramientas, y llevan vuelta.
    const enElMenu = menu.locator('a[href="/supervisores"], a[href="/calendario"]');
    const aDosPantallas = page.locator('a[href^="/supervisores"], a[href^="/calendario"]');
    const enElAviso = page.locator('[data-herramientas] a[href^="/supervisores"], [data-herramientas] a[href^="/calendario"]');
    expect(await enElMenu.count()).toBeGreaterThanOrEqual(ENLACES_EN_EL_MENU);
    await expect(aDosPantallas).toHaveCount((await enElMenu.count()) + (await enElAviso.count()));
    for (const enlace of await enElAviso.all()) {
      expect(await enlace.getAttribute('href')).toContain('volver=');
    }
  });

  test('los campos de Límites y costo cargan con sus valores, y el speech también (criterio 7)', async ({ page }) => {
    await preferencias(page, 'light', 'es');
    await abrir(page);

    await expect(page.locator('#mm-limite')).toHaveValue('2500000');
    await expect(page.locator('#mm-registros')).toHaveValue('50000');
    await expect(page.locator('[data-limites-guardar]')).toBeVisible();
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

test('a 360, ningún campo de Límites y costo sobresale de su panel (criterio 10)', async ({ page }) => {
  await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
  await preferencias(page, 'light', 'es');
  await abrir(page);

  const panel = page.locator('[data-form-limites]');
  await expect(panel.locator(CAMPOS_LIMITES.join(', '))).toHaveCount(CAMPOS_LIMITES.length);
  // Cuánto se sale cada campo por la derecha de su panel; 0 si cabe dentro.
  const sobras = await panel.evaluate((formulario, selectores) => {
    const borde = formulario.getBoundingClientRect().right;
    const campos = selectores.flatMap((s) => Array.from(formulario.querySelectorAll<HTMLElement>(s)));
    return campos.map((campo) => Math.max(0, campo.getBoundingClientRect().right - borde));
  }, CAMPOS_LIMITES);
  expect(sobras.length).toBe(CAMPOS_LIMITES.length);
  expect(sobras.filter((sobra) => sobra > 0)).toEqual([]);
});

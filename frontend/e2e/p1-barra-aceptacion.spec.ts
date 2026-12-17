/**
 * Criterios 1 a 4 de P-1 (Marco): la barra de navegación y la cabecera. El 1 en datos (las secciones, y Consultas
 * vacía) va en `tests/nucleo/p1-navegacion-aceptacion.test.ts`. Aquí, contra las API falsas de Cartera y de
 * Supervisores, lo que se ve: dos «|» a 1280, Herramientas activo en /supervisores, la reserva del alto de la cabecera
 * (`scroll-padding-block-start`) y el foco que no queda bajo la cabecera. Datos sintéticos (teléfonos 900000xxx).
 */
import { expect, test, type Page } from '@playwright/test';

import {
  apiSupervisionCalendario,
  apiVacia,
  montarApi,
  montarApiSupervisionCalendario,
  productosSinteticos,
  version,
} from './api-falsa';
import { apiContacto, montarApiContacto } from './api-falsa-contacto-hi-f27';
import { ANCHO_TABLET, PASOS_CABECERA, cambiarIdioma, recorrerSinTapar, textoDe } from './p1-apoyo';
import { ALTO_VENTANA, ANCHO_ESCRITORIO, ANCHO_MOVIL, TOLERANCIA_PX, fijarApariencia, type Idioma } from './ux2-apoyo';

const NUMERO = '900000123';
const PRODUCTOS_EN_CARTERA = 120;
const CABECERA = 'header.chrome';
const IDIOMAS: Idioma[] = ['es', 'en'];

const vista = (page: Page, ancho: number) => page.setViewportSize({ width: ancho, height: ALTO_VENTANA });

async function abrirCartera(page: Page): Promise<void> {
  const api = apiVacia();
  api.versiones = [version()];
  api.productos = productosSinteticos(PRODUCTOS_EN_CARTERA);
  await montarApi(page, api);
  await page.goto('/cartera');
  await expect(page.locator('.productos__tabla')).toBeVisible();
}

/**
 * Lo que la página reserva arriba (`scroll-padding-block-start` de `html`) y lo que debe reservar: el alto real de la
 * cabecera más el token `--space-3`, que se mide con una sonda y no a mano.
 */
function reservaDeLaCabecera(page: Page): Promise<{ reservado: number; esperado: number }> {
  return page.evaluate(() => {
    const sonda = document.createElement('div');
    sonda.style.setProperty('padding-block-start', 'var(--space-3)');
    document.body.append(sonda);
    const espacio = parseFloat(getComputedStyle(sonda).paddingBlockStart);
    sonda.remove();
    const cabecera = document.querySelector('header.chrome');
    const alto = cabecera ? cabecera.getBoundingClientRect().height : 0;
    return {
      reservado: parseFloat(getComputedStyle(document.documentElement).scrollPaddingBlockStart),
      esperado: alto + espacio,
    };
  });
}

const desviacion = async (page: Page): Promise<number> => {
  const { reservado, esperado } = await reservaDeLaCabecera(page);
  return Math.abs(reservado - esperado);
};

test.describe('barra y cabecera (criterios 1 a 4)', () => {
  test('1: a 1280, la barra muestra las secciones sin una lista de Consultas, y se ven dos «|»', async ({ page }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirCartera(page);
    const nav = page.getByRole('navigation', { name: 'Secciones' });

    await expect(nav.getByRole('list', { name: 'Flujo diario' })).toBeVisible();
    await expect(nav.getByRole('list', { name: 'Canales' })).toBeVisible();
    await expect(nav.getByRole('list', { name: 'Herramientas' })).toBeVisible();
    await expect(nav.getByRole('list', { name: textoDe('es', 'nav.seccion.consultas') })).toHaveCount(0);
    await expect(nav.locator('.nav__divisor')).toHaveText(['|', '|']);
  });

  test('2: en /supervisores, Herramientas está activo y, abierto, su enlace lleva aria-current', async ({ page }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await montarApiSupervisionCalendario(page, apiSupervisionCalendario());
    await montarApiContacto(page, apiContacto({ whatsapp: NUMERO, conRespaldo: true }));
    await page.goto('/supervisores');
    const modulo = page.locator('[data-modulo="herramientas"]');

    await expect(modulo).toHaveAttribute('data-activo', 'true');
    await modulo.getByRole('button', { name: 'Herramientas', exact: true }).click();
    await expect(modulo.getByRole('link', { name: 'Supervisores', exact: true })).toHaveAttribute('aria-current', 'page');
  });

  IDIOMAS.forEach((idioma) => {
    [ANCHO_TABLET, ANCHO_ESCRITORIO].forEach((ancho) => {
      test(`3: a ${ancho} px, en ${idioma}, scroll-padding-block-start es el alto de la cabecera más --space-3`, async ({
        page,
      }) => {
        await vista(page, ancho);
        await fijarApariencia(page, { language: idioma });
        await abrirCartera(page);

        await expect.poll(() => desviacion(page)).toBeLessThanOrEqual(TOLERANCIA_PX);
      });
    });
  });

  test('3: a 360 px la reserva es 0', async ({ page }) => {
    await vista(page, ANCHO_MOVIL);
    await abrirCartera(page);

    await expect.poll(async () => (await reservaDeLaCabecera(page)).reservado).toBe(0);
  });

  test('3: si la cabecera cambia de alto (otro idioma, otro ancho), la reserva se actualiza', async ({ page }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await fijarApariencia(page, { language: 'es' });
    await abrirCartera(page);
    await expect.poll(() => desviacion(page)).toBeLessThanOrEqual(TOLERANCIA_PX);

    await cambiarIdioma(page, 'en');
    await expect.poll(() => desviacion(page)).toBeLessThanOrEqual(TOLERANCIA_PX);

    await vista(page, ANCHO_TABLET);
    await expect.poll(() => desviacion(page)).toBeLessThanOrEqual(TOLERANCIA_PX);
  });

  IDIOMAS.forEach((idioma) => {
    [ANCHO_TABLET, ANCHO_ESCRITORIO].forEach((ancho) => {
      test(`4: en Cartera, a ${ancho} px, en ${idioma}, Mayús+Tab desde el final no deja ningún foco bajo la cabecera`, async ({
        page,
      }) => {
        await vista(page, ancho);
        await fijarApariencia(page, { language: idioma });
        await abrirCartera(page);

        await page.locator('a[href]:visible, button:visible, input:visible, select:visible, textarea:visible').last().focus();
        const medidos = await recorrerSinTapar(page, 'Shift+Tab', PASOS_CABECERA, page.locator(CABECERA), CABECERA);

        expect(medidos).toBeGreaterThan(0);
      });
    });
  });
});

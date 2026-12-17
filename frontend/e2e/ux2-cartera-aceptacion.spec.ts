/**
 * Criterios de aceptación 14 a 19 de T-UX-2 (Cartera) y el 25 para Cartera: «Usar esta selección en:» con sus tres
 * enlaces, el hint de cambios sin guardar, el caso sin selección, el enlace que llega a Generar carga con la selección,
 * el aviso de vuelta junto a la línea y la introducción. Contra la API falsa; datos sintéticos.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi, seleccionGuardada, version, type ApiFalsa } from './api-falsa';
import {
  ALTO_VENTANA,
  CANTIDAD,
  COMBINACIONES,
  DIAS_DEL_FILTRO,
  ID_SELECCION,
  ID_SELECCION_NUEVA,
  NOMBRE_SELECCION,
  RUTA_GENERAR,
  TEXTOS,
  destino,
  fakeGenerar,
  fijarApariencia,
  selectorDeSeleccion,
  sinViolaciones,
} from './ux2-apoyo';

/** A Cartera fake with one version of the day and the saved selections given. */
function apiCartera(selecciones: ReturnType<typeof seleccionGuardada>[] = []): ApiFalsa {
  const api = apiVacia();
  api.versiones = [version()];
  api.selecciones = selecciones;
  return api;
}

/** The saved selection the tests start from: no filters, so the first filter a test adds is the only change. */
const guardadaVacia = () => seleccionGuardada({ id: ID_SELECCION, nombre: NOMBRE_SELECCION, filtros: [], orden: null });

const usarEn = (page: Page) => page.getByText(TEXTOS.cartera.usarEnEs);
const hintGuardar = (page: Page) => page.getByText(TEXTOS.cartera.hintGuardarEs);
const principal = (page: Page) => page.getByRole('main');

/** Saves the current selection under a name, through the dialog «Guardar la selección». */
async function guardarComoNueva(page: Page, nombre: string): Promise<void> {
  await page.getByRole('button', { name: 'Guardar como nueva' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Guardar la selección' });
  await dialogo.getByLabel('Nombre').fill(nombre);
  await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialogo).toBeHidden();
}

test.describe('criterio 14: «Usar esta selección en:» al guardar', () => {
  test('al guardar aparece la línea con los tres enlaces, cada uno con la selección guardada', async ({ page }) => {
    await montarApi(page, apiCartera());
    await page.goto('/cartera');
    await page.getByLabel('Cantidad (primeros n)').fill(String(CANTIDAD));

    await guardarComoNueva(page, 'Top 500');

    await expect(usarEn(page)).toBeVisible();
    const generar = destino(await principal(page).getByRole('link', { name: 'Generar carga', exact: true }).getAttribute('href'));
    expect(generar.pathname).toBe(RUTA_GENERAR);
    expect(generar.searchParams.get('seleccion')).toBe(String(ID_SELECCION_NUEVA));

    const mowaMes = destino(
      await principal(page).getByRole('link', { name: 'MOWA MES: campaña', exact: true }).getAttribute('href'),
    );
    expect(mowaMes.pathname).toBe('/mowa-mes/campana');
    expect(mowaMes.searchParams.get('seleccion')).toBe(String(ID_SELECCION_NUEVA));

    const whatsmkt = destino(
      await principal(page).getByRole('link', { name: 'WhatsMKT: campaña', exact: true }).getAttribute('href'),
    );
    expect(whatsmkt.pathname).toBe('/whatsmkt/campana');
    expect(whatsmkt.searchParams.get('seleccion')).toBe(String(ID_SELECCION_NUEVA));
  });
});

test.describe('criterios 15 y 16: la línea y el hint según haya cambios', () => {
  test('criterio 15: al cambiar un filtro la línea se reemplaza por el hint; al guardar de nuevo, vuelve', async ({ page }) => {
    await montarApi(page, apiCartera([guardadaVacia()]));
    await page.goto(`/cartera?seleccion=${ID_SELECCION}`);
    await expect(usarEn(page)).toBeVisible();

    await page.getByRole('button', { name: 'Agregar filtro' }).click();
    const fila = page.locator('[data-filtros] > .fila').first();
    await fila.getByLabel('Campo').selectOption('dias_atraso');
    await fila.getByLabel('Operador').selectOption('mayor');
    await fila.getByLabel('Valor').fill(String(DIAS_DEL_FILTRO));

    await expect(hintGuardar(page)).toBeVisible();
    await expect(usarEn(page)).toBeHidden();

    await page.getByRole('button', { name: 'Guardar cambios' }).click();

    await expect(usarEn(page)).toBeVisible();
    await expect(hintGuardar(page)).toBeHidden();
  });

  test('criterio 16: sin selección guardada y sin cambios, no hay ni línea ni hint', async ({ page }) => {
    await montarApi(page, apiCartera());
    await page.goto('/cartera');
    await expect(page.locator('[data-disponibles]')).toHaveText('3,200');

    await expect(usarEn(page)).toHaveCount(0);
    await expect(hintGuardar(page)).toHaveCount(0);
  });
});

test.describe('criterios 17 y 18: el enlace de punta a punta y el aviso de vuelta', () => {
  test('criterio 17: el enlace a Generar carga llega con la selección elegida, y Generar carga la deja elegida', async ({ page }) => {
    const fake = fakeGenerar({ conSeleccion: true });
    await montarApi(page, fake.base);
    await page.goto(`/cartera?seleccion=${ID_SELECCION}`);
    await expect(usarEn(page)).toBeVisible();

    await principal(page).getByRole('link', { name: 'Generar carga', exact: true }).click();

    await page.waitForURL((url) => url.pathname === RUTA_GENERAR && url.searchParams.get('seleccion') === String(ID_SELECCION));
    await expect(selectorDeSeleccion(page).locator('option:checked')).toHaveText(NOMBRE_SELECCION);
  });

  test('criterio 18: con ?volver= de un canal, se ve el aviso de vuelta y no la línea «Usar esta selección en»', async ({ page }) => {
    // Se invierte por P-5-6, criterio 7: con un ?volver= válido, la línea no sale nunca.
    await montarApi(page, apiCartera([guardadaVacia()]));

    await page.goto(`/cartera?seleccion=${ID_SELECCION}&volver=/mowa-mes/campana`);

    await expect(page.locator('[data-volver]')).toBeVisible();
    await expect(usarEn(page)).toBeHidden();
  });
});

test.describe('criterio 19: la introducción de Cartera', () => {
  test('dice el texto nuevo, en es', async ({ page }) => {
    await montarApi(page, apiCartera());
    await page.goto('/cartera');

    await expect(page.getByText(TEXTOS.cartera.introEs, { exact: true })).toBeVisible();
  });

  test('dice el texto nuevo, en en', async ({ page }) => {
    await fijarApariencia(page, { language: 'en' });
    await montarApi(page, apiCartera());
    await page.goto('/cartera');

    await expect(page.getByText(TEXTOS.cartera.introEn, { exact: true })).toBeVisible();
  });
});

test.describe('criterio 25: axe en Cartera con la línea «Usar esta selección en» a la vista', () => {
  test.use({ reducedMotion: 'reduce' });

  COMBINACIONES.forEach(({ tema, ancho }) => {
    test(`${tema === 'light' ? 'claro' : 'oscuro'} a ${ancho} px`, async ({ page }) => {
      await fijarApariencia(page, { theme: tema, language: 'es' });
      await page.setViewportSize({ width: ancho, height: ALTO_VENTANA });
      await montarApi(page, apiCartera([guardadaVacia()]));
      await page.goto(`/cartera?seleccion=${ID_SELECCION}`);
      await expect(usarEn(page)).toBeVisible();

      await sinViolaciones(page);
    });
  });
});

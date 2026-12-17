/**
 * Criterios 5 y 6 de T-HI-F28 (docs/modulos/herramientas/cortes/T-HI-F28.md): `/contacto` no es un canal, así que Cartera
 * y Columnas de carga se abren normales con `volver=/contacto` (sin aviso, y guardar se queda en la página), y
 * Supervisores y Calendario no muestran un texto de canal ni un `{canal}` sin reemplazar. Contra la API falsa; las
 * definiciones y los números son sintéticos.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiSupervisionCalendario, apiVacia, montarApi, montarApiSupervisionCalendario, seleccionGuardada, version } from './api-falsa';
import { apiDefiniciones, definicionFalsa, manejadorDefiniciones, type ApiFalsaDefiniciones } from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

const RUTA_CONTACTO = '/contacto';
const VOLVER_CONTACTO = `volver=${encodeURIComponent(RUTA_CONTACTO)}`;
const CANTIDAD = '500';
const ESTADO_CREADA = 201;
const FECHA_FIJA = '2026-10-15T12:00:00-05:00';
const PALABRAS_DE_CANAL = ['WhatsMKT', 'MOWA MES'];

const aviso = (page: Page) => page.locator('[data-volver]');
const pedidosA = (api: ApiFalsaDefiniciones, metodo: string, ruta: string) =>
  api.pedidos.filter((p) => p.metodo === metodo && p.ruta.split('?')[0] === ruta);

/** Columnas de carga, con su API falsa, sin mirar la pantalla de origen (esta prueba no navega fuera). */
async function abrirColumnas(page: Page, consulta: string, api: ApiFalsaDefiniciones): Promise<void> {
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(api)];
  await montarApi(page, base);
  await page.goto(`/columnas${consulta}`);
  await expect(page.locator('[data-contenido]')).toBeVisible();
}

// --- Criterio 5: Columnas de carga con volver=/contacto -------------------------------------------

test('criterio 5: /columnas?volver=/contacto sin definición no muestra aviso', async ({ page }) => {
  await abrirColumnas(page, `?${VOLVER_CONTACTO}`, apiDefiniciones());

  await expect(aviso(page)).toBeHidden();
});

test('criterio 5: /columnas?definicion=1&volver=/contacto no muestra aviso y guardar se queda en /columnas', async ({ page }) => {
  const api = apiDefiniciones();
  api.definiciones.push(definicionFalsa({ id: 1 }));
  await abrirColumnas(page, `?definicion=1&${VOLVER_CONTACTO}`, api);
  await expect(page.getByLabel('Definición guardada')).toHaveValue('1');
  await expect(aviso(page)).toBeHidden();

  await page.getByLabel('Nombre de la columna 1').fill('telefono_2');
  await page.getByRole('button', { name: 'Guardar' }).click();

  await expect(page.getByText('Guardada como versión 2.')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/columnas');
  expect(pedidosA(api, 'POST', '/definiciones-columnas/1/versiones')).toHaveLength(1);
});

// --- Criterio 5: Cartera con volver=/contacto -----------------------------------------------------

test('criterio 5: /cartera?volver=/contacto no muestra aviso y guardar la selección se queda en /cartera', async ({ page }) => {
  const api = apiVacia();
  api.versiones = [version()];
  api.respuestasCrearSeleccion = [
    {
      estado: ESTADO_CREADA,
      cuerpo: seleccionGuardada({ id: 7, nombre: 'Top 500 nueva', filtros: [], orden: null }),
    },
  ];
  await montarApi(page, api);

  await page.goto(`/cartera?${VOLVER_CONTACTO}`);
  await expect(page.locator('[data-disponibles]')).toHaveText('3,200');
  await expect(aviso(page)).toBeHidden();

  await page.getByLabel('Cantidad (primeros n)').fill(CANTIDAD);
  await page.getByRole('button', { name: 'Guardar como nueva' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Guardar la selección' });
  await dialogo.getByLabel('Nombre').fill('Top 500 nueva');
  await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click();

  await expect(page.getByText('«Top 500 nueva», sin cambios.')).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/cartera');
});

// --- Criterio 6: Supervisores y Calendario con volver=/contacto ------------------------------------

const HERRAMIENTAS = [
  { ruta: '/supervisores', contenido: '[data-contenido]' },
  { ruta: '/calendario', contenido: '[data-anio]' },
];

HERRAMIENTAS.forEach((herramienta) => {
  test(`criterio 6: ${herramienta.ruta}?volver=/contacto no muestra texto de canal ni {canal} sin reemplazar`, async ({ page }) => {
    // El mismo reloj fijo que la prueba del calendario: el año de la página y el de la API no dependen del equipo.
    await page.clock.setFixedTime(new Date(FECHA_FIJA));
    await montarApiSupervisionCalendario(page, apiSupervisionCalendario());

    await page.goto(`${herramienta.ruta}?${VOLVER_CONTACTO}`);
    await expect(page.locator(herramienta.contenido)).toBeVisible();

    const textosDelAviso = await aviso(page).allInnerTexts();
    textosDelAviso.forEach((texto) => {
      expect(texto).not.toContain('{canal}');
      PALABRAS_DE_CANAL.forEach((canal) => {
        expect(texto, canal).not.toContain(canal);
      });
    });
    expect(await page.locator('body').innerText()).not.toContain('{canal}');
  });
});

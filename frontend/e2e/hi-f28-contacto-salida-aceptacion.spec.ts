/**
 * Criterio 12 de T-HI-F28 (docs/modulos/herramientas/cortes/T-HI-F28.md): en `/contacto`, el enlace de vuelta a un canal
 * con un número sin guardar pide confirmar, con el diálogo de siempre; «Seguir editando» deja todo igual; confirmar sale
 * sin otra pregunta del navegador; sin cambios sale directo; y guardar no vuelve solo. Contra la API falsa; los números
 * son sintéticos (900000xxx).
 */
import { expect, test, type Page } from '@playwright/test';

import { apiContacto, montarApiContacto, type ApiFalsaContacto } from './api-falsa-contacto-hi-f27';

const NUMERO = '900000123';
const OTRO_NUMERO = '900000124';
const RUTA_CONTACTO = '/contacto';
const DESTINO_CANAL = '/whatsmkt/configuracion';
const CONSULTA = `?volver=${encodeURIComponent(DESTINO_CANAL)}`;
const TITULO = 'Datos de contacto';
const NIVEL_TITULO = 1;
const CAMPO_NUMERO = 'Número';
const TITULO_DIALOGO = 'Hay cambios sin guardar';
const ESTADO_OK = 200;
const TEXTO_GUARDADO = 'Guardado';

const campo = (page: Page) => page.getByLabel(CAMPO_NUMERO, { exact: true });
const pie = (page: Page) => page.locator('.pie-guardado');
const guardar = (page: Page) => pie(page).getByRole('button', { name: 'Guardar', exact: true });
const estadoDelPie = (page: Page) => page.locator('.pie-guardado [role="status"], .pie-guardado[role="status"]');
const enlaceDeVuelta = (page: Page) => page.locator('[data-volver-enlace]');
const puts = (api: ApiFalsaContacto) => api.pedidos.filter((pedido) => pedido.metodo === 'PUT');

/** El canal de destino: no es lo que se prueba, solo dónde aterriza el analista. */
async function canalDeMentira(page: Page): Promise<void> {
  await page.route(
    (url) => url.pathname.startsWith('/whatsmkt/'),
    (ruta) => ruta.fulfill({ status: ESTADO_OK, contentType: 'text/html', body: '<!doctype html><title>canal</title><p>canal</p>' }),
  );
}

/** /contacto con su vuelta a WhatsMKT. Espera la respuesta del GET para que el campo ya esté activo. */
async function abrir(page: Page, api: ApiFalsaContacto): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: 'es' }));
  });
  await canalDeMentira(page);
  await montarApiContacto(page, api);
  const cargada = page.waitForResponse(
    (respuesta) => respuesta.request().method() === 'GET' && new URL(respuesta.url()).pathname === '/api/contacto',
  );
  await page.goto(`${RUTA_CONTACTO}${CONSULTA}`);
  await cargada;
  await expect(page.getByRole('heading', { name: TITULO, level: NIVEL_TITULO })).toBeVisible();
}

test('sin cambios, el enlace de vuelta sale directo a su canal, sin diálogo', async ({ page }) => {
  await abrir(page, apiContacto({ whatsapp: NUMERO }));

  await enlaceDeVuelta(page).click();

  await page.waitForURL((url) => url.pathname === DESTINO_CANAL);
  await expect(page.getByRole('dialog', { name: TITULO_DIALOGO })).toHaveCount(0);
});

test('con un número sin guardar, el enlace pide confirmar; «Seguir editando» deja todo igual', async ({ page }) => {
  const api = apiContacto({ whatsapp: NUMERO });
  await abrir(page, api);
  await campo(page).fill(OTRO_NUMERO);

  await enlaceDeVuelta(page).click();
  const dialogo = page.getByRole('dialog', { name: TITULO_DIALOGO });
  await expect(dialogo).toBeVisible();
  await dialogo.getByRole('button', { name: 'Seguir editando' }).click();

  await expect(dialogo).toBeHidden();
  expect(new URL(page.url()).pathname).toBe(RUTA_CONTACTO);
  await expect(campo(page)).toHaveValue(OTRO_NUMERO);
  await expect(enlaceDeVuelta(page)).toBeVisible();
  expect(puts(api)).toHaveLength(0);
});

test('confirmar en el diálogo sale sin otra pregunta del navegador', async ({ page }) => {
  const preguntasDelNavegador: string[] = [];
  page.on('dialog', (pregunta) => {
    preguntasDelNavegador.push(pregunta.type());
    void pregunta.accept();
  });
  await abrir(page, apiContacto({ whatsapp: NUMERO }));
  await campo(page).fill(OTRO_NUMERO);

  await enlaceDeVuelta(page).click();
  const dialogo = page.getByRole('dialog', { name: TITULO_DIALOGO });
  await expect(dialogo).toBeVisible();
  await dialogo.getByRole('button', { name: 'Descartar cambios' }).click();

  await page.waitForURL((url) => url.pathname === DESTINO_CANAL);
  expect(preguntasDelNavegador).toEqual([]);
});

test('guardar no vuelve solo: tras guardar, la página sigue en /contacto', async ({ page }) => {
  const api = apiContacto({ whatsapp: NUMERO });
  await abrir(page, api);
  await campo(page).fill(OTRO_NUMERO);

  const guardado = page.waitForResponse((respuesta) => respuesta.request().method() === 'PUT');
  await guardar(page).click();
  await guardado;

  await expect(estadoDelPie(page)).toContainText(TEXTO_GUARDADO);
  expect(new URL(page.url()).pathname).toBe(RUTA_CONTACTO);
  expect(puts(api)).toHaveLength(1);
});

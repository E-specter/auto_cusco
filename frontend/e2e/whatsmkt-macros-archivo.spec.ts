/**
 * The macros of the file of each campaign (T-WM-F12, docs/whatsmkt-interfaz.md §14), end to end against an intercepted API: the preview shows
 * the numbers of the file of each campaign, the card and the detail of the tracking say the message with them and warn it is renumbered, and
 * more than 5 macros is an error of its campaign. The fake's definition has 4 macros: titular, vencimiento, cuota and saldo.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt, texto, type CampanaFalsa } from './api-falsa-whatsmkt-campana';
import { montarSeguimientoWhatsmkt, seguimientoFalso } from './api-falsa-whatsmkt-seguimiento';
import { montarSeleccion } from './apoyo-seleccion';

const AVISO = 'Este archivo lleva solo las macros que usa su mensaje, numeradas desde 1 en el orden en que aparecen. Por eso los números pueden no coincidir con los de la definición.';

function apiConfigurada(): ApiFalsaWhatsmkt {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = 11;
  // The WhatsApp every channel shares: a message with the link needs one to be created (W-1).
  api.contacto.whatsapp = '900000123';
  api.segmentos[0].texto_guardado_id = 101;
  api.segmentos[1].texto_guardado_id = 102;
  return api;
}

/** 101 uses macros 1, 2 and 4; 102 uses all four; 103 uses none. */
const conCuatro = (parcial: Partial<CampanaFalsa> = {}) =>
  campanaFalsa({
    definicion: 4,
    textos: [texto(101, 'Preventivo'), texto(102, 'Tramo 2'), texto(103, 'Sin macros')],
    usadas: { 101: [1, 2, 4], 102: [1, 2, 3, 4], 103: [] },
    ...parcial,
  });

async function conSeleccion(page: Page, campana = conCuatro()): Promise<CampanaFalsa> {
  await montarApiWhatsmkt(page, apiConfigurada());
  await montarCampanaWhatsmkt(page, campana);
  await montarSeleccion(page);
  await page.goto('/whatsmkt/campana');
  await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 1000' });
  await expect(page.locator('[data-campana]')).toBeVisible();
  await expect(page.locator('[data-previa]')).toHaveAttribute('data-calculando', 'false');
  return campana;
}

const cabeceras = (page: Page) => page.locator('[data-muestra] thead th');
const renumeradas = (page: Page) => page.locator('[data-macros-renumeradas]');
const problemas = (page: Page) => page.locator('[data-problemas-lista] li');
const ficha = (page: Page) => page.locator('#wm-sec-ficha');
const textoDeFicha = (page: Page) => ficha(page).locator('.wm-ficha__dato').nth(6);

async function crearLote(page: Page): Promise<void> {
  await page.locator('[data-franja="horario_1"]').check();
  await expect(page.locator('[data-crear]')).toBeEnabled();
  await page.locator('[data-crear]').click();
  await expect(ficha(page)).toBeVisible();
}

test.describe('la previsualización', () => {
  test('un mensaje con las macros 1, 2 y 4 muestra tres columnas numeradas desde 1, con su etiqueta y el aviso', async ({ page }) => {
    await conSeleccion(page);

    await expect(cabeceras(page)).toHaveCount(4);
    await expect(cabeceras(page).nth(1)).toContainText('[$MARCRO1$]');
    await expect(cabeceras(page).nth(1)).toContainText('Nombres del titular');
    await expect(cabeceras(page).nth(2)).toContainText('[$MARCRO2$]');
    await expect(cabeceras(page).nth(2)).toContainText('Vencimiento');
    await expect(cabeceras(page).nth(3)).toContainText('[$MARCRO3$]');
    await expect(cabeceras(page).nth(3)).toContainText('Saldo');
    await expect(renumeradas(page)).toHaveText(AVISO);
    // The example takes the first product row, with every marker replaced by the cell of its column in the file.
    await expect(page.locator('[data-ejemplo]')).toHaveText(/^Hola Maria 2026-10-20 1500\.50, Preventivo/);
    await expect(page.locator('[data-ejemplo]')).not.toContainText('[$MACRO');
    await expect(renumeradas(page)).toHaveClass(/field__hint/);
    await expect(renumeradas(page).locator('xpath=self::*[contains(@class,"notice")]')).toHaveCount(0);
  });

  test('el lote por segmento cambia las columnas y el aviso al cambiar de campaña, y un mensaje sin macros deja solo el número', async ({ page }) => {
    await conSeleccion(page);

    await page.locator('[data-campanas] button').nth(1).click();

    await expect(cabeceras(page)).toHaveCount(5);
    await expect(cabeceras(page).nth(4)).toContainText('[$MARCRO4$]');
    await expect(renumeradas(page)).toBeHidden();

    await page.locator('#wm-mensaje-1_a_8').selectOption({ label: 'Sin macros' });
    await expect(page.locator('[data-previa]')).toHaveAttribute('data-calculando', 'false');
    await page.locator('[data-campanas] button').nth(1).click();

    await expect(cabeceras(page)).toHaveCount(1);
    await expect(cabeceras(page).first()).toContainText('número');
    await expect(renumeradas(page)).toHaveText(AVISO);
  });

  test('un mensaje con 6 macros es un error en el resumen, con «Crear» inactivo y «Editar en la configuración» en lugar de «Ir al campo»; ya no hay nota de 5 variables (T-WM-F5)', async ({ page }) => {
    await conSeleccion(page, conCuatro({ definicion: 7, usadas: { 101: [1, 2, 3, 4, 5, 6], 102: [1, 2, 3], 103: [] } }));
    await page.locator('[data-franja="horario_1"]').check();

    await expect(cabeceras(page)).toHaveCount(7);
    await expect(page.locator('[data-cinco-macros-previa]')).toHaveCount(0);
    await expect(problemas(page)).toHaveCount(1);
    await expect(problemas(page).first()).toContainText('Preventiva · El mensaje usa 6 macros: WhatsMKT admite hasta 5.');
    await expect(page.locator('[data-crear]')).toBeDisabled();
    // The way out is the message itself, in the settings; there is no field of the form to go to.
    await expect(problemas(page).first().getByRole('link', { name: 'Editar en la configuración' })).toHaveAttribute('href', /^\/whatsmkt\/configuracion\?/);
    await expect(problemas(page).first().getByRole('button', { name: 'Ir al campo' })).toHaveCount(0);

    // The definition has 7 macros and the table under «Archivo de carga» still says them all.
    await expect(page.locator('[data-columnas-tabla] tbody tr')).toHaveCount(8);
  });

  test('un mensaje de 3 macros en una definición de 7 no es un error', async ({ page }) => {
    await conSeleccion(page, conCuatro({ definicion: 7, usadas: { 101: [1, 2, 3], 102: [1, 2, 3], 103: [] } }));
    await page.locator('[data-franja="horario_1"]').check();

    await expect(cabeceras(page)).toHaveCount(4);
    await expect(problemas(page)).toHaveCount(0);
  });

  test('lo que no cambia: la tabla de la definición y el bloque de «Mensaje» siguen con los números de la definición', async ({ page }) => {
    await conSeleccion(page);

    await expect(page.locator('[data-columnas-tabla] tbody tr')).toHaveCount(5);
    await expect(page.locator('[data-columnas-tabla] tbody tr').last()).toContainText('[$MARCRO4$]');
    await expect(page.locator('[data-texto-mensaje="preventiva"] mark.wm-macro').nth(2)).toHaveText('[$MACRO4$]');
    await expect(page.locator('[data-texto-mensaje="preventiva"] mark.wm-macro').nth(2)).toHaveAttribute('title', 'MACRO4 · Saldo');
  });
});

test.describe('la ficha del lote creado', () => {
  test('«Texto del mensaje» lleva [$MACRO3$] donde la configuración dice [$MACRO4$], con el aviso debajo, y «Copiar» copia ese texto', async ({ page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await conSeleccion(page);
    await crearLote(page);

    await expect(textoDeFicha(page).locator('.wm-ficha__valor')).toContainText('[$MACRO1$] [$MACRO2$] [$MACRO3$], Preventivo');
    await expect(textoDeFicha(page).locator('.wm-ficha__valor')).not.toContainText('[$MACRO4$]');
    await expect(textoDeFicha(page).locator('dd .field__hint')).toHaveText(AVISO);
    await expect(textoDeFicha(page).locator('.notice')).toHaveCount(0);
    await ficha(page).getByRole('button', { name: 'Copiar Texto del mensaje' }).click();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('[$MACRO1$] [$MACRO2$] [$MACRO3$], Preventivo');

    // The second campaign uses every macro of the definition: its card has no warning.
    await ficha(page).locator('[data-ficha-campanas] button').nth(1).click();
    await expect(textoDeFicha(page).locator('.wm-ficha__valor')).toContainText('[$MACRO4$], Tramo 2');
    await expect(textoDeFicha(page).locator('.field__hint')).toHaveCount(0);
  });

  test('a 360 px el aviso va bajo el valor, sin desbordar', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 900 });
    await conSeleccion(page);
    await crearLote(page);

    const aviso = textoDeFicha(page).locator('dd .field__hint');
    await expect(aviso).toBeVisible();
    const caja = await aviso.boundingBox();
    expect(caja!.x + caja!.width).toBeLessThanOrEqual(360);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  });
});

test.describe('el detalle del seguimiento', () => {
  test('una campaña renumerada lleva el aviso bajo el texto del mensaje, y una vieja no', async ({ page }) => {
    const estado = seguimientoFalso();
    estado.campanas.find((c) => c.resumen.id === 38)!.renumerada = true;
    estado.campanas.find((c) => c.resumen.id === 38)!.mensaje = 'Hola [$MACRO1$] [$MACRO2$] [$MACRO3$], Preventivo.';
    await montarApiWhatsmkt(page, apiWhatsmkt());
    await montarSeguimientoWhatsmkt(page, estado);
    await page.goto('/whatsmkt/seguimiento?campana=38');
    const datos = page.locator('[data-detalle-datos] .wm-ficha__dato');
    await expect(datos).toHaveCount(7);

    await expect(datos.nth(6).locator('dd .field__hint')).toHaveText(AVISO);
    await expect(datos.nth(6).locator('.wm-ficha__valor')).toContainText('[$MACRO3$]');
    // The empty macro says the number of the file and the label of its column: the saldo is macro 3 there, not 4.
    const exclusiones = page.locator('[data-detalle-exclusiones] tbody tr');
    await expect(exclusiones.nth(4)).toContainText('La macro 3 (Saldo) queda vacía y su columna no tiene valor por defecto.');
    await expect(exclusiones.nth(4)).not.toContainText('La macro 4');

    await page.goto('/whatsmkt/seguimiento?campana=37');
    await expect(page.locator('[data-detalle-datos] .wm-ficha__dato')).toHaveCount(7);
    await expect(page.locator('[data-detalle-datos] .field__hint')).toHaveCount(0);
  });
});

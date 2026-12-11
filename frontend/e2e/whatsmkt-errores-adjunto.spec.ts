/**
 * The refusals of a photo and of an attachment, read under their own field (T-WM-F7): the three photo codes and the
 * attachment weight, uploaded from the campaign, and the library's own codes, end to end against an intercepted API.
 * Each text is checked whole, with its real numbers and no braces, in es and in en. Every name and size is invented.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiWhatsmkt, errorWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt, texto } from './api-falsa-whatsmkt-campana';
import { mensajesFalsos, montarMensajesWhatsmkt } from './api-falsa-whatsmkt-mensajes';
import { montarSeleccion } from './apoyo-seleccion';

const RUTA_CAMPANA = '/whatsmkt/campana';
const RUTA_CONFIGURACION = '/whatsmkt/configuracion';

/** The 422 the API answers for a refused file. */
const RECHAZADO = 422;
/** The default definition, and the two messages the first segments own, as the seed leaves them. */
const DEFINICION_DEFECTO = 11;
const TEXTO_PREVENTIVO = 101;
const TEXTO_TRAMO_2 = 102;
const VERSION_PREVENTIVO = 3;
/** A photo of 640 × 480 pixels, and a file of 2,5 MB against the photo's 1 MB limit. */
const ANCHO_FOTO = 640;
const ALTO_FOTO = 480;
const PESO_FOTO = 2_500_000;
/** An image of 300 KB against the 240 KB its type admits. */
const PESO_IMAGEN = 300_000;
const MAXIMO_IMAGEN = 240_000;

/** The default definition is chosen and the first two segments own their message, as the seed leaves them. */
function apiConfigurada(): ApiFalsaWhatsmkt {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = DEFINICION_DEFECTO;
  api.segmentos[0].texto_guardado_id = TEXTO_PREVENTIVO;
  api.segmentos[1].texto_guardado_id = TEXTO_TRAMO_2;
  return api;
}

/** Opens the campaign with a saved selection, as the upload specs of the campaign do. */
async function campanaConSeleccion(page: Page, api: ApiFalsaWhatsmkt): Promise<void> {
  await montarApiWhatsmkt(page, api);
  await montarCampanaWhatsmkt(
    page,
    campanaFalsa({
      textos: [texto(TEXTO_PREVENTIVO, 'Preventivo', { version_vigente: VERSION_PREVENTIVO }), texto(TEXTO_TRAMO_2, 'Tramo 2')],
    }),
  );
  await montarSeleccion(page);
  await page.goto(RUTA_CAMPANA);
  // By id, not by label: the label is translated, and this helper serves the es and the en specs alike.
  await page.locator('#seleccion-guardada').selectOption({ label: 'Preventiva top 1000' });
  await expect(page.locator('[data-campana]')).toBeVisible();
}

const subirArchivo = (page: Page, nombre: string, mimeType: string, proposito: 'adjunto' | 'foto') =>
  page
    .locator(`[data-subir-entrada="${proposito}"]`)
    .setInputFiles({ name: nombre, mimeType, buffer: Buffer.from('bytes sinteticos') });

const errorFoto = (page: Page) => page.locator('[data-subir-error="foto"]');
const errorAdjunto = (page: Page) => page.locator('[data-subir-error="adjunto"]');

test.describe('la foto y el archivo, desde la campaña', () => {
  test('una foto con medidas incorrectas (foto_medidas) dice sus medidas reales y ninguna llave', async ({ page }) => {
    const api = apiConfigurada();
    api.respuestas.subirAdjunto = [{ estado: RECHAZADO, cuerpo: errorWhatsmkt('foto_medidas', { ancho: ANCHO_FOTO, alto: ALTO_FOTO }) }];
    await campanaConSeleccion(page, api);

    await subirArchivo(page, 'retrato.jpg', 'image/jpeg', 'foto');

    await expect(errorFoto(page)).toHaveText('La foto mide 640 × 480 píxeles: tiene que medir 200 × 200.');
  });

  test('una foto que pesa de más (foto_peso) dice su peso legible, no bytes', async ({ page }) => {
    const api = apiConfigurada();
    api.respuestas.subirAdjunto = [{ estado: RECHAZADO, cuerpo: errorWhatsmkt('foto_peso', { peso: PESO_FOTO }) }];
    await campanaConSeleccion(page, api);

    await subirArchivo(page, 'retrato.jpg', 'image/jpeg', 'foto');

    // The size follows the number format of the app's locale (es-PE, as formatNumber in lib/i18n.ts): a point for the decimals.
    await expect(errorFoto(page)).toHaveText('La foto pesa 2.5 MB: el máximo es 1 MB.');
  });

  test('una foto que no es JPEG (foto_formato) dice el texto de su clave', async ({ page }) => {
    const api = apiConfigurada();
    api.respuestas.subirAdjunto = [{ estado: RECHAZADO, cuerpo: errorWhatsmkt('foto_formato') }];
    await campanaConSeleccion(page, api);

    await subirArchivo(page, 'retrato.png', 'image/png', 'foto');

    await expect(errorFoto(page)).toHaveText('La foto tiene que ser JPEG.');
  });

  test('un archivo que pesa de más (adjunto_peso) dice su peso, el tipo en frase y el máximo', async ({ page }) => {
    const api = apiConfigurada();
    api.respuestas.subirAdjunto = [
      { estado: RECHAZADO, cuerpo: errorWhatsmkt('adjunto_peso', { peso: PESO_IMAGEN, maximo: MAXIMO_IMAGEN, tipo: 'imagen_jpeg' }) },
    ];
    await campanaConSeleccion(page, api);
    await page.getByLabel('Texto + archivo').check();

    await subirArchivo(page, 'afiche-grande.jpg', 'image/jpeg', 'adjunto');

    await expect(errorAdjunto(page)).toHaveText('El archivo pesa 300 KB: el máximo para imágenes JPEG es 240 KB.');
  });

  test('si el servidor no manda las medidas (null), el texto no muestra llaves ni la palabra null', async ({ page }) => {
    const api = apiConfigurada();
    api.respuestas.subirAdjunto = [{ estado: RECHAZADO, cuerpo: errorWhatsmkt('foto_medidas') }];
    await campanaConSeleccion(page, api);

    await subirArchivo(page, 'retrato.jpg', 'image/jpeg', 'foto');
    // Waits for the refusal to show: reading the text before it arrives would pass on an empty field.
    await expect(errorFoto(page)).not.toBeEmpty();

    const mensaje = (await errorFoto(page).textContent()) ?? '';
    const restos = ['{', '}', 'null', 'undefined'].filter((resto) => mensaje.includes(resto));
    expect(restos, `el texto no debe llevar ${restos.join(', ')}: «${mensaje}»`).toEqual([]);
  });

  test('en inglés, la foto con medidas incorrectas dice sus medidas reales', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' }));
    });
    const api = apiConfigurada();
    api.respuestas.subirAdjunto = [{ estado: RECHAZADO, cuerpo: errorWhatsmkt('foto_medidas', { ancho: ANCHO_FOTO, alto: ALTO_FOTO }) }];
    await campanaConSeleccion(page, api);

    await subirArchivo(page, 'retrato.jpg', 'image/jpeg', 'foto');

    await expect(errorFoto(page)).toHaveText('The photo is 640 × 480 pixels: it must be 200 × 200.');
  });
});

test.describe('la biblioteca de la configuración', () => {
  // The library takes what the campaign's file picker takes (image/jpeg, image/png, video, audio, PDF): the codes it can
  // receive are adjunto_tipo, adjunto_peso and adjunto_danado. A photo is uploaded only from the campaign, so the foto_*
  // codes are not reachable here.
  const campo = (page: Page) => page.locator('#wm-adjunto');
  const errorCampo = (page: Page) => page.locator('[data-adjunto-error]');
  const subir = (page: Page) => page.getByRole('button', { name: 'Subir un archivo' });

  async function abrirBiblioteca(page: Page, api: ApiFalsaWhatsmkt): Promise<void> {
    await montarApiWhatsmkt(page, api);
    await montarMensajesWhatsmkt(page, mensajesFalsos());
    await page.goto(RUTA_CONFIGURACION);
    await expect(page.getByRole('heading', { name: 'Configuración de WhatsMKT', level: 1 })).toBeVisible();
    await expect(page.getByLabel('Nombre del segmento Preventivo')).toBeVisible();
  }

  test('un archivo que pesa de más (adjunto_peso) de otro tipo dice su peso, el tipo y el máximo', async ({ page }) => {
    const api = apiWhatsmkt();
    api.respuestas.subirAdjunto = [
      { estado: RECHAZADO, cuerpo: errorWhatsmkt('adjunto_peso', { peso: PESO_IMAGEN, maximo: MAXIMO_IMAGEN, tipo: 'imagen_png' }) },
    ];
    await abrirBiblioteca(page, api);

    await campo(page).setInputFiles({ name: 'grande.png', mimeType: 'image/png', buffer: Buffer.from('bytes sinteticos') });
    await subir(page).click();

    await expect(errorCampo(page)).toHaveText('El archivo pesa 300 KB: el máximo para imágenes PNG es 240 KB.');
  });

  test('un archivo dañado (adjunto_danado) se dice con su texto completo', async ({ page }) => {
    const api = apiWhatsmkt();
    api.respuestas.subirAdjunto = [{ estado: RECHAZADO, cuerpo: errorWhatsmkt('adjunto_danado') }];
    await abrirBiblioteca(page, api);

    await campo(page).setInputFiles({ name: 'roto.png', mimeType: 'image/png', buffer: Buffer.from('bytes sinteticos') });
    await subir(page).click();

    await expect(errorCampo(page)).toHaveText('El archivo está incompleto o dañado. Vuelve a descargarlo y súbelo de nuevo.');
  });

  test('un tipo que WhatsMKT no admite (adjunto_tipo) se dice con su texto completo', async ({ page }) => {
    await abrirBiblioteca(page, apiWhatsmkt());

    await campo(page).setInputFiles({ name: 'datos.txt', mimeType: 'text/plain', buffer: Buffer.from('bytes sinteticos') });
    await subir(page).click();

    await expect(errorCampo(page)).toHaveText(
      'WhatsMKT no admite este tipo de archivo. Sube una imagen, un video, un audio o un PDF.',
    );
  });
});

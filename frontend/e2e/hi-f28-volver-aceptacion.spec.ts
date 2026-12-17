/**
 * Criterios 3, 4, 10 y 11 de T-HI-F28 (docs/modulos/herramientas/cortes/T-HI-F28.md): el aviso de vuelta a `/contacto`
 * desde la configuración de WhatsMKT, el de la campaña que sigue igual, el aviso de `/contacto` hacia un canal, y los
 * `volver` que no dan aviso. Contra la API falsa; los números son sintéticos (900000xxx).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { expect, test, type Page } from '@playwright/test';

import { apiContacto, montarApiContacto } from './api-falsa-contacto-hi-f27';
import { apiWhatsmkt, montarApiWhatsmkt } from './api-falsa-whatsmkt';
import { mensajesFalsos, montarMensajesWhatsmkt } from './api-falsa-whatsmkt-mensajes';

type Idioma = 'es' | 'en';

const NUMERO = '900000123';
const RUTA_CONTACTO = '/contacto';
const RUTA_CONFIGURACION_WM = '/whatsmkt/configuracion';
const RUTA_CAMPANA_WM = '/whatsmkt/campana';
const TITULOS_CONTACTO: Record<Idioma, string> = { es: 'Datos de contacto', en: 'Contact details' };
const NIVEL_TITULO = 1;
const CANAL_MOWA = 'MOWA MES';
const CANAL_WM = 'WhatsMKT';
const PALABRAS_DE_CANAL = [CANAL_MOWA, CANAL_WM, 'campaña', 'campaign'];

/**
 * Los textos exactos de las reglas (interfaz-comun §3.8, motor §12.6, herramientas §3.3). `{canal}` se cambia por el
 * nombre del canal, que sale del prefijo de la ruta.
 */
const TEXTOS: Record<Idioma, Record<string, string>> = {
  es: {
    avisoContacto: 'Llegaste desde Datos de contacto. Guarda lo que cambies antes de volver: lo que no guardes se pierde.',
    enlaceContacto: 'Volver a Datos de contacto',
    avisoCampana: 'Llegaste desde la campaña. Guarda cada bloque que cambies antes de volver: lo que no guardes se pierde.',
    enlaceCampana: 'Volver a la campaña',
    llegasteDeCanal: 'Llegaste desde {canal}. Guarda el WhatsApp de contacto antes de volver: lo que no guardes se pierde.',
    volverACanal: 'Volver a {canal}',
  },
  en: {
    avisoContacto: "You came from Contact details. Save what you change before going back: anything you don't save is lost.",
    enlaceContacto: 'Back to Contact details',
    avisoCampana: 'You came from the campaign. Save each section you change before going back: anything you do not save is lost.',
    enlaceCampana: 'Back to the campaign',
    llegasteDeCanal: 'You came from {canal}. Save the contact WhatsApp before going back: anything you do not save is lost.',
    volverACanal: 'Back to {canal}',
  },
};

const CANALES = [
  { ruta: '/mowa-mes/configuracion', nombre: CANAL_MOWA },
  { ruta: RUTA_CONFIGURACION_WM, nombre: CANAL_WM },
];

const linea = (page: Page) => page.locator('[data-volver-linea]');
const aviso = (page: Page) => page.locator('[data-volver]');
const enlace = (page: Page) => page.locator('[data-volver-enlace]');

function sustituir(texto: string, canal: string): string {
  return texto.split('{canal}').join(canal);
}

/** El texto de un idioma leído de su archivo, para comprobar que las claves existen en es.json y en en.json. */
function leerIdioma(archivo: string): Record<string, string> {
  return JSON.parse(readFileSync(fileURLToPath(new URL(`../src/i18n/${archivo}`, import.meta.url)), 'utf8')) as Record<
    string,
    string
  >;
}

/** Fija el idioma antes de cargar la página, como las demás specs. */
async function preparar(page: Page, idioma: Idioma): Promise<void> {
  await page.addInitScript((ajustes) => {
    localStorage.setItem('app:appearance', JSON.stringify(ajustes));
  }, { theme: 'light', language: idioma });
}

/** /contacto, con su API falsa. Se mira el aviso cuando ya llegó la respuesta, no antes (memoria: ausencia y espera). */
async function abrirContacto(page: Page, consulta: string, idioma: Idioma = 'es'): Promise<void> {
  await preparar(page, idioma);
  await montarApiContacto(page, apiContacto({ whatsapp: NUMERO }));
  const cargada = page.waitForResponse(
    (respuesta) => respuesta.request().method() === 'GET' && new URL(respuesta.url()).pathname === `/api${RUTA_CONTACTO}`,
  );
  await page.goto(`${RUTA_CONTACTO}${consulta}`);
  await cargada;
  await expect(page.getByRole('heading', { name: TITULOS_CONTACTO[idioma], level: NIVEL_TITULO })).toBeVisible();
}

/** La configuración de WhatsMKT, con la API falsa de la configuración y de sus mensajes. */
async function abrirConfiguracionWm(page: Page, consulta: string, idioma: Idioma = 'es'): Promise<void> {
  await preparar(page, idioma);
  const api = apiWhatsmkt();
  await montarApiWhatsmkt(page, api);
  await montarMensajesWhatsmkt(page, mensajesFalsos(), api);
  await page.goto(`${RUTA_CONFIGURACION_WM}${consulta}`);
  await expect(page.getByRole('heading', { level: NIVEL_TITULO })).toBeVisible();
}

/** Destino de un enlace, leído como lo lee el navegador. */
async function destinoDelEnlace(page: Page): Promise<URL> {
  return new URL((await enlace(page).getAttribute('href')) ?? '', page.url());
}

/** El aviso de /contacto (o de la configuración) no nombra canal ni campaña. */
function sinNombrarCanal(texto: string): void {
  PALABRAS_DE_CANAL.forEach((palabra) => {
    expect(texto, palabra).not.toContain(palabra);
  });
}

// --- Claves (criterios 3 y 10) --------------------------------------------------------------------

test('las claves del aviso de /contacto existen en es.json y en.json con el texto de la regla', () => {
  const es = leerIdioma('es.json');
  const en = leerIdioma('en.json');

  expect(es['contacto.volver.aviso']).toBe(TEXTOS.es.avisoContacto);
  expect(es['contacto.volver.enlace']).toBe(TEXTOS.es.enlaceContacto);
  expect(es['herramientas.volver.contacto']).toBe(TEXTOS.es.llegasteDeCanal);
  expect(en['contacto.volver.aviso']).toBe(TEXTOS.en.avisoContacto);
  expect(en['contacto.volver.enlace']).toBe(TEXTOS.en.enlaceContacto);
  expect(en['herramientas.volver.contacto']).toBe(TEXTOS.en.llegasteDeCanal);
});

// --- Criterio 3 -----------------------------------------------------------------------------------

test.describe('criterio 3: /whatsmkt/configuracion?volver=/contacto', () => {
  const consulta = `?volver=${encodeURIComponent(RUTA_CONTACTO)}`;

  test('en español, muestra el aviso de Datos de contacto y el enlace lleva a /contacto', async ({ page }) => {
    await abrirConfiguracionWm(page, consulta, 'es');

    await expect(linea(page)).toHaveText(TEXTOS.es.avisoContacto);
    await expect(enlace(page)).toHaveText(TEXTOS.es.enlaceContacto);
    sinNombrarCanal((await aviso(page).textContent()) ?? '');
    expect((await destinoDelEnlace(page)).pathname).toBe(RUTA_CONTACTO);
  });

  test('en inglés, muestra el aviso en inglés', async ({ page }) => {
    await abrirConfiguracionWm(page, consulta, 'en');

    await expect(linea(page)).toHaveText(TEXTOS.en.avisoContacto);
    await expect(enlace(page)).toHaveText(TEXTOS.en.enlaceContacto);
    sinNombrarCanal((await aviso(page).textContent()) ?? '');
  });

  test('cambiar de idioma con el aviso abierto lo repinta, sin nombrar canal', async ({ page }) => {
    await abrirConfiguracionWm(page, consulta, 'es');
    await expect(linea(page)).toHaveText(TEXTOS.es.avisoContacto);

    await page.locator('[data-lang="en"]').click();

    await expect(linea(page)).toHaveText(TEXTOS.en.avisoContacto);
    await expect(enlace(page)).toHaveText(TEXTOS.en.enlaceContacto);
    sinNombrarCanal((await aviso(page).textContent()) ?? '');
  });
});

// --- Criterio 4 -----------------------------------------------------------------------------------

test('criterio 4: /whatsmkt/configuracion?volver=/whatsmkt/campana muestra el aviso de la campaña de siempre', async ({ page }) => {
  await abrirConfiguracionWm(page, `?volver=${encodeURIComponent(RUTA_CAMPANA_WM)}`, 'es');

  await expect(linea(page)).toHaveText(TEXTOS.es.avisoCampana);
  await expect(enlace(page)).toHaveText(TEXTOS.es.enlaceCampana);
});

// --- Criterio 10 ----------------------------------------------------------------------------------

const IDIOMAS: Idioma[] = ['es', 'en'];

IDIOMAS.forEach((idioma) => {
  CANALES.forEach((canal) => {
    test(`criterio 10: /contacto?volver=${canal.ruta} en ${idioma} dice el canal y lleva a su ruta`, async ({ page }) => {
      await abrirContacto(page, `?volver=${encodeURIComponent(canal.ruta)}`, idioma);

      await expect(linea(page)).toHaveText(sustituir(TEXTOS[idioma].llegasteDeCanal, canal.nombre));
      await expect(enlace(page)).toHaveText(sustituir(TEXTOS[idioma].volverACanal, canal.nombre));
      expect((await destinoDelEnlace(page)).pathname).toBe(canal.ruta);
    });
  });
});

// --- Criterio 11 ----------------------------------------------------------------------------------

const SIN_AVISO = [
  { nombre: 'sin volver', consulta: '' },
  { nombre: 'con un volver ajeno de otro origen', consulta: `?volver=${encodeURIComponent('https://evil.example/whatsmkt/')}` },
  { nombre: 'con un volver que no es de un canal', consulta: `?volver=${encodeURIComponent('/cartera')}` },
  { nombre: 'con volver=/contacto', consulta: `?volver=${encodeURIComponent(RUTA_CONTACTO)}` },
];

SIN_AVISO.forEach((caso) => {
  test(`criterio 11: /contacto ${caso.nombre} no muestra aviso`, async ({ page }) => {
    await abrirContacto(page, caso.consulta);

    await expect(aviso(page)).toBeHidden();
  });
});

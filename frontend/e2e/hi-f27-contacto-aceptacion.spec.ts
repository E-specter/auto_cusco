/**
 * La pantalla Datos de contacto (`/contacto`, T-HI-F27), de punta a punta contra su API falsa.
 * Cubre los criterios 1 a 13, 15 y 17 del corte: el contenido, los estados del campo y del pie, la
 * validación, el guardado, el descarte, la salida con cambios, «Dónde se usa», 360 px y en inglés.
 * El 14 (la barra) va en `hi-f27-herramientas-aceptacion.spec.ts`, y el 16 (axe) en su propio archivo.
 *
 * Todo es sintético: los números son 900000xxx.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { expect, test, type Page } from '@playwright/test';

import { apiContacto, montarApiContacto, type ApiFalsaContacto } from './api-falsa-contacto-hi-f27';

const RUTA = '/contacto';
const NUMERO = '900000123';
const OTRO_NUMERO = '900000124';
const OCHO_DIGITOS = '90000012';
const SIN_NUEVE = '800000123';
const INVALIDOS = [OCHO_DIGITOS, SIN_NUEVE];

const TITULO_ES = 'Datos de contacto';
const INTRO_ES = 'Los datos de contacto que ven los clientes en los mensajes de todos los canales.';
const HINT_ES = 'Número de 9 dígitos que empieza con 9.';
const VACIO_ES = 'Todavía no hay un WhatsApp de contacto. Los mensajes que lo usan no se pueden enviar hasta que lo agregues.';
const ERROR_TELEFONO_ES = 'El teléfono no es válido: debe tener 9 dígitos y empezar con 9.';
const DONDE_SE_USA_ES = 'Lo usan los mensajes de:';
const SIN_CONEXION_ES = 'Sin conexión con la API';
const PREFIJO_GUARDADO_ES = 'Guardado ';

const TITULO_EN = 'Contact details';

const NIVEL_TITULO = 1;
const ESTADO_NO_VALIDO = 400;
const ANCHO_MOVIL = 360;
const ALTO_MOVIL = 800;
const PROPORCION_CAMPO_MINIMA = 0.9;
const MARGEN_PX = 1;

/** Las claves que usa la pantalla (T-HI-F27 §Claves i18n). Cada una debe existir en en.json. */
const CLAVES_DE_LA_PANTALLA = [
  'contacto.title',
  'contacto.intro',
  'contacto.whatsapp.title',
  'contacto.whatsapp.numero',
  'contacto.whatsapp.hint',
  'contacto.whatsapp.vacio',
  'contacto.whatsapp.dondeSeUsa',
  'common.guardar',
  'common.descartar',
  'common.pie.sinCambios',
  'common.pie.cambios',
];

type Textos = Record<string, string>;
type Idioma = 'es' | 'en';

function leerIdioma(archivo: string): Textos {
  return JSON.parse(readFileSync(fileURLToPath(new URL(`../src/i18n/${archivo}`, import.meta.url)), 'utf8')) as Textos;
}

/** Fija el idioma y el tema antes de cargar la página, como las demás specs. */
async function preparar(page: Page, idioma: 'es' | 'en' = 'es', tema = 'light'): Promise<void> {
  await page.addInitScript((ajustes) => {
    localStorage.setItem('app:appearance', JSON.stringify(ajustes));
  }, { theme: tema, language: idioma });
}

/** El campo, por la etiqueta de su clave en el idioma de la pantalla (no por el texto en español). */
const campo = (page: Page, idioma: Idioma = 'es') =>
  page.getByLabel(leerIdioma(`${idioma}.json`)['contacto.whatsapp.numero'], { exact: true });
const pie = (page: Page) => page.locator('.pie-guardado');
const estadoDelPie = (page: Page) => page.locator('.pie-guardado [role="status"], .pie-guardado[role="status"]');
const guardar = (page: Page) => pie(page).getByRole('button', { name: 'Guardar', exact: true });
const descartar = (page: Page) => pie(page).getByRole('button', { name: 'Descartar cambios', exact: true });
const error = (page: Page) => page.locator('.field__error');
const aviso = (page: Page) => page.locator('[data-aviso] .notice--info');
const contenedorConCambios = (page: Page) =>
  page.locator('[data-cambios]:has(.pie-guardado), .pie-guardado[data-cambios]');
const puts = (api: ApiFalsaContacto) => api.pedidos.filter((pedido) => pedido.metodo === 'PUT');

async function abrir(page: Page, api: ApiFalsaContacto, titulo = TITULO_ES): Promise<void> {
  await montarApiContacto(page, api);
  await page.goto(RUTA);
  await expect(page.getByRole('heading', { name: titulo, level: NIVEL_TITULO })).toBeVisible();
}

/** El `aria-describedby` del campo incluye el id del error que se ve. */
async function descritoPorElError(page: Page): Promise<void> {
  const idDelError = await error(page).getAttribute('id');
  const descritores = (await campo(page).getAttribute('aria-describedby')) ?? '';
  expect(descritores.split(' ')).toContain(idDelError);
}

/** Dónde apunta un enlace, sin depender de cómo se codificó la URL: ruta y `volver` decodificado. */
function destinoDe(base: string, href: string | null): string {
  const url = new URL(href ?? '', base);
  return `${url.pathname}?volver=${url.searchParams.get('volver') ?? ''}`;
}

test.describe('contenido y estados (criterios 1 a 6)', () => {
  test('muestra el título y la introducción de la pantalla', async ({ page }) => {
    await preparar(page);
    await abrir(page, apiContacto({ whatsapp: NUMERO }));

    await expect(page.getByText(INTRO_ES)).toBeVisible();
  });

  test('sin conexión muestra el bloque con Reintentar, en lugar del panel', async ({ page }) => {
    await preparar(page);
    await abrir(page, apiContacto({ sinRed: true }));

    await expect(page.getByRole('heading', { name: SIN_CONEXION_ES })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    await expect(campo(page)).toBeHidden();
  });

  test('mientras carga, el campo está inactivo, con su etiqueta y su hint', async ({ page }) => {
    await preparar(page);
    let soltar: () => void = () => undefined;
    const respuestaRetenida = new Promise<void>((resolver) => {
      soltar = resolver;
    });
    await abrir(page, apiContacto({ whatsapp: NUMERO, retenerGet: respuestaRetenida }));

    await expect(campo(page)).toBeDisabled();
    await expect(page.getByText(HINT_ES)).toBeVisible();

    soltar();
    await expect(campo(page)).toBeEnabled();
  });

  test('sin número, el campo está vacío y el aviso es informativo, no de error', async ({ page }) => {
    await preparar(page);
    await abrir(page, apiContacto({ whatsapp: null }));

    await expect(campo(page)).toHaveValue('');
    await expect(aviso(page)).toHaveText(VACIO_ES);
    await expect(page.locator('.notice--danger')).toHaveCount(0);
  });

  test('con número, el campo lo muestra y no hay aviso', async ({ page }) => {
    await preparar(page);
    await abrir(page, apiContacto({ whatsapp: NUMERO }));

    await expect(campo(page)).toHaveValue(NUMERO);
    await expect(page.getByText(VACIO_ES)).toHaveCount(0);
    await expect(aviso(page)).toHaveCount(0);
  });

  test('sin cambios, el pie dice Sin cambios y Guardar está inactivo; al escribir, Cambios sin guardar', async ({
    page,
  }) => {
    await preparar(page);
    await abrir(page, apiContacto({ whatsapp: NUMERO }));

    await expect(estadoDelPie(page)).toHaveText('Sin cambios');
    await expect(guardar(page)).toBeDisabled();
    await expect(contenedorConCambios(page)).toHaveCount(0);

    await campo(page).fill(OTRO_NUMERO);

    await expect(estadoDelPie(page)).toHaveText('Cambios sin guardar');
    await expect(guardar(page)).toBeEnabled();
    await expect(contenedorConCambios(page)).toHaveCount(1);
  });
});

test.describe('guardado y validación (criterios 7 a 11)', () => {
  test('con un número válido, Guardar envía el PUT y el pie dice Guardado con la hora', async ({ page }) => {
    await preparar(page);
    const api = apiContacto();
    await abrir(page, api);

    await campo(page).fill(NUMERO);
    await guardar(page).click();

    await expect
      .poll(async () => (await estadoDelPie(page).innerText()).startsWith(PREFIJO_GUARDADO_ES))
      .toBe(true);
    expect(puts(api)).toEqual([{ metodo: 'PUT', ruta: RUTA, cuerpo: { whatsapp: NUMERO } }]);
  });

  INVALIDOS.forEach((invalido) => {
    test(`el número ${invalido} muestra el error al salir del campo y al guardar, sin PUT`, async ({ page }) => {
      await preparar(page);
      const api = apiContacto();
      await abrir(page, api);

      await campo(page).fill(invalido);
      await campo(page).press('Tab');
      await expect(error(page)).toHaveText(ERROR_TELEFONO_ES);
      await descritoPorElError(page);

      await campo(page).fill(invalido);
      await guardar(page).click();
      await expect(error(page)).toHaveText(ERROR_TELEFONO_ES);
      await expect(campo(page)).toBeFocused();
      expect(puts(api)).toEqual([]);
    });
  });

  test('si la API responde 400 con telefono_invalido, el error sale en el campo y el foco queda en él', async ({
    page,
  }) => {
    await preparar(page);
    const api = apiContacto({
      respuestaPut: {
        estado: ESTADO_NO_VALIDO,
        cuerpo: { detail: ERROR_TELEFONO_ES, codigo: 'telefono_invalido' },
      },
    });
    await abrir(page, api);

    await campo(page).fill(NUMERO);
    await guardar(page).click();

    await expect(error(page)).toHaveText(ERROR_TELEFONO_ES);
    await expect(campo(page)).toBeFocused();
    await descritoPorElError(page);
    expect(puts(api)).toHaveLength(1);
  });

  test('vaciar el campo y guardar envía null y muestra el aviso sin número', async ({ page }) => {
    await preparar(page);
    const api = apiContacto({ whatsapp: NUMERO });
    await abrir(page, api);

    await campo(page).fill('');
    await guardar(page).click();

    await expect(aviso(page)).toHaveText(VACIO_ES);
    expect(puts(api)).toEqual([{ metodo: 'PUT', ruta: RUTA, cuerpo: { whatsapp: null } }]);
  });

  test('Descartar cambios devuelve el campo al valor guardado y el pie a Sin cambios', async ({ page }) => {
    await preparar(page);
    const api = apiContacto({ whatsapp: NUMERO });
    await abrir(page, api);

    await campo(page).fill(OTRO_NUMERO);
    await expect(estadoDelPie(page)).toHaveText('Cambios sin guardar');
    await descartar(page).click();

    await expect(campo(page)).toHaveValue(NUMERO);
    await expect(estadoDelPie(page)).toHaveText('Sin cambios');
    expect(puts(api)).toEqual([]);
  });

  test('salir con cambios sin guardar pide confirmación', async ({ page }) => {
    await preparar(page);
    await abrir(page, apiContacto({ whatsapp: NUMERO }));
    await campo(page).fill(OTRO_NUMERO);

    const dialogos: string[] = [];
    page.on('dialog', (dialogo) => {
      dialogos.push(dialogo.type());
      void dialogo.dismiss();
    });
    await page.evaluate(() => {
      window.location.href = '/cargas';
    });

    await expect.poll(() => dialogos).toEqual(['beforeunload']);
    expect(page.url().endsWith(RUTA)).toBe(true);
  });
});

test.describe('«Dónde se usa» y textos (criterios 13 y 17)', () => {
  test('bajo el panel, Dónde se usa enlaza a las dos configuraciones con su vuelta a /contacto', async ({ page }) => {
    await preparar(page);
    await abrir(page, apiContacto({ whatsapp: NUMERO }));

    const campoCaja = await campo(page).boundingBox();
    const textoCaja = await page.getByText(DONDE_SE_USA_ES).boundingBox();
    expect(textoCaja!.y).toBeGreaterThan(campoCaja!.y);

    const mowaMes = page.getByRole('link', { name: 'MOWA MES', exact: true });
    const whatsmkt = page.getByRole('link', { name: 'WhatsMKT', exact: true });
    await expect(mowaMes).toBeVisible();
    await expect(whatsmkt).toBeVisible();
    expect(destinoDe(page.url(), await mowaMes.getAttribute('href'))).toBe(
      '/mowa-mes/configuracion?volver=/contacto',
    );
    expect(destinoDe(page.url(), await whatsmkt.getAttribute('href'))).toBe(
      '/whatsmkt/configuracion?volver=/contacto',
    );
  });

  test('en inglés, los textos de la pantalla salen de en.json y no de es.json', async ({ page }) => {
    const es = leerIdioma('es.json');
    const en = leerIdioma('en.json');
    await preparar(page, 'en');
    await abrir(page, apiContacto({ whatsapp: NUMERO }), TITULO_EN);

    const faltan = CLAVES_DE_LA_PANTALLA.filter((clave) => en[clave] === undefined);
    expect(faltan).toEqual([]);
    const texto = await page.locator('body').innerText();
    expect(texto).toContain(en['contacto.intro']);
    expect(texto).not.toContain(es['contacto.intro']);
    expect(texto).not.toContain(es['contacto.whatsapp.hint']);
    expect(texto).not.toContain(es['common.guardar']);
  });

  test('en inglés, el aviso sin número y el estado de cambios también salen de en.json', async ({ page }) => {
    const en = leerIdioma('en.json');
    await preparar(page, 'en');
    await abrir(page, apiContacto({ whatsapp: null }), TITULO_EN);

    await expect(aviso(page)).toHaveText(en['contacto.whatsapp.vacio']);
    await campo(page, 'en').fill(NUMERO);
    await expect(estadoDelPie(page)).toHaveText(en['common.pie.cambios']);
  });
});

test.describe('a 360 px (criterio 15)', () => {
  test.use({ viewport: { width: ANCHO_MOVIL, height: ALTO_MOVIL } });

  test('el campo ocupa todo el ancho de su formulario', async ({ page }) => {
    await preparar(page);
    await abrir(page, apiContacto({ whatsapp: NUMERO }));

    // El bloque del campo es hijo directo del formulario: su ancho es el de contenido del panel.
    const campoCaja = await campo(page).boundingBox();
    const bloqueCaja = await page.locator('[data-form] > .field').boundingBox();
    expect(campoCaja!.width).toBeGreaterThan(bloqueCaja!.width * PROPORCION_CAMPO_MINIMA);
  });

  test('los enlaces de Dónde se usa van en renglones, sin · al inicio de uno y sin desbordar', async ({ page }) => {
    await preparar(page);
    await abrir(page, apiContacto({ whatsapp: NUMERO }));

    const linea = page.locator('p', { hasText: DONDE_SE_USA_ES });
    const inicio = (await linea.boundingBox())!.x;
    const izquierdas = await linea
      .getByText('·', { exact: true })
      .evaluateAll((separadores) => separadores.map((s) => s.getBoundingClientRect().left));
    expect(izquierdas.every((x) => x > inicio + MARGEN_PX)).toBe(true);

    const enlaces = [
      page.getByRole('link', { name: 'MOWA MES', exact: true }),
      page.getByRole('link', { name: 'WhatsMKT', exact: true }),
    ];
    const derechas = await Promise.all(
      enlaces.map(async (enlace) => {
        const caja = await enlace.boundingBox();
        return caja!.x + caja!.width;
      }),
    );
    expect(derechas.every((derecha) => derecha <= ANCHO_MOVIL)).toBe(true);
  });
});

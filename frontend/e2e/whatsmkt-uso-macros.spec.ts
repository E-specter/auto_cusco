/**
 * «Macros de …» of the WhatsMKT settings (T-WM-F6, docs/whatsmkt-interfaz.md §17.8), end to end against the fake API: the block under the default definition,
 * what it says per macro, how it follows the SAVED definition and the messages, and when it is not there. Also the pill that keeps its name when the
 * default definition goes (§17.7). Every text and number is invented.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { mensajeFalso, mensajesFalsos, montarMensajesWhatsmkt, type MensajesFalsos } from './api-falsa-whatsmkt-mensajes';
import type { ColumnaFalsa } from './macros-falsas';

const RUTA = '/whatsmkt/configuracion';
const RUTA_USO = '/whatsmkt/mensajes/uso-macros';
const DEFINICION_ID = 11;
const OTRA_DEFINICION_ID = 12;
const MENSAJE_PREVENTIVO = 101;
const MENSAJE_DESHABILITADO = 102;
const MENSAJE_GLOBAL = 103;
const TRAMO_DE_LA_CUOTA = 2;
const ANCHO_ANGOSTO = 360;
const ALTO_ANGOSTO = 800;
const ESTADO_FALLO = 500;
const SIN_HORIZONTAL = 0;
const TRES_FILAS = 3;
const NOMBRE_DE_LA_DEFINICION = 'Contactos WhatsMKT';
const DESHABILITADO_EN = '2026-10-10T10:00:00-05:00';
const ETIQUETA_TITULAR = 'Nombres del titular';
const ETIQUETA_CUOTA = 'Monto de la cuota';
const ETIQUETA_TELEFONO = 'Teléfono';
const NOMBRE_LARGO = `Mensaje_${'muy_largo_'.repeat(8)}sin_espacios`;

/** The example of the corte: titular, vencimiento and cuota, each with its label. */
const COLUMNAS_BASE: ColumnaFalsa[] = [
  { etiqueta: ETIQUETA_TITULAR, pieza: { nombre: 'titular', funciones: [] } },
  { etiqueta: 'Fecha de vencimiento', pieza: { nombre: 'fecha_vencimiento_cuota', funciones: [] } },
  { etiqueta: ETIQUETA_CUOTA, pieza: { nombre: 'monto_cuota', funciones: [] } },
];

/** The default definition is chosen; «Preventivo» (macros 1 and 3) is the message of the first range and «Tramo 1 a 8» (macro 1) is disabled. */
function escenario(columnas: ColumnaFalsa[] = COLUMNAS_BASE): { api: ApiFalsaWhatsmkt; mensajes: MensajesFalsos } {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = DEFINICION_ID;
  api.segmentos[0].texto_guardado_id = MENSAJE_PREVENTIVO;
  const mensajes = mensajesFalsos();
  mensajes.definicion.nombre = NOMBRE_DE_LA_DEFINICION;
  mensajes.definicion.columnas = columnas;
  mensajes.textos.textos = [
    mensajeFalso(MENSAJE_PREVENTIVO, 'Preventivo', ['Hola [$MACRO1$], tu cuota de [$MACRO3$]. INFO por [whatsapp]']),
    mensajeFalso(MENSAJE_DESHABILITADO, 'Tramo 1 a 8', ['Hola [$MACRO1$].'], { deshabilitado_en: DESHABILITADO_EN }),
  ];
  return { api, mensajes };
}

const segmentos = (page: Page) => page.locator('#wm-mensajes-segmento');
const globales = (page: Page) => page.locator('#wm-globales');
const editor = (page: Page) => page.locator('#wm-msg-segmento-editor');
const tramo = (page: Page, indice: number) => editor(page).locator(`[data-tramo="${indice}"]`);
const bloque = (page: Page) => page.locator('[data-uso-macros]');
const filas = (page: Page) => bloque(page).locator('li');
const nombresDeFila = (page: Page) => bloque(page).locator('.wm-uso__nombre');
const pistaDeFila = (page: Page, indice: number) => filas(page).nth(indice).locator('.field__hint');
const anuncio = (page: Page) => segmentos(page).locator('[data-textos-anuncio]');
/** The reads of a route that the page makes from now on: the fake of the messages answers them, so the fake of the configuration does not see them. */
function contarLecturas(page: Page, ruta: string): () => number {
  let lecturas = 0;
  page.on('request', (peticion) => {
    if (peticion.method() === 'GET' && new URL(peticion.url()).pathname === `/api${ruta}`) lecturas += 1;
  });
  return () => lecturas;
}

async function abrir(page: Page, { api, mensajes } = escenario()): Promise<{ api: ApiFalsaWhatsmkt; mensajes: MensajesFalsos }> {
  await montarApiWhatsmkt(page, api);
  await montarMensajesWhatsmkt(page, mensajes, api);
  await page.goto(RUTA);
  await expect(page.locator('[data-contenido]')).toBeVisible();
  await expect(segmentos(page)).toHaveAttribute('data-montado', 'true');
  await expect(globales(page)).toHaveAttribute('data-montado', 'true');
  return { api, mensajes };
}

/** Opens the page and waits for the first message to be on screen, which is where the editor is ready to be typed in. */
async function abrirConElMensaje(page: Page, escena = escenario()): Promise<{ api: ApiFalsaWhatsmkt; mensajes: MensajesFalsos }> {
  const abierta = await abrir(page, escena);
  await expect(tramo(page, TRAMO_DE_LA_CUOTA)).toHaveValue(', tu cuota de ');
  return abierta;
}

/** Types a variable of the portfolio at the end of the message, by its label, as the search of the editor offers it: the one without «MACRO». */
async function agregar(page: Page, etiqueta: string): Promise<void> {
  await editor(page).locator('[data-tramo]').last().click();
  await page.keyboard.press('End');
  await page.keyboard.type(` [@${etiqueta}`);
  await editor(page).getByRole('listbox').getByRole('option').filter({ hasNotText: 'MACRO' }).first().click();
}

test.describe('el bloque «Macros de …»', () => {
  test('con la definición por defecto guardada: su título, una fila por macro en el orden de la definición, y quién la usa', async ({ page }) => {
    await abrirConElMensaje(page);

    await expect(bloque(page)).toBeVisible();
    await expect(bloque(page).getByRole('heading', { level: 3, name: `Macros de «${NOMBRE_DE_LA_DEFINICION}»` })).toBeVisible();
    await expect(bloque(page).getByRole('list', { name: `Macros de «${NOMBRE_DE_LA_DEFINICION}»` })).toBeVisible();
    await expect(filas(page)).toHaveCount(TRES_FILAS);
    await expect(nombresDeFila(page)).toHaveText([`MACRO1 · ${ETIQUETA_TITULAR}`, 'MACRO2 · Fecha de vencimiento', `MACRO3 · ${ETIQUETA_CUOTA}`]);
    // The disabled message counts, and says so; the order is the one of the API.
    await expect(pistaDeFila(page, 0)).toHaveText('La usan: «Preventivo» y «Tramo 1 a 8» (deshabilitado).');
    await expect(pistaDeFila(page, 2)).toHaveText('La usan: «Preventivo».');
    await expect(pistaDeFila(page, 1)).toHaveText('Ningún mensaje la usa. Puedes borrarla en Columnas de carga si eso no cambia el número de una que sí se usa.');
  });

  test('en inglés une con «and», marca «(disabled)» y usa las comillas del inglés', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: 'en' }));
    });
    await abrir(page);

    await expect(pistaDeFila(page, 0)).toHaveText('Used by: “Preventivo” and “Tramo 1 a 8” (disabled).');
    await expect(bloque(page).getByRole('heading', { level: 3 })).toHaveText(`Macros of “${NOMBRE_DE_LA_DEFINICION}”`);
  });

  test('un n del uso que la definición no tiene no da fila, y las tres de siempre no cambian', async ({ page }) => {
    const escena = escenario();
    escena.mensajes.textos.textos.push(mensajeFalso(MENSAJE_GLOBAL, 'Con una macro que no existe', ['Hola [$MACRO7$].']));
    await abrir(page, escena);

    await expect(filas(page)).toHaveCount(TRES_FILAS);
    await expect(nombresDeFila(page)).toHaveText([`MACRO1 · ${ETIQUETA_TITULAR}`, 'MACRO2 · Fecha de vencimiento', `MACRO3 · ${ETIQUETA_CUOTA}`]);
    await expect(bloque(page)).not.toContainText('Con una macro que no existe');
  });

  test('una columna sin etiqueta: la reusable lleva el nombre de su pieza y la compuesta, solo el marcador', async ({ page }) => {
    const columnas: ColumnaFalsa[] = [
      { etiqueta: ETIQUETA_TITULAR, pieza: { nombre: 'titular', funciones: [] } },
      { etiqueta: null, pieza: { nombre: 'monto_cuota', funciones: [] } },
      { etiqueta: null, pieza: null },
    ];
    await abrir(page, escenario(columnas));

    await expect(nombresDeFila(page)).toHaveText([`MACRO1 · ${ETIQUETA_TITULAR}`, `MACRO2 · ${ETIQUETA_CUOTA}`, 'MACRO3']);
  });

  test('sin definición por defecto no está, y la página no pide el uso', async ({ page }) => {
    const escena = escenario();
    escena.api.configuracion.definicion_defecto_id = null;
    const lecturas = contarLecturas(page, RUTA_USO);
    await abrir(page, escena);

    await expect(bloque(page)).toBeHidden();
    await expect(page.locator('#wm-definicion')).toHaveValue('');
    expect(lecturas()).toBe(0);
  });

  const FALLOS = [
    ['un 500', { estado: ESTADO_FALLO }],
    ['un corte de red', { red: true as const }],
  ] as const;
  FALLOS.forEach(([causa, guion]) => {
    test(`si la lectura falla con ${causa} no se muestra, y el resto del panel y los editores siguen`, async ({ page }) => {
      const escena = escenario();
      escena.mensajes.guiones.uso.push(guion);
      await abrir(page, escena);

      await expect(bloque(page)).toBeHidden();
      await expect(page.locator('[data-definicion-guardar]')).toBeEnabled();
      await expect(tramo(page, TRAMO_DE_LA_CUOTA)).toHaveValue(', tu cuota de ');
    });
  });
});

test.describe('el bloque sigue lo guardado', () => {
  test('al guardar un mensaje con una columna nueva suma su fila y la marca como usada por ese mensaje, sin recargar', async ({ page }) => {
    const escena = escenario();
    escena.mensajes.definicion.columnas = COLUMNAS_BASE.slice(0, 2);
    await abrirConElMensaje(page, escena);
    await expect(filas(page)).toHaveCount(2);
    await expect(pistaDeFila(page, 0)).toHaveText('La usan: «Preventivo» y «Tramo 1 a 8» (deshabilitado).');

    await agregar(page, ETIQUETA_CUOTA);
    await segmentos(page).locator('[data-textos-guardar]').click();
    await page.locator('[data-guardado-confirmar]').click();
    await expect(anuncio(page)).toContainText('Se guardó «Preventivo», versión 2');

    await expect(filas(page)).toHaveCount(TRES_FILAS);
    await expect(nombresDeFila(page).nth(2)).toHaveText(`MACRO3 · ${ETIQUETA_CUOTA}`);
    await expect(pistaDeFila(page, 2)).toHaveText('La usan: «Preventivo».');
  });

  test('al guardar un mensaje sin columnas nuevas, el bloque lo lee otra vez', async ({ page }) => {
    const lecturas = contarLecturas(page, RUTA_USO);
    await abrirConElMensaje(page);
    const antes = lecturas();
    expect(antes).toBeGreaterThan(0);

    await editor(page).locator('[data-tramo]').last().click();
    await page.keyboard.press('End');
    await page.keyboard.type(' Gracias.');
    await segmentos(page).locator('[data-textos-guardar]').click();
    await expect(anuncio(page)).toContainText('Se guardó la versión 2');

    await expect.poll(lecturas).toBeGreaterThan(antes);
  });

  test('al deshabilitar un mensaje de los paneles, su nombre pasa a llevar «(deshabilitado)», sin recargar', async ({ page }) => {
    const escena = escenario();
    escena.mensajes.textos.textos.push(mensajeFalso(MENSAJE_GLOBAL, 'Oferta de octubre', ['Hola [$MACRO2$].']));
    await abrir(page, escena);
    await expect(pistaDeFila(page, 1)).toHaveText('La usan: «Oferta de octubre».');

    await globales(page).locator('[data-textos-select]').selectOption({ label: 'Oferta de octubre' });
    await globales(page).getByRole('button', { name: 'Deshabilitar «Oferta de octubre»' }).click();

    await expect(pistaDeFila(page, 1)).toHaveText('La usan: «Oferta de octubre» (deshabilitado).');
  });

  test('elegir otra definición en el select no cambia el bloque hasta guardar; al guardar pasa a la nueva, con su nombre y sus filas', async ({ page }) => {
    const lecturasDeLaOtra = contarLecturas(page, `/definiciones-columnas/${OTRA_DEFINICION_ID}`);
    const { mensajes } = await abrirConElMensaje(page);

    await page.locator('#wm-definicion').selectOption(String(OTRA_DEFINICION_ID));

    await expect(bloque(page).getByRole('heading', { level: 3 })).toHaveText(`Macros de «${NOMBRE_DE_LA_DEFINICION}»`);
    await expect(filas(page)).toHaveCount(TRES_FILAS);
    expect(lecturasDeLaOtra()).toBe(0);

    mensajes.definicion.nombre = 'Contactos WhatsMKT con apellido';
    mensajes.definicion.columnas = COLUMNAS_BASE.slice(0, 2);
    await page.locator('[data-definicion-guardar]').click();

    await expect(bloque(page).getByRole('heading', { level: 3 })).toHaveText('Macros de «Contactos WhatsMKT con apellido»');
    await expect(filas(page)).toHaveCount(2);
  });
});

test.describe('a 360 px', () => {
  test('las filas se apilan y un nombre largo sin espacios se parte: nada desborda de lado', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_ANGOSTO, height: ALTO_ANGOSTO });
    // The long label is of a macro the open message does not use, and the long name is of a global message: the open one would widen the line of its own panel.
    const columnas: ColumnaFalsa[] = [COLUMNAS_BASE[0], { etiqueta: NOMBRE_LARGO, pieza: { nombre: 'fecha_vencimiento_cuota', funciones: [] } }, COLUMNAS_BASE[2]];
    const escena = escenario(columnas);
    escena.mensajes.textos.textos.push(mensajeFalso(MENSAJE_GLOBAL, NOMBRE_LARGO, ['Hola [$MACRO2$].']));
    await abrirConElMensaje(page, escena);

    await expect(nombresDeFila(page).nth(1)).toContainText(NOMBRE_LARGO);
    await expect(pistaDeFila(page, 1)).toContainText(NOMBRE_LARGO);
    const caja = await bloque(page).boundingBox();
    expect(caja!.x + caja!.width).toBeLessThanOrEqual(ANCHO_ANGOSTO);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(SIN_HORIZONTAL);
  });
});

test.describe('la píldora sin definición por defecto (§17.7)', () => {
  test('conserva su nombre en la píldora, en su nombre accesible y en «Así lo verá el cliente»; nunca el técnico', async ({ page }) => {
    const { api } = await abrirConElMensaje(page);
    await agregar(page, ETIQUETA_TELEFONO);
    await segmentos(page).locator('[data-textos-guardar]').click();
    await expect(page.locator('[data-guardado-confirmar]')).toBeVisible();
    // The definition goes while the summary is on screen: the save answers 409 without one.
    api.configuracion.definicion_defecto_id = null;
    await page.locator('[data-guardado-confirmar]').click();
    await expect(page.locator('[data-guardado-aviso]')).toContainText('La configuración ya no tiene una definición por defecto');
    await page.locator('[data-guardado-seguir]').click();

    await expect(segmentos(page).locator('.wm-editor__aviso')).toContainText('No hay una definición por defecto');
    await expect(bloque(page)).toBeHidden();
    const pildora = editor(page).locator('[data-linea]').getByRole('button', { name: ETIQUETA_TELEFONO });
    await expect(pildora).toBeVisible();
    await expect(pildora.first()).toContainText(ETIQUETA_TELEFONO);
    await expect(segmentos(page).locator('.wm-vista__texto')).toContainText(`(${ETIQUETA_TELEFONO})`);
    await expect(segmentos(page)).not.toContainText('telefono', { ignoreCase: true });
    await expect(editor(page).getByRole('button', { name: 'telefono', exact: false })).toHaveCount(0);
  });
});

/**
 * Saving a message with columns of the definition (T-WM-F5, docs/whatsmkt-interfaz.md §17), end to end against the fake API: the notice and the count
 * of the editor, the summary before saving, the saving itself, and every answer of the backend (409 with and without a definition, the definition
 * refused, only the definition saved, a network error, more than 5 macros). The cases are forced as `api-falsa-whatsmkt-mensajes.ts` says at its head.
 * Every text and number is invented.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { mensajesFalsos, montarMensajesWhatsmkt, type MensajesFalsos } from './api-falsa-whatsmkt-mensajes';

const RUTA = '/whatsmkt/configuracion';
const ETIQUETA_CUOTA = 'Monto de la cuota';

// The data of the scenario: the message «Preventivo inicial» and the one of the second range, and the definition 11 in its version 3.
const MENSAJE_ID = 101;
const MENSAJE_DEL_SEGUNDO_ID = 102;
const DEFINICION_ID = 11;
const VERSION_INICIAL = 3;
const VERSION_NUEVA = 4;
const VERSION_SIGUIENTE = 5;
const COLUMNA_CUOTA = 4;
const DOS_LLAMADAS = 2;
const TRAMO_DEL_VENCIMIENTO = 2;
const ESTADO_INVALIDO = 400;
const ESTADO_CONFLICTO = 409;
const ANCHO_ANGOSTO = 360;
const ALTO_ANGOSTO = 800;
const MACROS_AL_ABRIR = '2';
const MACROS_CON_LA_CUOTA = '3';
const MACROS_DE_MAS = '6';
const ESPERA_DE_LA_VALIDACION = 300;
const DESTINO_COLUMNAS = `/columnas?definicion=${DEFINICION_ID}&volver=%2Fwhatsmkt%2Fconfiguracion`;
const MARCADOR_CUOTA = '[$MACRO3$]';

/** The default definition is chosen and the first two segments own their message, as the seed leaves them. */
function apiConfigurada(): ApiFalsaWhatsmkt {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = DEFINICION_ID;
  api.segmentos[0].texto_guardado_id = MENSAJE_ID;
  api.segmentos[1].texto_guardado_id = MENSAJE_DEL_SEGUNDO_ID;
  return api;
}

const segmentos = (page: Page) => page.locator('#wm-mensajes-segmento');
const editor = (page: Page) => page.locator('#wm-msg-segmento-editor');
const tramo = (page: Page, indice: number) => editor(page).locator(`[data-tramo="${indice}"]`);
const pildora = (page: Page, nombre: string | RegExp) => editor(page).locator('[data-linea]').getByRole('button', { name: nombre });
const guardar = (page: Page) => segmentos(page).locator('[data-textos-guardar]');
const anfitrion = (page: Page) => segmentos(page).locator('[data-textos-editor]');
const dialogo = (page: Page) => page.locator('[data-guardado-resumen]');
const confirmar = (page: Page) => dialogo(page).locator('[data-guardado-confirmar]');
const seguir = (page: Page) => dialogo(page).locator('[data-guardado-seguir]');
const lista = (page: Page) => dialogo(page).locator('[data-guardado-lista]');
const alerta = (page: Page) => dialogo(page).locator('[data-guardado-alerta]');
const aviso = (page: Page) => dialogo(page).locator('[data-guardado-aviso]');
const anuncio = (page: Page) => segmentos(page).locator('[data-textos-anuncio]');

async function abrir(page: Page, api = apiConfigurada(), mensajes = mensajesFalsos()): Promise<{ api: ApiFalsaWhatsmkt; mensajes: MensajesFalsos }> {
  await montarApiWhatsmkt(page, api);
  await montarMensajesWhatsmkt(page, mensajes, api);
  await page.goto(RUTA);
  await expect(segmentos(page)).toHaveAttribute('data-montado', 'true');
  await expect(tramo(page, TRAMO_DEL_VENCIMIENTO)).toHaveValue(', tu cuota vence el ');
  return { api, mensajes };
}

/** Types a variable of the portfolio at the end of the message, by its label, as the search of the editor offers it. */
async function agregar(page: Page, etiqueta: string): Promise<void> {
  await editor(page).locator('[data-tramo]').last().click();
  await page.keyboard.press('End');
  await page.keyboard.type(` [@${etiqueta}`);
  // The macro of a column that already holds the variable matches its label too, and comes first: the variable itself is the one without «MACRO».
  await editor(page).getByRole('listbox').getByRole('option').filter({ hasNotText: 'MACRO' }).first().click();
}

/** The monto de la cuota added to the message, and the summary dialog open. */
async function abrirElResumen(page: Page): Promise<void> {
  await agregar(page, ETIQUETA_CUOTA);
  await guardar(page).click();
  await expect(dialogo(page)).toBeVisible();
  await expect(confirmar(page)).toBeVisible();
}

/** The versions the fake keeps of a saved message. */
const versionesDe = (mensajes: MensajesFalsos, id: number) => mensajes.textos.textos.find((texto) => texto.id === id)!.versiones;

test.describe('el aviso y la cuenta del editor', () => {
  test('una variable sin columna dice que se agrega una, y el mensaje cuenta sus macros', async ({ page }) => {
    await abrir(page);
    await expect(anfitrion(page)).toHaveAttribute('data-macros', MACROS_AL_ABRIR);

    await agregar(page, ETIQUETA_CUOTA);

    await expect(anfitrion(page)).toHaveAttribute('data-aviso', 'whatsmkt.aviso.nueva');
    await expect(anfitrion(page)).toHaveAttribute('data-macros', MACROS_CON_LA_CUOTA);
    await expect(guardar(page)).toBeEnabled();
  });

  test('una variable que la definición ya tiene en su columna dice que la usa, y guardar no abre el resumen', async ({ page }) => {
    const { mensajes } = await abrir(page);

    await agregar(page, 'Titular');

    await expect(anfitrion(page)).toHaveAttribute('data-aviso', 'whatsmkt.aviso.repetida');
    await guardar(page).click();
    await expect(anuncio(page)).toContainText('Se guardó la versión 2');
    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.llamadas.resumen).toHaveLength(0);
  });
});

test.describe('el resumen antes de guardar', () => {
  test('dice la versión del mensaje, la de la definición con su columna nueva, y no escribe nada hasta confirmar', async ({ page }) => {
    const { mensajes } = await abrir(page);

    await abrirElResumen(page);

    await expect(dialogo(page)).toHaveAttribute('aria-labelledby', 'wm-guardado-titulo');
    await expect(lista(page).locator('> li').nth(0)).toHaveText('Mensaje «Preventivo inicial»: versión 2. La 1 no cambia.');
    await expect(lista(page).locator('> li').nth(1)).toContainText('Definición «Definición 11»: versión 4, con 1 columna nueva. La 3 no cambia.');
    await expect(lista(page).locator('> li').nth(1).locator('li')).toHaveText('Columna 4: Monto de la cuota');
    await expect(confirmar(page)).toBeFocused();
    expect(mensajes.llamadas.resumen).toHaveLength(1);
    expect(Object.values((mensajes.llamadas.resumen[0] as { etiquetas: Record<string, string> }).etiquetas)).toEqual([ETIQUETA_CUOTA]);
    expect(mensajes.llamadas.guardar).toHaveLength(0);
    expect(mensajes.definicion.version).toBe(VERSION_INICIAL);
  });

  test('confirmar guarda el mensaje y la definición con la versión que el resumen vio, lo anuncia y deja el foco en el panel', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await abrirElResumen(page);

    await confirmar(page).click();

    await expect(dialogo(page)).toBeHidden();
    await expect(anuncio(page)).toContainText('Se guardó «Preventivo inicial», versión 2, y «Definición 11», versión 4.');
    expect(mensajes.llamadas.guardar).toHaveLength(1);
    expect(mensajes.llamadas.guardar[0].ruta).toBe(`/whatsmkt/mensajes/${MENSAJE_ID}/guardar-con-columnas`);
    expect(mensajes.llamadas.guardar[0].cuerpo).toMatchObject({ texto_id: MENSAJE_ID, definicion_id: DEFINICION_ID, version_base: VERSION_INICIAL });
    expect(mensajes.definicion.version).toBe(VERSION_NUEVA);
    expect(mensajes.definicion.columnas.at(-1)?.etiqueta).toBe(ETIQUETA_CUOTA);
    // The message is the text with the macro 3, and it shows as saved: nothing left to save, and the new column opens as its pill.
    expect(versionesDe(mensajes, MENSAJE_ID).at(-1)?.contenido.texto).toContain(MARCADOR_CUOTA);
    await expect(guardar(page)).toBeDisabled();
    await expect(pildora(page, 'Variable Monto de la cuota.')).toBeVisible();
    await expect(segmentos(page).locator('[data-textos-select]')).toBeFocused();
  });

  test('lo que se guardó con la columna se reconoce después: la misma variable usa esa columna y guarda sin resumen', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await abrirElResumen(page);
    await confirmar(page).click();
    await expect(dialogo(page)).toBeHidden();
    await expect(guardar(page)).toBeDisabled();

    await agregar(page, ETIQUETA_CUOTA);

    await expect(anfitrion(page)).toHaveAttribute('data-aviso', 'whatsmkt.aviso.repetida');
    await guardar(page).click();
    await expect(anuncio(page)).toContainText('Se guardó la versión 3');
    expect(mensajes.llamadas.guardar).toHaveLength(1);
    const texto = versionesDe(mensajes, MENSAJE_ID).at(-1)!.contenido.texto as string;
    expect(texto.split(MARCADOR_CUOTA)).toHaveLength(DOS_LLAMADAS + 1);
  });

  test('«Seguir editando» y Escape cierran el resumen sin escribir nada, con el texto y el botón como estaban', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await abrirElResumen(page);

    await seguir(page).click();

    await expect(dialogo(page)).toBeHidden();
    await expect(guardar(page)).toBeEnabled();
    await expect(guardar(page)).not.toHaveAttribute('aria-busy', 'true');
    await expect(pildora(page, 'Variable Monto de la cuota.')).toBeVisible();

    await guardar(page).click();
    await expect(confirmar(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.llamadas.guardar).toHaveLength(0);
    expect(mensajes.definicion.version).toBe(VERSION_INICIAL);
  });
});

test.describe('lo que el servidor contesta', () => {
  test('la definición cambió mientras tanto (409): el resumen se pide otra vez, con su aviso, y nada se guardó', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await abrirElResumen(page);
    // Another save moved the definition to the version 4 while the summary was on screen.
    mensajes.definicion.version = VERSION_NUEVA;

    await confirmar(page).click();

    await expect(aviso(page)).toBeVisible();
    await expect(aviso(page)).toBeFocused();
    await expect(aviso(page)).toContainText('La definición «Definición 11» cambió mientras tanto: ahora está en la versión 4.');
    await expect(lista(page).locator('> li').nth(1)).toContainText('versión 5, con 1 columna nueva. La 4 no cambia.');
    expect(mensajes.llamadas.resumen).toHaveLength(DOS_LLAMADAS);
    expect(versionesDe(mensajes, MENSAJE_ID)).toHaveLength(1);

    await confirmar(page).click();

    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.llamadas.guardar.at(-1)?.cuerpo).toMatchObject({ definicion_id: DEFINICION_ID, version_base: VERSION_NUEVA });
    expect(mensajes.definicion.version).toBe(VERSION_SIGUIENTE);
  });

  test('ya no hay definición por defecto (409): lo dice, no deja guardar, y la página lee la configuración otra vez al cerrar', async ({ page }) => {
    const { api, mensajes } = await abrir(page);
    await abrirElResumen(page);
    const lecturas = () => api.pedidos.filter((p) => p.metodo === 'GET' && p.ruta.split('?')[0] === '/whatsmkt/configuracion').length;
    const antes = lecturas();
    api.configuracion.definicion_defecto_id = null;

    await confirmar(page).click();

    await expect(aviso(page)).toContainText('La configuración ya no tiene una definición por defecto');
    await expect(aviso(page)).toBeFocused();
    await expect(confirmar(page)).toBeHidden();
    await expect(lista(page)).toBeHidden();
    expect(versionesDe(mensajes, MENSAJE_ID)).toHaveLength(1);

    await seguir(page).click();

    await expect.poll(lecturas).toBeGreaterThan(antes);
    await expect(segmentos(page).locator('.wm-editor__aviso')).toContainText('No hay una definición por defecto');
    // §17.7: the pill stays in the text for when a definition is chosen; the context no longer knows it, so it reads as an unknown variable.
    await expect(pildora(page, /^MONTO_CUOTA/)).toBeVisible();
  });

  test('la definición no vale (400): se dicen sus problemas con el camino al constructor, y no se guarda', async ({ page }) => {
    const { mensajes } = await abrir(page);
    mensajes.guiones.resumen.push({
      estado: ESTADO_INVALIDO,
      cuerpo: {
        detail: 'La definición con sus columnas nuevas no vale.',
        codigo: 'definicion_invalida',
        problemas: [{ codigo: 'referencia_vacia', detalle: 'La columna nueva no tiene una referencia.', ubicacion: null, nombre: null, columna: COLUMNA_CUOTA, segmento: null, campo: null }],
        definicion_guardada: null,
      },
    });
    await agregar(page, ETIQUETA_CUOTA);

    await guardar(page).click();

    await expect(dialogo(page)).toBeVisible();
    await expect(alerta(page)).toContainText('La definición no admite las columnas nuevas');
    await expect(dialogo(page).locator('[data-guardado-problemas] li')).toHaveCount(1);
    await expect(dialogo(page).locator('[data-guardado-problemas] li')).toHaveText('Hay una variable sin nombre. Elige una de la lista o quita la pieza.');
    await expect(confirmar(page)).toBeHidden();
    await expect(dialogo(page).getByRole('link', { name: 'Editar en Columnas de carga' })).toHaveAttribute('href', DESTINO_COLUMNAS);
    await expect(seguir(page)).toBeFocused();
    expect(mensajes.llamadas.guardar).toHaveLength(0);
  });

  test('solo se guardó la definición (409 con la definición guardada): lo dice con el motivo, y el texto sigue en el editor', async ({ page }) => {
    const { mensajes } = await abrir(page);
    mensajes.guiones.guardar.push({
      estado: ESTADO_CONFLICTO,
      cuerpo: {
        detail: 'El texto esta deshabilitado y no admite versiones nuevas',
        codigo: 'texto_guardado_deshabilitado',
        definicion_id: null,
        nombre: null,
        version: null,
        definicion_guardada: { id: DEFINICION_ID, nombre: 'Definición 11', version: VERSION_NUEVA },
      },
    });
    await abrirElResumen(page);

    await confirmar(page).click();

    await expect(alerta(page)).toContainText('Se guardó la definición «Definición 11», versión 4, pero no el mensaje.');
    await expect(confirmar(page)).toBeHidden();

    await seguir(page).click();

    await expect(dialogo(page)).toBeHidden();
    await expect(pildora(page, 'Variable Monto de la cuota.')).toBeVisible();
    await expect(guardar(page)).toBeEnabled();
    // The fake wrote the definition as the backend did: the next summary finds the new column as already there.
    expect(mensajes.definicion.version).toBe(VERSION_NUEVA);
    expect(mensajes.definicion.columnas.at(-1)?.etiqueta).toBe(ETIQUETA_CUOTA);

    // With only that variable the editor already knows the column and saves without a summary; another new variable brings the summary back, and in it the cuota is reused.
    await agregar(page, 'Región');
    await guardar(page).click();

    await expect(lista(page)).toContainText('Definición «Definición 11»: versión 5, con 1 columna nueva. La 4 no cambia.');
    // The message uses the columns 2, 3 and 4: the cuota's, the one the first attempt wrote, is among those already there.
    await expect(lista(page)).toContainText('Usa columnas que ya estaban en la definición: 2, 3 y 4.');
    await expect(lista(page).locator('li li')).toHaveText(`Columna ${COLUMNA_CUOTA + 1}: Región`);
  });

  test('un error de red deja el resumen y el botón «Guardar» para intentarlo otra vez', async ({ page }) => {
    const { mensajes } = await abrir(page);
    mensajes.guiones.guardar.push({ red: true });
    await abrirElResumen(page);

    await confirmar(page).click();

    await expect(alerta(page)).toBeVisible();
    await expect(confirmar(page)).toBeVisible();
    await expect(confirmar(page)).toBeEnabled();
    await expect(confirmar(page)).not.toHaveAttribute('aria-busy', 'true');

    await confirmar(page).click();

    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.llamadas.guardar).toHaveLength(DOS_LLAMADAS);
  });

  test('con 6 macros el editor avisa, y el servidor lo rechaza: el error va al resumen del editor, sin abrir el diálogo', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await agregar(page, ETIQUETA_CUOTA);
    await agregar(page, 'Estado del crédito');
    await agregar(page, 'Moneda');
    await agregar(page, 'Agencia');
    await expect(anfitrion(page)).toHaveAttribute('data-macros', MACROS_DE_MAS);
    await expect(anfitrion(page)).toHaveAttribute('data-aviso', 'whatsmkt.aviso.sexta');

    await guardar(page).click();

    const resumen = segmentos(page).locator('[data-textos-editor] > .editor-texto__resumen');
    await expect(resumen).toContainText('El mensaje usa 6 macros: WhatsMKT admite hasta 5.');
    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.llamadas.guardar).toHaveLength(0);
  });

  test('la validación que llega después del rechazo no borra el resumen del editor (H1)', async ({ page }) => {
    await abrir(page);
    await agregar(page, ETIQUETA_CUOTA);
    await agregar(page, 'Estado del crédito');
    await agregar(page, 'Moneda');
    await agregar(page, 'Agencia');
    // The editor validates 500 ms after an edit, and that answer says `origen: 'usuario'` too: it must not count as an edit.
    const validada = page.waitForResponse((respuesta) => respuesta.url().includes('/texto-enriquecido/validacion'));

    await guardar(page).click();

    const resumen = segmentos(page).locator('[data-textos-editor] > .editor-texto__resumen');
    await expect(resumen).toContainText('El mensaje usa 6 macros: WhatsMKT admite hasta 5.');
    await validada;
    await page.waitForTimeout(ESPERA_DE_LA_VALIDACION);
    await expect(resumen).toBeVisible();
    await expect(resumen).toContainText('El mensaje usa 6 macros: WhatsMKT admite hasta 5.');
  });
});

test.describe('en inglés y a 360 px', () => {
  test('el resumen se traduce', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' })));
    await abrir(page);

    await agregar(page, 'Instalment amount');
    await guardar(page).click();

    await expect(dialogo(page)).toBeVisible();
    await expect(lista(page).locator('> li').nth(0)).toContainText('Message “Preventivo inicial”: version 2.');
    await expect(confirmar(page)).toHaveText('Save');
    await expect(seguir(page)).toHaveText('Keep editing');
  });

  test('a 360 px el resumen cabe en la pantalla, sin desbordar de lado', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_ANGOSTO, height: ALTO_ANGOSTO });
    await abrir(page);

    await abrirElResumen(page);

    const caja = await dialogo(page).boundingBox();
    expect(caja!.x).toBeGreaterThanOrEqual(0);
    expect(caja!.x + caja!.width).toBeLessThanOrEqual(ANCHO_ANGOSTO);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(ANCHO_ANGOSTO);
  });
});

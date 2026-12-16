/**
 * Saving a message with columns of the definition (T-WM-F5, docs/whatsmkt-interfaz.md §17), end to end against the fake API: the notice and the count
 * of the editor, the summary before saving, the saving itself, and every answer of the backend (409 with and without a definition, the definition
 * refused, only the definition saved, a network error, more than 5 macros). The cases are forced as `api-falsa-whatsmkt-mensajes.ts` says at its head.
 * Every text and number is invented.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { mensajesFalsos, montarMensajesWhatsmkt, respuestaDeRegla, type MensajesFalsos } from './api-falsa-whatsmkt-mensajes';
import type { ColumnaFalsa } from './macros-falsas';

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
const MACROS_AL_ABRIR = '2 / 5 macros';
const MACROS_CON_LA_CUOTA = '3 / 5 macros';
const MACROS_DE_MAS = '6 / 5 macros';
const ESPERA_DE_LA_VALIDACION = 300;
const DESTINO_COLUMNAS = `/columnas?definicion=${DEFINICION_ID}&volver=%2Fwhatsmkt%2Fconfiguracion`;
const MARCADOR_CUOTA = '[$MACRO3$]';
const TOPE_NUEVO = 2000;
const DOS_COLUMNAS = 2;
const CINCO_COLUMNAS = 5;
const DOS_PILDORAS = 2;
const TRES_PILDORAS = 3;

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
const avisoDelEditor = (page: Page) => editor(page).locator('[data-aviso]');
const contadorDeMacros = (page: Page) => editor(page).locator('[data-contador-extra]');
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
    await expect(contadorDeMacros(page)).toContainText(MACROS_AL_ABRIR);

    await agregar(page, ETIQUETA_CUOTA);

    await expect(avisoDelEditor(page)).toContainText('Al guardar se agrega a la definición una columna nueva con');
    await expect(contadorDeMacros(page)).toContainText(MACROS_CON_LA_CUOTA);
    await expect(guardar(page)).toBeEnabled();
  });

  test('una variable que la definición ya tiene en su columna dice que la usa, y guardar no abre el resumen', async ({ page }) => {
    const { mensajes } = await abrir(page);

    await agregar(page, 'Titular');

    await expect(avisoDelEditor(page)).toContainText('ya está en este mensaje: usa la misma columna.');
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
    await expect(pildora(page, /^Monto de la cuota, macro \d+\./)).toBeVisible();
    await expect(segmentos(page).locator('[data-textos-select]')).toBeFocused();
  });

  test('lo que se guardó con la columna se reconoce después: la misma variable usa esa columna y guarda sin resumen', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await abrirElResumen(page);
    await confirmar(page).click();
    await expect(dialogo(page)).toBeHidden();
    await expect(guardar(page)).toBeDisabled();

    await agregar(page, ETIQUETA_CUOTA);

    await expect(avisoDelEditor(page)).toContainText('ya está en este mensaje: usa la misma columna.');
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
    await expect(pildora(page, /^Monto de la cuota, macro \d+\./)).toBeVisible();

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
    // §17.7 (T-WM-F6): the pill stays in the text for when a definition is chosen, with the name the page had read: never the technical one.
    await expect(pildora(page, /^Monto de la cuota/)).toBeVisible();
    await expect(pildora(page, /MONTO_CUOTA/i)).toHaveCount(0);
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
    await expect(pildora(page, /^Monto de la cuota, macro \d+\./)).toBeVisible();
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
    await expect(contadorDeMacros(page)).toContainText(MACROS_DE_MAS);
    await expect(avisoDelEditor(page)).toContainText('WhatsMKT admite hasta 5 macros por mensaje y este ya usa 6.');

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

const MACROS_DE_MAS_N = 6;
const TOPE_DE_MACROS = 5;
const NOMBRE_NUEVO = 'Mensaje de prueba';
const NOMBRE_REPETIDO = 'Preventivo inicial';
const COLUMNA_YA_EXISTENTE = `En la definición: columna ${COLUMNA_CUOTA}.`;
const nombreDelTexto = (page: Page) => segmentos(page).locator('[data-textos-nombre]');
const errorDelNombre = (page: Page) => segmentos(page).locator('[data-textos-nombre-error]');
const resumenDelEditor = (page: Page) => segmentos(page).locator('[data-textos-editor] > .editor-texto__resumen');

/** A new text with its name and the cuota pending, as the editor leaves it before «Guardar». */
async function nuevoConLaCuota(page: Page, nombre: string): Promise<void> {
  await segmentos(page).locator('[data-textos-nuevo]').click();
  await tramo(page, 0).click();
  await page.keyboard.type('Hola');
  await nombreDelTexto(page).fill(nombre);
  await agregar(page, ETIQUETA_CUOTA);
}

test.describe('el rechazo del mensaje después de que la definición cambió (T-WM-F5)', () => {
  test('409 de la definición y luego nombre repetido: el diálogo cierra, la definición se relee y el error queda bajo el nombre con el foco', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await nuevoConLaCuota(page, NOMBRE_NUEVO);
    await guardar(page).click();
    await expect(confirmar(page)).toBeVisible();
    // Another save wrote the cuota into the default definition (version 4) while the summary was open.
    mensajes.definicion.columnas.push({ etiqueta: ETIQUETA_CUOTA, pieza: { nombre: 'monto_cuota', funciones: [] } });
    mensajes.definicion.version = VERSION_NUEVA;

    await confirmar(page).click();

    await expect(aviso(page)).toBeFocused();
    mensajes.guiones.guardar.push({ estado: ESTADO_CONFLICTO, cuerpo: { detail: 'Ya existe un texto con ese nombre', codigo: 'nombre_repetido' } });

    await confirmar(page).click();

    await expect(dialogo(page)).toBeHidden();
    await expect(errorDelNombre(page)).toHaveText('Ya existe un texto con ese nombre. Elige otro.');
    await expect(nombreDelTexto(page)).toBeFocused();
    await expect(avisoDelEditor(page)).toBeEmpty();
    await pildora(page, 'Monto de la cuota, macro 1.').click();
    await expect(notasDelPanel(page).last()).toHaveText(COLUMNA_YA_EXISTENTE);
  });

  test('409 de la definición y luego un rechazo del texto: el resumen de errores del editor se ve y tiene el foco', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await abrirElResumen(page);
    // Another save wrote the cuota into the default definition (version 4) while the summary was open.
    mensajes.definicion.columnas.push({ etiqueta: ETIQUETA_CUOTA, pieza: { nombre: 'monto_cuota', funciones: [] } });
    mensajes.definicion.version = VERSION_NUEVA;

    await confirmar(page).click();

    await expect(aviso(page)).toBeFocused();
    const regla = respuestaDeRegla('demasiadas_macros', { n: MACROS_DE_MAS_N, maximo: TOPE_DE_MACROS }, 'El mensaje usa 6 macros: WhatsMKT admite hasta 5.');
    mensajes.guiones.guardar.push({ estado: regla.estado, cuerpo: regla.cuerpo });

    await confirmar(page).click();

    await expect(dialogo(page)).toBeHidden();
    await expect(resumenDelEditor(page)).toBeVisible();
    await expect(resumenDelEditor(page)).toContainText('El mensaje usa 6 macros: WhatsMKT admite hasta 5.');
    await expect(resumenDelEditor(page)).toBeFocused();
    await expect(avisoDelEditor(page)).toBeEmpty();
    await pildora(page, 'Monto de la cuota, macro 3.').click();
    await expect(notasDelPanel(page)).toHaveText(['En el archivo de la campaña: [$MACRO3$].', COLUMNA_YA_EXISTENTE]);
  });

  test('solo se guardó la definición, «Seguir editando» y volver a guardar con nombre repetido: el error queda bajo el nombre', async ({ page }) => {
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
    await nuevoConLaCuota(page, NOMBRE_REPETIDO);
    await guardar(page).click();
    await confirmar(page).click();
    await expect(alerta(page)).toContainText('Se guardó la definición');
    await seguir(page).click();
    await expect(dialogo(page)).toBeHidden();

    await guardar(page).click();

    await expect(errorDelNombre(page)).toHaveText('Ya existe un texto con ese nombre. Elige otro.');
    await expect(nombreDelTexto(page)).toBeFocused();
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

// The editor draws what the page tells it (T-WM-F5, group B): the number of each pill, the notes of its panel, the notice and the count.
const insignias = (page: Page) => editor(page).locator('[data-linea] [data-insignia]');
const notasDelPanel = (page: Page) => editor(page).locator('[data-nota-panel]');
const largoDeLosCaracteres = (page: Page) => editor(page).locator('[data-largo-texto]');
const MARCADOR_DE_LA_TERCERA = '[$MACRO3$]'.length;
const SEXTA_INSIGNIA = 'M6';
const SEXTA_POSICION = 5;

/** Four variables more: with the two the message has, six distinct macros. */
async function agregarLasDeMas(page: Page): Promise<void> {
  await agregar(page, ETIQUETA_CUOTA);
  await agregar(page, 'Estado del crédito');
  await agregar(page, 'Moneda');
  await agregar(page, 'Agencia');
}

test.describe('el dibujo del editor: la insignia, el panel, el aviso y el contador', () => {
  test('cada píldora lleva su número por aparición, y el panel dice su marcador y su columna', async ({ page }) => {
    await abrir(page);

    await expect(insignias(page)).toHaveText(['M1', 'M2']);
    await expect(insignias(page).first()).toHaveAttribute('aria-hidden', 'true');
    await pildora(page, /^Titular, macro 1\./).click();
    await expect(notasDelPanel(page)).toHaveText(['En el archivo de la campaña: [$MACRO1$].', 'En la definición: columna 2.']);
  });

  test('una pendiente lleva su número, dice que la columna es nueva, y el aviso y el contador la cuentan al momento', async ({ page }) => {
    await abrir(page);
    const antes = Number((await largoDeLosCaracteres(page).textContent())!.split(' ')[0]);

    await agregar(page, ETIQUETA_CUOTA);

    await expect(insignias(page)).toHaveText(['M1', 'M2', 'M3']);
    await expect(avisoDelEditor(page)).toContainText('Al guardar se agrega a la definición una columna nueva con «Monto de la cuota»');
    await expect(avisoDelEditor(page).locator('p.field__hint')).toBeVisible();
    await expect(contadorDeMacros(page)).toContainText(MACROS_CON_LA_CUOTA);
    // The space typed before the pill, and the marker the save would write for it: never its name nor its example.
    await expect(largoDeLosCaracteres(page)).toContainText(`${antes + 1 + MARCADOR_DE_LA_TERCERA} / 4096`);
    await pildora(page, /^Monto de la cuota, macro 3\./).click();
    await expect(notasDelPanel(page)).toHaveText(['En el archivo de la campaña: [$MACRO3$].', 'En la definición: columna nueva, se agrega al guardar.']);
  });

  test('escribir texto no vacía el aviso de la pendiente; quitar la pendiente sí', async ({ page }) => {
    await abrir(page);
    await agregar(page, ETIQUETA_CUOTA);
    await expect(avisoDelEditor(page)).toContainText('Al guardar se agrega a la definición una columna nueva con');

    await tramo(page, 0).click();
    await page.keyboard.press('Home');
    await page.keyboard.type('x');
    await expect(tramo(page, 0)).toHaveValue('xHola ');
    await expect(avisoDelEditor(page)).toContainText('Al guardar se agrega a la definición una columna nueva con');

    await pildora(page, /^Monto de la cuota, macro 3\./).click();
    await editor(page).getByRole('button', { name: 'Quitar variable' }).click();
    await expect(avisoDelEditor(page)).toBeEmpty();
  });

  test('el contador y el aviso van debajo del mensaje y de «Así lo verá el cliente», y siguen tras cambiar el tope', async ({ page }) => {
    await abrir(page);
    const debajo = async () => {
      const vista = await segmentos(page).locator('.wm-vista').boundingBox();
      const contador = await largoDeLosCaracteres(page).boundingBox();
      expect(contador!.y).toBeGreaterThan(vista!.y + vista!.height - 1);
    };

    await debajo();
    await expect(contadorDeMacros(page)).toContainText(MACROS_AL_ABRIR);
    await agregar(page, ETIQUETA_CUOTA);
    await page.locator('#wm-tope-mensaje').fill(String(TOPE_NUEVO));
    await page.locator('#wm-tope-mensaje').blur();
    await page.getByRole('button', { name: 'Guardar topes' }).click();

    await expect(largoDeLosCaracteres(page)).toContainText(`/ ${TOPE_NUEVO}`);
    await debajo();
    await expect(contadorDeMacros(page)).toContainText(MACROS_CON_LA_CUOTA);
    await expect(insignias(page)).toHaveText(['M1', 'M2', 'M3']);
  });

  test('con seis: la sexta lleva su insignia en error, el aviso es una advertencia y el contador pasa el tope; con cinco, todo vuelve', async ({ page }) => {
    await abrir(page);
    await agregarLasDeMas(page);

    await expect(insignias(page).nth(SEXTA_POSICION)).toHaveText(SEXTA_INSIGNIA);
    await expect(insignias(page).nth(SEXTA_POSICION)).toHaveClass(/editor-texto__insignia--error/);
    await expect(insignias(page).nth(SEXTA_POSICION - 1)).not.toHaveClass(/editor-texto__insignia--error/);
    await expect(avisoDelEditor(page).locator('.notice--warning')).toContainText('este ya usa 6');
    await expect(contadorDeMacros(page)).toContainText(MACROS_DE_MAS);
    await expect(contadorDeMacros(page).locator('.tag--error')).toBeVisible();
    // Typing text does not take the warning away while the message is over the limit.
    await tramo(page, 0).click();
    await page.keyboard.type('x');
    await expect(avisoDelEditor(page).locator('.notice--warning')).toBeVisible();

    await pildora(page, /^Agencia, macro 6\./).click();
    await editor(page).getByRole('button', { name: 'Quitar variable' }).click();

    await expect(contadorDeMacros(page)).toContainText('5 / 5 macros');
    await expect(avisoDelEditor(page).locator('.notice--warning')).toHaveCount(0);
  });

  test('guardar con seis: el error sale una vez, el foco va al resumen e «Ir al problema» enfoca la sexta sin abrir su panel', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await agregarLasDeMas(page);

    await guardar(page).click();

    const resumen = segmentos(page).locator('[data-textos-editor] > .editor-texto__resumen');
    await expect(resumen).toBeFocused();
    await expect(resumen.locator('li')).toHaveCount(1);
    await resumen.getByRole('button', { name: 'Ir al problema' }).click();
    await expect(pildora(page, /^Agencia, macro 6\./)).toBeFocused();
    await expect(pildora(page, /^Agencia, macro 6\./)).toHaveAttribute('aria-expanded', 'false');
    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.llamadas.guardar).toHaveLength(0);
  });

  test('un parámetro se avisa al salir de su campo, no en cada tecla', async ({ page }) => {
    await abrir(page);
    await pildora(page, /^Titular, macro 1\./).click();
    await editor(page).getByRole('button', { name: 'Agregar función', exact: true }).click();
    await editor(page).getByRole('option', { name: /Primeros caracteres/ }).click();
    const campo = editor(page).locator('[data-control-parametro]').first();
    await campo.fill('');
    await expect(avisoDelEditor(page)).toContainText('La columna 2 de la definición no cambia');

    await campo.fill('8');
    await campo.press('End');
    await expect(avisoDelEditor(page)).not.toContainText('«Titular, primeros caracteres 8»');

    await editor(page).locator('[data-agregar-variable]').focus();

    await expect(avisoDelEditor(page)).toContainText('«Titular, primeros caracteres 8»');
  });
});

test.describe('«Guardar» del componente con el resumen', () => {
  test('con columnas nuevas queda ocupado hasta cerrar el resumen, y al cerrarlo con Escape vuelve activo y con el foco', async ({ page }) => {
    await abrir(page);
    await agregar(page, ETIQUETA_CUOTA);

    await guardar(page).click();

    await expect(dialogo(page)).toBeVisible();
    await expect(guardar(page)).toHaveAttribute('aria-busy', 'true');
    await page.keyboard.press('Escape');
    await expect(dialogo(page)).toBeHidden();
    await expect(guardar(page)).toBeEnabled();
    await expect(guardar(page)).not.toHaveAttribute('aria-busy', 'true');
    await expect(guardar(page)).toBeFocused();
  });

  test('un texto nuevo sin nombre, con columnas nuevas, no abre el resumen ni escribe: el error sale bajo el nombre', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await segmentos(page).locator('[data-textos-nuevo]').click();
    await tramo(page, 0).click();
    await page.keyboard.type('Hola');
    await agregar(page, ETIQUETA_CUOTA);

    await guardar(page).click();

    await expect(dialogo(page)).toBeHidden();
    await expect(segmentos(page).locator('[data-textos-nombre]')).toBeFocused();
    expect(mensajes.llamadas.resumen).toHaveLength(0);
    expect(mensajes.llamadas.guardar).toHaveLength(0);
  });

  test('tras confirmar, las pendientes pasan a columnas guardadas sin recargar, y el aviso queda vacío', async ({ page }) => {
    await abrir(page);
    await abrirElResumen(page);

    await confirmar(page).click();

    await expect(dialogo(page)).toBeHidden();
    await expect(avisoDelEditor(page)).toBeEmpty();
    await expect(insignias(page)).toHaveText(['M1', 'M2', 'M3']);
    await pildora(page, /^Monto de la cuota, macro 3\./).click();
    await expect(notasDelPanel(page)).toHaveText(['En el archivo de la campaña: [$MACRO3$].', 'En la definición: columna 4.']);
  });
});

// ---- Group B, round 3: the mark of required, a macro chosen in the list, the preview with pending pieces and the way out to Columnas ----------

const NOTA_OBLIGATORIA = 'Marcada como obligatoria en Columnas de carga.';
const ETIQUETA_COMPUESTA = 'Pago mínimo';
const ETIQUETA_MAYUSCULAS = 'Titular en mayúsculas';
const TEXTO_DE_LA_COMPUESTA = 'Esta columna combina texto, otras variables o un valor fijo: se edita en Columnas de carga.';
const TITULO_DESCARTAR = 'Hay cambios sin guardar';
const DEFINICION_OTRA_ID = 12;
const HOLA_CON_LA_COMPUESTA = 'Hola [$MACRO1$], paga [$MACRO4$].';
const ESPERA_DE_LA_DEFINICION = 15000;
const NUEVE_COLUMNAS = 9;
const TOPE_DEFECTO = 4096;
const NOTA_DE_LA_VISTA = '.wm-vista .field__hint';
const VALOR_DE_LA_CUOTA = '250.00';

/** The definition of the scenario with the titular marked as required in Columnas de carga (§17.3). */
function conTitularMarcado(mensajes: MensajesFalsos): MensajesFalsos {
  mensajes.definicion.columnas = mensajes.definicion.columnas.map((columna, indice) =>
    indice === 0 && columna.pieza ? { ...columna, pieza: { ...columna.pieza, obligatoria: true } } : columna,
  );
  return mensajes;
}

/** Three columns more after the two the fake starts with: the cuota (macro 3), a compound one (4) and the titular in capitals, marked (5). */
function conColumnasDeMas(mensajes: MensajesFalsos): MensajesFalsos {
  const mas: ColumnaFalsa[] = [
    { etiqueta: ETIQUETA_CUOTA, pieza: { nombre: 'monto_cuota', funciones: [] } },
    { etiqueta: ETIQUETA_COMPUESTA, pieza: null },
    { etiqueta: ETIQUETA_MAYUSCULAS, pieza: { nombre: 'titular', funciones: [{ nombre: 'mayusculas', args: [] }], obligatoria: true } },
  ];
  mensajes.definicion.columnas = [...mensajes.definicion.columnas, ...mas];
  return mensajes;
}

/** Picks a macro of «Columnas del archivo» at the end of the message, with `[@`. */
async function agregarMacro(page: Page, macro: string): Promise<void> {
  await editor(page).locator('[data-tramo]').last().click();
  await page.keyboard.press('End');
  await page.keyboard.type(` [@${macro}`);
  await editor(page).getByRole('listbox').getByRole('option').filter({ hasText: macro }).first().click();
}

const enlaceDelPanel = (page: Page) => editor(page).locator('[data-panel-hueco] a[data-foco="enlace"]');
const enlaceDeArchivo = (page: Page) => page.locator('a[data-columnas]');
const dialogoDescartar = (page: Page) => page.locator('[data-dialog="descartar"]');
const vistaDelCliente = (page: Page) => segmentos(page).locator('.wm-vista__texto');
const notaDeLaVista = (page: Page) => segmentos(page).locator(NOTA_DE_LA_VISTA);

test.describe('la marca de obligatoria de una columna (B-10)', () => {
  test('una columna marcada lo dice en su panel, sin casilla; el mismo titular sin marcar es otra columna, en el aviso, en la cuenta y en el resumen', async ({ page }) => {
    await abrir(page, apiConfigurada(), conTitularMarcado(mensajesFalsos()));
    await expect(insignias(page)).toHaveText(['M1', 'M2']);

    await pildora(page, /^Titular, macro 1\./).click();
    await expect(notasDelPanel(page)).toHaveText(['En el archivo de la campaña: [$MACRO1$].', 'En la definición: columna 2.', NOTA_OBLIGATORIA]);
    await expect(editor(page).locator('.editor-texto__casilla')).toHaveCount(0);

    await agregar(page, 'Titular');

    await expect(avisoDelEditor(page)).toContainText('Al guardar se agrega a la definición una columna nueva con «Titular»');
    await expect(insignias(page)).toHaveText(['M1', 'M2', 'M3']);
    await expect(contadorDeMacros(page)).toContainText(MACROS_CON_LA_CUOTA);
    await guardar(page).click();
    await expect(lista(page).locator('> li').nth(1).locator('li')).toHaveText('Columna 4: Titular');
  });

  test('una píldora sin marcar no tiene casilla en ninguna; con la columna sin marcar, el titular reusa la columna y no hay nota', async ({ page }) => {
    await abrir(page);

    await pildora(page, /^Titular, macro 1\./).click();

    await expect(notasDelPanel(page)).toHaveText(['En el archivo de la campaña: [$MACRO1$].', 'En la definición: columna 2.']);
    await expect(editor(page).locator('.editor-texto__casilla')).toHaveCount(0);
  });

  test('abrir un mensaje que usa la columna marcada y guardarlo con otro cambio de texto no agrega una columna ni abre el resumen', async ({ page }) => {
    const { mensajes } = await abrir(page, apiConfigurada(), conTitularMarcado(mensajesFalsos()));

    await tramo(page, 0).click();
    await page.keyboard.press('Home');
    await page.keyboard.type('x');
    await guardar(page).click();

    await expect(anuncio(page)).toContainText('Se guardó la versión 2');
    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.llamadas.resumen).toHaveLength(0);
    expect((versionesDe(mensajes, MENSAJE_ID).at(-1)!.contenido as { texto: string }).texto).toContain('[$MACRO1$]');
    expect(mensajes.definicion.columnas).toHaveLength(DOS_COLUMNAS);
  });

  test('al cambiarle una función a la píldora marcada, la marca viaja en lo que se manda y en la columna nueva', async ({ page }) => {
    const { mensajes } = await abrir(page, apiConfigurada(), conTitularMarcado(mensajesFalsos()));
    await pildora(page, /^Titular, macro 1\./).click();
    await editor(page).getByRole('button', { name: 'Agregar función', exact: true }).click();
    await editor(page).getByRole('option').filter({ hasText: 'Mayúsculas' }).first().click();

    await guardar(page).click();

    await expect(dialogo(page)).toBeVisible();
    const nodos = (mensajes.llamadas.resumen[0] as { expresion: { nodos: Array<{ tipo: string; nombre?: string; obligatoria?: boolean; funciones?: unknown[] }> } }).expresion.nodos;
    const titular = nodos.filter((nodo) => nodo.tipo === 'variable' && nodo.nombre === 'titular');
    expect(titular.map((nodo) => [nodo.obligatoria, nodo.funciones?.length])).toEqual([[true, 1]]);
    await confirmar(page).click();
    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.definicion.columnas.at(-1)?.pieza).toMatchObject({ nombre: 'titular', obligatoria: true });
  });
});

test.describe('elegir una macro en «Columnas del archivo» (B-11)', () => {
  test('una reusable entra como la píldora de su variable, avisa que usa su columna y guardar no abre el resumen ni agrega una columna', async ({ page }) => {
    const { mensajes } = await abrir(page, apiConfigurada(), conColumnasDeMas(mensajesFalsos()));

    await agregarMacro(page, 'MACRO3');

    await expect(pildora(page, /^Monto de la cuota, macro 3\./)).toBeVisible();
    await expect(avisoDelEditor(page)).toContainText('Usa la columna 4 de la definición, que ya lleva «Monto de la cuota».');
    await expect(contadorDeMacros(page)).toContainText(MACROS_CON_LA_CUOTA);
    await guardar(page).click();
    await expect(anuncio(page)).toContainText('Se guardó la versión 2');
    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.llamadas.resumen).toHaveLength(0);
    expect(mensajes.definicion.columnas).toHaveLength(CINCO_COLUMNAS);
  });

  test('con funciones y marca: entra con ellas, su panel lo dice, admite otra función, y la segunda vez avisa que ya está', async ({ page }) => {
    await abrir(page, apiConfigurada(), conColumnasDeMas(mensajesFalsos()));

    await agregarMacro(page, 'MACRO5');

    await expect(pildora(page, /^Titular, mayúsculas, macro 3\./)).toBeVisible();
    await expect(avisoDelEditor(page)).toContainText('Usa la columna 6 de la definición, que ya lleva «Titular, mayúsculas».');
    await pildora(page, /^Titular, mayúsculas, macro 3\./).click();
    await expect(notasDelPanel(page)).toHaveText(['En el archivo de la campaña: [$MACRO3$].', 'En la definición: columna 6.', NOTA_OBLIGATORIA]);
    await expect(editor(page).getByRole('button', { name: 'Agregar función', exact: true })).toBeEnabled();

    await agregarMacro(page, 'MACRO5');

    await expect(avisoDelEditor(page)).toContainText('ya está en este mensaje: usa la misma columna.');
    await expect(contadorDeMacros(page)).toContainText(MACROS_CON_LA_CUOTA);
  });

  test('una compuesta entra como su macro, sin aviso, y con el botón el foco queda en el enlace de su panel', async ({ page }) => {
    await abrir(page, apiConfigurada(), conColumnasDeMas(mensajesFalsos()));

    await editor(page).locator('[data-agregar-variable]').click();
    await editor(page).getByRole('listbox').getByRole('option').filter({ hasText: 'MACRO4' }).first().click();

    await expect(pildora(page, /^Pago mínimo, macro 3\./)).toBeVisible();
    await expect(avisoDelEditor(page)).toBeEmpty();
    await expect(enlaceDelPanel(page)).toBeFocused();
  });
});

test.describe('una macro que no se puede editar aquí (B-4)', () => {
  /** The message with the compound macro (and one with no label), opened with the definition read. */
  async function abrirConLaCompuesta(page: Page): Promise<MensajesFalsos> {
    const mensajes = conColumnasDeMas(mensajesFalsos());
    mensajes.definicion.columnas.push({ etiqueta: null, pieza: null });
    const api = apiConfigurada();
    await montarApiWhatsmkt(page, api);
    await montarMensajesWhatsmkt(page, mensajes, api);
    versionesDe(mensajes, MENSAJE_ID)[0].contenido = { texto: `${HOLA_CON_LA_COMPUESTA} [$MACRO6$]` };
    await page.goto(RUTA);
    await expect(segmentos(page)).toHaveAttribute('data-montado', 'true');
    await expect(insignias(page)).toHaveCount(TRES_PILDORAS);
    return mensajes;
  }

  test('se ve con su etiqueta y su insignia; su panel lleva el título de la etiqueta, sin funciones ni resultado, y el enlace de ir y volver', async ({ page }) => {
    await abrirConLaCompuesta(page);
    await expect(insignias(page)).toHaveText(['M1', 'M2', 'M3']);

    await pildora(page, /^Pago mínimo, macro 2\./).click();

    await expect(pildora(page, /^Pago mínimo, macro 2\./)).toContainText(ETIQUETA_COMPUESTA);
    await expect(pildora(page, /^Pago mínimo, macro 2\./)).not.toContainText('MACRO4');
    await expect(editor(page).locator('[data-panel-hueco]')).not.toContainText('MACRO4');
    await expect(editor(page).locator('[data-panel-hueco]')).not.toContainText('Resultado con el registro');
    await expect(notasDelPanel(page)).toHaveText(['En el archivo de la campaña: [$MACRO2$].', 'En la definición: columna 5.']);
    await expect(editor(page).locator('[data-sin-funciones]')).toHaveText(TEXTO_DE_LA_COMPUESTA);
    await expect(editor(page).getByRole('button', { name: 'Agregar función', exact: true })).toHaveCount(0);
    await expect(enlaceDelPanel(page)).toHaveAttribute('href', DESTINO_COLUMNAS);
  });

  test('una columna sin etiqueta conserva el nombre del catálogo, sin «MACRO6 ·»', async ({ page }) => {
    await abrirConLaCompuesta(page);

    await pildora(page, /^MACRO6, macro 3\./).click();

    await expect(pildora(page, /^MACRO6, macro 3\./)).toBeVisible();
    await expect(notasDelPanel(page)).toHaveText(['En el archivo de la campaña: [$MACRO3$].', 'En la definición: columna 7.']);
  });
});

test.describe('«Así lo verá el cliente» con columnas pendientes (B-12)', () => {
  test('cada pendiente va en su lugar con su nombre entre paréntesis y apagado, y debajo se nombran una vez cada una', async ({ page }) => {
    await abrir(page);

    await agregar(page, ETIQUETA_CUOTA);
    await agregar(page, 'Moneda');

    await expect(vistaDelCliente(page)).toContainText('(Monto de la cuota) (Moneda)');
    await expect(vistaDelCliente(page).locator('.muted').filter({ hasText: '(Monto de la cuota)' })).toHaveCount(1);
    await expect(vistaDelCliente(page)).not.toContainText(VALOR_DE_LA_CUOTA);
    await expect(notaDeLaVista(page)).toHaveText('Después de guardar se ve aquí el valor de «Monto de la cuota» y «Moneda».');
    await segmentos(page).locator('.wm-vista__fila select').selectOption('1');
    await expect(vistaDelCliente(page)).toContainText('(Monto de la cuota)');
    await expect(notaDeLaVista(page)).toContainText('«Monto de la cuota» y «Moneda»');
  });

  test('en inglés se traducen el nombre y la línea de debajo', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' })));
    await abrir(page);

    await agregar(page, 'Instalment amount');

    await expect(vistaDelCliente(page)).toContainText('(Instalment amount)');
    await expect(notaDeLaVista(page)).toHaveText('After you save, the value of “Instalment amount” is shown here.');
  });

  test('después de guardar, el nombre y la línea se van y sale el valor de la fila', async ({ page }) => {
    await abrir(page);
    await abrirElResumen(page);

    await confirmar(page).click();

    await expect(dialogo(page)).toBeHidden();
    await expect(vistaDelCliente(page)).not.toContainText('(Monto de la cuota)');
    await expect(vistaDelCliente(page)).toContainText(VALOR_DE_LA_CUOTA);
    await expect(notaDeLaVista(page)).toBeEmpty();
  });

  test('sin filas de ejemplo el nombre va igual y la línea de debajo es la de las filas', async ({ page }) => {
    const mensajes = mensajesFalsos();
    mensajes.filas = null;
    await abrir(page, apiConfigurada(), mensajes);

    await agregar(page, ETIQUETA_CUOTA);

    await expect(vistaDelCliente(page)).toContainText('(Monto de la cuota)');
    await expect(notaDeLaVista(page)).toHaveText('No hay filas de ejemplo para la vista previa.');
  });
});

test.describe('«Editar en Columnas de carga» pide confirmar con cambios sin guardar (B-13)', () => {
  /** A change not saved: a letter typed at the start of the message. */
  async function escribirAlgo(page: Page): Promise<void> {
    await tramo(page, 0).click();
    await page.keyboard.press('Home');
    await page.keyboard.type('x');
  }

  test('«Archivo de carga»: sin cambios, y solo con otra definición elegida, sale directo', async ({ page }) => {
    await abrir(page);
    await page.locator('#wm-definicion').selectOption(String(DEFINICION_OTRA_ID));

    await enlaceDeArchivo(page).click();

    await expect(dialogoDescartar(page)).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/columnas\\?definicion=${DEFINICION_OTRA_ID}`));
  });

  test('«Archivo de carga»: con el mensaje cambiado pregunta; «Seguir editando» deja el foco en el enlace y «Descartar cambios» sale con su volver', async ({ page }) => {
    await abrir(page);
    await escribirAlgo(page);

    await enlaceDeArchivo(page).click();

    await expect(dialogoDescartar(page)).toBeVisible();
    await expect(dialogoDescartar(page)).toContainText(TITULO_DESCARTAR);
    await dialogoDescartar(page).locator('[data-descartar-no]').click();
    await expect(dialogoDescartar(page)).toBeHidden();
    await expect(enlaceDeArchivo(page)).toBeFocused();
    await expect(page).toHaveURL(RUTA);
    await expect(tramo(page, 0)).toHaveValue('xHola ');

    await enlaceDeArchivo(page).click();
    await dialogoDescartar(page).locator('[data-descartar-si]').click();

    await expect(page).toHaveURL(new RegExp(`/columnas\\?definicion=${DEFINICION_ID}&volver=%2Fwhatsmkt%2Fconfiguracion`));
  });

  test('«Archivo de carga»: otro cambio de la página, junto con la definición elegida, sí pregunta', async ({ page }) => {
    await abrir(page);
    await page.locator('#wm-definicion').selectOption(String(DEFINICION_OTRA_ID));
    await page.locator('#wm-tope-mensaje').fill(String(TOPE_NUEVO));

    await enlaceDeArchivo(page).click();

    await expect(dialogoDescartar(page)).toBeVisible();
  });

  test('un clic con modificador abre otra pestaña y no pregunta', async ({ page }) => {
    await abrir(page);
    await escribirAlgo(page);

    const [otra] = await Promise.all([page.context().waitForEvent('page'), enlaceDeArchivo(page).click({ modifiers: ['Control'] })]);

    await expect(dialogoDescartar(page)).toBeHidden();
    await otra.close();
  });

  test('el panel de una compuesta pregunta igual; «Seguir editando» deja el foco en su enlace', async ({ page }) => {
    await abrir(page, apiConfigurada(), conColumnasDeMas(mensajesFalsos()));
    await agregarMacro(page, 'MACRO4');
    await pildora(page, /^Pago mínimo, macro 3\./).click();
    await expect(enlaceDelPanel(page)).toBeVisible();

    await enlaceDelPanel(page).click();

    await expect(dialogoDescartar(page)).toBeVisible();
    await dialogoDescartar(page).locator('[data-descartar-no]').click();
    await expect(enlaceDelPanel(page)).toBeFocused();
    await enlaceDelPanel(page).click();
    await dialogoDescartar(page).locator('[data-descartar-si]').click();
    await expect(page).toHaveURL(new RegExp(`/columnas\\?definicion=${DEFINICION_ID}&volver=`));
  });

  test('el panel de una compuesta, sin cambios, sale directo', async ({ page }) => {
    const mensajes = conColumnasDeMas(mensajesFalsos());
    const api = apiConfigurada();
    await montarApiWhatsmkt(page, api);
    await montarMensajesWhatsmkt(page, mensajes, api);
    versionesDe(mensajes, MENSAJE_ID)[0].contenido = { texto: HOLA_CON_LA_COMPUESTA };
    await page.goto(RUTA);
    await expect(insignias(page)).toHaveCount(DOS_PILDORAS);
    await pildora(page, /^Pago mínimo, macro 2\./).click();

    await enlaceDelPanel(page).click();

    await expect(dialogoDescartar(page)).toBeHidden();
    await expect(page).toHaveURL(new RegExp(`/columnas\\?definicion=${DEFINICION_ID}`));
  });

  test('el diálogo de la definición que no vale: el resumen se cierra, después pregunta; «Seguir editando» deja el foco en «Guardar» con el texto como estaba, y descartar sale', async ({ page }) => {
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

    await dialogo(page).getByRole('link', { name: 'Editar en Columnas de carga' }).click();

    await expect(dialogo(page)).toBeHidden();
    await expect(dialogoDescartar(page)).toBeVisible();
    await dialogoDescartar(page).locator('[data-descartar-no]').click();
    await expect(dialogoDescartar(page)).toBeHidden();
    await expect(guardar(page)).toBeEnabled();
    await expect(guardar(page)).toBeFocused();
    await expect(insignias(page)).toHaveText(['M1', 'M2', 'M3']);
    await expect(tramo(page, TRAMO_DEL_VENCIMIENTO)).toHaveValue(', tu cuota vence el ');
    expect(mensajes.llamadas.guardar).toHaveLength(0);

  });
});

test.describe('lo que entregó herramientas en su ronda 3 (B-14)', () => {
  test('si la definición llega con el texto ya editado, el contador de caracteres se corrige sin tocar una tecla', async ({ page }) => {
    const mensajes = mensajesFalsos();
    mensajes.definicion.columnas = [
      ...mensajes.definicion.columnas,
      ...Array.from({ length: NUEVE_COLUMNAS - DOS_COLUMNAS }, (_, i): ColumnaFalsa => ({ etiqueta: `Extra ${i + 1}`, pieza: null })),
    ];
    const api = apiConfigurada();
    await montarApiWhatsmkt(page, api);
    await montarMensajesWhatsmkt(page, mensajes, api);
    // The definition is held back: the editor works with the columns it does not know yet, and the text is edited meanwhile.
    let soltar: () => void = () => undefined;
    const llegada = new Promise<void>((resolver) => {
      soltar = resolver;
    });
    await page.route(`**/api/definiciones-columnas/${DEFINICION_ID}`, async (route) => {
      await llegada;
      await route.fallback();
    });
    await page.goto(RUTA);
    await expect(segmentos(page)).toHaveAttribute('data-montado', 'true');
    await expect(tramo(page, TRAMO_DEL_VENCIMIENTO)).toHaveValue(', tu cuota vence el ');
    await agregar(page, ETIQUETA_CUOTA);
    const antes = Number((await largoDeLosCaracteres(page).textContent())!.split(' ')[0]);
    await expect(largoDeLosCaracteres(page)).toContainText(`${antes} / ${TOPE_DEFECTO}`);

    soltar();

    // The marker of the pending piece has one digit more: it is the macro 10 once the nine columns are known.
    await expect(largoDeLosCaracteres(page)).toContainText(`${antes + 1} / ${TOPE_DEFECTO}`, { timeout: ESPERA_DE_LA_DEFINICION });
  });
});

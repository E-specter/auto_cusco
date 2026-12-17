/**
 * Aceptación de T-WM-F5, grupo B, en la pantalla (docs/modulos/whatsmkt/cortes/T-WM-F5.md: B-1 a B-7, B-9 a B-14, el criterio 14 y el 25 con sus
 * cinco letras; §14 del motor y §17.2 a §17.7, §17.9, §17.10 y §17.13 de whatsmkt-interfaz.md). El axe de B-8 va en
 * `whatsmkt-macros-editor-axe-aceptacion.spec.ts`. El criterio 4 y B-10 en lógica pura, en `tests/nucleo/whatsmkt-obligatoria-aceptacion.test.ts`.
 *
 * Supuestos que la prueba no puede confirmar sin el código del dev (se dicen en el informe): el `<section>` del panel «Definición por defecto»
 * contiene `#wm-definicion`; la línea de «Así lo verá el cliente» está dentro de `#wm-mensajes-segmento`; el error de nombre vacío dice
 * «Escribe un nombre de 1 a…»; el 409 relee la definición (B-5 b); `mensajes.filas = null` hace que la vista previa no tenga filas de ejemplo.
 *
 * Contra la API falsa del dev (`api-falsa-whatsmkt-mensajes.ts`, `api-falsa-whatsmkt.ts`) y el apoyo de `api-apoyo-macros-editor-aceptacion.ts`.
 * El escenario: la definición por defecto con cuatro columnas (titular, macro 1 y columna 2; vencimiento, 2 y 3; cuota, 3 y 4; un pago mínimo
 * compuesto, 4 y 5), y el mensaje guardado «Vencimiento y cuota» con `Vence [$MACRO2$] · cuota [$MACRO3$] · [$MACRO1$] · [$MACRO4$]`.
 * Ahí el orden de aparición, la macro y la columna son tres números distintos en cada píldora: vencimiento 1, 2, 3; cuota 2, 3, 4; titular 3, 1, 2.
 * Los textos son los de §17.9 (es). Todos los valores son inventados; los teléfonos, 900000xxx.
 *
 * Qué mutante cubre cada prueba: los números del nombre («mutante N») siguen la lista del encargo (1 a 13) y están en el nombre de la prueba.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { mensajeFalso, mensajesFalsos, montarMensajesWhatsmkt, respuestaDeRegla, type GuionDelGuardado, type MensajesFalsos } from './api-falsa-whatsmkt-mensajes';
import {
  columnasDeEscenario,
  DEFINICION_ID,
  escriturasDeLaPagina,
  MAXIMO_MACROS,
  MENSAJE_ID,
  NOMBRE_MENSAJE,
  RUTA_PREVISUALIZACION,
  RUTA_VALIDACION,
  SEGUNDO_MENSAJE_ID,
  refusarTextosConDemasiadasMacros,
  retener,
  textoUltimoGuardado,
  validacionConCota,
} from './api-apoyo-macros-editor-aceptacion';
import type { ColumnaFalsa } from './macros-falsas';

test.use({ reducedMotion: 'reduce' });

// Números y textos con nombre (el hook no admite números sueltos fuera de 0 y 1).
const UNO = 1;
const DOS = 2;
/** La posición de la píldora del titular en el texto del escenario (la cuarta es el pago; la primera, el vencimiento). */
const TITULAR = 2;
const TRES = 3;
const CUATRO = 4;
const CINCO = 5;
const SEIS = 6;
const SIETE = 7;
const OCHO = 8;
const NUEVE = 9;
const CONFLICTO = 409;
const BAD_REQUEST = 400;
const TOPE_DEFECTO = 4096;
const TOPE_PRUEBA = 60;
const TOPE_CORTO = 20;
const TOPE_CAMBIADO = 3000;
const COTA_PRUEBA = 2000;
const LARGO_WHATSAPP = 26;
const LARGO_MARCADOR = '[$MACRO5$]'.length;
const LARGO_MARCADOR_UNO = '[$MACRO1$]'.length;
/** Menos que la validación del editor (500 ms): el contador se corrige al llegar la definición, no después. */
const PLAZO_LLEGADA_DEFINICION = 300;
const LARGO_MARCADOR_DIEZ = '[$MACRO10$]'.length;
const LARGO_HOLA = 'Hola '.length;
const LARGO_PAGAS = 'Pagas'.length;
const LARGO_HOY = ' hoy'.length;
const RUTA_CONFIGURACION = '/whatsmkt/configuracion';
const RUTA_DEFINICION = '/api/definiciones-columnas/11';

/** El texto del escenario: cuatro píldoras, vencimiento (M1), cuota (M2), titular (M3) y el pago compuesto (M4). */
const TEXTO_ESCENARIO = 'Vence [$MACRO2$] · cuota [$MACRO3$] · [$MACRO1$] · [$MACRO4$]';
/** Un texto con dos macros reusables y sin la cuota: insertarla da «Usa la columna 4». */
const TEXTO_SIN_CUOTA = 'Vence [$MACRO2$] · [$MACRO1$]';
const ETIQUETA_TELEFONO = 'Teléfono';
const ETIQUETA_REGION = 'Región';
const ETIQUETA_ENLACE = 'Enlace de WhatsApp';
const ETIQUETA_AGENCIA = 'Agencia';
const ETIQUETA_TITULAR = 'Titular';
const ETIQUETA_CUOTA = 'Monto de la cuota';
const NOMBRE_NUEVO = 'Aviso de teléfono';
const TEXTO_NUEVO = 'Tel:';
const RESULTADO_NUEVO = 'Tel: [$MACRO5$]';
const ETIQUETA_COMPUESTA = 'Pago mínimo';
const TEXTO_COMPUESTO_NO_EDITABLE = 'Esta columna combina texto, otras variables o un valor fijo: se edita en Columnas de carga.';
const VERSION_TRAS_SOLO_DEFINICION = 4;

// Textos de §17.9 (es), los que la prueba compara.
const aviso = {
  nueva: (expresion: string) => `Al guardar se agrega a la definición una columna nueva con «${expresion}».`,
  reusa: (columna: number) => `Usa la columna ${columna} de la definición, que ya lleva`,
  repetida: (expresion: string) => `«${expresion}» ya está en este mensaje: usa la misma columna.`,
  anterior: (columna: number) => `La columna ${columna} de la definición no cambia, ni los mensajes que la usan.`,
  sexta: (n: number) => `WhatsMKT admite hasta ${MAXIMO_MACROS} macros por mensaje y este ya usa ${n}. Quita una para poder guardar.`,
};
const nota = {
  archivo: (macro: number) => `En el archivo de la campaña: [$MACRO${macro}$].`,
  definicion: (columna: number) => `En la definición: columna ${columna}.`,
  definicionNueva: 'En la definición: columna nueva, se agrega al guardar.',
};
const CONTADOR_MACROS = (n: number) => `${n} / ${MAXIMO_MACROS} macros`;
const CONTADOR_CARACTERES = (n: number, tope: number) => `${n} / ${tope} caracteres`;
const TAG_TOPE = 'Pasa el tope';
const TITULO_VISTA_PREVIA = 'Así lo verá el cliente';
const TEXTO_HASTA = '· hasta';
const TEXTO_SIN_MAXIMO = 'sin máximo calculable';
const ETIQUETA_GUARDAR_TOPES = 'Guardar topes';
const TEXTO_REPETIDA = 'ya está en este mensaje: usa la misma columna.';

// ---- Escenario ------------------------------------------------------------------------------------------

/** La configuración con la definición por defecto y los dos mensajes de los segmentos; el primero es el del escenario. */
function apiDeEscenario(tope = TOPE_DEFECTO): ApiFalsaWhatsmkt {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = DEFINICION_ID;
  api.configuracion.tope_mensaje = tope;
  api.segmentos[0].texto_guardado_id = MENSAJE_ID;
  api.segmentos[1].texto_guardado_id = SEGUNDO_MENSAJE_ID;
  return api;
}

/** Los mensajes del escenario: el texto guardado con sus columnas, y el resto de la falsa. */
function mensajesDeEscenario(texto = TEXTO_ESCENARIO, columnas: ColumnaFalsa[] = columnasDeEscenario()): MensajesFalsos {
  const mensajes = mensajesFalsos();
  mensajes.definicion.columnas = columnas;
  mensajes.textos.textos.push(mensajeFalso(MENSAJE_ID, NOMBRE_MENSAJE, [texto]));
  return mensajes;
}

/** Una columna compuesta extra: para llegar a nueve macros sin que ninguna sea reusable. */
const columnaExtra = (n: number): ColumnaFalsa => ({ etiqueta: `Extra ${n}`, pieza: null });

/**
 * Abre la configuración con el escenario. `antes` corre DESPUÉS de la falsa y ANTES de la navegación: una ruta que se registra ahí
 * contesta antes que la falsa (Playwright prueba primero la última registrada).
 */
async function abrir(
  page: Page,
  opciones: { api?: ApiFalsaWhatsmkt; mensajes?: MensajesFalsos; antes?: (page: Page) => Promise<void>; pildoras?: number } = {},
): Promise<{ api: ApiFalsaWhatsmkt; mensajes: MensajesFalsos }> {
  const api = opciones.api ?? apiDeEscenario();
  const mensajes = opciones.mensajes ?? mensajesDeEscenario();
  await montarApiWhatsmkt(page, api);
  await montarMensajesWhatsmkt(page, mensajes, api);
  await opciones.antes?.(page);
  await page.goto(RUTA_CONFIGURACION);
  await expect(page.locator('[data-contenido]')).toBeVisible();
  await expect(segmentos(page)).toHaveAttribute('data-montado', 'true');
  // El editor está listo cuando sus píldoras de la definición tienen insignia (la definición ya llegó).
  await expect(insignias(page), 'las insignias del mensaje abierto').toHaveCount(opciones.pildoras ?? CUATRO);
  return { api, mensajes };
}

// ---- Localizadores --------------------------------------------------------------------------------------

const segmentos = (page: Page) => page.locator('#wm-mensajes-segmento');
const editorSeg = (page: Page) => page.locator('#wm-msg-segmento-editor');
const tramo = (page: Page, indice = 0) => editorSeg(page).locator(`[data-tramo="${indice}"]`);
const piezas = (page: Page) => editorSeg(page).locator('[data-linea] [data-pieza]');
const pieza = (page: Page, indice: number) => piezas(page).nth(indice);
const insignias = (page: Page) => editorSeg(page).locator('[data-insignia]');
const avisoDelEditor = (page: Page) => editorSeg(page).locator('[data-aviso]');
const notas = (page: Page) => editorSeg(page).locator('[data-nota-panel]');
const panel = (page: Page) => editorSeg(page).locator('[data-panel-hueco]');
const contadorCaracteres = (page: Page) => editorSeg(page).locator('[data-largo-texto]');
const contadorMacros = (page: Page) => editorSeg(page).locator('[data-contador-extra]');
const anuncio = (page: Page) => editorSeg(page).locator('[data-largo-anuncio]');
const guardar = (page: Page) => segmentos(page).locator('[data-textos-guardar]');
const descartar = (page: Page) => segmentos(page).locator('[data-textos-descartar]');
const selectDeTextos = (page: Page) => segmentos(page).locator('[data-textos-select]');
const dialogo = (page: Page) => page.locator('dialog[data-guardado-resumen]');
const resumenDeErrores = (page: Page) => segmentos(page).locator('[data-textos-editor] > .editor-texto__resumen');
const botonDelDialogo = (page: Page, nombre: string) => dialogo(page).getByRole('button', { name: nombre, exact: true });

// ---- Acciones -------------------------------------------------------------------------------------------

/** Inserta una variable al final del texto, por su nombre técnico o su etiqueta, y espera a que haya `cuantas` píldoras. */
async function insertarAlFinal(page: Page, busqueda: string, cuantas: number): Promise<void> {
  // Al final de verdad: el clic cae en el centro del tramo, y una tecla después lo llevaría a mitad del texto.
  await editorSeg(page).locator('[data-tramo]').last().click();
  await page.keyboard.press('End');
  await page.keyboard.type(` [@${busqueda}`);
  // La lista pone antes las macros del archivo que contienen la búsqueda («MACRO1 · Nombres del titular»): se elige la que empieza por ella.
  // Acepta "Titular" y rechaza "MACRO1 · Nombres del titular" (con busqueda "Titular"). Probador: https://regex101.com/?regex=%5ETitular&testString=Titular
  await editorSeg(page).getByRole('option', { name: new RegExp(`^${busqueda}`) }).click();
  await expect(piezas(page), `hay ${cuantas} píldoras tras insertar «${busqueda}»`).toHaveCount(cuantas);
}

/** Inserta una variable al principio del texto (la renumeración en vivo, B-1). */
async function insertarAlInicio(page: Page, busqueda: string, cuantas: number): Promise<void> {
  await tramo(page, 0).click();
  await page.keyboard.press('Home');
  await page.keyboard.type(`[@${busqueda}`);
  await page.keyboard.press('Enter');
  await expect(piezas(page), `hay ${cuantas} píldoras tras insertar al inicio`).toHaveCount(cuantas);
}

/** Quita una píldora: se abre su panel y se pulsa «Quitar variable». */
async function quitarPildora(page: Page, indice: number, cuantas: number): Promise<void> {
  await pieza(page, indice).click();
  await editorSeg(page).getByRole('button', { name: 'Quitar variable', exact: true }).click();
  await expect(piezas(page), `quedan ${cuantas} píldoras`).toHaveCount(cuantas);
}

/** Abre un mensaje nuevo (el primer «Nuevo» del segmento). */
async function nuevoMensaje(page: Page): Promise<void> {
  await segmentos(page).getByRole('button', { name: 'Nuevo' }).first().click();
}

const botonAgregarFuncion = (page: Page) => editorSeg(page).getByRole('button', { name: 'Agregar función', exact: true });

async function agregarFuncion(page: Page, nombre: string): Promise<void> {
  await editorSeg(page).getByRole('button', { name: 'Agregar función', exact: true }).click();
  // La opción lleva más texto que su nombre en el nombre accesible: se filtra por el texto, sin `exact`.
  await editorSeg(page).getByRole('option').filter({ hasText: nombre }).click();
}

/** Abre el panel de una píldora por su posición (0 es la primera). */
async function abrirPanel(page: Page, indice: number): Promise<void> {
  await pieza(page, indice).click();
  await expect(panel(page)).toBeVisible();
}

/**
 * Cuenta los anuncios de la región de «largo»: cada escritura de un texto no vacío, también si es el mismo que antes (el aviso de «Pasa el
 * tope» se escribe de nuevo al cruzar otra vez, con el mismo texto; un observador que compara textos no lo vería).
 */
async function registrarAnuncios(page: Page): Promise<void> {
  await page.evaluate(() => {
    const region = document.querySelector('#wm-msg-segmento-editor [data-largo-anuncio]');
    if (!region) throw new Error('no hay región de anuncios del editor');
    const registro: string[] = [];
    (window as unknown as { anuncios: string[] }).anuncios = registro;
    new MutationObserver(() => {
      const ahora = (region.textContent ?? '').trim();
      if (ahora !== '') registro.push(ahora);
    }).observe(region, { childList: true, subtree: true, characterData: true });
  });
}

const cuantosAnuncios = (page: Page) => page.evaluate(() => (window as unknown as { anuncios: string[] }).anuncios.length);

/**
 * Cuenta las veces que el `<dialog>` del resumen pasa a abierto (su atributo `open`, que `showModal()` pone). Se cuenta por el cambio y no por
 * cómo se ve al final: un diálogo que se abre y se cierra antes de la comprobación no se vería.
 */
async function registrarAperturasDelDialogo(page: Page): Promise<() => Promise<number>> {
  await page.evaluate(() => {
    const aperturas: number[] = [];
    (window as unknown as { aperturas: number[] }).aperturas = aperturas;
    new MutationObserver((mutaciones) => {
      mutaciones
        .map((mutacion) => mutacion.target)
        .filter((destino) => destino instanceof HTMLDialogElement && destino.open && destino.hasAttribute('data-guardado-resumen'))
        .forEach(() => aperturas.push(1));
    }).observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true });
  });
  return () => page.evaluate(() => (window as unknown as { aperturas: number[] }).aperturas.length);
}

/** El enlace «Editar en Columnas de carga» del panel «Definición por defecto» (el de «Archivo de carga»; no el del editor ni el del diálogo). */
const enlaceArchivo = (page: Page) =>
  page.locator('section:has(#wm-definicion)').getByRole('link', { name: 'Editar en Columnas de carga', exact: true });

/** El color de error del tema, medido con una sonda (nunca un valor fijo). */
const colorDeError = (page: Page) =>
  page.evaluate(() => {
    const sonda = document.createElement('span');
    sonda.style.color = 'var(--color-danger-text)';
    document.body.append(sonda);
    const color = getComputedStyle(sonda).color;
    sonda.remove();
    return color;
  });

const colorDeLaInsignia = (locator: ReturnType<Page['locator']>) => locator.evaluate((el) => getComputedStyle(el).color);

// ---- B-1: la insignia --------------------------------------------------------------------------------------

test.describe('B-1 la insignia por orden de aparición', () => {
  test('mutante 1: cada píldora lleva su insignia por orden de aparición, no el número de la definición; aria-hidden; nombre con su macro', async ({ page }) => {
    await abrir(page);

    // Orden de aparición: vencimiento 1 (macro 2), cuota 2 (macro 3), titular 3 (macro 1), pago 4 (macro 4). La definición daría 2, 3, 1, 4.
    await expect(insignias(page)).toHaveText(['M1', 'M2', 'M3', 'M4']);
    await expect(insignias(page).first()).toHaveAttribute('aria-hidden', 'true');
    // El nombre accesible completo (B-1): «{pieza}, macro {n}» con el número de la insignia, es decir, el de aparición. Vencimiento 1, cuota 2,
    // titular 3. Con el número de la definición serían cuota 3 y titular 1: un mutante de la definición falla aquí.
    // El nombre accesible completo incluye «. Abre sus funciones» (la pieza): se compara entero, sin substring.
    await expect(editorSeg(page).getByRole('button', { name: 'Vencimiento de la cuota, macro 1. Abre sus funciones', exact: true }), 'vencimiento, macro 1').toHaveCount(UNO);
    await expect(editorSeg(page).getByRole('button', { name: 'Monto de la cuota, macro 2. Abre sus funciones', exact: true }), 'cuota, macro 2 (no 3)').toHaveCount(UNO);
    await expect(editorSeg(page).getByRole('button', { name: 'Titular, macro 3. Abre sus funciones', exact: true }), 'titular, macro 3 (no 1)').toHaveCount(UNO);
  });

  test('una repetida lleva el mismo número que su primera aparición', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TITULAR, CINCO);

    await expect(insignias(page)).toHaveText(['M1', 'M2', 'M3', 'M4', 'M3']);
  });

  test('al insertar y quitar una píldora se renumeran todas en vivo, sin anunciarlo', async ({ page }) => {
    await abrir(page);
    await registrarAnuncios(page);
    const antes = await cuantosAnuncios(page);

    await insertarAlInicio(page, ETIQUETA_TELEFONO, CINCO);
    await expect(insignias(page), 'al insertar al inicio, todas se corren').toHaveText(['M1', 'M2', 'M3', 'M4', 'M5']);
    await quitarPildora(page, 0, CUATRO);
    await expect(insignias(page), 'al quitarla, vuelven los números').toHaveText(['M1', 'M2', 'M3', 'M4']);
    // La renumeración no se anuncia: el único anuncio posible es el del aviso del cambio, nunca un número de insignia.
    await expect(anuncio(page)).not.toContainText('M2');
    expect(await cuantosAnuncios(page) - antes, 'anuncios del contador de caracteres por la renumeración').toBeLessThanOrEqual(UNO);
  });

  test('mutante 1: una macro que la definición no tiene, o [whatsapp], van sin insignia y con su nombre de siempre', async ({ page }) => {
    const mensajes = mensajesDeEscenario(`${TEXTO_ESCENARIO} · [$MACRO7$] · [whatsapp]`);
    await abrir(page, { mensajes });

    await expect(insignias(page), 'solo las cuatro de la definición tienen insignia').toHaveCount(CUATRO);
    await expect(piezas(page).filter({ hasText: 'MACRO7' }).locator('[data-insignia]'), 'MACRO7 sin insignia').toHaveCount(0);
    await expect(piezas(page).filter({ hasText: 'MACRO7' }), 'MACRO7 con su nombre').toHaveCount(UNO);
  });

  test('mutante 1: al abrir un mensaje guardado, y al llegar la definición después, las insignias ya están', async ({ page }) => {
    const api = apiDeEscenario();
    const mensajes = mensajesDeEscenario();
    await montarApiWhatsmkt(page, api);
    await montarMensajesWhatsmkt(page, mensajes, api);
    // La definición llega después: se retiene su respuesta hasta que la prueba la suelte.
    const soltar = await retener(page, RUTA_DEFINICION);
    await page.goto(RUTA_CONFIGURACION);
    await expect(page.locator('[data-contenido]')).toBeVisible();

    await expect(insignias(page), 'sin la definición, todavía no hay insignias').toHaveCount(0);
    soltar();
    await expect(insignias(page), 'al llegar la definición, las cuatro insignias').toHaveText(['M1', 'M2', 'M3', 'M4']);
  });

  test('mutante 10: un cambio de idioma cambia los nombres de las píldoras en la sesión', async ({ page }) => {
    await abrir(page);
    const nombreAntes = await pieza(page, 0).textContent();

    await page.locator('[data-lang="en"]').first().click();

    await expect(pieza(page, 0), 'el nombre cambia con el idioma').not.toHaveText(nombreAntes ?? '');
    await expect(insignias(page), 'las insignias siguen en el orden de aparición').toHaveText(['M1', 'M2', 'M3', 'M4']);
  });
});

// ---- B-2: la sexta macro ----------------------------------------------------------------------------------

test.describe('B-2 la sexta macro distinta', () => {
  test('la sexta y la séptima, y las repetidas de ellas, llevan M en error; las cinco primeras no', async ({ page }) => {
    await abrir(page);
    // Cuatro distintas más Teléfono (5), una repetida del titular (3), Región (6, la sexta) y Agencia (7, la séptima).
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await insertarAlFinal(page, ETIQUETA_TITULAR, SEIS);
    await insertarAlFinal(page, ETIQUETA_REGION, SIETE);
    await insertarAlFinal(page, ETIQUETA_AGENCIA, OCHO);

    await expect(insignias(page)).toHaveText(['M1', 'M2', 'M3', 'M4', 'M5', 'M3', 'M6', 'M7']);
    const enError = editorSeg(page).locator('[data-insignia].editor-texto__insignia--error');
    await expect(enError, 'solo la sexta y la séptima van en error').toHaveText(['M6', 'M7']);
    const colorEsperado = await colorDeError(page);
    expect(await colorDeLaInsignia(enError.first()), 'M6 con el color de error del tema').toBe(colorEsperado);
    expect(await colorDeLaInsignia(insignias(page).first()), 'M1 no lleva el color de error').not.toBe(colorEsperado);
  });
});

// ---- B-3: el panel -----------------------------------------------------------------------------------------

test.describe('B-3 el panel de cada píldora', () => {
  test('mutante 2: una guardada reusable dice su [$MACROn$] por orden y «columna 4» de la definición, no la macro 3', async ({ page }) => {
    await abrir(page);
    await abrirPanel(page, 1);

    await expect(notas(page).nth(0), 'el archivo de la campaña, con el número de la insignia').toContainText(nota.archivo(DOS));
    await expect(notas(page).nth(1), 'la columna de la definición es la 4').toContainText(nota.definicion(CUATRO));
    await expect(notas(page).nth(1), 'no dice la macro 3 como columna').not.toContainText(nota.definicion(TRES));
  });

  test('una pendiente dice «columna nueva, se agrega al guardar» y no un número de columna', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await abrirPanel(page, CUATRO);

    await expect(notas(page).nth(0)).toContainText(nota.archivo(CINCO));
    await expect(notas(page).nth(1)).toContainText(nota.definicionNueva);
  });

  test('si las funciones cambian con el panel abierto, las notas cambian con ellas', async ({ page }) => {
    // El titular (texto, macro 1 en la columna 2): «Mayúsculas» aplica a texto; a la cuota numérica no se ofrece.
    await abrir(page);
    await abrirPanel(page, TITULAR);
    await expect(notas(page).nth(1)).toContainText(nota.definicion(DOS));

    await agregarFuncion(page, 'Mayúsculas');

    await expect(notas(page).nth(1), 'con otra función no es la columna guardada').toContainText(nota.definicionNueva);
    await expect(notas(page).filter({ hasText: nota.definicion(DOS) }), 'la nota de la columna 2 ya no está').toHaveCount(0);
  });
});

// ---- B-4: las no reusables -----------------------------------------------------------------------------------

test.describe('B-4 las macros que no son reusables', () => {
  test('una compuesta se ve con su etiqueta y su insignia, y su panel no tiene funciones: macro.compuesta y el enlace', async ({ page }) => {
    await abrir(page);
    const compuesta = piezas(page).filter({ hasText: ETIQUETA_COMPUESTA });

    await expect(compuesta, 'su nombre es la etiqueta, sin «MACRO4 ·»').toHaveCount(UNO);
    await expect(compuesta.locator('[data-insignia]'), 'con su insignia M4').toHaveText('M4');
    await compuesta.click();

    // El título del panel es la etiqueta, sin «MACRO4 ·» (B-4), y no lleva el resultado de la vista previa.
    await expect(panel(page), 'el panel se titula con la etiqueta').toContainText(ETIQUETA_COMPUESTA);
    await expect(panel(page), 'sin «MACRO4 ·» en el título').not.toContainText('MACRO4 ·');
    await expect(panel(page), 'sin «Resultado con el registro de la vista previa»').not.toContainText('Resultado con el registro');
    await expect(editorSeg(page).locator('[data-sin-funciones]'), 'sin funciones').toBeVisible();
    await expect(botonAgregarFuncion(page), 'sin «Agregar función»').toHaveCount(0);
    await expect(notas(page).nth(0)).toContainText(nota.archivo(CUATRO));
    await expect(notas(page).nth(1)).toContainText(nota.definicion(CINCO));
    // El «macro.compuesta» va en el bloque «sin funciones», no en una nota del panel.
    await expect(editorSeg(page).locator('[data-sin-funciones]').filter({ hasText: TEXTO_COMPUESTO_NO_EDITABLE }), 'macro.compuesta').toHaveCount(UNO);
    await expect(editorSeg(page).getByRole('link', { name: 'Editar en Columnas de carga', exact: true }), 'el enlace de ir y volver').toHaveCount(UNO);
  });

  test('mutante 9 (B-11): una macro reusable elegida en «Columnas del archivo» entra como su variable, no como macroN, y su panel no dice «se edita en Columnas de carga»', async ({ page }) => {
    const mensajes = mensajesDeEscenario(TEXTO_SIN_CUOTA);
    await abrir(page, { mensajes, pildoras: DOS });
    await insertarAlFinal(page, 'MACRO3', TRES);
    // Entra como la píldora de «Monto de la cuota», no como «MACRO3»: el texto de la píldora es la etiqueta de la variable.
    await expect(piezas(page).filter({ hasText: 'MACRO3' }), 'no entra como macroN').toHaveCount(0);
    await expect(piezas(page).filter({ hasText: ETIQUETA_CUOTA }), 'entra como su variable').toHaveCount(UNO);
    await abrirPanel(page, DOS);

    await expect(notas(page).nth(0), 'su archivo').toContainText(nota.archivo(TRES));
    await expect(notas(page).nth(1), 'su definición').toContainText(nota.definicion(CUATRO));
    await expect(notas(page).filter({ hasText: TEXTO_COMPUESTO_NO_EDITABLE }), 'no es compuesta').toHaveCount(0);
  });
});

// ---- B-5: el aviso ------------------------------------------------------------------------------------------

test.describe('B-5 el aviso bajo el editor', () => {
  test('insertar una variable sin columna igual da «Al guardar se agrega…» como hint', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);

    await expect(avisoDelEditor(page)).toContainText(aviso.nueva(ETIQUETA_TELEFONO));
    await expect(avisoDelEditor(page).locator('.field__hint'), 'nivel hint').toHaveCount(UNO);
  });

  test('mutante 2: insertar una variable que reusa la cuota dice «Usa la columna 4», no la macro 3', async ({ page }) => {
    await abrir(page, { mensajes: mensajesDeEscenario(TEXTO_SIN_CUOTA), pildoras: DOS });
    await insertarAlFinal(page, ETIQUETA_CUOTA, TRES);

    await expect(avisoDelEditor(page)).toContainText(aviso.reusa(CUATRO));
    await expect(avisoDelEditor(page)).not.toContainText(aviso.reusa(TRES));
  });

  test('una repetida dice que ya está en el mensaje, con la misma columna', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TITULAR, CINCO);

    await expect(avisoDelEditor(page)).toContainText('ya está en este mensaje: usa la misma columna.');
  });

  test('mutante 2: cambiar una función del titular dice la expresión nueva y «La columna 2 … no cambia», no la macro 3', async ({ page }) => {
    await abrir(page);
    await abrirPanel(page, TITULAR);
    await agregarFuncion(page, 'Mayúsculas');

    await expect(avisoDelEditor(page)).toContainText(aviso.nueva('Titular, mayúsculas'));
    await expect(avisoDelEditor(page), 'el anterior, con la columna 2').toContainText(aviso.anterior(DOS));
    await expect(avisoDelEditor(page)).not.toContainText(aviso.anterior(TRES));
  });

  test('los dos avisos del mismo cambio van juntos y en orden: la expresión nueva, y después la anterior', async ({ page }) => {
    await abrir(page);
    await abrirPanel(page, TITULAR);
    await agregarFuncion(page, 'Mayúsculas');

    const texto = (await avisoDelEditor(page).textContent()) ?? '';
    expect(texto.indexOf(aviso.nueva('Titular, mayúsculas')), 'la expresión nueva va primero').toBeLessThan(texto.indexOf(aviso.anterior(DOS)));
  });

  test('la sexta macro se anuncia como warning, y se va cuando vuelve a cinco o menos', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await insertarAlFinal(page, ETIQUETA_REGION, SEIS);

    await expect(avisoDelEditor(page).locator('.notice--warning'), 'la sexta, como warning').toContainText(aviso.sexta(SEIS));
    await quitarPildora(page, CINCO, CINCO);
    await expect(avisoDelEditor(page).locator('.notice--warning'), 'con cinco, el warning se va').toHaveCount(0);
  });

  test('mutante 5 y (a): escribir texto o insertar el enlace de WhatsApp no toca el aviso; el siguiente cambio de macros lo reemplaza; quitar una pendiente lo vacía', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await expect(avisoDelEditor(page)).toContainText(aviso.nueva(ETIQUETA_TELEFONO));

    // Escribir texto no es un cambio de macros: el aviso sigue igual, sin vaciarse ni cambiar.
    await page.keyboard.type(' hola');
    await expect(avisoDelEditor(page), 'escribir texto no toca el aviso').toContainText(aviso.nueva(ETIQUETA_TELEFONO));
    // Insertar el enlace de WhatsApp tampoco: no es una macro, el aviso sigue (el enlace es la sexta pieza sin columna y no cuenta).
    await insertarAlFinal(page, ETIQUETA_ENLACE, SEIS);
    await expect(avisoDelEditor(page), 'el enlace no toca el aviso').toContainText(aviso.nueva(ETIQUETA_TELEFONO));

    // Un cambio de macros lo reemplaza: la región es la sexta macro distinta, así que el aviso pasa a ser el de la sexta (warning).
    await insertarAlFinal(page, ETIQUETA_REGION, SIETE);
    await expect(avisoDelEditor(page), 'el siguiente cambio de macros reemplaza').toContainText(aviso.sexta(SEIS));
    await expect(avisoDelEditor(page), 'el aviso anterior ya no está').not.toContainText(aviso.nueva(ETIQUETA_TELEFONO));
    // Quitar la pendiente de la sexta: con cinco no hay aviso que dar, y el aviso se vacía (nunca dice algo falso).
    await quitarPildora(page, SEIS, SEIS);
    await expect(avisoDelEditor(page), 'quitar la pendiente vacía el aviso').toHaveText('');
  });

  test('mutante 5 (b): el aviso está vacío al abrir un mensaje, y se vacía al guardar sin diálogo', async ({ page }) => {
    await abrir(page);
    await expect(avisoDelEditor(page), 'vacío al abrir').toHaveText('');

    await insertarAlFinal(page, ETIQUETA_TITULAR, CINCO);
    await expect(avisoDelEditor(page)).toContainText('ya está en este mensaje');
    // Sin pendientes, «Guardar» guarda sin diálogo.
    await guardar(page).click();
    await expect(dialogo(page)).toBeHidden();
    await expect(avisoDelEditor(page), 'vacío tras guardar sin diálogo').toHaveText('');
  });

  test('mutante 5 (b): el aviso se vacía al guardar con diálogo, y al descartar', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await guardar(page).click();
    await expect(dialogo(page)).toBeVisible();
    await botonDelDialogo(page, 'Guardar').click();
    await expect(dialogo(page)).toBeHidden();
    await expect(avisoDelEditor(page), 'vacío tras guardar con diálogo').toHaveText('');

    // Con el mensaje ya guardado, el titular es una macro repetida (no la sexta): hay aviso que descartar.
    await insertarAlFinal(page, ETIQUETA_TITULAR, SEIS);
    await expect(avisoDelEditor(page)).toContainText(TEXTO_REPETIDA);
    await descartar(page).click();
    await expect(avisoDelEditor(page), 'vacío al descartar').toHaveText('');
  });

  test('mutante 5 (b): tras un 409 la página relee la definición y el aviso ya está vacío', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await guardar(page).click();
    await expect(dialogo(page)).toBeVisible();
    // Otra persona cambia la definición después del resumen: el 409 vuelve a pedir el resumen y no guarda nada.
    mensajes.definicion.version += UNO;
    await botonDelDialogo(page, 'Guardar').click();

    await expect(dialogo(page).locator('.notice--warning')).toBeVisible();
    await expect(avisoDelEditor(page), 'el 409 no guardó: el aviso sigue siendo cierto').toContainText(aviso.nueva(ETIQUETA_TELEFONO));
    // Al confirmar el resumen nuevo sí se guarda, y entonces el aviso se vacía.
    await botonDelDialogo(page, 'Guardar').click();
    await expect(dialogo(page)).toBeHidden();
    await expect(avisoDelEditor(page), 'vacío tras guardar con el resumen nuevo').toHaveText('');
  });

  test('mutante 5 (b): tras un soloDefinicion el aviso también se vacía', async ({ page }) => {
    const { mensajes } = await abrir(page);
    const soloDefinicion: GuionDelGuardado = {
      estado: CONFLICTO,
      cuerpo: {
        detail: 'El mensaje está deshabilitado.',
        codigo: 'texto_guardado_deshabilitado',
        definicion_id: null,
        nombre: null,
        version: null,
        definicion_guardada: { id: DEFINICION_ID, nombre: 'Definición 11', version: VERSION_TRAS_SOLO_DEFINICION },
      },
    };
    mensajes.guiones.guardar.push(soloDefinicion);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await guardar(page).click();
    await botonDelDialogo(page, 'Guardar').click();

    await expect(dialogo(page).getByRole('alert')).toContainText('Se guardó la definición');
    // Cerrar con «Seguir editando»: la página relee la definición y el aviso se vacía (B-5 b), aunque el mensaje no se guardó.
    await botonDelDialogo(page, 'Seguir editando').click();
    await expect(dialogo(page)).toBeHidden();
    await expect(avisoDelEditor(page), 'vacío tras cerrar un soloDefinicion').toHaveText('');
  });

  test('mutante 5 (c): cerrar el diálogo sin guardar, y un guardado rechazado por el mensaje, no vacían el aviso', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await guardar(page).click();
    await botonDelDialogo(page, 'Seguir editando').click();
    await expect(dialogo(page)).toBeHidden();
    await expect(avisoDelEditor(page), 'sigue tras cerrar sin guardar').toContainText(aviso.nueva(ETIQUETA_TELEFONO));

    // Un rechazo del mensaje por el resumen (criterio 14: va al resumen de errores del editor). El guion es la respuesta entera de `respuestaDeRegla`.
    mensajes.guiones.resumen.push(respuestaDeRegla('demasiadas_macros', { n: SEIS, maximo: MAXIMO_MACROS }, 'El mensaje usa 6 macros: WhatsMKT admite hasta 5.'));
    await guardar(page).click();
    // Antes de mirar el aviso, se espera el rechazo: si no, la comprobación podría pasar antes de que llegue la respuesta.
    await expect(resumenDeErrores(page), 'el rechazo llegó al resumen de errores').toBeVisible();
    await expect(dialogo(page), 'el rechazo no abre el diálogo').toBeHidden();
    await expect(avisoDelEditor(page), 'sigue tras un guardado rechazado').toContainText(aviso.nueva(ETIQUETA_TELEFONO));
  });

  test('criterio 14: un rechazo del mensaje por el resumen, con pendientes, va al resumen de errores del editor, con el foco, sin abrir el diálogo', async ({ page }) => {
    const { mensajes } = await abrir(page);
    // `respuestaDeRegla` ya da { estado, cuerpo }: el guion es esa respuesta entera, con el `codigo` en el primer nivel del cuerpo, como el backend.
    mensajes.guiones.resumen.push(respuestaDeRegla('demasiadas_macros', { n: SEIS, maximo: MAXIMO_MACROS }, 'El mensaje usa 6 macros: WhatsMKT admite hasta 5.'));
    const aperturas = await registrarAperturasDelDialogo(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await guardar(page).click();

    await expect(resumenDeErrores(page), 'el rechazo sale en el resumen del editor').toBeVisible();
    await expect(resumenDeErrores(page).locator('li'), 'con el texto del código').toContainText(`El mensaje usa ${SEIS} macros`);
    await expect.poll(() => resumenDeErrores(page).evaluate((el) => el.contains(document.activeElement)), 'el foco en el resumen').toBe(true);
    await expect(dialogo(page), 'el diálogo no está abierto').toBeHidden();
    expect(await aperturas(), 'el diálogo no se abrió en ningún momento').toBe(0);
    expect(mensajes.llamadas.guardar, 'no se llama al guardado').toHaveLength(0);
  });

  test('mutante 7 (d): un parámetro se avisa al salir de su campo, no en cada tecla', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await abrirPanel(page, CUATRO);
    await agregarFuncion(page, 'Primeros caracteres');
    // El cambio de función pone su aviso (la expresión nueva con la función); ese es el punto de partida de la comparación.
    await expect(avisoDelEditor(page)).not.toHaveText('');
    const avisoAntes = (await avisoDelEditor(page).textContent()) ?? '';

    const parametro = panel(page).locator('input').first();
    await parametro.fill('');
    await page.keyboard.type('12');
    await expect(avisoDelEditor(page), 'mientras se escribe, el aviso no cambia').toHaveText(avisoAntes);
    await parametro.blur();
    await expect.poll(async () => (await avisoDelEditor(page).textContent()) ?? '', 'al salir del campo, el aviso cambia').not.toBe(avisoAntes);
  });

  test('mutante 5 (e): una validación que llega después no vacía el aviso', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await expect(avisoDelEditor(page)).toContainText(aviso.nueva(ETIQUETA_TELEFONO));

    const soltar = await retener(page, RUTA_VALIDACION);
    const validacion = page.waitForRequest((peticion) => new URL(peticion.url()).pathname === RUTA_VALIDACION);
    await tramo(page, 0).click();
    await page.keyboard.type('x');
    await validacion;
    soltar();

    await expect(avisoDelEditor(page), 'la validación tardía no vacía el aviso').toContainText(aviso.nueva(ETIQUETA_TELEFONO));
  });

  test('mutante 5 (e): un cambio de idioma traduce el aviso', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await page.locator('[data-lang="en"]').first().click();

    await expect(avisoDelEditor(page), 'el aviso sale en inglés').toContainText('When you save, a new column');
  });
});

// ---- B-6: el contador de macros ------------------------------------------------------------------------------

test.describe('B-6 el contador de macros', () => {
  test('«n / 5 macros» va junto al de caracteres, en la misma línea, también con 0', async ({ page }) => {
    await abrir(page);
    await expect(contadorMacros(page)).toHaveText(CONTADOR_MACROS(CUATRO));
    const mismoBloque = await contadorMacros(page).evaluate((el) => el.closest('.editor-texto__largo') !== null);
    expect(mismoBloque, 'el contador de macros está en la línea del de caracteres').toBe(true);

    await segmentos(page).getByRole('button', { name: 'Nuevo' }).first().click();
    await expect(contadorMacros(page), 'con cero macros, también muestra 0').toHaveText(CONTADOR_MACROS(0));
  });

  test('mutante 6: al pasar de cinco, va en error con «Pasa el tope», y se anuncia solo al cruzar; una letra, el enlace y la séptima no lo anuncian otra vez', async ({ page }) => {
    await abrir(page);
    await registrarAnuncios(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await insertarAlFinal(page, ETIQUETA_REGION, SEIS);

    await expect(contadorMacros(page)).toContainText(TAG_TOPE);
    await expect(editorSeg(page).locator('.tag--error', { hasText: TAG_TOPE }), 'el tag de error').toHaveCount(UNO);
    expect(await cuantosAnuncios(page), 'un anuncio al cruzar el tope').toBe(UNO);

    // Seguir con seis: una letra (no es macro) y el enlace de WhatsApp (tampoco). Ninguno cruza el tope otra vez.
    await page.keyboard.type('x');
    await insertarAlFinal(page, ETIQUETA_ENLACE, SIETE);
    expect(await cuantosAnuncios(page), 'una letra y el enlace no anuncian otra vez').toBe(UNO);
    // Pasar a siete (la séptima macro): sigue en error y tampoco anuncia.
    await insertarAlFinal(page, ETIQUETA_AGENCIA, OCHO);
    await expect(contadorMacros(page), 'con siete, sigue en error').toContainText(TAG_TOPE);
    expect(await cuantosAnuncios(page), 'pasar a siete no anuncia otra vez').toBe(UNO);

    // Bajar a cinco (quita Agencia, que es la 8.ª pieza, y Región, la 6.ª) y volver a cruzar: esta vez sí anuncia.
    await quitarPildora(page, SIETE, SIETE);
    await quitarPildora(page, CINCO, SEIS);
    await expect(contadorMacros(page), 'con cinco, sin el tag').not.toContainText(TAG_TOPE);
    await insertarAlFinal(page, ETIQUETA_REGION, SIETE);
    await expect(contadorMacros(page)).toContainText(TAG_TOPE);
    expect(await cuantosAnuncios(page), 'volver a cinco y cruzar de nuevo, sí anuncia').toBe(DOS);
  });
});

// ---- B-7: guardar con más de cinco ----------------------------------------------------------------------------

test.describe('B-7 guardar con más de cinco macros', () => {
  test('con pendientes: no se abre el diálogo ni se escribe; el error sale una vez, con el foco; «Ir al problema» enfoca la sexta distinta', async ({ page }) => {
    const { mensajes } = await abrir(page);
    const refusados = escriturasDeLaPagina(page);
    await refusarTextosConDemasiadasMacros(page);
    // Repetida antes (titular), y la sexta distinta (Región, índice 6), con una séptima (Agencia) después.
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await insertarAlFinal(page, ETIQUETA_TITULAR, SEIS);
    await insertarAlFinal(page, ETIQUETA_REGION, SIETE);
    await insertarAlFinal(page, ETIQUETA_AGENCIA, OCHO);

    await guardar(page).click();

    await expect(dialogo(page), 'no se abre el diálogo').toBeHidden();
    await expect(resumenDeErrores(page).locator('li'), 'el error sale una vez').toHaveCount(UNO);
    await expect(resumenDeErrores(page).locator('li')).toContainText(`El mensaje usa ${SIETE} macros`);
    await expect.poll(() => resumenDeErrores(page).evaluate((el) => el.contains(document.activeElement)), 'el foco en el resumen').toBe(true);
    expect(mensajes.llamadas.guardar, 'no se llama al guardado').toHaveLength(0);
    expect(refusados.filter((r) => r.includes('guardar-con-columnas') || r.includes('textos-guardados')), 'no se intenta escribir').toHaveLength(0);

    await resumenDeErrores(page).getByRole('button', { name: 'Ir al problema', exact: true }).click();
    await expect(pieza(page, SEIS), 'enfoca la sexta distinta: Región').toBeFocused();
    await expect(panel(page), 'sin abrir su panel').toBeHidden();
    await page.keyboard.press('Enter');
    await expect(notas(page).first(), 'Enter abre el panel').toBeVisible();
  });

  test('sin pendientes (seis columnas ya guardadas): el guardado de siempre no escribe, y el error sale una vez', async ({ page }) => {
    const columnas = [...columnasDeEscenario().slice(0, TRES), columnaExtra(CUATRO), columnaExtra(CINCO), columnaExtra(SEIS)];
    const texto = '[$MACRO1$] [$MACRO1$] [$MACRO2$] [$MACRO3$] [$MACRO4$] [$MACRO5$] [$MACRO6$] [$MACRO2$]';
    const mensajes = mensajesDeEscenario(texto, columnas);
    await abrir(page, { mensajes, pildoras: OCHO });
    await refusarTextosConDemasiadasMacros(page);
    const versionesAntes = mensajes.textos.textos.find((t) => t.id === MENSAJE_ID)!.versiones.length;
    // Sin ninguna edición «Guardar» está apagado: un punto al final lo enciende y no cambia las macros.
    await editorSeg(page).locator('[data-tramo]').last().click();
    await page.keyboard.press('End');
    await page.keyboard.type('.');

    await guardar(page).click();

    await expect(dialogo(page)).toBeHidden();
    await expect(resumenDeErrores(page).locator('li'), 'el error sale una vez').toHaveCount(UNO);
    expect(mensajes.textos.textos.find((t) => t.id === MENSAJE_ID)!.versiones.length, 'no se escribe ninguna versión').toBe(versionesAntes);
    await resumenDeErrores(page).getByRole('button', { name: 'Ir al problema', exact: true }).click();
    await expect(pieza(page, SEIS), 'enfoca la sexta distinta, no la última píldora ni el primer tramo').toBeFocused();
  });
});

// ---- B-9: el rodeo retirado ----------------------------------------------------------------------------------

test.describe('B-9 el guardado por antesDeGuardar', () => {
  test('con pendientes, Guardar queda ocupado mientras el diálogo está abierto; Escape lo devuelve activo con el foco', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await guardar(page).click();
    await expect(dialogo(page)).toBeVisible();

    await expect(guardar(page), 'ocupado con el diálogo abierto').toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialogo(page)).toBeHidden();
    await expect(guardar(page), 'activo tras cerrar').toBeEnabled();
    await expect(guardar(page), 'con el foco').toBeFocused();
  });

  test('con un texto nuevo y pendientes, si el backend rechaza el nombre el error sale bajo el campo, no se abre el diálogo y no se escribe nada', async ({ page }) => {
    const { mensajes } = await abrir(page);
    // El resumen se pide primero (con el nombre); el backend lo rechaza por repetido: el error va al campo del nombre (409 nombre_repetido).
    const repetido: GuionDelGuardado = { estado: CONFLICTO, cuerpo: { detail: 'Ya existe un texto con ese nombre.', codigo: 'nombre_repetido' } };
    mensajes.guiones.resumen.push(repetido);
    await segmentos(page).getByRole('button', { name: 'Nuevo' }).first().click();
    await segmentos(page).getByLabel('Nombre', { exact: true }).fill(NOMBRE_NUEVO);
    await tramo(page, 0).click();
    await page.keyboard.type(TEXTO_NUEVO);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, UNO);
    await guardar(page).click();

    const error = segmentos(page).locator('[data-textos-nombre-error]');
    await expect(error, 'el error del nombre').toHaveText('Ya existe un texto con ese nombre. Elige otro.');
    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.textos.pedidos.filter((p) => p.metodo === 'POST'), 'no se escribe').toHaveLength(0);
  });

  test('con nombre, confirmar guarda el mismo texto que dice el resumen, y el foco va al select de textos', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await segmentos(page).getByRole('button', { name: 'Nuevo' }).first().click();
    await segmentos(page).getByLabel('Nombre', { exact: true }).fill(NOMBRE_NUEVO);
    await tramo(page, 0).click();
    await page.keyboard.type(TEXTO_NUEVO);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, UNO);
    await guardar(page).click();
    await botonDelDialogo(page, 'Guardar').click();

    await expect(dialogo(page)).toBeHidden();
    expect(textoUltimoGuardado(mensajes, NOMBRE_NUEVO), 'lo guardado es el texto del resumen').toBe(RESULTADO_NUEVO);
    await expect(selectDeTextos(page)).toBeFocused();
  });

  test('un texto nuevo sin nombre, con pendientes: no llega a pedir el resumen, no abre el diálogo y no escribe texto (sinNombre de textos-guardados.ts)', async ({ page }) => {
    const { mensajes } = await abrir(page);
    const textosAntes = mensajes.textos.textos.length;
    const aperturas = await registrarAperturasDelDialogo(page);
    await segmentos(page).getByRole('button', { name: 'Nuevo' }).first().click();
    await tramo(page, 0).click();
    await page.keyboard.type(TEXTO_NUEVO);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, UNO);
    await guardar(page).click();

    // El componente no llama a `antesDeGuardar` con el nombre vacío: la página no pide el resumen (la llamada se cuenta).
    // Desde T-HI-F25, el nombre vacío muestra `textosGuardados.nombreInvalido`, no la frase general de `texto_guardado_invalido`.
    await expect(segmentos(page).locator('[data-textos-nombre-error]'), 'el error sale bajo el nombre').toContainText('Escribe un nombre de 1 a 120 caracteres.');
    expect(mensajes.llamadas.resumen, 'no se pide el resumen').toHaveLength(0);
    expect(await aperturas(), 'no se abre el diálogo').toBe(0);
    expect(mensajes.textos.textos.length, 'no se crea ningún texto').toBe(textosAntes);
  });
});

// ---- B-8: tras confirmar, la pendiente pasa a su panel de guardada ----------------------------------------------

test.describe('B-8 tras confirmar, la pendiente se ve como guardada', () => {
  test('mutante 10: tras confirmar, la píldora muestra su columna nueva, sin recargar la página', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await page.evaluate(() => {
      (window as unknown as { marca: string }).marca = 'sin-recargar';
    });

    await guardar(page).click();
    await botonDelDialogo(page, 'Guardar').click();

    await expect(dialogo(page)).toBeHidden();
    const marca = await page.evaluate(() => (window as unknown as { marca?: string }).marca);
    expect(marca, 'la página no se recargó').toBe('sin-recargar');
    // Teléfono es la macro 5 y la columna 6, porque la definición tenía cuatro columnas.
    await abrirPanel(page, CUATRO);
    await expect(notas(page).nth(0), 'su archivo de la campaña').toContainText(nota.archivo(CINCO));
    await expect(notas(page).nth(1), 'su columna guardada, no «columna nueva»').toContainText(nota.definicion(SEIS));
  });
});

// ---- Criterio 25: el contador de caracteres mide el texto guardado -------------------------------------------

test.describe('criterio 25: el contador mide el texto guardado', () => {
  test('(a) la pendiente cuenta como su [$MACROn$] y [whatsapp] como 26; cambiar sus funciones no cambia el número', async ({ page }) => {
    await abrir(page);
    await segmentos(page).getByRole('button', { name: 'Nuevo' }).first().click();
    await tramo(page, 0).click();
    await page.keyboard.type('Hola');
    await insertarAlFinal(page, ETIQUETA_TELEFONO, UNO);
    await expect(contadorCaracteres(page), 'la pendiente cuenta [$MACRO5$]').toHaveText(CONTADOR_CARACTERES(LARGO_HOLA + LARGO_MARCADOR, TOPE_DEFECTO));
    await abrirPanel(page, 0);
    await agregarFuncion(page, 'Mayúsculas');
    await expect(contadorCaracteres(page), 'cambiar sus funciones no cambia el número').toHaveText(CONTADOR_CARACTERES(LARGO_HOLA + LARGO_MARCADOR, TOPE_DEFECTO));
    await insertarAlFinal(page, ETIQUETA_ENLACE, DOS);
    await expect(contadorCaracteres(page), '[whatsapp] cuenta 26').toHaveText(
      CONTADOR_CARACTERES(LARGO_HOLA + LARGO_MARCADOR + UNO + LARGO_WHATSAPP, TOPE_DEFECTO),
    );
  });

  test('(a) con nueve macros, la primera pendiente es [$MACRO10$] y cuenta once', async ({ page }) => {
    const columnas = [...columnasDeEscenario(), ...[CINCO, SEIS, SIETE, OCHO, NUEVE].map(columnaExtra)];
    await abrir(page, { mensajes: mensajesDeEscenario(TEXTO_ESCENARIO, columnas) });
    await segmentos(page).getByRole('button', { name: 'Nuevo' }).first().click();
    await tramo(page, 0).click();
    await page.keyboard.type('Hola');
    await insertarAlFinal(page, ETIQUETA_TELEFONO, UNO);

    await expect(contadorCaracteres(page)).toHaveText(CONTADOR_CARACTERES(LARGO_HOLA + LARGO_MARCADOR_DIEZ, TOPE_DEFECTO));
  });

  test('(b) no dice «· hasta» ni muestra la nota de sin máximo, aunque la validación dé una cota', async ({ page }) => {
    await abrir(page, { antes: (p) => validacionConCota(p, COTA_PRUEBA), mensajes: mensajesDeEscenario(TEXTO_SIN_CUOTA), pildoras: DOS });
    await insertarAlFinal(page, ETIQUETA_TELEFONO, TRES);

    await expect(contadorCaracteres(page)).not.toContainText(TEXTO_HASTA);
    await expect(editorSeg(page).getByText(TEXTO_SIN_MAXIMO, { exact: false }), 'sin la nota de sin cota').toHaveCount(0);
  });

  test('(c) cambia en la misma tecla, con la vista previa en pausa, y sigue al tope de la configuración', async ({ page }) => {
    const api = apiDeEscenario(TOPE_PRUEBA);
    let soltar: () => void = () => undefined;
    await abrir(page, { api, antes: async (p) => { soltar = await retener(p, RUTA_PREVISUALIZACION); } });

    await nuevoMensaje(page);
    await tramo(page, 0).click();
    await page.keyboard.type('Hola');
    await insertarAlFinal(page, ETIQUETA_TELEFONO, UNO);
    await expect(contadorCaracteres(page), 'el tope es el de la configuración').toHaveText(CONTADOR_CARACTERES(LARGO_HOLA + LARGO_MARCADOR, TOPE_PRUEBA));
    await editorSeg(page).locator('[data-tramo]').last().click();
    await page.keyboard.type('x');
    await expect(contadorCaracteres(page), 'cambia con la tecla, con la vista previa en pausa').toHaveText(
      CONTADOR_CARACTERES(LARGO_HOLA + LARGO_MARCADOR + UNO, TOPE_PRUEBA),
    );
    soltar();
  });

  test('(d) con pendientes, el contador y el error mensaje_largo del resumen dicen el mismo número', async ({ page }) => {
    await abrir(page, { api: apiDeEscenario(TOPE_CORTO) });
    await nuevoMensaje(page);
    await tramo(page, 0).click();
    await page.keyboard.type('Pagas');
    await insertarAlFinal(page, ETIQUETA_TELEFONO, UNO);
    // «Pagas» (5), el espacio (1), [$MACRO5$] (10) y « hoy» (4): exactamente el tope de 20. El nombre «Teléfono» mide otra cosa: la medida no es el nombre.
    await editorSeg(page).locator('[data-tramo]').last().click();
    await page.keyboard.press('End');
    await page.keyboard.type(' hoy');
    expect(LARGO_PAGAS + UNO + LARGO_MARCADOR + LARGO_HOY, 'el largo guardado del mensaje de prueba').toBe(TOPE_CORTO);
    await expect(contadorCaracteres(page), 'en el tope, sin error').toHaveText(CONTADOR_CARACTERES(TOPE_CORTO, TOPE_CORTO));
    await expect(contadorCaracteres(page), 'en el tope, sin error').not.toContainText(TAG_TOPE);

    await page.keyboard.type('!');
    // La etiqueta «Pasa el tope» va en su propio nivel del contador (`[data-largo-nivel]`), no dentro del texto del contador.
    await expect(editorSeg(page).locator('[data-largo-nivel]'), 'un carácter más pasa el tope').toHaveText(TAG_TOPE);
    await guardar(page).click();
    await expect(resumenDeErrores(page).locator('li'), 'el resumen dice el mismo número').toContainText(
      `El mensaje tiene ${TOPE_CORTO + UNO} caracteres: el máximo es ${TOPE_CORTO}.`,
    );
  });

  test('(e) va debajo de «Así lo verá el cliente», con el de macros a su lado; también tras cambiar el tope', async ({ page }) => {
    await abrir(page);
    // El título aparece también en «Mensajes globales»: se mide el del segmento, que es el de este editor.
    const encabezado = await segmentos(page).getByText(TITULO_VISTA_PREVIA, { exact: true }).elementHandle();
    const contador = await contadorCaracteres(page).elementHandle();
    const debajo = await page.evaluate(
      ([a, b]) => Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING),
      [encabezado, contador],
    );
    expect(debajo, 'el contador va después de «Así lo verá el cliente»').toBe(true);
    const cajaCaracteres = await contadorCaracteres(page).boundingBox();
    const cajaMacros = await contadorMacros(page).boundingBox();
    expect(Math.abs(cajaMacros!.y - cajaCaracteres!.y), 'el contador de macros está en la misma línea').toBeLessThan(OCHO);

    await page.locator('#wm-tope-mensaje').fill(String(TOPE_CAMBIADO));
    await page.getByRole('button', { name: ETIQUETA_GUARDAR_TOPES, exact: true }).click();
    await expect(page.locator('[data-topes-estado]')).toHaveText('Guardado.');
    await expect(contadorCaracteres(page), 'tras cambiar el tope, el editor vuelve a montarse con el nuevo').toContainText(`/ ${TOPE_CAMBIADO} caracteres`);
    const encabezadoDeNuevo = await segmentos(page).getByText(TITULO_VISTA_PREVIA, { exact: true }).elementHandle();
    const contadorDeNuevo = await contadorCaracteres(page).elementHandle();
    const debajoDeNuevo = await page.evaluate(
      ([a, b]) => Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING),
      [encabezadoDeNuevo, contadorDeNuevo],
    );
    expect(debajoDeNuevo, 'sigue debajo de la vista previa tras cambiar el tope').toBe(true);
    // El editor se vuelve a montar con el tope nuevo: el contador de macros vuelve con él, no se pierde.
    await expect(contadorMacros(page), 'el contador de macros vuelve tras cambiar el tope').toHaveText(CONTADOR_MACROS(CUATRO));
  });

  test('(d) con nueve macros, [$MACRO10$] mide once: el contador y el error mensaje_largo del resumen dicen el mismo número', async ({ page }) => {
    const columnas = [...columnasDeEscenario(), ...[CINCO, SEIS, SIETE, OCHO, NUEVE].map(columnaExtra)];
    await abrir(page, { api: apiDeEscenario(TOPE_NUEVE), mensajes: mensajesDeEscenario(TEXTO_ESCENARIO, columnas) });
    await nuevoMensaje(page);
    await tramo(page, 0).click();
    await page.keyboard.type('Pagas');
    await insertarAlFinal(page, ETIQUETA_TELEFONO, UNO);
    // «Pagas» (5), el espacio (1), [$MACRO10$] (11) y « hoy» (4): 21, el tope. Con la macro de una cifra daría 20, y el tope no se cruzaría.
    await editorSeg(page).locator('[data-tramo]').last().click();
    await page.keyboard.press('End');
    await page.keyboard.type(' hoy');
    await expect(contadorCaracteres(page), 'en el tope, sin error').toHaveText(CONTADOR_CARACTERES(TOPE_NUEVE, TOPE_NUEVE));

    await page.keyboard.type('!');
    await expect(editorSeg(page).locator('[data-largo-nivel]'), 'un carácter más pasa el tope').toHaveText(TAG_TOPE);
    await guardar(page).click();
    await expect(resumenDeErrores(page).locator('li'), 'el resumen dice el mismo número').toContainText(
      `El mensaje tiene ${TOPE_NUEVE + UNO} caracteres: el máximo es ${TOPE_NUEVE}.`,
    );
  });
});

// ---- B-10: la marca obligatoria (en pantalla) --------------------------------------------------------------------

/** Lo que el editor manda al resumen: solo lo que la prueba mira de cada nodo. */
interface NodoEnviado {
  tipo: string;
  nombre?: string;
  funciones?: unknown[];
  obligatoria?: boolean;
}
interface CuerpoEnviado {
  expresion: { nodos: NodoEnviado[] };
}

/** La definición con el titular marcado como obligatorio (macro 1, columna 2): una variable igual sin marca no la reusa. */
const columnasConMarcada = (): ColumnaFalsa[] => [
  { etiqueta: 'Nombres del titular', pieza: { nombre: 'titular', funciones: [], obligatoria: true } },
  { etiqueta: 'Vencimiento de la cuota', pieza: { nombre: 'fecha_vencimiento_cuota', funciones: [] } },
  { etiqueta: 'Monto de la cuota', pieza: { nombre: 'monto_cuota', funciones: [] } },
];
/** El texto con la marcada (M2) y el vencimiento (M1). */
const TEXTO_MARCADA = 'Vence [$MACRO2$] · [$MACRO1$]';
const LEYENDA_MARCADA = 'Marcada como obligatoria en Columnas de carga.';
const CASILLA_OBLIGATORIA = 'Obligatoria';
const FUNCION_MAYUSCULAS = 'Mayúsculas';

test.describe('B-10 la marca obligatoria en el editor', () => {
  test('una columna marcada y una variable igual sin marca: aviso.nueva, y dos macros en la insignia y en el contador', async ({ page }) => {
    await abrir(page, { mensajes: mensajesDeEscenario(TEXTO_MARCADA, columnasConMarcada()), pildoras: DOS });
    await insertarAlFinal(page, ETIQUETA_TITULAR, TRES);

    await expect(avisoDelEditor(page), 'la variable sin marca no reusa la marcada').toContainText(aviso.nueva(ETIQUETA_TITULAR));
    await expect(insignias(page), 'dos macros distintas').toHaveText(['M1', 'M2', 'M3']);
    await expect(contadorMacros(page), 'el contador cuenta las dos').toHaveText(CONTADOR_MACROS(TRES));
    await guardar(page).click();
    await expect(dialogo(page).getByRole('list').first(), 'el resumen trae la columna nueva').toContainText(ETIQUETA_TITULAR);
    await botonDelDialogo(page, 'Seguir editando').click();
  });

  test('el panel de la marcada dice «Marcada como obligatoria»; ninguna píldora ofrece la casilla «Obligatoria»', async ({ page }) => {
    await abrir(page, { mensajes: mensajesDeEscenario(TEXTO_MARCADA, columnasConMarcada()), pildoras: DOS });
    await abrirPanel(page, UNO);
    await expect(notas(page).filter({ hasText: LEYENDA_MARCADA }), 'la marcada lo dice').toHaveCount(UNO);
    await expect(editorSeg(page).getByRole('checkbox', { name: CASILLA_OBLIGATORIA, exact: true }), 'sin casilla en la marcada').toHaveCount(0);

    await abrirPanel(page, 0);
    await expect(notas(page).filter({ hasText: LEYENDA_MARCADA }), 'la pieza sin marca no lo dice').toHaveCount(0);
    await expect(editorSeg(page).getByRole('checkbox', { name: CASILLA_OBLIGATORIA, exact: true }), 'sin casilla en la que no está marcada').toHaveCount(0);
  });

  test('cambiar una función de la marcada conserva la marca en lo que se manda al resumen', async ({ page }) => {
    const { mensajes } = await abrir(page, { mensajes: mensajesDeEscenario(TEXTO_MARCADA, columnasConMarcada()), pildoras: DOS });
    await abrirPanel(page, UNO);
    await agregarFuncion(page, FUNCION_MAYUSCULAS);
    await expect(notas(page).filter({ hasText: LEYENDA_MARCADA }), 'sigue marcada en el panel').toHaveCount(UNO);

    await guardar(page).click();
    await expect(dialogo(page)).toBeVisible();
    await expect.poll(() => mensajes.llamadas.resumen.length, 'se pide el resumen una vez').toBe(UNO);
    const enviado = (mensajes.llamadas.resumen[0] as CuerpoEnviado).expresion.nodos;
    const variable = enviado.find((nodo) => nodo.tipo === 'variable' && nodo.nombre === 'titular');
    expect(variable?.obligatoria, 'la marca viaja en el cuerpo').toBe(true);
    expect(variable?.funciones, 'con la función nueva').toHaveLength(UNO);
  });

  test('abrir un mensaje que usa la columna marcada da la pieza marcada; guardarlo con otro cambio de texto no agrega columna', async ({ page }) => {
    const { mensajes } = await abrir(page, { mensajes: mensajesDeEscenario(TEXTO_MARCADA, columnasConMarcada()), pildoras: DOS });
    await abrirPanel(page, UNO);
    await expect(notas(page).filter({ hasText: LEYENDA_MARCADA }), 'la pieza abierta es la marcada').toHaveCount(UNO);

    await editorSeg(page).locator('[data-tramo]').last().click();
    await page.keyboard.press('End');
    await page.keyboard.type('.');
    await guardar(page).click();
    await expect(dialogo(page), 'sin pendientes, sin diálogo').toBeHidden();
    expect(mensajes.llamadas.resumen, 'no se pide resumen').toHaveLength(0);
    expect(mensajes.definicion.columnas, 'no agrega columna').toHaveLength(TRES);
  });
});

test.describe('B-10 la marca se conserva al elegir la macro del archivo', () => {
  test('elegir la macro marcada en «Columnas del archivo» la deja marcada: su panel dice «Marcada como obligatoria» (piezaDeMacro)', async ({ page }) => {
    await abrir(page, { mensajes: mensajesDeEscenario('Hola', columnasConMarcada()), pildoras: 0 });
    await insertarAlFinal(page, 'MACRO1', UNO);

    await abrirPanel(page, 0);
    await expect(notas(page).filter({ hasText: LEYENDA_MARCADA }), 'la pieza elegida conserva la marca').toHaveCount(UNO);
  });
});

// ---- B-11: elegir una macro reusable ------------------------------------------------------------------------------

/** Inserta con el botón «Insertar variable»: busca en su campo y elige la opción cuyo nombre empieza por `opcion`. */
async function insertarConBoton(page: Page, busqueda: string, opcion: string, cuantas: number): Promise<void> {
  await editorSeg(page).locator('[data-tramo]').last().click();
  await page.keyboard.press('End');
  await editorSeg(page).getByRole('button', { name: 'Insertar variable', exact: true }).click();
  await editorSeg(page).getByRole('combobox', { name: 'Buscar una variable', exact: true }).fill(busqueda);
  // El nombre accesible de la opción trae también su tipo y su ejemplo («MACRO3 · Monto de la cuota texto [$MACRO3$]»): se filtra por el texto, sin exact.
  await editorSeg(page).getByRole('option').filter({ hasText: opcion }).click();
  await expect(piezas(page), `hay ${cuantas} píldoras tras insertar con el botón`).toHaveCount(cuantas);
}

test.describe('B-11 elegir una macro reusable', () => {
  test('con [@: entra la píldora de su variable (no macroN), aviso.reusa con su columna, y admite otra función con su aviso', async ({ page }) => {
    await abrir(page, { mensajes: mensajesDeEscenario('Vence [$MACRO2$]'), pildoras: UNO });
    await insertarAlFinal(page, 'MACRO1', DOS);

    await expect(piezas(page).filter({ hasText: 'MACRO1' }), 'no entra como macroN').toHaveCount(0);
    await expect(piezas(page).filter({ hasText: ETIQUETA_TITULAR }), 'entra como su variable').toHaveCount(UNO);
    await expect(insignias(page)).toHaveText(['M1', 'M2']);
    await expect(avisoDelEditor(page)).toContainText(aviso.reusa(DOS));

    await abrirPanel(page, UNO);
    await expect(notas(page).nth(1), 'la columna guardada, no «columna nueva»').toContainText(nota.definicion(DOS));
    await agregarFuncion(page, FUNCION_MAYUSCULAS);
    await expect(avisoDelEditor(page)).toContainText(aviso.nueva(`${ETIQUETA_TITULAR}, mayúsculas`));
    await expect(avisoDelEditor(page)).toContainText(aviso.anterior(DOS));
  });

  test('con el botón «Insertar variable»: la misma píldora y el mismo aviso que con [@', async ({ page }) => {
    const { mensajes } = await abrir(page, { mensajes: mensajesDeEscenario(TEXTO_SIN_CUOTA), pildoras: DOS });
    await insertarConBoton(page, 'MACRO3', `MACRO3 · ${ETIQUETA_CUOTA}`, TRES);

    await expect(piezas(page).filter({ hasText: 'MACRO3' }), 'no entra como macroN').toHaveCount(0);
    await expect(piezas(page).filter({ hasText: ETIQUETA_CUOTA }), 'entra como su variable').toHaveCount(UNO);
    await expect(insignias(page)).toHaveText(['M1', 'M2', 'M3']);
    await expect(avisoDelEditor(page)).toContainText(aviso.reusa(CUATRO));

    // Guardar sin cambiarla: no abre el diálogo y no agrega columna.
    await guardar(page).click();
    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.definicion.columnas, 'no agrega columna').toHaveLength(CUATRO);
  });

  test('una macro reusable que el mensaje ya usa, elegida de nuevo: aviso.repetida, la misma insignia', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, 'MACRO1', CINCO);

    await expect(insignias(page)).toHaveText(['M1', 'M2', 'M3', 'M4', 'M3']);
    await expect(avisoDelEditor(page)).toContainText(TEXTO_REPETIDA);
  });

  test('una compuesta entra como su macroN: su etiqueta y su insignia, sin aviso, y guardar no abre el diálogo', async ({ page }) => {
    const { mensajes } = await abrir(page, { mensajes: mensajesDeEscenario(TEXTO_SIN_CUOTA), pildoras: DOS });
    await insertarAlFinal(page, 'MACRO4', TRES);

    await expect(piezas(page).filter({ hasText: ETIQUETA_COMPUESTA }), 'su etiqueta').toHaveCount(UNO);
    await expect(insignias(page)).toHaveText(['M1', 'M2', 'M3']);
    await expect(avisoDelEditor(page), 'sin aviso').toHaveText('');
    await guardar(page).click();
    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.definicion.columnas, 'no agrega columna').toHaveLength(CUATRO);
  });
});

// ---- B-12: la vista previa con pendientes ----------------------------------------------------------------------------

const SIN_FILAS = 'No hay filas de ejemplo para la vista previa.';
const SIN_DEFINICION = 'No hay una definición por defecto';
const AVISO_VISTA = (lista: string) => `Después de guardar se ve aquí el valor de ${lista}.`;
const AVISO_VISTA_EN = 'After you save, the value of';
/** El comienzo de la línea de debajo de la vista previa (sin el valor de la lista): basta para saber si está. */
const PREFIJO_VISTA = 'Después de guardar se ve aquí';
const PENDIENTE_TELEFONO = `(${ETIQUETA_TELEFONO})`;
/** El nombre técnico de la variable Teléfono, el que queda en el texto cuando no hay definición (criterio 16). */
const NOMBRE_TECNICO_TELEFONO = 'telefono';
const PENDIENTE_REGION = `(${ETIQUETA_REGION})`;
const LISTA_DOS = `«${ETIQUETA_TELEFONO}» y «${ETIQUETA_REGION}»`;
const TOPE_NUEVE = LARGO_PAGAS + UNO + LARGO_MARCADOR_DIEZ + LARGO_HOY;

test.describe('B-12 la vista previa con columnas pendientes', () => {
  test('una pendiente va en su lugar entre paréntesis, y debajo se nombra una vez', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);

    await expect(segmentos(page).getByText(PENDIENTE_TELEFONO), 'su nombre entre paréntesis').toHaveCount(UNO);
    await expect(segmentos(page).getByText(AVISO_VISTA(`«${ETIQUETA_TELEFONO}»`), { exact: true }), 'debajo, una vez').toHaveCount(UNO);
  });

  test('dos pendientes, una repetida: la línea de debajo las nombra cada una una vez, con Intl.ListFormat', async ({ page }) => {
    const mensajes = mensajesDeEscenario(TEXTO_SIN_CUOTA, columnasDeEscenario().slice(0, DOS));
    await abrir(page, { mensajes, pildoras: DOS });
    await insertarAlFinal(page, ETIQUETA_TELEFONO, TRES);
    await insertarAlFinal(page, ETIQUETA_REGION, CUATRO);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);

    await expect(segmentos(page).getByText(AVISO_VISTA(LISTA_DOS), { exact: true }), 'la lista, sin repetir la repetida').toHaveCount(UNO);
    await expect(segmentos(page).getByText(PENDIENTE_REGION), 'la otra pendiente en su lugar').toHaveCount(UNO);
  });

  test('sin filas de ejemplo: el nombre va igual y la línea de debajo no; queda la nota de sin filas', async ({ page }) => {
    const mensajes = mensajesDeEscenario();
    mensajes.filas = null;
    await abrir(page, { mensajes });
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);

    await expect(segmentos(page).getByText(PENDIENTE_TELEFONO), 'el nombre va igual').toHaveCount(UNO);
    await expect(segmentos(page).getByText(SIN_FILAS), 'la nota de sin filas').toBeVisible();
    await expect(segmentos(page).getByText(PREFIJO_VISTA), 'sin la línea de debajo').toHaveCount(0);
  });

  test('sin definición por defecto: el nombre sigue en el texto, la línea de debajo no, y queda la nota de sinMacros', async ({ page }) => {
    const { api } = await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await guardar(page).click();
    await expect(dialogo(page)).toBeVisible();
    // Quitan la definición mientras el resumen está en pantalla: el guardado da 409 sin definición (B-14 y §17.7).
    api.configuracion.definicion_defecto_id = null;
    await botonDelDialogo(page, 'Guardar').click();
    await expect(dialogo(page).locator('.notice--warning')).toBeVisible();
    await botonDelDialogo(page, 'Seguir editando').click();

    await expect(segmentos(page).getByText(SIN_DEFINICION), 'sinMacros').toBeVisible();
    // Sin definición no hay catálogo de la cartera: la pendiente conserva su etiqueta (§17.7), y el nombre técnico no aparece.
    await expect(segmentos(page).getByText(`(${ETIQUETA_TELEFONO})`), 'la etiqueta sigue').toHaveCount(UNO);
    await expect(segmentos(page), 'el nombre técnico no aparece').not.toContainText(new RegExp(NOMBRE_TECNICO_TELEFONO, 'i'));
    await expect(segmentos(page).getByText(PREFIJO_VISTA), 'sin la línea de debajo').toHaveCount(0);
  });

  test('después de guardar, el nombre y la línea se van: sale el valor de la fila', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await guardar(page).click();
    await botonDelDialogo(page, 'Guardar').click();
    await expect(dialogo(page)).toBeHidden();

    await expect(segmentos(page).getByText(PENDIENTE_TELEFONO), 'ya no se ve el nombre').toHaveCount(0);
    await expect(segmentos(page).getByText(PREFIJO_VISTA), 'ya no está la línea').toHaveCount(0);
  });

  test('cambiar de idioma conserva la línea y la traduce', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await page.locator('[data-lang="en"]').first().click();

    await expect(segmentos(page).getByText(AVISO_VISTA_EN), 'la línea sale en inglés').toHaveCount(UNO);
  });
});

// ---- B-13: salir a Columnas de carga con cambios sin guardar -------------------------------------------------------

const DIALOGO_SALIDA = (page: Page) => page.getByRole('dialog', { name: 'Hay cambios sin guardar', exact: true });
const BOTON_SEGUIR = 'Seguir editando';
const BOTON_DESCARTAR = 'Descartar cambios';
const ENLACE_COLUMNAS = 'Editar en Columnas de carga';
const DEFINICION_OTRA = '12';
/** La ruta de Columnas de carga, sin importar la consulta («?definicion=»). */
const enColumnas = (url: URL) => url.pathname.startsWith('/columnas');
const enConfiguracion = (url: URL) => url.pathname === RUTA_CONFIGURACION;

test.describe('B-13 la confirmación al salir a Columnas de carga', () => {
  test('(a) con cambios, el enlace del archivo pregunta; «Seguir editando» devuelve el foco al enlace', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await enlaceArchivo(page).click();

    await expect(DIALOGO_SALIDA(page), 'pregunta').toBeVisible();
    await DIALOGO_SALIDA(page).getByRole('button', { name: BOTON_SEGUIR, exact: true }).click();
    await expect(DIALOGO_SALIDA(page)).toBeHidden();
    await expect(enlaceArchivo(page), 'el foco vuelve al enlace').toBeFocused();
    await expect(page).toHaveURL(enConfiguracion);
  });

  test('(a) elegir otra definición en su select no cuenta como cambio: sale directo', async ({ page }) => {
    await abrir(page);
    await page.locator('#wm-definicion').selectOption(DEFINICION_OTRA);
    await enlaceArchivo(page).click();

    await expect(DIALOGO_SALIDA(page)).toBeHidden();
    await expect(page).toHaveURL(enColumnas);
  });

  test('sin cambios, sale directo a Columnas de carga', async ({ page }) => {
    await abrir(page);
    await enlaceArchivo(page).click();

    await expect(DIALOGO_SALIDA(page)).toBeHidden();
    await expect(page).toHaveURL(enColumnas);
  });

  test('(a) el select de la definición no escribe nada al salir: sale directo y no hay ningún PUT', async ({ page }) => {
    await abrir(page);
    await page.locator('#wm-definicion').selectOption(DEFINICION_OTRA);
    await enlaceArchivo(page).click();

    await expect(page).toHaveURL(enColumnas);
    expect(escriturasDeLaPagina(page), 'el select no escribe: ningún PUT').toHaveLength(0);
  });

  test('(a) el tope cambiado sin guardar sí pregunta desde el enlace de Columnas de carga, y preguntar no escribe', async ({ page }) => {
    await abrir(page);
    await page.locator('#wm-tope-mensaje').fill(String(TOPE_CAMBIADO));
    await enlaceArchivo(page).click();

    await expect(DIALOGO_SALIDA(page), 'el tope sin guardar pregunta').toBeVisible();
    expect(escriturasDeLaPagina(page), 'preguntar no escribe').toHaveLength(0);
  });

  test('el botón central no pregunta: la página se queda donde está', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await enlaceArchivo(page).click({ button: 'middle' });

    await expect(DIALOGO_SALIDA(page), 'el central no pregunta').toBeHidden();
    await expect(page).toHaveURL(enConfiguracion);
  });

  test('«Descartar cambios» sale a Columnas de carga', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await enlaceArchivo(page).click();
    await DIALOGO_SALIDA(page).getByRole('button', { name: BOTON_DESCARTAR, exact: true }).click();

    await expect(page).toHaveURL(enColumnas);
  });

  test('un clic con modificador no pregunta: la página se queda donde está', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await enlaceArchivo(page).click({ modifiers: ['Control'] });

    await expect(DIALOGO_SALIDA(page)).toBeHidden();
    await expect(page).toHaveURL(enConfiguracion);
  });

  test('(b) el panel de una compuesta, igual: con cambios pregunta, y «Seguir editando» devuelve el foco a su enlace', async ({ page }) => {
    await abrir(page);
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await piezas(page).filter({ hasText: ETIQUETA_COMPUESTA }).click();
    const enlace = editorSeg(page).getByRole('link', { name: ENLACE_COLUMNAS, exact: true });
    await enlace.click();

    await expect(DIALOGO_SALIDA(page)).toBeVisible();
    await DIALOGO_SALIDA(page).getByRole('button', { name: BOTON_SEGUIR, exact: true }).click();
    await expect(enlace, 'el foco vuelve al enlace del panel').toBeFocused();
  });

  test('(c) el diálogo de definicion_invalida: se cierra primero, luego pregunta; «Seguir editando» deja el foco en «Guardar» con el texto como estaba', async ({ page }) => {
    const { mensajes } = await abrir(page);
    mensajes.guiones.resumen.push({
      estado: BAD_REQUEST,
      cuerpo: { detail: 'La definición no pasa las reglas.', codigo: 'definicion_invalida', problemas: [] },
    });
    await insertarAlFinal(page, ETIQUETA_TELEFONO, CINCO);
    await guardar(page).click();
    await expect(dialogo(page).getByRole('alert'), 'la alerta de definición inválida').toContainText('no admite las columnas nuevas');

    await dialogo(page).getByRole('link', { name: ENLACE_COLUMNAS, exact: true }).click();
    await expect(dialogo(page), 'el del guardado se cierra primero').toBeHidden();
    await expect(DIALOGO_SALIDA(page), 'después, la confirmación').toBeVisible();
    await DIALOGO_SALIDA(page).getByRole('button', { name: BOTON_SEGUIR, exact: true }).click();

    await expect(guardar(page), 'el foco va a «Guardar» del panel').toBeFocused();
    await expect(piezas(page), 'las píldoras siguen como estaban').toHaveCount(CINCO);
  });
});

// ---- B-14: lo que entregó herramientas en su ronda 3 -----------------------------------------------------------------

test.describe('B-14 la ronda 3 de herramientas en esta pantalla', () => {
  test('(i) la definición llega tarde, con el mensaje ya editado: el contador se corrige sin tocar una tecla', async ({ page }) => {
    // Nueve columnas en la definición: la pendiente, sin definición, es [$MACRO1$]; con ella, la décima, [$MACRO10$].
    const mensajes = mensajesDeEscenario('Hola', [...columnasDeEscenario(), ...[CINCO, SEIS, SIETE, OCHO, NUEVE].map(columnaExtra)]);
    const api = apiDeEscenario(TOPE_DEFECTO);
    await montarApiWhatsmkt(page, api);
    await montarMensajesWhatsmkt(page, mensajes, api);
    // La definición llega después: su respuesta se retiene hasta que el mensaje ya está editado.
    const soltar = await retener(page, RUTA_DEFINICION);
    await page.goto(RUTA_CONFIGURACION);
    await expect(segmentos(page)).toHaveAttribute('data-montado', 'true');

    await insertarAlFinal(page, ETIQUETA_TELEFONO, UNO);
    await expect(contadorCaracteres(page), 'sin definición, la pendiente es [$MACRO1$]').toHaveText(CONTADOR_CARACTERES(LARGO_HOLA + LARGO_MARCADOR_UNO, TOPE_DEFECTO));

    soltar();
    // El plazo es menor que los 500 ms de la validación del editor, que también la corregiría: así se ve que lo hace la llegada misma.
    await expect(contadorCaracteres(page), 'al llegar la definición, [$MACRO10$], sin tocar una tecla').toHaveText(
      CONTADOR_CARACTERES(LARGO_HOLA + LARGO_MARCADOR_DIEZ, TOPE_DEFECTO),
      { timeout: PLAZO_LLEGADA_DEFINICION },
    );
  });

  test('(i, macros) la definición llega tarde con el mensaje editado: el contador de macros vuelve a contar como la definición', async ({ page }) => {
    // Sin definición, [$MACRO5$] y la pendiente «Teléfono» son dos macros. Con la definición, Teléfono es la columna 5 y son una sola.
    const columnas = [...columnasDeEscenario(), { etiqueta: ETIQUETA_TELEFONO, pieza: { nombre: 'telefono', funciones: [] } }];
    const mensajes = mensajesDeEscenario('Hola [$MACRO5$]', columnas);
    const api = apiDeEscenario(TOPE_DEFECTO);
    await montarApiWhatsmkt(page, api);
    await montarMensajesWhatsmkt(page, mensajes, api);
    const soltar = await retener(page, RUTA_DEFINICION);
    await page.goto(RUTA_CONFIGURACION);
    await expect(segmentos(page)).toHaveAttribute('data-montado', 'true');

    // Dos píldoras en total: la de [$MACRO5$] que ya traía el texto y la pendiente.
    await insertarAlFinal(page, ETIQUETA_TELEFONO, DOS);
    await expect(contadorMacros(page), 'sin definición, son dos macros').toHaveText(CONTADOR_MACROS(DOS));

    soltar();
    // Mismo plazo corto que en (i): la validación del editor, a los 500 ms, también recontaría y taparía un contador sin repintar.
    await expect(contadorMacros(page), 'con la definición, la pendiente es la columna 5: una sola macro').toHaveText(CONTADOR_MACROS(UNO), { timeout: PLAZO_LLEGADA_DEFINICION });
  });

  test('(i, con el 409) si la definición cambia con el texto ya editado, el contador se corrige al cerrar el diálogo del 409 con «Seguir editando» (criterio 15)', async ({ page }) => {
    const { mensajes } = await abrir(page, { api: apiDeEscenario(TOPE_DEFECTO) });
    await nuevoMensaje(page);
    // Un texto nuevo necesita su nombre para guardar: si no, el guardado se queda en el campo y no pide el resumen.
    await segmentos(page).getByLabel('Nombre', { exact: true }).fill(NOMBRE_NUEVO);
    await tramo(page, 0).click();
    await page.keyboard.type('Hola');
    await insertarAlFinal(page, ETIQUETA_TELEFONO, UNO);
    await expect(contadorCaracteres(page)).toHaveText(CONTADOR_CARACTERES(LARGO_HOLA + LARGO_MARCADOR, TOPE_DEFECTO));

    // Otra persona amplía la definición después del resumen: el 409 pide el resumen de nuevo y la página relee la definición (B-5 b).
    await guardar(page).click();
    await expect(dialogo(page)).toBeVisible();
    mensajes.definicion.columnas = [...columnasDeEscenario(), ...[CINCO, SEIS, SIETE, OCHO, NUEVE].map(columnaExtra)];
    mensajes.definicion.version += UNO;
    await botonDelDialogo(page, 'Guardar').click();

    await expect(dialogo(page).locator('.notice--warning'), 'el 409').toBeVisible();
    // La página relee la definición al cerrar el diálogo, no con él abierto (criterio 15): el contador espera a ese cierre.
    await botonDelDialogo(page, 'Seguir editando').click();
    await expect(dialogo(page), 'el diálogo se cerró').toBeHidden();
    await expect(contadorCaracteres(page), 'la pendiente es [$MACRO10$] ahora, tras cerrar el diálogo').toHaveText(
      CONTADOR_CARACTERES(LARGO_HOLA + LARGO_MARCADOR_DIEZ, TOPE_DEFECTO),
    );
  });

  test('(ii) al insertar una compuesta con el botón, el foco queda en el enlace de su panel', async ({ page }) => {
    await abrir(page, { mensajes: mensajesDeEscenario(TEXTO_SIN_CUOTA), pildoras: DOS });
    await insertarConBoton(page, 'MACRO4', `MACRO4 · ${ETIQUETA_COMPUESTA}`, TRES);

    await expect(editorSeg(page).getByRole('link', { name: ENLACE_COLUMNAS, exact: true }), 'el foco en el enlace del panel').toBeFocused();
  });
});

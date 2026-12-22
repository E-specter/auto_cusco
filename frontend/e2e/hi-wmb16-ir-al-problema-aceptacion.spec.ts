/**
 * Aceptación del retoque de «Ir al problema» en el resumen de `/columnas` (rescate de T-WM-B16; no es corte nuevo).
 *
 * Criterios, de docs/motor-texto-enriquecido-interfaz.md §17.2 («Si no es del nombre de la definición, no lleva «Ir al
 * problema»...») y del encargo de audit_herramientas:
 *   1. un problema de la definición sin columna y con campo distinto de «nombre» sale con «En la definición» y su texto,
 *      SIN «Ir al problema»;
 *   2. un problema de la definición con campo «nombre» sigue con «Ir al problema», y al pulsarlo el foco va al campo Nombre;
 *   3. el ítem de nombre repetido de una columna sigue con «Ir al problema»;
 *   4. los problemas de columna y del editor (la expresión de una columna) no cambian: con que uno de columna siga con su
 *      botón basta, y aquí se comprueba también que el de la definición no lo gane;
 *   5. lo editado sigue en pantalla tras el 400.
 *
 * Escrita desde la regla y el encargo, sin leer la implementación. La API falsa de definiciones da el 400 con
 * `respuestas.guardarVersion`. Los textos esperados se leen de `src/i18n/es.json`. Todo es sintético.
 *
 * El resumen de la pantalla se busca con `.cl-pie [data-resumen]:visible`: el editor de una fila abierta tiene su propio
 * `[data-resumen]`, oculto, que no cuenta.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';

import type { components } from '../src/lib/contrato-api';
import { apiVacia, montarApi } from './api-falsa';
import {
  apiDefiniciones,
  contenidoSintetico,
  definicionFalsa,
  manejadorDefiniciones,
  plataformaSintetica,
  type ApiFalsaDefiniciones,
  type DefinicionFalsa,
  type Respuesta,
} from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

type Problema = components['schemas']['ProblemaTextoRespuesta'];

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) ---------------------

const RUTA = '/columnas';
const ID_DEFINICION = 1;
const VERSION_BASE = 2;
const NOMBRES_COLUMNAS = ['a', 'b'];
const NUMERO_PRIMERA = 1;
const NUMERO_SEGUNDA = 2;
const INDICE_PRIMERA = 0;
const ESTADO_INVALIDO = 400;
const ANCHO_ESCRITORIO = 1280;
const ALTO_PANTALLA = 800;
const CANTIDAD_MENSAJES = 2;
const ITEMS_DEL_RESUMEN = 2;
const PLATAFORMA = 'whatsmkt';
const CODIGO_VETO = 'macro_en_uso_borrar';
const LISTA_MENSAJES = '«Preventivo»';
const CAMPO_PLATAFORMA = 'plataforma';
const VALOR_EDITADO = 'b editada';

const DETALLE_PLATAFORMA = 'Frase del servidor sobre la plataforma: no debe verse si hay texto propio';
const DETALLE_SIN_COLUMNAS = 'Frase del servidor: la definición no tiene columnas';
const DETALLE_NOMBRE_DEFINICION = 'Frase del servidor: el nombre de la definición no sirve';
const DETALLE_NOMBRE_REPETIDO = 'Frase del servidor: otra columna lleva este nombre';
const DETALLE_NOMBRE_COLUMNA = 'Frase del servidor: la columna no tiene nombre';
const DETALLE_EXPRESION = 'Frase del servidor sobre la expresión';

// ---- Textos: se leen del diccionario, no se copian ------------------------------------------------

const DICCIONARIO = JSON.parse(readFileSync(join(process.cwd(), 'src', 'i18n', 'es.json'), 'utf8')) as Record<string, string>;

/** El texto de una clave, con sus marcadores `{nombre}` sustituidos. Falla si la clave no existe. */
function textoDe(clave: string, valores: Record<string, string | number> = {}): string {
  const plantilla = DICCIONARIO[clave];
  if (!plantilla) throw new Error(`Falta la clave ${clave} en es.json`);
  return Object.entries(valores).reduce((texto, [nombre, valor]) => texto.replace(`{${nombre}}`, String(valor)), plantilla);
}

const TEXTO_IR = textoDe('columnas.problemas.ir');
const TEXTO_EN_DEFINICION = textoDe('columnas.problemas.enDefinicion');
const TEXTO_COLUMNA_1 = textoDe('columnas.problemas.enColumna', { numero: NUMERO_PRIMERA, nombre: 'a' });
const TEXTO_VETO = textoDe(`whatsmkt.codigo.${CODIGO_VETO}`, { n: CANTIDAD_MENSAJES, lista: LISTA_MENSAJES });

// ---- Problemas y respuestas guionadas -------------------------------------------------------------

const problema = (parcial: Partial<Problema> & { detalle: string }): Problema => ({
  codigo: 'definicion_invalida',
  ubicacion: null,
  nombre: null,
  columna: null,
  segmento: null,
  campo: null,
  ...parcial,
});

/** El veto de WhatsMKT sobre la definición entera: sin columna, con campo distinto de «nombre» (caso principal). */
const vetoWhatsmkt = (): Problema =>
  problema({
    codigo: 'regla_de_la_plataforma',
    campo: CAMPO_PLATAFORMA,
    codigo_contexto: CODIGO_VETO,
    parametros: { n: CANTIDAD_MENSAJES, lista: LISTA_MENSAJES },
    detalle: DETALLE_PLATAFORMA,
  });

/** Un problema de la definición sin columna y con campo distinto de «nombre». */
const PROBLEMA_SIN_COLUMNAS = problema({ campo: 'columnas', detalle: DETALLE_SIN_COLUMNAS });

/** Un problema de la definición en su campo «nombre». */
const PROBLEMA_NOMBRE_DEFINICION = problema({ campo: 'nombre', detalle: DETALLE_NOMBRE_DEFINICION });

/** El nombre repetido de una columna: su campo es «nombre» y lleva columna. */
const PROBLEMA_NOMBRE_REPETIDO = problema({ campo: 'nombre', columna: INDICE_PRIMERA, detalle: DETALLE_NOMBRE_REPETIDO });

/** Un problema de la columna 1 en su nombre, sin nada más. */
const PROBLEMA_COLUMNA_NOMBRE = problema({ campo: 'nombre', columna: INDICE_PRIMERA, detalle: DETALLE_NOMBRE_COLUMNA });

/** Un problema de la expresión de la columna 1 (lo que se edita en el editor de la fila). */
const PROBLEMA_EXPRESION = problema({
  codigo: 'variable_desconocida',
  campo: 'expresion',
  columna: INDICE_PRIMERA,
  ubicacion: { nodo: INDICE_PRIMERA, funcion: null, parametro: null },
  nombre: 'variable_inexistente',
  detalle: DETALLE_EXPRESION,
});

const rechazo = (problemas: Problema[]): Respuesta => ({
  estado: ESTADO_INVALIDO,
  cuerpo: { detail: 'La definición no se puede guardar', codigo: 'definicion_invalida', problemas },
});

// ---- Datos y API falsa ----------------------------------------------------------------------------

/** Una definición con dos columnas en cada una de sus versiones, y la plataforma que se pida (o ninguna). */
function definicionCon(plataforma: string | null = null): DefinicionFalsa {
  const definicion = definicionFalsa({ id: ID_DEFINICION, nombre: 'SMS B16', versiones: VERSION_BASE, plataforma });
  const [modelo] = contenidoSintetico().columnas;
  const columnas = NOMBRES_COLUMNAS.map((nombre, orden) => ({ ...modelo, nombre, orden }));
  return {
    ...definicion,
    versiones: definicion.versiones.map((version) => ({ ...version, contenido: { ...version.contenido, columnas } })),
  };
}

/** La API falsa de definiciones con la definición dada y las respuestas de guardar que se pidan, en orden. */
function apiCon(respuestas: Respuesta[], definicion: DefinicionFalsa = definicionCon()): ApiFalsaDefiniciones {
  const api = apiDefiniciones();
  api.definiciones.push(definicion);
  api.respuestas.guardarVersion = respuestas;
  return api;
}

/** Como `apiCon`, con la plataforma WhatsMKT registrada, para que el texto del veto se lea de su clave. */
function apiWhatsmkt(respuestas: Respuesta[]): ApiFalsaDefiniciones {
  const api = apiCon(respuestas, definicionCon(PLATAFORMA));
  // Sin columnas fijas: así la lista de problemas al cargar sale vacía y no ensucia el resumen.
  api.plataformas = [plataformaSintetica({ clave: PLATAFORMA, etiqueta: 'WhatsMKT', columnas_fijas: [] })];
  return api;
}

/** Fija idioma y tema, monta las APIs falsas y abre `/columnas` con la definición guardada 1. */
async function abrir(page: Page, api: ApiFalsaDefiniciones): Promise<void> {
  await page.addInitScript((ajuste) => localStorage.setItem('app:appearance', JSON.stringify(ajuste)), {
    theme: 'light',
    language: 'es',
  });
  await page.setViewportSize({ width: ANCHO_ESCRITORIO, height: ALTO_PANTALLA });
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(api)];
  await montarApi(page, base);
  await page.goto(RUTA);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel(textoDe('columnas.definicion.elegir')).selectOption(String(ID_DEFINICION));
  await expect(nombreDe(page, NUMERO_PRIMERA)).not.toHaveValue('');
}

// ---- Localizadores --------------------------------------------------------------------------------

const botonGuardar = (page: Page) => page.locator('.cl-pie [data-guardar]');
/** El resumen de problemas de la pantalla, visible: el del pie. */
const resumenVisible = (page: Page) => page.locator('.cl-pie [data-resumen]:visible');
const itemDe = (resumen: Locator, texto: string) => resumen.locator('[data-resumen-lista] li').filter({ hasText: texto });
const botonIr = (contenedor: Locator) => contenedor.getByRole('button', { name: TEXTO_IR, exact: true });
const nombreDe = (page: Page, numero: number) => page.getByLabel(textoDe('columnas.col.nombreDe', { numero }), { exact: true });
const campoNombreDefinicion = (page: Page) => page.getByLabel(textoDe('columnas.definicion.nombre'), { exact: true });

/** Cambia el nombre de la columna 2 (la 1 conserva el suyo, para que sus ítems digan «Columna 1 (a)») y guarda. */
async function guardarCambio(page: Page, valor: string = VALOR_EDITADO): Promise<void> {
  await nombreDe(page, NUMERO_SEGUNDA).fill(valor);
  await botonGuardar(page).click();
}

// ---- Criterio 1: un problema de la definición sin «nombre» no lleva «Ir al problema» -------------------

test('1: un veto de la plataforma en la definición sale con «En la definición» y su texto, y sin «Ir al problema»', async ({
  page,
}) => {
  await abrir(page, apiWhatsmkt([rechazo([vetoWhatsmkt()])]));
  await guardarCambio(page);

  const resumen = resumenVisible(page);
  await expect(resumen).toBeVisible();
  const item = itemDe(resumen, TEXTO_EN_DEFINICION);
  await expect(item).toHaveCount(1);
  await expect(item).toContainText(TEXTO_VETO);
  await expect(item).not.toContainText(DETALLE_PLATAFORMA);
  await expect(botonIr(resumen)).toHaveCount(0);
});

test('1: un problema de la definición sin campo «nombre» (sin columnas) sale con «En la definición» y sin «Ir al problema»', async ({
  page,
}) => {
  await abrir(page, apiCon([rechazo([PROBLEMA_SIN_COLUMNAS])]));
  await guardarCambio(page);

  const resumen = resumenVisible(page);
  await expect(resumen).toBeVisible();
  await expect(itemDe(resumen, TEXTO_EN_DEFINICION)).toContainText(DETALLE_SIN_COLUMNAS);
  await expect(botonIr(resumen)).toHaveCount(0);
});

// ---- Criterio 2: un problema de la definición en «nombre» sigue con «Ir al problema» -------------------

test('2: un problema de la definición con campo «nombre» sigue con «Ir al problema», y el foco va al campo Nombre', async ({
  page,
}) => {
  await abrir(page, apiCon([rechazo([PROBLEMA_NOMBRE_DEFINICION])]));
  await guardarCambio(page);

  const resumen = resumenVisible(page);
  await expect(resumen).toBeVisible();
  const item = itemDe(resumen, TEXTO_EN_DEFINICION);
  await expect(item).toContainText(DETALLE_NOMBRE_DEFINICION);
  await expect(botonIr(item)).toHaveCount(1);

  await botonIr(item).click();

  await expect(campoNombreDefinicion(page)).toBeFocused();
});

// ---- Criterio 3: el ítem de nombre repetido de una columna sigue con «Ir al problema» -----------------

test('3: el ítem de nombre repetido de una columna sigue con «Ir al problema», y el foco va a su nombre', async ({ page }) => {
  await abrir(page, apiCon([rechazo([PROBLEMA_NOMBRE_REPETIDO])]));
  await guardarCambio(page);

  const resumen = resumenVisible(page);
  await expect(resumen).toBeVisible();
  const item = itemDe(resumen, TEXTO_COLUMNA_1);
  await expect(item).toContainText(DETALLE_NOMBRE_REPETIDO);
  await expect(botonIr(item)).toHaveCount(1);

  await botonIr(item).click();

  await expect(nombreDe(page, NUMERO_PRIMERA)).toBeFocused();
});

// ---- Criterio 4: los problemas de columna y del editor no cambian ------------------------------------

test('4: con un veto de la definición y un problema de columna, solo el de columna lleva «Ir al problema»', async ({ page }) => {
  await abrir(page, apiWhatsmkt([rechazo([vetoWhatsmkt(), PROBLEMA_COLUMNA_NOMBRE])]));
  await guardarCambio(page);

  const resumen = resumenVisible(page);
  await expect(resumen).toBeVisible();
  await expect(resumen.locator('[data-resumen-lista] li')).toHaveCount(ITEMS_DEL_RESUMEN);
  await expect(botonIr(itemDe(resumen, TEXTO_EN_DEFINICION))).toHaveCount(0);
  await expect(botonIr(itemDe(resumen, TEXTO_COLUMNA_1))).toHaveCount(1);
  await expect(botonIr(resumen)).toHaveCount(1);
});

test('4: un problema de la expresión de una columna (del editor) sigue con «Ir al problema»', async ({ page }) => {
  await abrir(page, apiCon([rechazo([PROBLEMA_EXPRESION])]));
  await guardarCambio(page);

  const resumen = resumenVisible(page);
  await expect(resumen).toBeVisible();
  const item = itemDe(resumen, TEXTO_COLUMNA_1);
  await expect(item).toHaveCount(1);
  await expect(botonIr(item)).toHaveCount(1);
});

// ---- Criterio 5: lo editado sigue en pantalla tras el 400 ---------------------------------------------

test('5: tras el 400 de un veto de la definición, lo editado sigue en pantalla', async ({ page }) => {
  await abrir(page, apiWhatsmkt([rechazo([vetoWhatsmkt()])]));
  await guardarCambio(page);

  await expect(resumenVisible(page)).toBeVisible();
  await expect(nombreDe(page, NUMERO_SEGUNDA)).toHaveValue(VALOR_EDITADO);
});

test('5: tras el 400 de un problema de columna, lo editado sigue en pantalla', async ({ page }) => {
  await abrir(page, apiCon([rechazo([PROBLEMA_COLUMNA_NOMBRE])]));
  await guardarCambio(page);

  await expect(resumenVisible(page)).toBeVisible();
  await expect(nombreDe(page, NUMERO_SEGUNDA)).toHaveValue(VALOR_EDITADO);
});

/**
 * Aceptacion de T-HI-B10 (fase 1), frontend: el veto de una plataforma en el resumen de problemas, su texto en
 * orden, y axe con el aviso del 409 y con el veto a la vista, en claro y oscuro, a 360 y 1280 px
 * (criterios 30, 31 y 34; docs/motor-texto-enriquecido-interfaz.md §17.2, §17.3 y §17.4).
 *
 * Escrita desde el corte y la regla, sin leer la implementacion. Los nombres accesibles que la regla no fija van
 * marcados como SUPUESTO. El texto de la plataforma se lee del diccionario de verdad (`src/i18n`), no de una copia.
 */
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import {
  apiDefiniciones,
  contenidoSintetico,
  definicionFalsa,
  manejadorDefiniciones,
  plataformaSintetica,
  type ApiFalsaDefiniciones,
  type DefinicionFalsa,
} from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

const RUTA = '/columnas';
const ESTADO_INVALIDO = 400;
const ESTADO_CONFLICTO = 409;
const NUMERO_PRIMERA = 1;
const NUMERO_SEGUNDA = 2;
const VERSION_BASE = 2;
const VERSION_VIGENTE = 3;
const TITULO_409 = 'Alguien guardó otra versión mientras editabas';
const DETALLE_DEL_SERVIDOR = 'Detalle del servidor, que no debe verse si hay texto propio';
const ANCHO_MOVIL = 360;
const ANCHO_ESCRITORIO = 1280;
const ALTO_PANTALLA = 800;
const REGLAS_WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const TEMAS = ['light', 'dark'] as const;

const leerDiccionario = (idioma: 'es' | 'en') =>
  JSON.parse(readFileSync(join(process.cwd(), 'src', 'i18n', `${idioma}.json`), 'utf8')) as Record<string, string>;

const conflicto = (versionBase: number, vigente: number) => ({
  estado: ESTADO_CONFLICTO,
  cuerpo: { detail: 'La versión cambió', codigo: 'version_desactualizada', version_base: versionBase, vigente },
});

/** Un 400 de la plataforma: un problema `regla_de_la_plataforma` en la columna dada (o sin columna). */
const veto = (columna: number | null, codigoContexto: string | null, detalle: string, parametros: Record<string, string> | null = null) => ({
  estado: ESTADO_INVALIDO,
  cuerpo: {
    detail: 'La definición no se puede guardar',
    codigo: 'definicion_invalida',
    problemas: [
      {
        codigo: 'regla_de_la_plataforma',
        detalle,
        codigo_contexto: codigoContexto,
        columna,
        segmento: null,
        campo: null,
        ubicacion: null,
        nombre: null,
        parametros,
      },
    ],
  },
});

function definicionCon(nombres: string[], versiones: number, plataforma: string | null = null): DefinicionFalsa {
  const definicion = definicionFalsa({ id: 1, nombre: 'SMS B10', versiones, plataforma });
  const [modelo] = contenidoSintetico().columnas;
  const columnas = nombres.map((nombre, orden) => ({ ...modelo, nombre, orden }));
  return {
    ...definicion,
    versiones: definicion.versiones.map((version) => ({ ...version, contenido: { ...version.contenido, columnas } })),
  };
}

async function abrir(page: Page, api: ApiFalsaDefiniciones): Promise<void> {
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(api)];
  await montarApi(page, base);
  await page.goto(RUTA);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel('Definición guardada').selectOption('1');
  await expect(nombreDe(page, 1)).not.toHaveValue('');
}

const nombreDe = (page: Page, numero: number) => page.getByLabel(`Nombre de la columna ${numero}`);
const filaDe = (page: Page, numero: number) => page.locator('[data-filas] > tr[data-columna]').nth(numero - 1);
const botonGuardar = (page: Page) => page.getByRole('button', { name: 'Guardar', exact: true });
/** El resumen de problemas: el único `role="alert"` cuando hay un veto (§9.4). */
const resumenDe = (page: Page, texto: string) => page.getByRole('alert').filter({ hasText: texto });

// --- Criterio 30: el veto sale en el resumen con su columna ----------------------------------------

test('30: un veto sale en el resumen con su columna, «Ir al problema» lleva el foco a su nombre con la fila cerrada, y lo editado sigue en pantalla', async ({
  page,
}) => {
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon(['a', 'b'], 1));
  api.respuestas.guardarVersion = [veto(0, 'veto_de_prueba', 'Veto de prueba sobre la primera columna')];
  await abrir(page, api);
  await nombreDe(page, NUMERO_SEGUNDA).fill('b2');
  await botonGuardar(page).click();

  const resumen = resumenDe(page, 'Veto de prueba sobre la primera columna');
  await expect(resumen).toBeVisible();
  await expect(resumen).toContainText('Columna 1 (a)');
  await resumen.getByRole('button', { name: 'Ir al problema', exact: true }).click();

  // Un veto no abre la fila: el foco va al nombre de la columna 1, con la fila cerrada (§9.4 y T-HI-F33, criterio 1).
  // Antes esta prueba pedía la fila abierta; se corrigió con la regla, no con el código.
  await expect(nombreDe(page, 1)).toBeFocused();
  await expect(page.locator('tr.table__detalle[data-detalle]')).toHaveCount(0);
  await expect(filaDe(page, 1).getByRole('button', { name: 'Editar a', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await expect(nombreDe(page, NUMERO_SEGUNDA)).toHaveValue('b2');
});

test('30: un veto de la definición entera sale como «En la definición»', async ({ page }) => {
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon(['a', 'b'], 1));
  api.respuestas.guardarVersion = [veto(null, 'veto_general', 'Veto de prueba sobre toda la definición')];
  await abrir(page, api);
  await nombreDe(page, 1).fill('a editada'); // «Guardar» queda inactivo sin cambios (interfaz-comun §3.2)
  await botonGuardar(page).click();

  const resumen = resumenDe(page, 'Veto de prueba sobre toda la definición');
  await expect(resumen).toBeVisible();
  await expect(resumen).toContainText('En la definición');
});

// --- Criterio 31: el texto del veto, en su orden -----------------------------------------------------

test('31: con el texto de la plataforma, sale ese texto con sus parámetros y no el detalle del servidor', async ({
  page,
}) => {
  const clave = 'whatsmkt.codigo.macro_en_uso_borrar';
  const plantilla = leerDiccionario('es')[clave];
  expect(plantilla, `Falta la clave ${clave} en es.json`).toBeTruthy();
  // Los parámetros que manda el servidor (`n` y `lista`); el texto esperado los lleva ya sustituidos.
  const parametros = { n: '2', lista: '«Preventivo»' };
  const esperado = plantilla.replace('{n}', parametros.n).replace('{lista}', parametros.lista);
  // Busca un marcador sin sustituir: acepta '{n}' y rechaza '2 pedidos' (no lleva llaves).
  // Probar: https://regex101.com/?regex=%5C%7B%5Cw%2B%5C%7D&testString=%7Bn%7D%0A2%20pedidos
  expect(esperado, 'el texto esperado no puede quedar con marcadores').not.toMatch(/\{\w+\}/);

  const api = apiDefiniciones();
  api.plataformas = [plataformaSintetica({ clave: 'whatsmkt', etiqueta: 'WhatsMKT' })];
  api.definiciones.push(definicionCon(['a', 'b'], 1, 'whatsmkt'));
  api.respuestas.guardarVersion = [veto(0, 'macro_en_uso_borrar', DETALLE_DEL_SERVIDOR, parametros)];
  await abrir(page, api);
  await nombreDe(page, 1).fill('a editada'); // «Guardar» queda inactivo sin cambios (interfaz-comun §3.2)
  await botonGuardar(page).click();

  const resumen = resumenDe(page, esperado);
  await expect(resumen).toBeVisible();
  await expect(resumen).not.toContainText(DETALLE_DEL_SERVIDOR);
});

test('31: sin texto de la plataforma, sale el detalle del servidor', async ({ page }) => {
  const api = apiDefiniciones();
  api.plataformas = [plataformaSintetica()];
  api.definiciones.push(definicionCon(['a', 'b'], 1, 'sintetica'));
  api.respuestas.guardarVersion = [veto(0, 'clave_que_no_existe', DETALLE_DEL_SERVIDOR)];
  await abrir(page, api);
  await nombreDe(page, 1).fill('a editada');
  await botonGuardar(page).click();

  await expect(resumenDe(page, DETALLE_DEL_SERVIDOR)).toBeVisible();
});

test('31: sin texto de la plataforma y sin detalle, sale el texto de respaldo de la regla', async ({ page }) => {
  const textoRespaldo = leerDiccionario('es')['textoEnriquecido.codigo.regla_de_la_plataforma'];
  expect(textoRespaldo, 'Falta el texto de respaldo en es.json').toBeTruthy();
  const api = apiDefiniciones();
  api.plataformas = [plataformaSintetica()];
  api.definiciones.push(definicionCon(['a', 'b'], 1, 'sintetica'));
  api.respuestas.guardarVersion = [veto(0, 'clave_que_no_existe', '')];
  await abrir(page, api);
  await nombreDe(page, 1).fill('a editada');
  await botonGuardar(page).click();

  await expect(resumenDe(page, textoRespaldo)).toBeVisible();
});

// --- Criterio 34: axe con el aviso y con el veto, en claro y oscuro, a 360 y 1280 ---------------------

const anchos = [ANCHO_MOVIL, ANCHO_ESCRITORIO];

anchos.forEach((ancho) => {
  TEMAS.forEach((tema) => {
    test(`34: axe sin violaciones con el aviso del 409 y con un veto, ${tema} a ${ancho} px`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: ancho, height: ALTO_PANTALLA });
      const api = apiDefiniciones();
      api.definiciones.push(definicionCon(['a', 'b'], VERSION_BASE));
      api.respuestas.guardarVersion = [conflicto(VERSION_BASE, VERSION_VIGENTE), veto(0, 'veto_de_prueba', 'Veto de prueba para axe')];
      await abrir(page, api);
      await nombreDe(page, 1).fill('a editada'); // «Guardar» queda inactivo sin cambios (interfaz-comun §3.2)

      await botonGuardar(page).click();
      await expect(page.locator('.notice--warning[role="alert"]').filter({ hasText: TITULO_409 })).toBeVisible();
      const alAviso = await new AxeBuilder({ page }).withTags(REGLAS_WCAG).analyze();
      expect(alAviso.violations.map((v) => v.id)).toEqual([]);

      await page.getByRole('button', { name: 'Guardar los míos como versión 4', exact: true }).click();
      await expect(resumenDe(page, 'Veto de prueba para axe')).toBeVisible();
      const alVeto = await new AxeBuilder({ page }).withTags(REGLAS_WCAG).analyze();
      expect(alVeto.violations.map((v) => v.id)).toEqual([]);
    });
  });
});

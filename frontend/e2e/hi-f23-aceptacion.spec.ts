/**
 * Aceptación de T-HI-F23 (docs/modulos/herramientas/cortes/T-HI-F23.md), criterios 4 y 5, en `/columnas`: un 400 al guardar
 * con un problema `variable_desconocida` y un `detalle` distinto al texto de su clave. Los criterios 1 a 3 están en
 * `tests/nucleo/hi-f23-aceptacion.test.ts`.
 *
 * El 400 lo da la API falsa de definiciones (`respuestas.crear`), con el problema en la forma del contrato. Todo es
 * sintético. Los textos esperados están copiados de `es.json` y `en.json`, no leídos de ellos.
 */
import { expect, test, type Page } from '@playwright/test';

import type { components } from '../src/lib/contrato-api';
import { apiVacia, montarApi } from './api-falsa';
import { apiDefiniciones, manejadorDefiniciones, type ApiFalsaDefiniciones } from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) ---------------------

const RUTA = '/columnas';
const ESTADO_INVALIDO = 400;
/** El nodo 0 es el primero de la expresión de la columna 1. */
const NODO_PRIMERO = 0;
/** El índice de la columna 1 en el borrador. */
const COLUMNA_PRIMERA = 0;
const NUMERO_COLUMNA = 1;

/** El `detalle` que manda el servidor: distinto al texto de la clave, para que se vea cuál se muestra. */
const DETALLE_SERVIDOR = 'Frase del servidor que no debe verse en la pantalla';
/** `textoEnriquecido.codigo.variable_desconocida`, copiado de es.json y en.json. */
const TEXTO_CLAVE_ES = 'Esta variable no existe en este contexto. Elige otra de la lista.';
const TEXTO_CLAVE_EN = 'This variable does not exist in this context. Pick another one from the list.';

/** Un problema de la expresión de la columna 1, en la forma del contrato (`ProblemaTextoRespuesta`). */
const PROBLEMA: components['schemas']['ProblemaTextoRespuesta'] = {
  codigo: 'variable_desconocida',
  detalle: DETALLE_SERVIDOR,
  ubicacion: { nodo: NODO_PRIMERO, funcion: null, parametro: null },
  nombre: 'variable_inexistente',
  columna: COLUMNA_PRIMERA,
  segmento: null,
  campo: 'expresion',
};

// ---- Montaje y pasos -------------------------------------------------------------------------------

/** Monta las APIs falsas y abre `/columnas`. `idioma` fija el idioma antes de cargar. */
async function abrir(page: Page, idioma: 'es' | 'en' = 'es'): Promise<ApiFalsaDefiniciones> {
  if (idioma === 'en') {
    await page.addInitScript(() => {
      localStorage.setItem('app:appearance', JSON.stringify({ language: 'en', theme: 'light' }));
    });
  }
  const api = apiDefiniciones();
  api.respuestas.crear = [{ estado: ESTADO_INVALIDO, cuerpo: { detail: 'La definicion no se puede guardar.', problemas: [PROBLEMA] } }];
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(api)];
  await montarApi(page, base);
  await page.goto(RUTA);
  await expect(page.getByRole('heading', { name: idioma === 'es' ? 'Columnas de carga' : 'Load columns', level: 1 })).toBeVisible();
  return api;
}

/** Escribe un nombre y una columna, y pulsa «Guardar»: el servidor responde el 400 de `PROBLEMA`. */
async function guardarConProblema(page: Page, idioma: 'es' | 'en' = 'es'): Promise<void> {
  const etiquetaNombre = idioma === 'es' ? 'Nombre' : 'Name';
  const etiquetaColumna = idioma === 'es' ? `Nombre de la columna ${NUMERO_COLUMNA}` : `Name of column ${NUMERO_COLUMNA}`;
  const etiquetaGuardar = idioma === 'es' ? 'Guardar' : 'Save';
  await page.getByLabel(etiquetaNombre, { exact: true }).fill('SMS');
  await page.getByLabel(etiquetaColumna).fill('telefono');
  await page.getByRole('button', { name: etiquetaGuardar, exact: true }).click();
}

/** La lista de problemas de la pantalla: el resumen que sale con el 400. */
const resumen = (page: Page, idioma: 'es' | 'en' = 'es') =>
  page.getByRole('alert').filter({ hasText: idioma === 'es' ? 'impide guardar' : 'prevents saving' });

/** La fila de la columna 1 de la tabla. */
const filaDeLaPrimera = (page: Page) => page.locator('tr[data-columna]').first();

// ---- Criterio 4 ------------------------------------------------------------------------------------

test.describe('un 400 con variable_desconocida (criterio 4)', () => {
  test('4: la lista de problemas y la columna dicen el texto de la clave, no el detalle del servidor', async ({ page }) => {
    await abrir(page);
    await guardarConProblema(page);

    await expect(resumen(page)).toContainText(TEXTO_CLAVE_ES);
    await expect(resumen(page)).not.toContainText(DETALLE_SERVIDOR);
    // Junto al campo que marca: el error de la expresión de la columna 1.
    await expect(filaDeLaPrimera(page).getByText(TEXTO_CLAVE_ES, { exact: true })).toBeVisible();
    await expect(page.getByText(DETALLE_SERVIDOR)).toHaveCount(0);
  });

  test('4 (al cambiar de idioma): el texto cambia con el idioma, sin volver a guardar', async ({ page }) => {
    await abrir(page);
    await guardarConProblema(page);
    await expect(resumen(page)).toContainText(TEXTO_CLAVE_ES);

    await page.locator('[data-lang="en"]').click();

    await expect(resumen(page, 'en')).toContainText(TEXTO_CLAVE_EN);
    await expect(resumen(page, 'en')).not.toContainText(TEXTO_CLAVE_ES);
    await expect(filaDeLaPrimera(page).getByText(TEXTO_CLAVE_EN, { exact: true })).toBeVisible();
  });

  test('4 (en inglés desde el inicio): el texto sale en inglés, y no el detalle', async ({ page }) => {
    await abrir(page, 'en');
    await guardarConProblema(page, 'en');

    await expect(resumen(page, 'en')).toContainText(TEXTO_CLAVE_EN);
    await expect(resumen(page, 'en')).not.toContainText(DETALLE_SERVIDOR);
    await expect(filaDeLaPrimera(page).getByText(TEXTO_CLAVE_EN, { exact: true })).toBeVisible();
  });
});

// ---- Criterio 5 ------------------------------------------------------------------------------------

test.describe('ningún texto muestra la clave cruda (criterio 5)', () => {
  test('5: tras el 400, en español, no aparece ninguna clave textoEnriquecido.codigo', async ({ page }) => {
    await abrir(page);
    await guardarConProblema(page);
    await expect(resumen(page)).toBeVisible();

    await expect(page.locator('body')).not.toContainText('textoEnriquecido.codigo.');
  });

  test('5: tras el 400, en inglés, no aparece ninguna clave textoEnriquecido.codigo', async ({ page }) => {
    await abrir(page, 'en');
    await guardarConProblema(page, 'en');
    await expect(resumen(page, 'en')).toBeVisible();

    await expect(page.locator('body')).not.toContainText('textoEnriquecido.codigo.');
    await expect(page.locator('body')).not.toContainText('columnas.');
  });
});

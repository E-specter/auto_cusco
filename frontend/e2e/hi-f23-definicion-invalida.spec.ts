/**
 * Aceptación de T-HI-F23, criterio 6 (docs/modulos/herramientas/cortes/T-HI-F23.md), en `/columnas`: un 400 con
 * `definicion_invalida` muestra su `detalle` tal cual, en el campo que marca y en el resumen; sin `detalle`, muestra
 * el texto de la clave `textoEnriquecido.codigo.definicion_invalida`. La clave cruda no aparece en ningún texto.
 *
 * Los criterios 1 a 5 están en `hi-f23-aceptacion.spec.ts` y `tests/nucleo/hi-f23-aceptacion.test.ts`. El 400 lo da la
 * API falsa de definiciones, con el problema en la forma del contrato. Todo es sintético. El texto de la clave está
 * copiado de `es.json`, no leído de él.
 */
import { expect, test, type Page } from '@playwright/test';

import type { components } from '../src/lib/contrato-api';
import { apiVacia, montarApi } from './api-falsa';
import { apiDefiniciones, manejadorDefiniciones } from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) ---------------------

const RUTA = '/columnas';
const ESTADO_INVALIDO = 400;
const NUMERO_COLUMNA = 1;
/** El índice de la columna 1 en el borrador. */
const COLUMNA_PRIMERA = 0;
/** Un problema de la definición (no de una columna): `columna: null`. */
const SIN_COLUMNA = null;

/** Los `detalle` que manda el servidor: distintos al texto de la clave, para que se vea cuál se muestra. */
const DETALLE_COLUMNA = 'Frase del servidor: la columna no tiene nombre';
const DETALLE_DEFINICION = 'Frase del servidor: el nombre de la definición no sirve';
const SIN_DETALLE = '';
/** `textoEnriquecido.codigo.definicion_invalida`, copiado de es.json. */
const TEXTO_CLAVE_ES = 'La columna está mal armada. Revisa los contenidos por segmento y el criterio de segmentación.';
/** Parte de la clave cruda: no debe aparecer en ningún texto de la pantalla. */
const CLAVE_CRUDA = 'textoEnriquecido.codigo.';

type ProblemaTexto = components['schemas']['ProblemaTextoRespuesta'];

/** Un problema de una columna: la columna 1 sin nombre, en la forma del contrato. */
const PROBLEMA_COLUMNA: ProblemaTexto = {
  codigo: 'definicion_invalida',
  detalle: DETALLE_COLUMNA,
  ubicacion: null,
  nombre: null,
  columna: COLUMNA_PRIMERA,
  segmento: null,
  campo: 'nombre',
};

/** Un problema del nombre de la definición: `columna: null`. */
const PROBLEMA_DEFINICION: ProblemaTexto = {
  codigo: 'definicion_invalida',
  detalle: DETALLE_DEFINICION,
  ubicacion: null,
  nombre: null,
  columna: SIN_COLUMNA,
  segmento: null,
  campo: 'nombre',
};

/** El mismo problema de la definición, sin `detalle`. */
const PROBLEMA_DEFINICION_SIN_DETALLE: ProblemaTexto = { ...PROBLEMA_DEFINICION, detalle: SIN_DETALLE };

/** El mismo problema de la columna, sin `detalle`. */
const PROBLEMA_COLUMNA_SIN_DETALLE: ProblemaTexto = { ...PROBLEMA_COLUMNA, detalle: SIN_DETALLE };

// ---- Montaje y pasos -------------------------------------------------------------------------------

/** Monta la API falsa, con el 400 de `problema` al guardar, y abre `/columnas` en español. */
async function abrir(page: Page, problema: ProblemaTexto): Promise<void> {
  const api = apiDefiniciones();
  api.respuestas.crear = [
    { estado: ESTADO_INVALIDO, cuerpo: { detail: 'La definicion no se puede guardar.', problemas: [problema] } },
  ];
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(api)];
  await montarApi(page, base);
  await page.goto(RUTA);
  await expect(page.getByRole('heading', { name: 'Columnas de carga', level: 1 })).toBeVisible();
}

/** Escribe un nombre y una columna, y pulsa «Guardar»: el servidor responde el 400 de `abrir`. */
async function guardarConProblema(page: Page): Promise<void> {
  await page.getByLabel('Nombre', { exact: true }).fill('SMS');
  await page.getByLabel(`Nombre de la columna ${NUMERO_COLUMNA}`).fill('telefono');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
}

/** La lista de problemas de la pantalla: el resumen que sale con el 400. */
const resumen = (page: Page) => page.getByRole('alert').filter({ hasText: 'impide guardar' });

/** La fila de la columna 1 de la tabla. */
const filaDeLaPrimera = (page: Page) => page.locator('tr[data-columna]').first();

/** El mensaje bajo el campo «Nombre» de la definición. */
const errorDelNombreDeLaDefinicion = (page: Page) => page.locator('#cl-nombre-error');

// ---- Criterio 6: con detalle -----------------------------------------------------------------------

test.describe('un 400 definicion_invalida con detalle (criterio 6)', () => {
  test('6: la columna sin nombre muestra su detalle, en su campo y en el resumen, no el texto de la clave', async ({
    page,
  }) => {
    await abrir(page, PROBLEMA_COLUMNA);
    await guardarConProblema(page);

    await expect(filaDeLaPrimera(page).getByText(DETALLE_COLUMNA, { exact: true })).toBeVisible();
    await expect(resumen(page).getByText(DETALLE_COLUMNA, { exact: true })).toBeVisible();
    await expect(resumen(page)).not.toContainText(TEXTO_CLAVE_ES);
  });

  test('6: el nombre de la definición muestra su detalle, en su campo y en el resumen, no el texto de la clave', async ({
    page,
  }) => {
    await abrir(page, PROBLEMA_DEFINICION);
    await guardarConProblema(page);

    await expect(errorDelNombreDeLaDefinicion(page)).toHaveText(DETALLE_DEFINICION);
    await expect(resumen(page).getByText(DETALLE_DEFINICION, { exact: true })).toBeVisible();
    await expect(resumen(page)).not.toContainText(TEXTO_CLAVE_ES);
  });
});

// ---- Criterio 6: sin detalle (cadena vacía) --------------------------------------------------------

test.describe('un 400 definicion_invalida sin detalle (criterio 6)', () => {
  test('6: la columna sin nombre y sin detalle muestra el texto de la clave, en su campo y en el resumen', async ({
    page,
  }) => {
    await abrir(page, PROBLEMA_COLUMNA_SIN_DETALLE);
    await guardarConProblema(page);

    await expect(filaDeLaPrimera(page).getByText(TEXTO_CLAVE_ES, { exact: true })).toBeVisible();
    await expect(resumen(page)).toContainText(TEXTO_CLAVE_ES);
  });

  test('6: el nombre de la definición sin detalle muestra el texto de la clave, en su campo y en el resumen', async ({
    page,
  }) => {
    await abrir(page, PROBLEMA_DEFINICION_SIN_DETALLE);
    await guardarConProblema(page);

    await expect(errorDelNombreDeLaDefinicion(page)).toHaveText(TEXTO_CLAVE_ES);
    await expect(resumen(page)).toContainText(TEXTO_CLAVE_ES);
  });

  test('6 (al editar): sin detalle, al escribir en el nombre de la columna el texto de la clave sigue en su campo', async ({
    page,
  }) => {
    await abrir(page, PROBLEMA_COLUMNA_SIN_DETALLE);
    await guardarConProblema(page);
    await expect(filaDeLaPrimera(page).getByText(TEXTO_CLAVE_ES, { exact: true })).toBeVisible();

    await page.getByLabel(`Nombre de la columna ${NUMERO_COLUMNA}`).fill('telefono2');

    await expect(filaDeLaPrimera(page).getByText(TEXTO_CLAVE_ES, { exact: true })).toBeVisible();
  });});

// ---- Criterio 6: la clave cruda no aparece ---------------------------------------------------------

test.describe('ningún texto muestra la clave cruda (criterio 6)', () => {
  test('6: tras el 400 de la columna, no aparece la clave textoEnriquecido.codigo en la página', async ({ page }) => {
    await abrir(page, PROBLEMA_COLUMNA);
    await guardarConProblema(page);
    await expect(resumen(page)).toBeVisible();

    await expect(page.locator('body')).not.toContainText(CLAVE_CRUDA);
  });

  test('6: tras el 400 del nombre de la definición, no aparece la clave textoEnriquecido.codigo en la página', async ({
    page,
  }) => {
    await abrir(page, PROBLEMA_DEFINICION);
    await guardarConProblema(page);
    await expect(resumen(page)).toBeVisible();

    await expect(page.locator('body')).not.toContainText(CLAVE_CRUDA);
  });
});

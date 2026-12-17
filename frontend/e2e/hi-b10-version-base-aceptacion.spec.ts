/**
 * Aceptacion de T-HI-B10 (fase 1), frontend: el guardado con `version_base` y el `origen` de cada columna, y el
 * 409 `version_desactualizada` (criterios 23 a 29, 32 y 33; docs/motor-texto-enriquecido-interfaz.md §5.1 y §17).
 *
 * Escrita desde el corte y la regla, sin leer la implementacion. Los nombres accesibles que la regla no fija van
 * marcados como SUPUESTO: si uno no coincide, el fallo apunta al selector a confirmar con el dev, no al criterio.
 * La API falsa es la de definiciones: sus respuestas guionadas (`respuestas.guardarVersion`) dan el 409, el 400 y
 * el guardado correcto; `api.pedidos` deja ver el cuerpo que mando la pantalla.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import {
  apiDefiniciones,
  contenidoSintetico,
  definicionFalsa,
  manejadorDefiniciones,
  type ApiFalsaDefiniciones,
  type DefinicionFalsa,
} from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

const RUTA = '/columnas';
const RUTA_VERSIONES = '/definiciones-columnas/1/versiones';
const TITULO_409 = 'Alguien guardó otra versión mientras editabas';
const ANCHO_MOVIL = 360;
const ALTO_MOVIL = 800;
/** Los dos botones del aviso a 360 px ocupan casi todo el ancho del aviso (criterio 33). */
const FRACCION_ANCHO_MINIMA = 0.7;

/** El 409 de §17.1: la base que mando la pantalla y la vigente que hay ahora. */
const conflicto = (versionBase: number, vigente: number) => ({
  estado: 409,
  cuerpo: {
    detail: 'La versión cambió mientras editabas',
    codigo: 'version_desactualizada',
    version_base: versionBase,
    vigente,
  },
});

/** Una definicion con sus columnas (en ese orden) en cada una de sus versiones. */
function definicionCon(nombres: string[], versiones: number, plataforma?: string): DefinicionFalsa {
  const definicion = definicionFalsa({ id: 1, nombre: 'SMS B10', versiones, plataforma: plataforma ?? null });
  const [modelo] = contenidoSintetico().columnas;
  definicion.versiones.forEach((version) => {
    version.contenido.columnas = nombres.map((nombre, orden) => ({ ...modelo, nombre, orden }));
  });
  return definicion;
}

async function abrir(page: Page, api: ApiFalsaDefiniciones, ruta = RUTA): Promise<void> {
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(api)];
  await montarApi(page, base);
  await page.goto(ruta);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel('Definición guardada').selectOption('1');
  await expect(nombreDe(page, 1)).not.toHaveValue('');
}

const nombreDe = (page: Page, numero: number) => page.getByLabel(`Nombre de la columna ${numero}`);
const filaDe = (page: Page, numero: number) => page.locator('[data-filas] > tr[data-columna]').nth(numero - 1);
const botonGuardar = (page: Page) => page.getByRole('button', { name: 'Guardar', exact: true });
const avisoDe = (page: Page) => page.locator('.notice--warning[role="alert"]').filter({ hasText: TITULO_409 });

const pedidosDeVersion = (api: ApiFalsaDefiniciones) =>
  api.pedidos.filter((p) => p.metodo === 'POST' && p.ruta.split('?')[0] === RUTA_VERSIONES);

/** Las columnas del cuerpo enviado, con su origen (SUPUESTO: el cuerpo lleva `columnas` como en el contrato). */
const columnasDe = (cuerpo: unknown) =>
  (cuerpo as { columnas: Array<{ nombre: string; origen?: number | null }> }).columnas;

async function guardar(page: Page, api: ApiFalsaDefiniciones, cuantos: number): Promise<void> {
  await botonGuardar(page).click();
  await expect.poll(() => pedidosDeVersion(api).length).toBe(cuantos);
}

// --- Criterio 23: guardar la vigente sin cambios de estructura -------------------------------------

test('23: guardar sin cambios de estructura manda version_base y el origen de cada columna', async ({ page }) => {
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon(['a', 'b', 'c'], 2));
  await abrir(page, api);

  await nombreDe(page, 2).fill('b2');
  await guardar(page, api, 1);

  const [pedido] = pedidosDeVersion(api);
  expect(pedido.cuerpo).toMatchObject({ version_base: 2 });
  expect(columnasDe(pedido.cuerpo).map((c) => c.origen)).toEqual([0, 1, 2]);
});

// --- Criterio 24: agregar, duplicar, mover y quitar -------------------------------------------------

test('24: agregar una columna manda origen null en la nueva y las demás conservan el suyo', async ({ page }) => {
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon(['a', 'b', 'c'], 2));
  await abrir(page, api);

  await page.getByRole('button', { name: 'Agregar columna', exact: true }).click();
  await nombreDe(page, 4).fill('d');
  await guardar(page, api, 1);

  expect(columnasDe(pedidosDeVersion(api)[0].cuerpo).map((c) => c.origen)).toEqual([0, 1, 2, null]);
});

test('24: duplicar una columna manda origen null en la copia y la original conserva el suyo', async ({ page }) => {
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon(['a', 'b', 'c'], 2));
  await abrir(page, api);

  await filaDe(page, 2).getByRole('button', { name: /Duplicar/ }).click(); // SUPUESTO: nombre accesible
  await guardar(page, api, 1);

  const columnas = columnasDe(pedidosDeVersion(api)[0].cuerpo);
  expect(columnas.filter((c) => c.origen === null)).toHaveLength(1);
  expect(columnas.find((c) => c.origen === 1)?.nombre).toBe('b');
  expect(columnas.map((c) => c.origen).filter((o) => o !== null).sort()).toEqual([0, 1, 2]);
});

test('24: mover una columna conserva su origen', async ({ page }) => {
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon(['a', 'b', 'c'], 2));
  await abrir(page, api);

  await filaDe(page, 2).getByRole('button', { name: /^Subir/ }).click(); // SUPUESTO: nombre accesible
  await guardar(page, api, 1);

  const columnas = columnasDe(pedidosDeVersion(api)[0].cuerpo);
  expect(columnas.map((c) => c.nombre)).toEqual(['b', 'a', 'c']);
  expect(columnas.map((c) => c.origen)).toEqual([1, 0, 2]);
});

test('24: quitar una columna la saca del cuerpo', async ({ page }) => {
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon(['a', 'b', 'c'], 2));
  await abrir(page, api);

  await filaDe(page, 2).getByRole('button', { name: /^Quitar/ }).click(); // SUPUESTO: nombre accesible
  await expect(page.getByRole('dialog')).toBeVisible(); // la columna tiene contenido: pide confirmar
  await page.getByRole('dialog').getByRole('button', { name: /^Quitar/ }).click(); // SUPUESTO
  await guardar(page, api, 1);

  const columnas = columnasDe(pedidosDeVersion(api)[0].cuerpo);
  expect(columnas.map((c) => c.nombre)).toEqual(['a', 'c']);
  expect(columnas.map((c) => c.origen)).toEqual([0, 2]);
});

// --- Criterio 25: «Usar como base» de una versión vieja ---------------------------------------------

test('25: «Usar como base» de una versión vieja manda version_base igual a la vigente y origen null en todas', async ({
  page,
}) => {
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon(['a', 'b'], 3));
  await abrir(page, api);

  await page.getByLabel('Versión', { exact: true }).selectOption('1'); // SUPUESTO: cómo se elige la versión
  await expect(page.locator('.notice--info').filter({ hasText: 'Estás viendo la versión 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Usar como base', exact: true }).click();
  await nombreDe(page, 1).fill('a2');
  await guardar(page, api, 1);

  const pedido = pedidosDeVersion(api)[0];
  expect(pedido.cuerpo).toMatchObject({ version_base: 3 });
  expect(columnasDe(pedido.cuerpo).map((c) => c.origen)).toEqual([null, null]);
});

// --- Criterio 26: el aviso del 409 ------------------------------------------------------------------

test('26: con un 409 aparece el aviso con sus números, el hint del pie y lo editado sigue en pantalla', async ({
  page,
}) => {
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon(['a', 'b'], 2));
  api.respuestas.guardarVersion = [conflicto(2, 3)];
  await abrir(page, api);

  await nombreDe(page, 1).fill('a editada');
  await botonGuardar(page).click();

  const aviso = avisoDe(page);
  await expect(aviso).toBeVisible();
  await expect(aviso).toBeFocused();
  await expect(aviso).toContainText('La vigente ahora es la versión 3');
  await expect(aviso).toContainText('parten de la versión 2');
  await expect(aviso.getByRole('button', { name: 'Guardar los míos como versión 4', exact: true })).toBeVisible();
  await expect(
    aviso.getByRole('button', { name: 'Descartar los míos y abrir la versión 3', exact: true }),
  ).toBeVisible();
  await expect(page.getByText('Al guardar se crea la versión 4; la 3 no cambia')).toBeVisible();
  await expect(nombreDe(page, 1)).toHaveValue('a editada');
  await expect(page.locator('[role="alert"]:visible')).toHaveCount(1);
});

// --- Criterio 27: «Guardar los míos» reintenta con la vigente nueva ---------------------------------

test('27: «Guardar los míos» reintenta con version_base igual a la vigente del 409 y origen null; si choca otra vez, el aviso se actualiza', async ({
  page,
}) => {
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon(['a', 'b'], 2));
  api.respuestas.guardarVersion = [conflicto(2, 3), conflicto(3, 4)];
  await abrir(page, api);
  await nombreDe(page, 1).fill('a editada');
  await botonGuardar(page).click();

  const aviso = avisoDe(page);
  await expect(aviso).toBeVisible();
  await aviso.getByRole('button', { name: 'Guardar los míos como versión 4', exact: true }).click();

  await expect.poll(() => pedidosDeVersion(api).length).toBe(2);
  const reintento = pedidosDeVersion(api)[1];
  expect(reintento.cuerpo).toMatchObject({ version_base: 3 });
  expect(columnasDe(reintento.cuerpo).map((c) => c.origen)).toEqual([null, null]);
  await expect(aviso).toContainText('La vigente ahora es la versión 4');
  await expect(aviso.getByRole('button', { name: 'Guardar los míos como versión 5', exact: true })).toBeVisible();
});

// --- Criterio 28: «Descartar los míos» ---------------------------------------------------------------

test('28: «Descartar los míos» pide confirmar; con «Seguir editando» nada cambia; al confirmar abre la vigente nueva', async ({
  page,
}) => {
  const api = apiDefiniciones();
  const definicion = definicionCon(['a', 'b'], 2);
  api.definiciones.push(definicion);
  api.respuestas.guardarVersion = [conflicto(2, 3)];
  await abrir(page, api);
  // La otra persona guardo la version 3 mientras tanto: es la que se abre al descartar.
  definicion.versiones.push({ ...definicion.versiones[1], numero: 3 });
  await nombreDe(page, 1).fill('a editada');
  await botonGuardar(page).click();

  const aviso = avisoDe(page);
  await expect(aviso).toBeVisible();
  await aviso.getByRole('button', { name: 'Descartar los míos y abrir la versión 3', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Seguir editando', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(aviso).toBeVisible();
  await expect(nombreDe(page, 1)).toHaveValue('a editada');

  await aviso.getByRole('button', { name: 'Descartar los míos y abrir la versión 3', exact: true }).click();
  // El botón de la confirmación es `selector.descartar.confirmar` («Descartar cambios»), no «Descartar».
  await page.getByRole('dialog').getByRole('button', { name: 'Descartar cambios', exact: true }).click();

  await expect(avisoDe(page)).toHaveCount(0);
  await expect(nombreDe(page, 1)).toHaveValue('a');
  await expect(nombreDe(page, 1)).toBeEditable();
  await expect(page.getByLabel('Definición guardada')).toBeFocused();
});

// --- Criterio 29: el aviso se va al guardar bien; nunca dos alertas a la vez -------------------------

test('29: el aviso se va al guardar bien, y nunca hay dos role="alert" a la vez', async ({ page }) => {
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon(['a', 'b'], 2));
  api.respuestas.guardarVersion = [conflicto(2, 3)];
  await abrir(page, api);
  await nombreDe(page, 1).fill('a editada');
  await botonGuardar(page).click();

  const aviso = avisoDe(page);
  await expect(aviso).toBeVisible();
  await expect(page.locator('[role="alert"]:visible')).toHaveCount(1);

  api.respuestas.guardarVersion = []; // el siguiente guardado va bien
  const respuesta = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/versiones'));
  await aviso.getByRole('button', { name: 'Guardar los míos como versión 4', exact: true }).click();
  await respuesta;

  await expect(avisoDe(page)).toHaveCount(0);
});

test('29: si el segundo guardado trae un veto, el aviso se va y queda el resumen de problemas', async ({ page }) => {
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon(['a', 'b'], 2));
  api.respuestas.guardarVersion = [
    conflicto(2, 3),
    {
      estado: 400,
      cuerpo: {
        detail: 'La definición no se puede guardar',
        codigo: 'definicion_invalida',
        problemas: [
          {
            codigo: 'regla_de_la_plataforma',
            detalle: 'Veto de prueba de la plataforma',
            codigo_contexto: 'veto_de_prueba',
            columna: 0,
            segmento: null,
            campo: null,
            ubicacion: null,
            nombre: null,
            parametros: null,
          },
        ],
      },
    },
  ];
  await abrir(page, api);
  await nombreDe(page, 1).fill('a editada');
  await botonGuardar(page).click();
  const aviso = avisoDe(page);
  await expect(aviso).toBeVisible();

  await aviso.getByRole('button', { name: 'Guardar los míos como versión 4', exact: true }).click();

  // El resumen y la cuenta de alertas visibles van primero: con el aviso aún a la vista habría dos (§9.4).
  const resumen = page.getByRole('alert').filter({ hasText: 'Veto de prueba de la plataforma' });
  await expect(resumen).toBeVisible();
  await expect(page.locator('[role="alert"]:visible')).toHaveCount(1);
  await expect(avisoDe(page)).toHaveCount(0);
});

// --- Criterio 32: el 409 no vuelve solo al canal de ?volver= ----------------------------------------

test('32: con un 409 no se vuelve solo al canal de ?volver=', async ({ page }) => {
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon(['a', 'b'], 2));
  api.respuestas.guardarVersion = [conflicto(2, 3)];
  // Un canal que `volverValido` acepta (prefijo /whatsmkt/); con /cartera el volver se ignoraría y la prueba pasaría vacía.
  await abrir(page, api, '/columnas?volver=%2Fwhatsmkt%2Fconfiguracion');
  await nombreDe(page, 1).fill('a editada');
  await botonGuardar(page).click();

  await expect(avisoDe(page)).toBeVisible();
  expect(new URL(page.url()).pathname).toBe(RUTA);
});

// --- Criterio 33: a 360 px, las dos acciones una bajo la otra ----------------------------------------

test('33: a 360 px las dos acciones del aviso van una bajo la otra, a todo el ancho, primero «Guardar los míos»', async ({
  page,
}) => {
  await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon(['a', 'b'], 2));
  api.respuestas.guardarVersion = [conflicto(2, 3)];
  await abrir(page, api);
  await nombreDe(page, 1).fill('a editada');
  await botonGuardar(page).click();

  const aviso = avisoDe(page);
  await expect(aviso).toBeVisible();
  const primera = aviso.getByRole('button', { name: 'Guardar los míos como versión 4', exact: true });
  const segunda = aviso.getByRole('button', { name: 'Descartar los míos y abrir la versión 3', exact: true });
  const cajaPrimera = await primera.boundingBox();
  const cajaSegunda = await segunda.boundingBox();
  const cajaAviso = await aviso.boundingBox();
  expect(cajaPrimera).not.toBeNull();
  expect(cajaSegunda).not.toBeNull();
  expect(cajaAviso).not.toBeNull();
  if (!cajaPrimera || !cajaSegunda || !cajaAviso) return;

  expect(cajaPrimera.y + cajaPrimera.height).toBeLessThanOrEqual(cajaSegunda.y);
  expect(Math.abs(cajaPrimera.width - cajaSegunda.width)).toBeLessThan(1);
  expect(cajaPrimera.width).toBeGreaterThan(cajaAviso.width * FRACCION_ANCHO_MINIMA);
});

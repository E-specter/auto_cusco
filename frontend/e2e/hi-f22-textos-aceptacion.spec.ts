/**
 * Aceptación de T-HI-F22 sobre TextosGuardados (criterios 4 y 28 a 34), en la página de prueba
 * `/pruebas/textos-guardados` con `&antesDeGuardar=si|no|espera|falla`. Reglas: docs/motor-texto-enriquecido-
 * interfaz.md §14.2 y §14.3. El gancho `antesDeGuardar` recibe `{id, nombre, contenido}`; `contenido` es el texto
 * tal como se enviaría (el texto de un contexto plano).
 *
 * La página expone `window.antesDeGuardarPrueba` (una entrada por llamada), `window.resolverAntesDeGuardarPrueba`
 * para el caso `espera` y `window.controladorPrueba` con `abrirTexto`, `hayCambios` y `estado`.
 * Todo es sintético.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import {
  apiTextosGuardados,
  manejadorTextosGuardados,
  textoFalso,
  type ApiFalsaTextosGuardados,
} from './api-falsa-textos-guardados';

test.use({ reducedMotion: 'reduce' });

// ---- Constantes con nombre -------------------------------------------------------------------------

const ID_PREFERIDO = 1;
const ID_COBRANZA = 2;
const VERSIONES_PREFERIDO = 2;
const NINGUNA = 0;
const UNA = 1;
const NOMBRE_NUEVO = 'Recordatorio';
const CONTENIDO_NUEVO = 'Hola, te recordamos tu cuota';
const CONTENIDO_CAMBIADO = 'Hola, cambio';
const VIGENTE_PREFERIDO = 'Hola Preventivo, v2';
const VERSION_VIGENTE_PREFERIDO = 'Versión 2';

// ---- Tipos de la página de prueba ------------------------------------------------------------------

interface LlamadaAntesDeGuardar {
  id: number | null;
  nombre: string;
  contenido: string;
}

interface ControladorTextos {
  abrirTexto(id: number): Promise<void>;
  hayCambios(): boolean;
  estado(): { id: number | null; version: number | null };
}

// ---- Montaje ---------------------------------------------------------------------------------------

async function abrir(page: Page, api: ApiFalsaTextosGuardados, consulta = ''): Promise<void> {
  const base = apiVacia();
  base.manejadores = [manejadorTextosGuardados(api)];
  await montarApi(page, base);
  await page.goto(`/pruebas/textos-guardados${consulta}`);
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
}

/** Dos textos habilitados: «Preventivo» (dos versiones, la 2 vigente) y «Cobranza» (una versión), que va primero. */
function conDosTextos(): ApiFalsaTextosGuardados {
  const api = apiTextosGuardados();
  const preventivo = textoFalso({ id: ID_PREFERIDO, nombre: 'Preventivo', versiones: VERSIONES_PREFERIDO });
  const cobranza = textoFalso({ id: ID_COBRANZA, nombre: 'Cobranza' });
  api.textos.push(preventivo, cobranza);
  return api;
}

// ---- Localizadores ---------------------------------------------------------------------------------

const raiz = (page: Page) => page.locator('#textos-prueba');
const selectorDeTexto = (page: Page) => page.getByLabel('Texto', { exact: true });
const contenido = (page: Page) => page.getByLabel('Contenido', { exact: true });
const guardar = (page: Page) => page.getByRole('button', { name: 'Guardar', exact: true });
const anuncio = (page: Page) => raiz(page).locator('[data-textos-anuncio]');
const dialogoCambios = (page: Page) => page.locator('dialog[data-textos-dialogo="cambios"]');

const pedidosDeEscritura = (api: ApiFalsaTextosGuardados) => api.pedidos.filter((p) => p.metodo === 'POST');

/** Lo que la página registró al llamar `antesDeGuardar`. */
const llamadasAntesDeGuardar = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { antesDeGuardarPrueba: LlamadaAntesDeGuardar[] }).antesDeGuardarPrueba,
  );

/** Resuelve la promesa pendiente del caso `espera`. */
const resolverAntesDeGuardar = (page: Page, valor: boolean) =>
  page.evaluate(
    (v) => (window as unknown as { resolverAntesDeGuardarPrueba(valor: boolean): void }).resolverAntesDeGuardarPrueba(v),
    valor,
  );

/** Los errores de la página: una promesa que nadie captura aparece aquí. */
/** Registra en la página los rechazos de promesa que nadie captura: el «pageerror» de Playwright no los ve. */
async function registrarRechazos(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const rechazos: string[] = [];
    (window as unknown as { rechazosSinCapturar: string[] }).rechazosSinCapturar = rechazos;
    window.addEventListener('unhandledrejection', (evento) => rechazos.push(String(evento.reason)));
  });
}

function rechazosSinCapturar(page: Page): Promise<string[]> {
  return page.evaluate(() => (window as unknown as { rechazosSinCapturar: string[] }).rechazosSinCapturar);
}

function errores(page: Page): string[] {
  const lista: string[] = [];
  page.on('pageerror', (error) => lista.push(error.message));
  return lista;
}

/** Crea un texto nuevo con nombre y contenido, y lo deja listo para guardar. */
async function escribirTextoNuevo(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Nuevo' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill(NOMBRE_NUEVO);
  await contenido(page).fill(CONTENIDO_NUEVO);
}

// ---- Criterio 4: sin el gancho, Guardar escribe y anuncia como hoy --------------------------------

test.describe('sin antesDeGuardar', () => {
  test('Guardar escribe el texto nuevo y anuncia el resultado, como siempre', async ({ page }) => {
    const api = conDosTextos();
    await abrir(page, api);

    await escribirTextoNuevo(page);
    await guardar(page).click();

    await expect(anuncio(page)).toHaveText(`Se creó «${NOMBRE_NUEVO}».`);
    expect(pedidosDeEscritura(api), 'una sola escritura').toHaveLength(UNA);
  });
});

// ---- Criterios 28 y 29: antesDeGuardar se llama con {id, nombre, contenido} ----------------------

test.describe('antesDeGuardar, al pulsar Guardar', () => {
  test('se llama después de las validaciones, con id null y el nombre y el contenido de un texto nuevo', async ({ page }) => {
    const pagina = errores(page);
    await abrir(page, conDosTextos(), '?antesDeGuardar=si');

    await escribirTextoNuevo(page);
    await guardar(page).click();

    await expect.poll(() => llamadasAntesDeGuardar(page)).toEqual([
      { id: null, nombre: NOMBRE_NUEVO, contenido: CONTENIDO_NUEVO },
    ]);
    expect(pagina).toEqual([]);
  });

  test('con un texto guardado, id es el suyo y contenido es el texto que se enviaría', async ({ page }) => {
    await abrir(page, conDosTextos(), '?antesDeGuardar=si');
    await expect(selectorDeTexto(page)).toHaveValue(String(ID_COBRANZA));

    await contenido(page).fill(CONTENIDO_CAMBIADO);
    await guardar(page).click();

    await expect.poll(() => llamadasAntesDeGuardar(page)).toEqual([
      { id: ID_COBRANZA, nombre: 'Cobranza', contenido: CONTENIDO_CAMBIADO },
    ]);
  });

  test('un texto nuevo sin nombre no se le pregunta a la página: «Guardar» sigue como hoy y el backend responde', async ({ page }) => {
    const api = conDosTextos();
    await abrir(page, api, '?antesDeGuardar=si');
    await page.getByRole('button', { name: 'Nuevo' }).click();
    await contenido(page).fill(CONTENIDO_NUEVO);

    // Como hoy: habilitado con contenido. Sin nombre, el componente no llama a la página y deja que el backend lo rechace.
    await expect(guardar(page), 'habilitado como hoy').toBeEnabled();
    await guardar(page).click();
    await expect.poll(() => pedidosDeEscritura(api).length, 'el backend recibe el intento').toBe(UNA);
    await expect(raiz(page).locator('[data-textos-nombre-error]'), 'la respuesta del backend llega a la pantalla').not.toBeEmpty();
    expect(await llamadasAntesDeGuardar(page), 'antesDeGuardar no se llama').toEqual([]);
  });

  test('con true, el componente guarda como siempre y anuncia', async ({ page }) => {
    const api = conDosTextos();
    await abrir(page, api, '?antesDeGuardar=si');

    await escribirTextoNuevo(page);
    await guardar(page).click();

    await expect(anuncio(page)).toHaveText(`Se creó «${NOMBRE_NUEVO}».`);
    expect(pedidosDeEscritura(api), 'la escritura ocurre').toHaveLength(UNA);
  });
});

// ---- Criterio 30: con false no escribe y no anuncia ------------------------------------------------

test('con false, no hay ninguna petición de escritura y no se anuncia nada', async ({ page }) => {
  const api = conDosTextos();
  await abrir(page, api, '?antesDeGuardar=no');

  await escribirTextoNuevo(page);
  await guardar(page).click();
  // Se espera a que la página haya recibido la respuesta antes de afirmar la ausencia.
  await expect.poll(() => llamadasAntesDeGuardar(page)).toHaveLength(UNA);

  expect(pedidosDeEscritura(api), 'ninguna escritura').toHaveLength(NINGUNA);
  await expect(anuncio(page)).toBeEmpty();
});

// ---- Criterio 31: mientras la promesa no se resuelve, Guardar está ocupado -------------------------

test('mientras la promesa no se resuelve, Guardar tiene aria-busy y está inactivo; al resolverse, guarda', async ({ page }) => {
  const api = conDosTextos();
  await abrir(page, api, '?antesDeGuardar=espera');

  await escribirTextoNuevo(page);
  await guardar(page).click();
  await expect(guardar(page), 'ocupado mientras espera').toHaveAttribute('aria-busy', 'true');
  await expect(guardar(page)).toBeDisabled();
  expect(pedidosDeEscritura(api), 'nada escrito todavía').toHaveLength(NINGUNA);

  await resolverAntesDeGuardar(page, true);
  await expect.poll(() => pedidosDeEscritura(api).length, 'guarda al resolverse en true').toBe(UNA);
  await expect(guardar(page)).not.toHaveAttribute('aria-busy', 'true');
});

// ---- Criterio 32: si la promesa se rechaza, no escribe, no muestra nada y deja de estar ocupado ----

test('si la promesa se rechaza, no escribe, no anuncia y Guardar deja de estar ocupado', async ({ page }) => {
  const api = conDosTextos();
  const pagina = errores(page);
  await registrarRechazos(page);
  await abrir(page, api, '?antesDeGuardar=falla');

  await escribirTextoNuevo(page);
  await guardar(page).click();
  await expect.poll(() => llamadasAntesDeGuardar(page)).toHaveLength(UNA);

  expect(pedidosDeEscritura(api), 'ninguna escritura').toHaveLength(NINGUNA);
  await expect(anuncio(page)).toBeEmpty();
  await expect(guardar(page)).not.toHaveAttribute('aria-busy', 'true');
  await expect(guardar(page)).toBeEnabled();
  expect(pagina, 'no hay error de página').toEqual([]);
  // El «unhandledrejection» llega en una tarea posterior al cambio de estado: se espera un ciclo antes de leer la lista.
  await page.evaluate(() => new Promise<void>((resolver) => setTimeout(resolver, 0)));
  expect(await rechazosSinCapturar(page), 'el rechazo lo captura el componente, no queda sin capturar').toEqual([]);
});

// ---- Criterios 33 y 34: abrirTexto ----------------------------------------------------------------

test.describe('abrirTexto', () => {
  test('abre el texto en su versión vigente, sin cambios pendientes y sin pedir confirmación', async ({ page }) => {
    await abrir(page, conDosTextos());
    await contenido(page).fill(CONTENIDO_CAMBIADO);
    expect(await page.evaluate(() => (window as unknown as { controladorPrueba: ControladorTextos }).controladorPrueba.hayCambios())).toBe(true);

    await page.evaluate((id) => (window as unknown as { controladorPrueba: ControladorTextos }).controladorPrueba.abrirTexto(id), ID_PREFERIDO);

    await expect(selectorDeTexto(page)).toHaveValue(String(ID_PREFERIDO));
    await expect(contenido(page)).toHaveValue(VIGENTE_PREFERIDO);
    await expect(raiz(page).locator('[data-textos-version]')).toHaveText(VERSION_VIGENTE_PREFERIDO);
    await expect(dialogoCambios(page), 'sin la confirmación de descartar').not.toHaveAttribute('open');
    expect(await page.evaluate(() => (window as unknown as { controladorPrueba: ControladorTextos }).controladorPrueba.hayCambios())).toBe(false);
  });

  test('después de abrirTexto, el foco queda en el select «Texto» y no se anuncia nada', async ({ page }) => {
    await abrir(page, conDosTextos());
    await page.evaluate((id) => (window as unknown as { controladorPrueba: ControladorTextos }).controladorPrueba.abrirTexto(id), ID_PREFERIDO);

    await expect(selectorDeTexto(page)).toBeFocused();
    await expect(anuncio(page)).toBeEmpty();
  });
});

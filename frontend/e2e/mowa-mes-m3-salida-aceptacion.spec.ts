/**
 * M-3, salir con cambios (T-MM-F21): los enlaces propios de la pantalla piden confirmar con el diálogo de siempre; la
 * pregunta del navegador (`beforeunload`) solo sale al recargar o al irse por la barra, y el índice, el pie y los
 * clics con modificador no preguntan. Criterios 21 a 25 de `docs/modulos/mowa_mes/cortes/M-3.md`.
 *
 * Dos cosas distintas, y las pruebas las separan: el diálogo propio es un `<dialog>` abierto en la página (se mira con
 * `[open]`); la pregunta del navegador llega como evento `dialog` de Playwright, y solo sale tras un gesto previo del
 * usuario en la página, así que cada prueba de `beforeunload` hace clic antes de salir. Teléfonos sintéticos (900000xxx).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { versionV2Sintetica } from './api-falsa-speech-v2';
import {
  abrir,
  campo,
  dialogoDeSalida,
  enlaceIndice,
  enlaceVuelta,
  enlacesDeHerramientas,
  escribirEnSegmento,
  estadoDe,
  editorDelSegmento,
  PLANTILLA_NUEVA,
  RUTA,
  segmentos,
  selectorDeVersion,
  TEXTOS,
  titulo,
  vigilarPreguntas,
  pedidos,
  type Panel,
} from './mowa-mes-m3-apoyo';

const NUEVO_LIMITE = '2400000';
/** Un cambio en cada panel, y uno solo en el nombre de la versión que se edita: es parte del speech (`mowa-mes-interfaz.md` §0.3). */
type Caso = Panel | 'nombre';
const CASOS_CON_CAMBIOS: Caso[] = ['speech', 'plantilla', 'limites', 'nombre'];
const NOMBRE_NUEVO = 'Speech 2 corregido';
const MODIFICADORES_OTRA_PESTANA = ['Control', 'Shift', 'Alt'] as const;
/** Cuánto se espera una pestaña o ventana nueva tras un clic con modificador. */
const ESPERA_NUEVA_PESTANA = 3000;
const CON_BEFOREUNLOAD = ['beforeunload'];

/** El diálogo propio, si está abierto. */
const dialogoAbierto = (page: Page): Locator => page.locator('dialog[data-dialog="descartar"][open]');

/** Escribe un cambio en el panel, de modo que su pie tiene cambios sin guardar. */
async function cambiar(page: Page, p: Caso): Promise<void> {
  if (p === 'speech') await escribirEnSegmento(page);
  else if (p === 'plantilla') await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
  else if (p === 'nombre') await page.locator('#mm-speech-nombre').fill(NOMBRE_NUEVO);
  else await campo(page, 'limite').fill(NUEVO_LIMITE);
}

/** Lo escrito en el panel sigue como se escribió. */
async function loEscritoSigue(page: Page, p: Caso): Promise<void> {
  if (p === 'speech') await expect(editorDelSegmento(page)).toHaveValue(/pague ya/);
  else if (p === 'plantilla') await expect(campo(page, 'plantilla')).toHaveValue(PLANTILLA_NUEVA);
  else if (p === 'nombre') await expect(page.locator('#mm-speech-nombre')).toHaveValue(NOMBRE_NUEVO);
  else await expect(campo(page, 'limite')).toHaveValue(NUEVO_LIMITE);
}

/** Todos los enlaces propios de la pantalla: los tres del aviso, los del WhatsApp que falta, y el de la vuelta. */
async function enlacesPropios(page: Page): Promise<Locator[]> {
  const lista = [...(await enlacesDeHerramientas(page).all())];
  for (const alternativo of [page.locator('[data-sin-whatsapp] a'), page.locator('[data-speech-falta-whatsapp] a'), enlaceVuelta(page)]) {
    if ((await alternativo.count()) > 0) lista.push(alternativo.first());
  }
  return lista;
}

/** Abre la pantalla con todos los enlaces propios visibles: sin número compartido, speech v2 y vuelta a Datos de contacto. */
async function abrirConTodosLosEnlaces(page: Page) {
  const contexto = await abrir(page, {
    ruta: '?volver=/contacto',
    ajustar: (api) => {
      api.contacto = { whatsapp: null };
      api.versiones.push(versionV2Sintetica(api.versiones[0]));
    },
  });
  await selectorDeVersion(page).selectOption({ label: 'Speech v2' });
  return contexto;
}

// ---- Criterio 21 ------------------------------------------------------------------------------------------------

CASOS_CON_CAMBIOS.forEach((p) => {
  const etiqueta = p === 'nombre' ? 'el nombre de la versión' : p;
  test(`criterio 21: con un cambio en ${etiqueta}, cada enlace propio abre el diálogo; «Seguir editando» y Escape se quedan, con lo escrito y el foco en el enlace`, async ({ page }) => {
    await abrirConTodosLosEnlaces(page);
    await cambiar(page, p);

    const enlaces = await enlacesPropios(page);
    expect(enlaces.length, 'tres del aviso, dos del WhatsApp y la vuelta').toBe(6);

    await enlaces.reduce<Promise<void>>(async (previo, enlace, indice) => {
      await previo;
      await enlace.click();

      await expect(dialogoDeSalida(page)).toBeVisible();
      await expect(page.getByRole('dialog', { name: TEXTOS.es.dialogoTitulo })).toBeVisible();
      expect(new URL(page.url()).pathname).toBe(RUTA);

      if (indice === 0) {
        await page.keyboard.press('Escape');
      } else {
        await dialogoDeSalida(page).getByRole('button', { name: TEXTOS.es.dialogoMantener, exact: true }).click();
      }

      await expect(dialogoDeSalida(page)).toBeHidden();
      await expect(enlace).toBeFocused();
      expect(new URL(page.url()).pathname).toBe(RUTA);
      await loEscritoSigue(page, p);
    }, Promise.resolve());
  });
});

// ---- Criterio 22 ------------------------------------------------------------------------------------------------

test('criterio 22: «Descartar cambios» sale al destino sin una segunda pregunta del navegador, y no guarda nada', async ({ page }) => {
  const preguntas = vigilarPreguntas(page);
  const { api } = await abrir(page);
  await campo(page, 'limite').fill(NUEVO_LIMITE);

  await page.locator('[data-herramientas] a[href^="/supervisores?"]').click();
  await expect(dialogoDeSalida(page)).toBeVisible();
  await dialogoDeSalida(page).locator('[data-descartar-si]').click();

  await page.waitForURL((url) => url.pathname === '/supervisores');
  expect(preguntas).toEqual([]);
  expect(pedidos(api, 'PUT')).toHaveLength(0);
});

// ---- Criterio 23 ------------------------------------------------------------------------------------------------

test('criterio 23: sin cambios, el enlace sale directo, sin ninguna pregunta', async ({ page }) => {
  const preguntas = vigilarPreguntas(page);
  await abrir(page, { ruta: '?volver=/contacto' });

  await enlaceVuelta(page).click();

  await page.waitForURL((url) => url.pathname === '/contacto');
  await expect(dialogoAbierto(page)).toHaveCount(0);
  expect(preguntas).toEqual([]);
});

test('criterio 23: después de guardar, tampoco pregunta: el enlace sale directo y recargar no pregunta', async ({ page }) => {
  const preguntas = vigilarPreguntas(page);
  const { api } = await abrir(page, { ruta: '?volver=/contacto' });

  await campo(page, 'limite').fill(NUEVO_LIMITE);
  await campo(page, 'limite').click();
  await page.locator('[data-limites-guardar]').click();
  await expect.poll(() => pedidos(api, 'PUT').length).toBe(1);
  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.guardado);

  await page.reload();
  await expect(campo(page, 'limite')).toHaveValue(NUEVO_LIMITE);
  await enlaceVuelta(page).click();

  await page.waitForURL((url) => url.pathname === '/contacto');
  await expect(dialogoAbierto(page)).toHaveCount(0);
  expect(preguntas).toEqual([]);
});

// ---- Criterio 24 ------------------------------------------------------------------------------------------------

test('criterio 24: con cambios, recargar dispara beforeunload; la pantalla se queda y lo escrito sigue', async ({ page }) => {
  const preguntas = vigilarPreguntas(page);
  await abrir(page);
  await campo(page, 'limite').fill(NUEVO_LIMITE);
  await campo(page, 'limite').click();

  await page.evaluate(() => location.reload()).catch(() => undefined);

  await expect.poll(() => preguntas).toEqual(CON_BEFOREUNLOAD);
  await expect(campo(page, 'limite')).toHaveValue(NUEVO_LIMITE);
});

test('criterio 24: irse por la barra del navegador también dispara beforeunload', async ({ page }) => {
  const preguntas = vigilarPreguntas(page);
  await abrir(page);
  await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
  await campo(page, 'plantilla').click();

  await page.evaluate(() => {
    location.assign('/supervisores');
  }).catch(() => undefined);

  await expect.poll(() => preguntas).toEqual(CON_BEFOREUNLOAD);
  await expect(campo(page, 'plantilla')).toHaveValue(PLANTILLA_NUEVA);
});

test('criterio 24: en el speech vale desde la primera tecla, con la versión 2 abierta para editar', async ({ page }) => {
  const preguntas = vigilarPreguntas(page);
  await abrir(page, { ajustar: (api) => void api.versiones.push(versionV2Sintetica(api.versiones[0])) });
  await selectorDeVersion(page).selectOption({ label: 'Speech v2' });
  await expect(segmentos(page)).toHaveCount(6);

  await segmentos(page).nth(2).click();
  await editorDelSegmento(page).pressSequentially('x');
  await page.evaluate(() => location.reload()).catch(() => undefined);

  await expect.poll(() => preguntas).toEqual(CON_BEFOREUNLOAD);
});

test('criterio 24: con un cambio solo en el nombre de una versión que se edita, recargar dispara beforeunload', async ({ page }) => {
  const preguntas = vigilarPreguntas(page);
  await abrir(page, { ajustar: (api) => void api.versiones.push(versionV2Sintetica(api.versiones[0])) });
  await selectorDeVersion(page).selectOption({ label: 'Speech v2' });
  await expect(segmentos(page)).toHaveCount(6);

  await page.locator('#mm-speech-nombre').fill(NOMBRE_NUEVO);
  await page.locator('#mm-speech-nombre').click();
  await page.evaluate(() => location.reload()).catch(() => undefined);

  await expect.poll(() => preguntas).toEqual(CON_BEFOREUNLOAD);
});

test('criterio 24: después de «Seguir editando», la pantalla sigue preguntando al recargar', async ({ page }) => {
  const preguntas = vigilarPreguntas(page);
  await abrirConTodosLosEnlaces(page);
  await campo(page, 'limite').fill(NUEVO_LIMITE);

  await enlacesDeHerramientas(page).first().click();
  await expect(dialogoDeSalida(page)).toBeVisible();
  await dialogoDeSalida(page).getByRole('button', { name: TEXTOS.es.dialogoMantener, exact: true }).click();
  await expect(dialogoDeSalida(page)).toBeHidden();
  await expect(campo(page, 'limite')).toHaveValue(NUEVO_LIMITE);
  expect(preguntas).toEqual([]);

  await page.evaluate(() => location.reload()).catch(() => undefined);

  await expect.poll(() => preguntas).toEqual(CON_BEFOREUNLOAD);
});

// ---- Criterio 25 ------------------------------------------------------------------------------------------------

test('criterio 25: un enlace del índice lleva el foco a su título y no pregunta; la página sigue protegida', async ({ page }) => {
  const preguntas = vigilarPreguntas(page);
  await abrir(page);
  await campo(page, 'limite').fill(NUEVO_LIMITE);

  await enlaceIndice(page, 'speech').click();

  await expect(titulo(page, 'speech')).toBeFocused();
  await expect(dialogoAbierto(page)).toHaveCount(0);
  expect(preguntas).toEqual([]);

  await page.evaluate(() => location.reload()).catch(() => undefined);
  await expect.poll(() => preguntas).toEqual(CON_BEFOREUNLOAD);
});

test('criterio 25: el enlace «Hay otro panel con cambios sin guardar» lleva al título del otro y no pregunta', async ({ page }) => {
  const preguntas = vigilarPreguntas(page);
  await abrir(page);
  await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
  await campo(page, 'limite').fill(NUEVO_LIMITE);

  await estadoDe(page, 'plantilla').getByRole('link', { name: TEXTOS.es.otroPanel, exact: true }).click();

  await expect(titulo(page, 'limites')).toBeFocused();
  await expect(dialogoAbierto(page)).toHaveCount(0);
  expect(preguntas).toEqual([]);
});

test('criterio 25: un clic con Ctrl, Mayús o Alt en un enlace propio no abre el diálogo ni pregunta, y la página sigue protegida', async ({ page }) => {
  const preguntas = vigilarPreguntas(page);
  await abrir(page);
  await campo(page, 'limite').fill(NUEVO_LIMITE);
  const enlace = page.locator('[data-herramientas] a[href^="/supervisores?"]');

  await MODIFICADORES_OTRA_PESTANA.reduce<Promise<void>>(async (previo, modificador) => {
    await previo;
    const nuevaPagina = page.context().waitForEvent('page', { timeout: ESPERA_NUEVA_PESTANA }).catch(() => null);
    await enlace.click({ modifiers: [modificador] });
    const pagina = await nuevaPagina;
    if (pagina) await pagina.close();

    await expect(dialogoAbierto(page), `con ${modificador} no se abre el diálogo`).toHaveCount(0);
    await expect(campo(page, 'limite')).toHaveValue(NUEVO_LIMITE);
  }, Promise.resolve());

  // Ninguno de los tres sale de esta pestaña: el navegador no pregunta.
  expect(preguntas).toEqual([]);

  await page.evaluate(() => location.reload()).catch(() => undefined);
  await expect.poll(() => preguntas).toEqual(CON_BEFOREUNLOAD);
});

test('criterio 25: un clic con Meta en un enlace propio no abre el diálogo; en Windows sale en la misma pestaña, y ahí pregunta el navegador', async ({ page }) => {
  const preguntas = vigilarPreguntas(page);
  await abrir(page);
  await campo(page, 'limite').fill(NUEVO_LIMITE);

  await page.locator('[data-herramientas] a[href^="/supervisores?"]').click({ modifiers: ['Meta'] });

  // Su pregunta es la del navegador (`beforeunload`), no el diálogo propio. La respuesta de la prueba la descarta: se queda.
  await expect.poll(() => preguntas).toEqual(CON_BEFOREUNLOAD);
  await expect(dialogoAbierto(page)).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe(RUTA);
  await expect(campo(page, 'limite')).toHaveValue(NUEVO_LIMITE);
});

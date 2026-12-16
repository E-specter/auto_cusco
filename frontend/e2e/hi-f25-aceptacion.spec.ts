/**
 * Aceptación de T-HI-F25 (docs/modulos/herramientas/cortes/T-HI-F25.md), criterios 1 a 7, sobre la página de prueba
 * `/pruebas/textos-guardados`. El nombre vacío (o de más de `{max}` caracteres) de un texto nuevo dice
 * `textosGuardados.nombreInvalido` junto al nombre, y no la frase general de `texto_guardado_invalido`.
 *
 * Premisa comprobada: el guardado sin nombre sí llega al servidor. `guardar()` no lo frena en el cliente cuando hay
 * contenido escrito (`hayCambios`), y manda el nombre tal cual, vacío o con espacios. El 400 lo arma la API falsa
 * (`api-falsa-textos-guardados.ts`) con `campo: 'nombre'`, como el backend.
 *
 * Todo es sintético: nombres, textos y respuestas inventados. Los textos esperados se leen de `es.json` y `en.json`
 * a mano, para que la prueba no dependa del diccionario que está probando.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import {
  apiTextosGuardados,
  CONTEXTO_PLANO,
  manejadorTextosGuardados,
  textoFalso,
  type ApiFalsaTextosGuardados,
} from './api-falsa-textos-guardados';

test.use({ reducedMotion: 'reduce' });

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) ---------------------

/** El mismo largo máximo que el renombrar (`LARGO_MAXIMO_NOMBRE` de la API falsa, 120 caracteres). */
const LARGO_MAXIMO = 120;
/** Un nombre de `{max} + 1` caracteres: el backend lo rechaza con `campo: 'nombre'`. */
const LARGO_PASADO = LARGO_MAXIMO + 1;
/** El tope del contenido de la API falsa (200 caracteres): pasarlo da un problema de contenido. */
const LARGO_TEXTO = 200;
const LARGO_TEXTO_PASADO = LARGO_TEXTO + 1;
const NOMBRE_VALIDO = 'Recordatorio';
const CONTENIDO_VALIDO = 'Hola {nombre}, tu cuota vence pronto.';
const SOLO_ESPACIOS = '   ';
const RUTA_API = '/textos-guardados';

// ---- Textos esperados (copiados de es.json y en.json, no leídos de ellos) ------------------------

const NOMBRE_INVALIDO_ES = `Escribe un nombre de 1 a ${LARGO_MAXIMO} caracteres.`;
const NOMBRE_INVALIDO_EN = `Enter a name of 1 to ${LARGO_MAXIMO} characters.`;
const FRASE_GENERAL_ES = 'El texto no se puede guardar. Revisa el nombre y el contenido marcados.';
const FRASE_GENERAL_EN = 'The text cannot be saved. Check the name and the content that are marked.';
/** `textoEnriquecido.codigo.expresion_invalida`: lo que el texto plano vacío recibe del servidor. */
const CONTENIDO_VACIO_ES = 'El texto no tiene una forma válida. Quita la pieza marcada y vuelve a armarla.';
/** `textoEnriquecido.codigo.limite_excedido`: el contenido que pasa de 200 caracteres. */
const CONTENIDO_LARGO_ES = 'El texto es demasiado grande. Acórtalo o divídelo en partes más cortas.';

// ---- Montaje y localizadores -----------------------------------------------------------------------

/** Monta la API falsa y abre la página de prueba; `idioma` fija el idioma antes de cargar. */
async function abrir(page: Page, api: ApiFalsaTextosGuardados, idioma: 'es' | 'en' = 'es'): Promise<ApiFalsaTextosGuardados> {
  if (idioma === 'en') {
    await page.addInitScript(() => {
      localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' }));
    });
  }
  const base = apiVacia();
  base.manejadores = [manejadorTextosGuardados(api)];
  await montarApi(page, base);
  await page.goto('/pruebas/textos-guardados');
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
  return api;
}

const nombre = (page: Page, idioma: 'es' | 'en' = 'es') => page.getByLabel(idioma === 'es' ? 'Nombre' : 'Name', { exact: true });
const contenido = (page: Page) => page.getByLabel('Contenido', { exact: true });
const guardar = (page: Page, idioma: 'es' | 'en' = 'es') => page.getByRole('button', { name: idioma === 'es' ? 'Guardar' : 'Save', exact: true });
const errorDelNombre = (page: Page) => page.locator('[data-textos-nombre-error]');
const problemas = (page: Page) => page.locator('[data-textos-problemas]');

/** Los pedidos `POST /textos-guardados` (crear) que hizo la página, con su cuerpo. */
const creaciones = (api: ApiFalsaTextosGuardados) =>
  api.pedidos.filter((p) => p.metodo === 'POST' && p.ruta.split('?')[0] === RUTA_API);

/** Escribe un texto nuevo con el nombre dado; con `contenido` escrito el botón «Guardar» queda activo. */
async function escribirNuevo(page: Page, nombreEscrito: string, contenidoEscrito: string, idioma: 'es' | 'en' = 'es'): Promise<void> {
  await nombre(page, idioma).fill(nombreEscrito);
  await contenido(page).fill(contenidoEscrito);
  await expect(guardar(page, idioma)).toBeEnabled();
  await guardar(page, idioma).click();
}

// ---- Criterios 1 y 3: nombre vacío o de solo espacios ----------------------------------------------

test.describe('nombre vacío de un texto nuevo (criterios 1 y 3)', () => {
  test('1: con el nombre vacío, dice cuántos caracteres caben junto al nombre, y el foco queda en él', async ({ page }) => {
    const api = await abrir(page, apiTextosGuardados());
    await contenido(page).fill(CONTENIDO_VALIDO);
    await expect(guardar(page)).toBeEnabled();

    await guardar(page).click();

    await expect(errorDelNombre(page)).toHaveText(NOMBRE_INVALIDO_ES);
    await expect(nombre(page)).toHaveAttribute('aria-invalid', 'true');
    // Asociado al campo: su id va en `aria-describedby` del nombre.
    const idDelError = await errorDelNombre(page).getAttribute('id');
    const descritoPor = ((await nombre(page).getAttribute('aria-describedby')) ?? '').split(' ');
    expect(descritoPor).toContain(idDelError);
    await expect(nombre(page)).toBeFocused();
    // Criterio 3: no aparece la frase general.
    await expect(page.locator('body')).not.toContainText(FRASE_GENERAL_ES);
    // Premisa: el pedido llegó al servidor con el nombre vacío.
    expect(creaciones(api)).toHaveLength(1);
    expect(creaciones(api)[0].cuerpo).toMatchObject({ nombre: '' });
  });

  test('1 (solo espacios): un nombre de solo espacios cuenta como vacío y dice lo mismo', async ({ page }) => {
    const api = await abrir(page, apiTextosGuardados());
    await escribirNuevo(page, SOLO_ESPACIOS, CONTENIDO_VALIDO);

    await expect(errorDelNombre(page)).toHaveText(NOMBRE_INVALIDO_ES);
    await expect(nombre(page)).toBeFocused();
    await expect(page.locator('body')).not.toContainText(FRASE_GENERAL_ES);
    expect(creaciones(api)[0].cuerpo).toMatchObject({ nombre: SOLO_ESPACIOS });
  });
});

// ---- Criterios 2 y 3: nombre de más de {max} caracteres ----------------------------------------------

test.describe('nombre de más de {max} caracteres (criterios 2 y 3)', () => {
  test('2: con {max} + 1 caracteres, el servidor lo rechaza en el nombre y se dice lo mismo, sin la frase general', async ({ page }) => {
    const api = await abrir(page, apiTextosGuardados());
    await escribirNuevo(page, 'N'.repeat(LARGO_PASADO), CONTENIDO_VALIDO);

    await expect(errorDelNombre(page)).toHaveText(NOMBRE_INVALIDO_ES);
    await expect(nombre(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(nombre(page)).toBeFocused();
    await expect(page.locator('body')).not.toContainText(FRASE_GENERAL_ES);
    expect(creaciones(api)[0].cuerpo).toMatchObject({ nombre: 'N'.repeat(LARGO_PASADO) });
  });
});

// ---- Criterio 4: el servidor rechaza solo el contenido -----------------------------------------------

test.describe('rechazo solo del contenido (criterio 4)', () => {
  test('4: con el nombre bien y el contenido vacío, el nombre no lleva error y el contenido lo dice en el editor', async ({ page }) => {
    await abrir(page, apiTextosGuardados());
    await escribirNuevo(page, NOMBRE_VALIDO, SOLO_ESPACIOS);

    await expect(problemas(page)).toBeVisible();
    await expect(problemas(page)).toContainText(CONTENIDO_VACIO_ES);
    await expect(errorDelNombre(page)).toBeEmpty();
    await expect(nombre(page)).not.toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('body')).not.toContainText(NOMBRE_INVALIDO_ES);
    // Corregido en la fase 2 (8de6541 ya no la muestra): un rechazo solo del contenido no lleva la frase general ni
    // ningún mensaje general; los problemas quedan en el editor.
    await expect(page.locator('body')).not.toContainText(FRASE_GENERAL_ES);
    await expect(page.locator('[data-textos-error]')).toBeEmpty();
  });
});

// ---- Criterio 5: el nombre y el contenido a la vez ---------------------------------------------------

test.describe('nombre y contenido rechazados a la vez (criterio 5)', () => {
  test('5: el nombre lleva nombreInvalido y el contenido, lo de hoy', async ({ page }) => {
    await abrir(page, apiTextosGuardados());
    await escribirNuevo(page, 'N'.repeat(LARGO_PASADO), 'x'.repeat(LARGO_TEXTO_PASADO));

    await expect(errorDelNombre(page)).toHaveText(NOMBRE_INVALIDO_ES);
    await expect(nombre(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(problemas(page)).toContainText(CONTENIDO_LARGO_ES);
    await expect(page.locator('body')).not.toContainText(FRASE_GENERAL_ES);
  });
});

// ---- Criterio 6: el renombrar sigue igual ------------------------------------------------------------

test.describe('renombrar (criterio 6)', () => {
  test('6: el renombrar con un nombre de más de {max} caracteres sigue diciendo nombreInvalido en su diálogo', async ({ page }) => {
    const api = apiTextosGuardados();
    api.textos.push(textoFalso({ id: 1, nombre: 'Preventivo', contexto: CONTEXTO_PLANO }));
    await abrir(page, api);

    await page.getByRole('button', { name: 'Renombrar «Preventivo»' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Renombrar «Preventivo»' });
    await expect(dialogo).toBeVisible();
    await dialogo.getByLabel('Nombre nuevo').fill('N'.repeat(LARGO_PASADO));
    await dialogo.getByRole('button', { name: 'Renombrar' }).click();

    await expect(dialogo.getByText(NOMBRE_INVALIDO_ES)).toBeVisible();
    await expect(dialogo.getByLabel('Nombre nuevo')).toHaveAttribute('aria-invalid', 'true');
    // Renombrar no crea versión.
    expect(api.textos[0].versiones).toHaveLength(1);
  });
});

// ---- Criterio 7: en inglés, el texto de en.json ------------------------------------------------------

test.describe('en inglés (criterio 7)', () => {
  test('7: con el nombre vacío, el texto sale en inglés, y la frase general tampoco', async ({ page }) => {
    await abrir(page, apiTextosGuardados(), 'en');
    await escribirNuevo(page, '', CONTENIDO_VALIDO, 'en');

    await expect(errorDelNombre(page)).toHaveText(NOMBRE_INVALIDO_EN);
    await expect(nombre(page, 'en')).toBeFocused();
    await expect(page.locator('body')).not.toContainText(FRASE_GENERAL_EN);
    await expect(page.locator('body')).not.toContainText('textosGuardados.');
    await expect(page.locator('body')).not.toContainText('textoEnriquecido.codigo.');
  });
});

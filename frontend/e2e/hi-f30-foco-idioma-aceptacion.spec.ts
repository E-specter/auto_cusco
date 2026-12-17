/**
 * Aceptación de T-HI-F30 (docs/modulos/herramientas/cortes/T-HI-F30.md), criterios 7 a 9: el foco al cambiar de idioma
 * con el panel de una pieza abierto. Corre sobre la página de prueba del editor (`/pruebas/editor-texto`), que lleva el
 * Shell con los botones de idioma de la cabecera, como hace `hi-f24-aceptacion.spec.ts`.
 *
 * El cambio de idioma se dispara con `click()` por DOM sobre `[data-lang]`, que es el mismo manejador del Shell y el
 * mismo `setLanguage` (y por tanto el mismo `languagechange`). Un clic del ratón mueve el foco al botón antes de que
 * llegue el evento, y entonces la prueba no mediría lo que se quiere medir: el foco que estaba en el panel.
 *
 * Lo que se afirma del foco en el criterio 7 es que queda en el mismo control, por su nombre en el idioma nuevo, por su
 * lugar entre los de su tipo y por su valor. Solo «no cayó a body» no basta.
 *
 * Todo es sintético.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

test.use({ reducedMotion: 'reduce' });

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) ---------------------

const OCHO = 8;
const CINCO = 5;
const DOS = 2;

/** Una pieza con una función de texto: el panel tiene un campo de texto («Cantidad de caracteres») y un botón. */
const UNA_FUNCION = {
  nodos: [
    { tipo: 'texto', valor: 'Hola ' },
    { tipo: 'variable', nombre: 'titular', funciones: [{ nombre: 'primeros', args: [OCHO] }] },
    { tipo: 'texto', valor: '.' },
  ],
};

/** Dos funciones del mismo tipo: dos campos de texto con el mismo nombre, y el foco va en el segundo. */
const DOS_DEL_MISMO_TIPO = {
  nodos: [
    { tipo: 'texto', valor: 'Hola ' },
    {
      tipo: 'variable',
      nombre: 'titular',
      funciones: [
        { nombre: 'primeros', args: [OCHO] },
        { nombre: 'primeros', args: [CINCO] },
      ],
    },
    { tipo: 'texto', valor: '.' },
  ],
};

/** Una fecha con «Sumar días» cuyo argumento es una variable: el parámetro es una lista (un `select`). */
const LISTA = {
  nodos: [
    { tipo: 'texto', valor: 'Vence el ' },
    {
      tipo: 'variable',
      nombre: 'fecha_vencimiento_cuota',
      funciones: [{ nombre: 'sumar_dias', args: [{ variable: 'saldo_capital_pendiente' }] }],
    },
    { tipo: 'texto', valor: '.' },
  ],
};

// ---- Montaje y localizadores -----------------------------------------------------------------------

/** Abre la página de prueba en español, con tema claro, y espera a que el editor esté montado. */
async function abrir(page: Page, expresion: unknown): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: 'es' }));
  });
  const api = apiVacia();
  api.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia())];
  await montarApi(page, api);
  await page.goto(`/pruebas/editor-texto?componente=editor&expresion=${encodeURIComponent(JSON.stringify(expresion))}`);
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
}

const editor = (page: Page) => page.locator('#editor-prueba');
const linea = (page: Page) => editor(page).locator('.editor-texto__linea');
const pildoras = (page: Page) => linea(page).locator('[data-pieza]');
const panel = (page: Page) => editor(page).locator('.editor-texto__panel');

/**
 * Cambia el idioma con el botón de la cabecera, por DOM. El foco no se mueve: se queda donde estaba cuando llega
 * `languagechange`, que es lo que el criterio pide.
 */
async function cambiarIdiomaSinMoverElFoco(page: Page, idioma: 'es' | 'en'): Promise<void> {
  await page.evaluate((lengua) => {
    document.querySelector<HTMLElement>(`[data-lang="${lengua}"]`)!.click();
  }, idioma);
  await expect(page.locator('html')).toHaveAttribute('lang', idioma);
}

// ---- Criterio 7: el foco queda en el mismo control, con su nombre nuevo ---------------------------

test.describe('el foco al cambiar de idioma con el panel abierto (criterio 7)', () => {
  test('7 (botón): con el foco en «Agregar función», queda en el mismo botón, con su nombre en inglés', async ({ page }) => {
    await abrir(page, UNA_FUNCION);
    await pildoras(page).first().click();
    const boton = () => editor(page).getByRole('button', { name: 'Agregar función', exact: true });
    await expect(boton()).toBeVisible();
    await boton().focus();

    await cambiarIdiomaSinMoverElFoco(page, 'en');

    await expect(editor(page).getByRole('button', { name: 'Add function', exact: true })).toBeFocused();
    await expect(pildoras(page).first()).toHaveAttribute('aria-expanded', 'true');
  });

  test('7 (campo de texto): con el foco en «Cantidad de caracteres», queda en el mismo campo, con su nombre en inglés y su valor', async ({
    page,
  }) => {
    await abrir(page, UNA_FUNCION);
    await pildoras(page).first().click();
    const campo = (nombre: string) => editor(page).getByRole('textbox', { name: nombre, exact: true });
    await expect(campo('Cantidad de caracteres')).toHaveValue(String(OCHO));
    await campo('Cantidad de caracteres').focus();

    await cambiarIdiomaSinMoverElFoco(page, 'en');

    await expect(campo('Number of characters')).toBeFocused();
    await expect(campo('Number of characters')).toHaveValue(String(OCHO));
  });

  test('7 (lista): con el foco en «Cantidad de días», queda en la misma lista, con su nombre en inglés', async ({ page }) => {
    await abrir(page, LISTA);
    await pildoras(page).first().click();
    const lista = (nombre: string) => editor(page).getByRole('combobox', { name: nombre, exact: true });
    await expect(lista('Cantidad de días')).toBeVisible();
    await lista('Cantidad de días').focus();

    await cambiarIdiomaSinMoverElFoco(page, 'en');

    await expect(lista('Number of days')).toBeFocused();
  });

  test('7 (dos del mismo tipo): con el foco en el segundo campo, queda en el segundo, con su valor y no en el primero', async ({
    page,
  }) => {
    await abrir(page, DOS_DEL_MISMO_TIPO);
    await pildoras(page).first().click();
    const campos = (nombre: string) => editor(page).getByRole('textbox', { name: nombre, exact: true });
    await expect(campos('Cantidad de caracteres')).toHaveCount(DOS);
    await campos('Cantidad de caracteres').nth(1).focus();

    await cambiarIdiomaSinMoverElFoco(page, 'en');

    await expect(campos('Number of characters')).toHaveCount(DOS);
    await expect(campos('Number of characters').nth(1)).toBeFocused();
    await expect(campos('Number of characters').nth(1)).toHaveValue(String(CINCO));
    await expect(campos('Number of characters').nth(0)).not.toBeFocused();
  });
});

// ---- Criterio 8: el foco fuera del panel no se mueve ----------------------------------------------

test.describe('el foco fuera del panel (criterio 8)', () => {
  test('8 (selector de idioma): con el foco en el botón «ES» de la cabecera, el panel sigue abierto y el foco no se mueve', async ({
    page,
  }) => {
    await abrir(page, UNA_FUNCION);
    await pildoras(page).first().click();
    await expect(panel(page)).toHaveCount(1);
    const idioma = page.locator('[data-lang="es"]');
    await idioma.focus();

    await cambiarIdiomaSinMoverElFoco(page, 'en');

    await expect(idioma).toBeFocused();
    await expect(panel(page)).toHaveCount(1);
    await expect(pildoras(page).first()).toHaveAttribute('aria-expanded', 'true');
  });

  test('8 (otro control de la página): con el foco en un control de la cabecera distinto del panel, el foco no se mueve', async ({
    page,
  }) => {
    await abrir(page, UNA_FUNCION);
    await pildoras(page).first().click();
    await expect(panel(page)).toHaveCount(1);
    const tema = page.locator('[data-theme-choice]').first();
    await tema.focus();

    await cambiarIdiomaSinMoverElFoco(page, 'en');

    await expect(tema).toBeFocused();
    await expect(panel(page)).toHaveCount(1);
  });
});

// ---- Criterio 9: sin panel abierto, no abre ninguno ni mueve un foco que está fuera del editor ----

test.describe('sin panel abierto (criterio 9)', () => {
  test('9: sin panel abierto y con el foco en un control fuera del editor, cambiar de idioma no abre ninguno ni mueve el foco', async ({
    page,
  }) => {
    await abrir(page, UNA_FUNCION);
    await expect(panel(page)).toHaveCount(0);
    await expect(pildoras(page).first()).toHaveAttribute('aria-expanded', 'false');
    const tema = page.locator('[data-theme-choice]').first();
    await tema.focus();

    await cambiarIdiomaSinMoverElFoco(page, 'en');

    await expect(tema).toBeFocused();
    await expect(panel(page)).toHaveCount(0);
    await expect(pildoras(page).first()).toHaveAttribute('aria-expanded', 'false');
  });
});

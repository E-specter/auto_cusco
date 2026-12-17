/**
 * Criterios 1 a 6 de P-2 (Piezas de canal), en el navegador: «Antes de crear» en la página de prueba `/pruebas/canal`.
 * Cada fila dice su requisito y su estado en texto, con un icono oculto para lectores; la lista es una `ul` con su `h3`;
 * con todo listo se ve solo «Todo listo para crear», que se abre y se cierra con el teclado; un cambio de estado se
 * anuncia una vez (ni el primer pintado, ni repintar, ni cambiar de idioma anuncian); repintar conserva el foco y la
 * lista abierta; y en inglés queda todo en inglés. Los textos esperados van en literal: fijan lo que dice el corte.
 * Datos sintéticos.
 */
import { expect, test, type Page } from '@playwright/test';

import { cambiarIdioma } from './p1-apoyo';
import {
  ENLACE_CONFIGURACION,
  ENLACE_SUPERVISORES,
  REQUISITOS_DE_LA_PRUEBA,
  antesDeCrear,
  botonDePrueba,
  filaDe,
  leerAnuncios,
  montarPrueba,
  repintarSinFoco,
  resumenDeLaLista,
  vigilarAnuncios,
} from './p2-apoyo';
import { fijarApariencia } from './ux2-apoyo';

const NIVEL_TITULO = 3;
const ANUNCIO_SUPERVISORES = 'Supervisores: Listo';
const ANUNCIO_TODO_LISTO = 'Todo listo para crear';

/** Con los dos requisitos que faltan puestos en «Listo». Cada botón cambia el estado del suyo. */
async function dejarTodoListo(page: Page): Promise<void> {
  await botonDePrueba(page, 'supervisores').click();
  await botonDePrueba(page, 'mensaje').click();
}

test.describe('criterio 1: cada fila dice su requisito y su estado', () => {
  test('la fila dice «Listo» o «Falta», con texto y con un icono oculto para lectores', async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    await montarPrueba(page);

    await expect(antesDeCrear(page).locator('li')).toHaveCount(REQUISITOS_DE_LA_PRUEBA);
    await expect(filaDe(page, 'Selección guardada')).toContainText('Listo');
    await expect(filaDe(page, 'Supervisores')).toContainText('Falta');
    await expect(filaDe(page, 'Mensaje de cada segmento')).toContainText('Falta');
    await expect(filaDe(page, 'Selección guardada').locator('svg[aria-hidden="true"]').first()).toBeAttached();
    await expect(filaDe(page, 'Supervisores').locator('svg[aria-hidden="true"]').first()).toBeAttached();
  });

  test('una fila que falta tiene su enlace, y la que ya está no tiene ninguno', async ({ page }) => {
    await montarPrueba(page);

    await expect(filaDe(page, 'Supervisores').getByRole('link', { name: 'Ir a Supervisores', exact: true })).toHaveAttribute(
      'href',
      ENLACE_SUPERVISORES,
    );
    await expect(filaDe(page, 'Mensaje de cada segmento').getByRole('link', { name: 'Ir a Configuración', exact: true })).toHaveAttribute(
      'href',
      ENLACE_CONFIGURACION,
    );
    await expect(filaDe(page, 'Selección guardada').getByRole('link')).toHaveCount(0);
  });
});

test.describe('criterio 2: es una lista con su título', () => {
  test('un h3 «Antes de crear» y, debajo, una ul con las filas', async ({ page }) => {
    await montarPrueba(page);

    await expect(antesDeCrear(page).getByRole('heading', { level: NIVEL_TITULO, name: 'Antes de crear', exact: true })).toBeVisible();
    await expect(antesDeCrear(page).locator('ul')).toBeVisible();
  });
});

test.describe('criterio 3: con todo listo, la lista se pliega', () => {
  test('se ve solo «Todo listo para crear», y se abre y se cierra con el teclado', async ({ page }) => {
    await montarPrueba(page);
    await dejarTodoListo(page);

    await expect(resumenDeLaLista(page)).toHaveText('Todo listo para crear');
    await expect(antesDeCrear(page).locator('ul')).toBeHidden();

    await resumenDeLaLista(page).focus();
    await page.keyboard.press('Enter');
    await expect(antesDeCrear(page).locator('ul')).toBeVisible();

    await page.keyboard.press('Space');
    await expect(antesDeCrear(page).locator('ul')).toBeHidden();
  });

  test('si algo vuelve a faltar, la lista queda a la vista', async ({ page }) => {
    await montarPrueba(page);
    await dejarTodoListo(page);
    await expect(antesDeCrear(page).locator('ul')).toBeHidden();

    await botonDePrueba(page, 'supervisores').click();

    await expect(antesDeCrear(page).locator('ul')).toBeVisible();
    await expect(filaDe(page, 'Supervisores')).toContainText('Falta');
  });
});

test.describe('criterio 4: los anuncios', () => {
  test('el primer pintado no anuncia nada', async ({ page }) => {
    await vigilarAnuncios(page);
    await montarPrueba(page);

    await expect(antesDeCrear(page)).toBeVisible();
    expect(await leerAnuncios(page)).toEqual([]);
  });

  test('un cambio de estado se anuncia una vez: «Supervisores: Listo»', async ({ page }) => {
    await vigilarAnuncios(page);
    await montarPrueba(page);

    await botonDePrueba(page, 'supervisores').click();

    await expect.poll(() => leerAnuncios(page)).toEqual([ANUNCIO_SUPERVISORES]);
  });

  test('repintar con lo mismo no anuncia', async ({ page }) => {
    await vigilarAnuncios(page);
    await montarPrueba(page);
    await botonDePrueba(page, 'supervisores').click();
    await expect.poll(() => leerAnuncios(page)).toEqual([ANUNCIO_SUPERVISORES]);

    await repintarSinFoco(page);

    expect(await leerAnuncios(page)).toEqual([ANUNCIO_SUPERVISORES]);
  });

  test('cambiar de idioma y repintar no anuncia', async ({ page }) => {
    await vigilarAnuncios(page);
    await montarPrueba(page);
    await botonDePrueba(page, 'supervisores').click();
    await expect.poll(() => leerAnuncios(page)).toEqual([ANUNCIO_SUPERVISORES]);

    await cambiarIdioma(page, 'en');
    await repintarSinFoco(page);

    expect(await leerAnuncios(page)).toEqual([ANUNCIO_SUPERVISORES]);
  });

  // Lo decidió el dueño: al quedar todo listo se anuncia solo «Todo listo para crear», y una sola vez.
  test('lo último que falta en quedar listo se anuncia solo como «Todo listo para crear», una vez', async ({ page }) => {
    await vigilarAnuncios(page);
    await montarPrueba(page);
    await botonDePrueba(page, 'supervisores').click();
    await expect.poll(() => leerAnuncios(page)).toEqual([ANUNCIO_SUPERVISORES]);

    await botonDePrueba(page, 'mensaje').click();

    await expect.poll(() => leerAnuncios(page)).toEqual([ANUNCIO_SUPERVISORES, ANUNCIO_TODO_LISTO]);
  });
});

test.describe('criterio 5: repintar con lo mismo conserva el foco y la lista abierta', () => {
  test('el foco se queda en el enlace que tenía', async ({ page }) => {
    await montarPrueba(page);
    const enlace = filaDe(page, 'Supervisores').getByRole('link', { name: 'Ir a Supervisores', exact: true });
    await enlace.focus();

    await repintarSinFoco(page);

    await expect(enlace).toBeFocused();
  });

  test('si la lista estaba abierta, sigue abierta y con el foco en su resumen', async ({ page }) => {
    await montarPrueba(page);
    await dejarTodoListo(page);
    await resumenDeLaLista(page).focus();
    await page.keyboard.press('Enter');
    await expect(antesDeCrear(page).locator('ul')).toBeVisible();

    await repintarSinFoco(page);

    await expect(resumenDeLaLista(page)).toBeFocused();
    await expect(antesDeCrear(page).locator('ul')).toBeVisible();
  });
});

test.describe('criterio 6: en inglés queda todo en inglés', () => {
  test('cambiar de idioma y volver a pintar deja el título, los estados y los enlaces en inglés', async ({ page }) => {
    await montarPrueba(page);

    await cambiarIdioma(page, 'en');
    await botonDePrueba(page, 'supervisores').click();
    await repintarSinFoco(page);

    await expect(antesDeCrear(page).getByRole('heading', { level: NIVEL_TITULO, name: 'Before creating', exact: true })).toBeVisible();
    await expect(filaDe(page, 'Saved selection')).toContainText('Ready');
    await expect(filaDe(page, 'Supervisors')).toContainText('Ready');
    await expect(filaDe(page, 'Message for each segment')).toContainText('Missing');
    await expect(filaDe(page, 'Message for each segment').getByRole('link', { name: 'Go to Settings', exact: true })).toBeVisible();
    await expect(antesDeCrear(page)).not.toContainText('Antes de crear');
    await expect(antesDeCrear(page)).not.toContainText('Falta');
    await expect(antesDeCrear(page)).not.toContainText('Listo');
  });

  test('un anuncio en español no queda en la región viva al pasar a inglés', async ({ page }) => {
    await vigilarAnuncios(page);
    await montarPrueba(page);
    await botonDePrueba(page, 'supervisores').click();
    const region = antesDeCrear(page).getByRole('status');
    await expect(region).toHaveText(ANUNCIO_SUPERVISORES);

    await cambiarIdioma(page, 'en');
    await repintarSinFoco(page);

    await expect(region).toHaveCount(1);
    await expect(region).toHaveText('');
  });
});

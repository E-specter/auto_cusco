/**
 * La barra de navegación con Herramientas como desplegable (T-HI-F27, criterio 14): sus cuatro
 * entradas en orden, la marca de activo en `/contacto` y en `/supervisores`, y `aria-current` en la
 * entrada de la página abierta. Todo contra la API falsa; sin números salvo los de 900000xxx.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiSupervisionCalendario, montarApiSupervisionCalendario } from './api-falsa';
import { apiContacto, montarApiContacto } from './api-falsa-contacto-hi-f27';

const RUTA_CONTACTO = '/contacto';
const RUTA_SUPERVISORES = '/supervisores';
const ENTRADAS_HERRAMIENTAS = [
  'Columnas de carga',
  'Supervisores',
  'Calendario laboral',
  'Datos de contacto',
];

const modulo = (page: Page) => page.locator('[data-modulo="herramientas"]');
const disparador = (page: Page) => modulo(page).getByRole('button', { name: 'Herramientas', exact: true });
const entradas = (page: Page) => modulo(page).locator('.nav__item');

test.describe('Herramientas en la barra', () => {
  test('el desplegable Herramientas tiene sus cuatro entradas, en ese orden', async ({ page }) => {
    await montarApiContacto(page, apiContacto({ whatsapp: '900000123' }));
    await page.goto(RUTA_CONTACTO);

    await disparador(page).click();

    await expect(entradas(page)).toHaveText(ENTRADAS_HERRAMIENTAS);
  });

  test('en /contacto el desplegable queda marcado como activo y su entrada lleva aria-current', async ({
    page,
  }) => {
    await montarApiContacto(page, apiContacto({ whatsapp: '900000123' }));
    await page.goto(RUTA_CONTACTO);

    await expect(modulo(page)).toHaveAttribute('data-activo', 'true');
    await disparador(page).click();
    await expect(modulo(page).getByRole('link', { name: 'Datos de contacto', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('en /supervisores el desplegable queda marcado como activo y su entrada lleva aria-current', async ({
    page,
  }) => {
    // La API de supervisores va primero; la de contacto responde a lo suyo y pasa lo ajeno al respaldo.
    await montarApiSupervisionCalendario(page, apiSupervisionCalendario());
    await montarApiContacto(page, apiContacto({ whatsapp: '900000123', conRespaldo: true }));
    await page.goto(RUTA_SUPERVISORES);

    await expect(modulo(page)).toHaveAttribute('data-activo', 'true');
    await disparador(page).click();
    await expect(modulo(page).getByRole('link', { name: 'Supervisores', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

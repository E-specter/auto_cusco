/**
 * Criterio 11 de P-2 (Piezas de canal), en la campaña de MOWA MES: ir a Cartera desde «Editar en Cartera» y volver
 * conserva el borrador, con el ratón y con Intro. El caso sin selección guardada cuenta igual: el enlace ya no se apaga
 * sin selección, así que la analista puede escribir, elegir «Toda la cartera del día» e ir a Cartera, y el clic tiene que
 * guardar el borrador como antes. Si no, se pierde su trabajo. Contra las API falsas de MOWA MES y de la general.
 * Datos sintéticos: el teléfono es 900000999.
 */
import { expect, test } from '@playwright/test';

import {
  ID_PRIMERA,
  NOMBRE_PRIMERA,
  campanaConBorrador,
  campanaConBorradorSinSeleccion,
  campanaRestaurada,
  enlaceEditarEnCartera,
  enlaceVolverSinGuardar,
  guardarUnCambioEnCartera,
  irACarteraPor,
  montarAmbas,
  mundoMowa,
  seleccionDeLaCampana,
} from './p2-apoyo';
import { fijarApariencia } from './ux2-apoyo';

const ENLACE_SIN_SELECCION = '/cartera?volver=%2Fmowa-mes%2Fcampana';

test.describe('criterio 11: el borrador de MOWA MES sobrevive a la ida a Cartera y la vuelta', () => {
  test.beforeEach(async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    await montarAmbas(page, mundoMowa());
  });

  test('con una selección, con el ratón: sin guardar en Cartera, la campaña vuelve con lo escrito', async ({ page }) => {
    await campanaConBorrador(page);

    await irACarteraPor(page, 'raton');
    await enlaceVolverSinGuardar(page).click();

    await campanaRestaurada(page);
    await expect(seleccionDeLaCampana(page)).toHaveValue(String(ID_PRIMERA));
  });

  test('con una selección, con Intro: sin guardar en Cartera, la campaña vuelve con lo escrito', async ({ page }) => {
    await campanaConBorrador(page);

    await irACarteraPor(page, 'intro');
    await enlaceVolverSinGuardar(page).click();

    await campanaRestaurada(page);
    await expect(seleccionDeLaCampana(page)).toHaveValue(String(ID_PRIMERA));
  });

  test('con una selección, con el ratón: guardar en Cartera vuelve con lo escrito y con la selección elegida', async ({ page }) => {
    await campanaConBorrador(page);

    await irACarteraPor(page, 'raton');
    await guardarUnCambioEnCartera(page);

    await campanaRestaurada(page);
    await expect(seleccionDeLaCampana(page)).toHaveValue(String(ID_PRIMERA));
    await expect(seleccionDeLaCampana(page).locator('option:checked')).toHaveText(NOMBRE_PRIMERA);
  });

  test('sin selección guardada, con el ratón: el borrador se conserva y vuelve al elegir la selección otra vez', async ({ page }) => {
    await campanaConBorradorSinSeleccion(page);
    await expect(enlaceEditarEnCartera(page)).toHaveAttribute('href', ENLACE_SIN_SELECCION);

    await irACarteraPor(page, 'raton');
    await enlaceVolverSinGuardar(page).click();

    await seleccionDeLaCampana(page).selectOption({ label: NOMBRE_PRIMERA });
    await campanaRestaurada(page);
  });

  test('sin selección guardada, con Intro: el borrador se conserva y vuelve al elegir la selección otra vez', async ({ page }) => {
    await campanaConBorradorSinSeleccion(page);
    await expect(enlaceEditarEnCartera(page)).toHaveAttribute('href', ENLACE_SIN_SELECCION);

    await irACarteraPor(page, 'intro');
    await enlaceVolverSinGuardar(page).click();

    await seleccionDeLaCampana(page).selectOption({ label: NOMBRE_PRIMERA });
    await campanaRestaurada(page);
  });
});

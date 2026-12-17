/**
 * Criterios 7, 8, 9, 10, 12 y 13 de P-2 (Piezas de canal), en el navegador: la línea de resumen del selector compacto
 * (sin selección y con una guardada), la descripción accesible de la lista, el «Editar en Cartera» que es un único enlace
 * con su vuelta (en Generar carga y en las dos campañas), la ausencia del enlace en Columnas, en la página de prueba y
 * en Cartera, y el caso `exigeGuardada` de la página de prueba. Contra las API falsas de cada pantalla. Datos sintéticos.
 */
import { expect, test } from '@playwright/test';

import { textoDe } from './p1-apoyo';
import {
  NOMBRE_OTRA,
  NOMBRE_PRIMERA,
  RUTA_CAMPANA_MOWA,
  RUTA_CARTERA,
  RUTA_COLUMNAS,
  RUTA_GENERAR,
  enlaceEditarEnCartera,
  guardarUnCambioEnCartera,
  montarAmbas,
  montarCartera,
  montarColumnas,
  montarPrueba,
  montarWhatsmkt,
  mundoMowa,
  seleccionDeLaCampana,
} from './p2-apoyo';
import {
  ID_SELECCION,
  NOMBRE_SELECCION,
  abrirGenerar,
  fakeGenerar,
  fijarApariencia,
  selectorDeSeleccion,
} from './ux2-apoyo';

/** La cantidad de la selección que siembra la API falsa de Generar carga. */
const CANTIDAD_SEMBRADA = 500;
const LINEA_SIN_FILTROS_ES = 'Sin filtros · todos los productos';
const LINEA_SIN_FILTROS_EN = 'No filters · all products';
const ENLACE_GENERAR = '/cartera?seleccion=1&volver=%2Fgenerar-carga';
const ENLACE_GENERAR_SIN_SELECCION = '/cartera?volver=%2Fgenerar-carga';
const ENLACE_MOWA = '/cartera?seleccion=1&volver=%2Fmowa-mes%2Fcampana';
const ENLACE_MOWA_SIN_SELECCION = '/cartera?volver=%2Fmowa-mes%2Fcampana';
const ENLACE_WHATSMKT = '/cartera?seleccion=1&volver=%2Fwhatsmkt%2Fcampana';
const ENLACE_WHATSMKT_SIN_SELECCION = '/cartera?volver=%2Fwhatsmkt%2Fcampana';
const NUMERO_DE_LA_PRIMERA = 1;

test.describe('criterio 7: sin selección guardada, la línea dice «Sin filtros · todos los productos»', () => {
  test('en Generar carga, en es, y la opción vacía sigue siendo «Toda la cartera del día»', async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    await abrirGenerar(page, fakeGenerar());

    await expect(page.locator('[data-selector-resumen]')).toHaveText(LINEA_SIN_FILTROS_ES);
    await expect(selectorDeSeleccion(page).locator('option').first()).toHaveText(textoDe('es', 'selector.guardada.todaLaCartera'));
  });

  test('en Generar carga, en en', async ({ page }) => {
    await fijarApariencia(page, { language: 'en' });
    await abrirGenerar(page, fakeGenerar());

    await expect(page.locator('[data-selector-resumen]')).toHaveText(LINEA_SIN_FILTROS_EN);
  });
});

test.describe('criterio 8: con una selección guardada, la línea dice sus filtros y su cantidad', () => {
  test('una selección con un filtro, cantidad y orden descendente, en es', async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);

    await expect(page.locator('[data-selector-resumen]')).toHaveText(
      `1 filtro · primeros ${CANTIDAD_SEMBRADA} por ${textoDe('es', 'campo.saldo_capital_pendiente')}, de mayor a menor`,
    );
  });

  test('la misma selección, en en, con su campo en inglés', async ({ page }) => {
    await fijarApariencia(page, { language: 'en' });
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);

    await expect(page.locator('[data-selector-resumen]')).toHaveText(
      `1 filter · first ${CANTIDAD_SEMBRADA} by ${textoDe('en', 'campo.saldo_capital_pendiente')}, largest first`,
    );
  });
});

test.describe('criterio 9: la línea es la descripción de la lista, y el compacto no dibuja la de estado', () => {
  test('la lista tiene la línea como descripción accesible, y no hay línea de estado', async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    await abrirGenerar(page, fakeGenerar());

    await expect(page.locator('[data-selector-resumen]')).toHaveText(LINEA_SIN_FILTROS_ES);
    await expect(selectorDeSeleccion(page)).toHaveAccessibleDescription(LINEA_SIN_FILTROS_ES);
    await expect(page.locator('[data-selector-estado]')).toHaveCount(0);
  });

  test('en Cartera, con el selector completo, la línea de estado sigue: «Selección nueva, sin guardar.»', async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    await montarCartera(page);
    await page.goto(RUTA_CARTERA);

    // El texto de hoy (HEAD, `selector.estado.nueva`): el criterio pide que no cambie, no la forma abreviada de la regla.
    await expect(page.locator('[data-selector-estado]')).toHaveText('Selección nueva, sin guardar.');
  });
});

test.describe('criterio 10: un solo «Editar en Cartera», que es un enlace', () => {
  test('en Generar carga, con selección, lleva la selección y la vuelta', async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);

    await expect(page.getByRole('link', { name: 'Editar en Cartera', exact: true })).toHaveCount(NUMERO_DE_LA_PRIMERA);
    await expect(page.getByRole('button', { name: 'Editar en Cartera', exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Editar en Cartera', exact: true })).toHaveAttribute('href', ENLACE_GENERAR);
  });

  test('en Generar carga, sin selección, solo lleva la vuelta', async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    await abrirGenerar(page, fakeGenerar());

    await expect(page.getByRole('link', { name: 'Editar en Cartera', exact: true })).toHaveAttribute(
      'href',
      ENLACE_GENERAR_SIN_SELECCION,
    );
  });

  test('guardar en Cartera vuelve a Generar carga con la selección elegida', async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);
    await page.getByRole('link', { name: 'Editar en Cartera', exact: true }).click();
    await page.waitForURL((url) => url.pathname === RUTA_CARTERA);

    await guardarUnCambioEnCartera(page);

    await page.waitForURL((url) => url.pathname === RUTA_GENERAR && url.searchParams.get('seleccion') === String(ID_SELECCION));
    await expect(selectorDeSeleccion(page).locator('option:checked')).toHaveText(NOMBRE_SELECCION);
  });

  test('en MOWA MES, sin selección lleva solo la vuelta, y con una lleva la selección', async ({ page }) => {
    await montarAmbas(page, mundoMowa());
    await page.goto(RUTA_CAMPANA_MOWA);

    await expect(enlaceEditarEnCartera(page)).toHaveAttribute('href', ENLACE_MOWA_SIN_SELECCION);
    await seleccionDeLaCampana(page).selectOption({ label: NOMBRE_PRIMERA });
    await expect(enlaceEditarEnCartera(page)).toHaveAttribute('href', ENLACE_MOWA);
    await expect(page.getByRole('button', { name: 'Editar en Cartera', exact: true })).toHaveCount(0);
  });

  test('en WhatsMKT, sin selección lleva solo la vuelta, y con una lleva la selección', async ({ page }) => {
    await montarWhatsmkt(page);

    await expect(enlaceEditarEnCartera(page)).toHaveAttribute('href', ENLACE_WHATSMKT_SIN_SELECCION);
    await seleccionDeLaCampana(page).selectOption({ label: NOMBRE_PRIMERA });
    await expect(enlaceEditarEnCartera(page)).toHaveAttribute('href', ENLACE_WHATSMKT);
    await expect(page.getByRole('button', { name: 'Editar en Cartera', exact: true })).toHaveCount(0);
  });
});

test.describe('criterio 12: en Columnas, en la página de prueba y en Cartera el enlace no sale', () => {
  test('en Columnas no hay «Editar en Cartera», y su selector de la vista previa sí está', async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    await montarColumnas(page);
    await page.goto(RUTA_COLUMNAS);
    // El selector de la vista previa solo se monta al elegir la muestra «real»: hasta entonces el enlace está en la plantilla.
    await page.locator('[data-muestra="real"]').click();

    await expect(page.locator('[data-previa-seleccion] [data-selector]')).toHaveCount(NUMERO_DE_LA_PRIMERA);
    await expect(page.locator('[data-selector-editar]')).toHaveCount(0);
  });

  test('en la página de prueba no hay «Editar en Cartera»', async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    await montarPrueba(page);

    await expect(page.locator('[data-selector]')).toHaveCount(NUMERO_DE_LA_PRIMERA);
    await expect(page.locator('[data-selector-editar]')).toHaveCount(0);
  });

  test('en Cartera no hay «Editar en Cartera»', async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    await montarCartera(page);
    await page.goto(`${RUTA_CARTERA}?seleccion=${ID_SELECCION}`);

    await expect(page.locator('[data-selector-estado]')).toBeVisible();
    await expect(page.locator('[data-selector-editar]')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Editar en Cartera', exact: true })).toHaveCount(0);
  });
});

test.describe('criterio 13: con exigeGuardada y sin selección, se elige una selección guardada', () => {
  test('la lista muestra «Elige una selección guardada», deshabilitada, sin «Toda la cartera» ni línea de resumen', async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    await montarPrueba(page);
    const lista = page.getByLabel('Selección guardada');

    await expect(lista.locator('option').first()).toHaveText('Elige una selección guardada');
    await expect(lista.locator('option').first()).toBeDisabled();
    await expect(lista).toHaveValue('');
    await expect(lista.locator('option')).toHaveText(['Elige una selección guardada', NOMBRE_PRIMERA, NOMBRE_OTRA]);
    await expect(lista.locator('option', { hasText: 'Toda la cartera' })).toHaveCount(0);
    await expect(page.locator('[data-selector-resumen]')).toBeEmpty();
    await expect(page.locator('[data-selector-resumen]')).toBeHidden();
    await expect(lista).not.toHaveAttribute('aria-describedby');
  });

  test('al elegir una, sale su resumen, y la opción vacía sigue en la lista, deshabilitada', async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    await montarPrueba(page);
    const lista = page.getByLabel('Selección guardada');

    await lista.selectOption({ label: NOMBRE_OTRA });

    await expect(page.locator('[data-selector-resumen]')).toHaveText(LINEA_SIN_FILTROS_ES);
    await expect(lista).toHaveAccessibleDescription(LINEA_SIN_FILTROS_ES);
    await expect(lista.locator('option').first()).toBeDisabled();
  });

  test('en en, la misma lista con sus textos en inglés', async ({ page }) => {
    await fijarApariencia(page, { language: 'en' });
    await montarPrueba(page);
    const lista = page.getByLabel('Saved selection');

    await expect(lista.locator('option').first()).toHaveText('Choose a saved selection');
    await lista.selectOption({ label: NOMBRE_OTRA });
    await expect(page.locator('[data-selector-resumen]')).toHaveText(LINEA_SIN_FILTROS_EN);
  });
});

/**
 * Criterios de aceptación 1 a 13 de T-UX-2 (Generar carga), y el 25 para el diálogo: la opción vacía según el modo,
 * la línea que nombra el origen, el diálogo «Generar con toda la cartera del día», `?seleccion=`, «Editar en Cartera»,
 * el nombre de la barra y la introducción. Contra la API falsa; datos sintéticos.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { fijarApariencia, type FakeGenerar } from './ux2-apoyo';
import {
  ALTO_VENTANA,
  ANCHO_MOVIL,
  CANTIDAD,
  COMBINACIONES,
  ID_INEXISTENTE,
  ID_SELECCION,
  NIVEL_TITULO,
  NOMBRE_SELECCION,
  RUTA_GENERAR,
  TEXTOS,
  TOLERANCIA_PX,
  abrirGenerar,
  barra,
  caja,
  cantidadA,
  conPreviaLista,
  descargas,
  destino,
  dialogoDeConfirmar,
  elegirDefinicion,
  fakeGenerar,
  linea,
  resultadoExito,
  selectorDeSeleccion,
  sinViolaciones,
} from './ux2-apoyo';

const UNA_FILA = '1';

/**
 * The width of the footer's content area: its box minus its own `padding-inline`, which the common dialog sets and the
 * rule does not change. The buttons of a column fill this width, not the padded box.
 */
async function anchoDeContenido(pie: Locator): Promise<number> {
  const { ancho } = await caja(pie);
  const relleno = await pie.evaluate((el) => {
    const estilo = getComputedStyle(el);
    return parseFloat(estilo.paddingLeft) + parseFloat(estilo.paddingRight);
  });
  return ancho - relleno;
}

/** Leaves the screen ready to press «Generar y descargar» with no saved selection: definition, amount and preview. */
async function sinSeleccionLista(page: Page, sinSegmento = false, cantidad = String(CANTIDAD)): Promise<FakeGenerar> {
  const fake = fakeGenerar({ sinSegmento });
  await abrirGenerar(page, fake);
  await elegirDefinicion(page);
  await cantidadA(page).fill(cantidad);
  await conPreviaLista(page);
  return fake;
}

test.describe('criterio 1: la opción vacía según el modo', () => {
  test('en Generar carga dice «Toda la cartera del día (sin filtros)»; en Cartera sigue «Nueva, sin guardar»', async ({ page }) => {
    await abrirGenerar(page, fakeGenerar());
    await expect(page.getByRole('option', { name: TEXTOS.generar.todaLaCarteraEs, exact: true })).toHaveCount(1);
    await expect(page.getByRole('option', { name: TEXTOS.generar.nuevaEs, exact: true })).toHaveCount(0);

    await page.goto('/cartera');
    await expect(page.getByRole('option', { name: TEXTOS.generar.nuevaEs, exact: true })).toHaveCount(1);
    await expect(page.getByRole('option', { name: TEXTOS.generar.todaLaCarteraEs, exact: true })).toHaveCount(0);
  });
});

test.describe('criterio 2: la línea nombra el origen', () => {
  test('sin selección guardada dice «de toda la cartera del día, sin filtros»', async ({ page }) => {
    await sinSeleccionLista(page);
    await expect(linea(page)).toContainText(TEXTOS.generar.origenTodaEs);
    await expect(linea(page)).not.toContainText('selección');
  });

  test('con una selección guardada la nombra entre «»', async ({ page }) => {
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);
    await elegirDefinicion(page);
    await conPreviaLista(page);
    await expect(linea(page)).toContainText(TEXTOS.generar.origenSeleccionEs);
  });

  test('en inglés, la selección va con “” y no con «»', async ({ page }) => {
    await fijarApariencia(page, { language: 'en' });
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);
    await elegirDefinicion(page, 'en');
    await conPreviaLista(page);
    await expect(linea(page)).toContainText(TEXTOS.generar.origenSeleccionEn);
    await expect(linea(page)).not.toContainText('«');
  });
});

test.describe('criterios 3 a 8: «Generar y descargar» sin selección guardada', () => {
  test('abre el diálogo con el foco en «Cancelar» y sin ninguna petición a la API de generación', async ({ page }) => {
    const fake = await sinSeleccionLista(page);

    await barra(page).click();

    const dialogo = dialogoDeConfirmar(page);
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole('heading', { level: NIVEL_TITULO, name: TEXTOS.generar.tituloDialogoEs })).toBeVisible();
    await expect(dialogo.getByRole('button', { name: TEXTOS.generar.cancelarEs, exact: true })).toBeFocused();
    expect(await dialogo.evaluate((el) => el.matches(':modal'))).toBe(true);
    expect(descargas(fake.cargas)).toHaveLength(0);
  });

  test('criterio 5: tras generar una vez, reabrir el diálogo y cerrarlo con «Cancelar» o Escape no genera nada', async ({ page }) => {
    const fake = await sinSeleccionLista(page);
    await barra(page).click();
    const dialogo = dialogoDeConfirmar(page);
    await Promise.all([
      page.waitForEvent('download'),
      dialogo.getByRole('button', { name: TEXTOS.generar.confirmarEs, exact: true }).click(),
    ]);
    await expect(dialogo).toBeHidden();
    expect(descargas(fake.cargas)).toHaveLength(1);

    await barra(page).click();
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: TEXTOS.generar.cancelarEs, exact: true }).click();
    await expect(dialogo).toBeHidden();

    await barra(page).click();
    await expect(dialogo).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialogo).toBeHidden();

    expect(descargas(fake.cargas)).toHaveLength(1);
  });

  test('criterio 4: el texto lleva el {n} de la línea y la fecha de corte, y con «hasta» la variante sin segmento', async ({ page }) => {
    await sinSeleccionLista(page, true);
    await expect(linea(page)).toContainText(`Se generarán hasta ${CANTIDAD} filas`);

    await barra(page).click();

    await expect(dialogoDeConfirmar(page)).toContainText(TEXTOS.generar.cuerpoHastaEs);
  });

  test('criterio 4: con {n} = 1 usa la forma singular «1 fila»', async ({ page }) => {
    await sinSeleccionLista(page, false, UNA_FILA);

    await barra(page).click();

    await expect(dialogoDeConfirmar(page)).toContainText(TEXTOS.generar.cuerpoUnoEs);
  });

  test('criterio 5: Escape y «Cancelar» cierran sin generar, y el foco vuelve a «Generar y descargar»', async ({ page }) => {
    const fake = await sinSeleccionLista(page);

    await barra(page).click();
    await expect(dialogoDeConfirmar(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialogoDeConfirmar(page)).toBeHidden();
    await expect(barra(page)).toBeFocused();

    await barra(page).click();
    await dialogoDeConfirmar(page).getByRole('button', { name: TEXTOS.generar.cancelarEs, exact: true }).click();
    await expect(dialogoDeConfirmar(page)).toBeHidden();
    await expect(barra(page)).toBeFocused();

    expect(descargas(fake.cargas)).toHaveLength(0);
  });

  test('criterio 6: «Generar con toda la cartera» cierra el diálogo, genera como un clic directo y el resultado recibe el foco', async ({ page }) => {
    const fake = await sinSeleccionLista(page);
    await barra(page).click();
    const dialogo = dialogoDeConfirmar(page);

    const [descarga] = await Promise.all([
      page.waitForEvent('download'),
      dialogo.getByRole('button', { name: TEXTOS.generar.confirmarEs, exact: true }).click(),
    ]);

    await expect(dialogo).toBeHidden();
    expect(descarga.suggestedFilename()).toBe('sms_preventivo.xlsx');
    expect(descargas(fake.cargas)).toHaveLength(1);
    await expect(resultadoExito(page)).toBeFocused();
  });

  test('criterio 7: con una selección guardada, el clic genera sin diálogo', async ({ page }) => {
    const fake = fakeGenerar({ conSeleccion: true });
    await abrirGenerar(page, fake, `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);
    await elegirDefinicion(page);
    await conPreviaLista(page);

    const [descarga] = await Promise.all([page.waitForEvent('download'), barra(page).click()]);

    expect(descarga.suggestedFilename()).toBe('sms_preventivo.xlsx');
    await expect(dialogoDeConfirmar(page)).toHaveCount(0);
    expect(descargas(fake.cargas)).toHaveLength(1);
  });

  test('criterio 8: el diálogo se describe con su texto', async ({ page }) => {
    await sinSeleccionLista(page);
    await barra(page).click();

    await expect(dialogoDeConfirmar(page)).toHaveAccessibleDescription(TEXTOS.generar.cuerpoEs);
  });

  test('criterio 8: a 360 px los dos botones van en columna, a todo el ancho, con «Generar con toda la cartera» primero', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_VENTANA });
    await sinSeleccionLista(page);
    await barra(page).click();
    const dialogo = dialogoDeConfirmar(page);
    const primario = dialogo.getByRole('button', { name: TEXTOS.generar.confirmarEs, exact: true });
    const cancelar = dialogo.getByRole('button', { name: TEXTOS.generar.cancelarEs, exact: true });

    const contenidoDelPie = await anchoDeContenido(dialogo.locator('.dialog__foot'));
    const cajaPrimario = await caja(primario);
    const cajaCancelar = await caja(cancelar);

    expect(cajaPrimario.y).toBeLessThan(cajaCancelar.y);
    expect(Math.abs(cajaPrimario.x - cajaCancelar.x)).toBeLessThanOrEqual(TOLERANCIA_PX);
    expect(cajaPrimario.ancho).toBeGreaterThanOrEqual(contenidoDelPie - TOLERANCIA_PX);
    expect(cajaCancelar.ancho).toBeGreaterThanOrEqual(contenidoDelPie - TOLERANCIA_PX);
    expect(cajaPrimario.x).toBeGreaterThanOrEqual(0);
    expect(cajaCancelar.x + cajaCancelar.ancho).toBeLessThanOrEqual(ANCHO_MOVIL);
  });
});

test.describe('criterio 25: axe con el diálogo abierto', () => {
  test.use({ reducedMotion: 'reduce' });

  COMBINACIONES.forEach(({ tema, ancho }) => {
    test(`${tema === 'light' ? 'claro' : 'oscuro'} a ${ancho} px`, async ({ page }) => {
      await fijarApariencia(page, { theme: tema, language: 'es' });
      await page.setViewportSize({ width: ancho, height: ALTO_VENTANA });
      await sinSeleccionLista(page);
      await barra(page).click();
      await expect(dialogoDeConfirmar(page)).toBeVisible();

      await sinViolaciones(page);
    });
  });
});

test.describe('criterios 9 a 11: ?seleccion= y «Editar en Cartera»', () => {
  test('criterio 9: con ?seleccion= válido, la selección queda elegida al cargar y la línea la nombra', async ({ page }) => {
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);

    await expect(selectorDeSeleccion(page).locator('option:checked')).toHaveText(NOMBRE_SELECCION);
    await elegirDefinicion(page);
    await expect(linea(page)).toContainText(TEXTOS.generar.origenSeleccionEs);
  });

  test('criterio 10: con un ?seleccion= que no existe, avisa sobre el panel y deja la opción vacía', async ({ page }) => {
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), `${RUTA_GENERAR}?seleccion=${ID_INEXISTENTE}`);

    const aviso = page.locator('.notice--warning', { hasText: TEXTOS.generar.noExisteEs });
    await expect(aviso).toBeVisible();
    await expect(selectorDeSeleccion(page).locator('option:checked')).toHaveText(TEXTOS.generar.todaLaCarteraEs);
    // «Sobre el panel»: el aviso queda antes que el selector, por encima de él.
    const cajaAviso = await caja(aviso);
    const cajaSelector = await caja(selectorDeSeleccion(page));
    expect(cajaAviso.y).toBeLessThanOrEqual(cajaSelector.y);
  });

  test('criterio 11: «Editar en Cartera» lleva la selección y la vuelta; sin selección, solo la vuelta', async ({ page }) => {
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);
    const enlace = page.getByRole('link', { name: TEXTOS.generar.editarEs, exact: true });
    await expect(enlace).toBeVisible();

    const conSeleccion = destino(await enlace.getAttribute('href'));
    expect(conSeleccion.pathname).toBe('/cartera');
    expect(conSeleccion.searchParams.get('seleccion')).toBe(String(ID_SELECCION));
    expect(conSeleccion.searchParams.get('volver')).toBe(RUTA_GENERAR);

    await page.goto(RUTA_GENERAR);
    await expect(enlace).toBeVisible();
    const sinSeleccion = destino(await enlace.getAttribute('href'));
    expect(sinSeleccion.pathname).toBe('/cartera');
    expect(sinSeleccion.searchParams.get('seleccion')).toBeNull();
    expect(sinSeleccion.searchParams.get('volver')).toBe(RUTA_GENERAR);
  });

  test('criterio 11: en inglés el enlace dice «Edit in Portfolio»', async ({ page }) => {
    await fijarApariencia(page, { language: 'en' });
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);

    await expect(page.getByRole('link', { name: TEXTOS.generar.editarEn, exact: true })).toBeVisible();
  });
});

test.describe('criterios 12 y 13: nombre de la barra e introducción', () => {
  test('criterio 12: la barra se llama «Generar y descargar» en es', async ({ page }) => {
    await abrirGenerar(page, fakeGenerar());

    await expect(page.getByRole('button', { name: TEXTOS.generar.barraEs, exact: true })).toBeVisible();
  });

  test('criterio 12: la barra se llama «Generate and download» en en', async ({ page }) => {
    await fijarApariencia(page, { language: 'en' });
    await abrirGenerar(page, fakeGenerar());

    await expect(page.getByRole('button', { name: TEXTOS.generar.barraEn, exact: true })).toBeVisible();
  });

  test('criterio 13: la introducción dice el texto nuevo, en es', async ({ page }) => {
    await abrirGenerar(page, fakeGenerar());

    await expect(page.getByText(TEXTOS.generar.introEs, { exact: true })).toBeVisible();
  });

  test('criterio 13: la introducción dice el texto nuevo, en en', async ({ page }) => {
    await fijarApariencia(page, { language: 'en' });
    await abrirGenerar(page, fakeGenerar());

    await expect(page.getByText(TEXTOS.generar.introEn, { exact: true })).toBeVisible();
  });
});

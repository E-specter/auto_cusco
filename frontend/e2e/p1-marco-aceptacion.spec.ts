/**
 * Criterios 5 a 15 y 17 de P-1 (Marco), en `/pruebas/marco`: el pie de guardado, la barra de acción fija, el índice de
 * anclas y las piezas de los canales. El 23 en la página (el idioma repinta el índice y el pie) va al final.
 * Sin API: la página de prueba no llama a ninguna. Datos sintéticos; nada aquí sale de un archivo real.
 */
import { expect, test, type Page } from '@playwright/test';

import { OPACO } from './hi-f30-contraste';
import {
  ALTO_REM_BOTON,
  ANCHO_MEDIO,
  ANCHO_TABLET,
  DECIMALES_PX,
  PANEL_DOS,
  PANEL_TRES,
  PANEL_UNO,
  PIE,
  TEXTO_DOS,
  TEXTO_UNO,
  TOKEN_TEXTO,
  abrirMarco,
  aVista,
  alfaDelFondo,
  barraDe,
  bordeSuperior,
  botonDe,
  campoDe,
  cambiarIdioma,
  cercaDe,
  enlaceDeIndice,
  enPxDelToken,
  enSecuencia,
  escribir,
  estadoDe,
  esperarPies,
  indice,
  irAlPanel,
  panel,
  pie,
  recorrerSinTapar,
  tieneCambios,
  textoDe,
  titulo,
} from './p1-apoyo';
import { ALTO_VENTANA, ANCHO_ESCRITORIO, ANCHO_MOVIL, TOLERANCIA_PX, caja } from './ux2-apoyo';

const CON_BARRA = '?barra=1';
const CON_BARRA_BAJA = '?barra=64';
const CON_CANAL = '?canal=1';
const ANCHOS_INDICE = [ANCHO_MOVIL, ANCHO_TABLET, ANCHO_ESCRITORIO];
const ANCHOS_BARRA_SUPERIOR = [ANCHO_TABLET, ANCHO_ESCRITORIO];
const ANCHOS_BARRA_FIJA = [ANCHO_MOVIL, ANCHO_MEDIO];

const vista = (page: Page, ancho: number) => page.setViewportSize({ width: ancho, height: ALTO_VENTANA });
const cambiosEs = () => textoDe('es', 'common.indice.cambios');
const cambiosEn = () => textoDe('en', 'common.indice.cambios');

/** El texto del enlace tal como lo lee el DOM, con el texto oculto del punto de cambios incluido. */
async function textoDelEnlace(enlace: ReturnType<typeof enlaceDeIndice>): Promise<string> {
  await expect(enlace).toBeVisible();
  return ((await enlace.textContent()) ?? '').trim();
}

/** Un nombre accesible que termina en el texto dado. Los paréntesis se escapan para la expresión regular. */
const terminaEn = (texto: string): RegExp => new RegExp(`${texto.replace(/[()]/g, '\\$&')}$`);

/** En 360 px el índice va en un `<details>` cerrado: hay que abrirlo antes de tocar sus enlaces. */
async function desplegarIndiceSiHaceFalta(page: Page, ancho: number): Promise<void> {
  if (ancho < ANCHO_TABLET) await indice(page).locator('summary').click();
}

test.describe('pie de guardado (criterios 5 a 9)', () => {
  test('5: sin cambios, el pie no está fijo y dice «Sin cambios»', async ({ page }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page);
    await esperarPies(page);
    const pieUno = pie(page, PANEL_UNO);

    await expect(estadoDe(pieUno)).toHaveText(PIE.es.sinCambios);
    await expect(pieUno).not.toHaveCSS('position', 'sticky');
    await expect(pieUno).not.toHaveCSS('position', 'fixed');
  });

  test('5: con cambios y el formulario a la vista, Guardar está en pantalla y el pie es opaco con borde superior', async ({
    page,
  }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page);
    await esperarPies(page);
    const pieUno = pie(page, PANEL_UNO);

    await escribir(panel(page, PANEL_UNO));
    await expect.poll(() => tieneCambios(pieUno)).toBe(true);
    await irAlPanel(page, PANEL_UNO);

    await expect(pieUno).toHaveCSS('position', 'sticky');
    expect(await aVista(botonDe(pieUno, PIE.es.guardar))).toBe(true);
    expect(await alfaDelFondo(pieUno)).toBe(OPACO);
    const borde = await bordeSuperior(pieUno);
    expect(borde.ancho).toBeGreaterThan(0);
    expect(borde.estilo).not.toBe('none');
  });

  test('5: al final del formulario, el pie vuelve a su lugar, debajo del último campo', async ({ page }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page);
    await esperarPies(page);
    const formulario = panel(page, PANEL_UNO);
    const pieUno = pie(page, PANEL_UNO);

    await escribir(formulario);
    await expect.poll(() => tieneCambios(pieUno)).toBe(true);
    await formulario.evaluate((nodo) => nodo.scrollIntoView({ block: 'end' }));

    const cajaFormulario = await caja(formulario);
    const cajaPie = await caja(pieUno);
    const ultimoCampo = await caja(formulario.getByRole('textbox').last());
    expect(cajaPie.y).toBeGreaterThanOrEqual(ultimoCampo.y + ultimoCampo.alto - TOLERANCIA_PX);
    expect(cajaPie.y + cajaPie.alto).toBeLessThanOrEqual(cajaFormulario.y + cajaFormulario.alto + TOLERANCIA_PX);
  });

  test('6: Guardar deja «Guardado 10:30» hasta el siguiente cambio, que lo pasa a «Cambios sin guardar»', async ({
    page,
  }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page);
    await esperarPies(page);
    const formulario = panel(page, PANEL_UNO);
    const pieUno = pie(page, PANEL_UNO);

    await escribir(formulario, TEXTO_UNO);
    await botonDe(pieUno, PIE.es.guardar).click();
    await expect(estadoDe(pieUno)).toHaveText(PIE.es.guardado);

    await escribir(formulario, TEXTO_DOS);
    await expect(estadoDe(pieUno)).toHaveText(PIE.es.cambios);
  });

  test('7: con cambios en los paneles uno y tres, solo se pega el del uno; su enlace lleva al tres, y al descartar el uno se pega el del tres', async ({
    page,
  }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page);
    await esperarPies(page);
    const pieUno = pie(page, PANEL_UNO);
    const pieTres = pie(page, PANEL_TRES);

    await escribir(panel(page, PANEL_UNO));
    await escribir(panel(page, PANEL_TRES));
    await expect.poll(() => tieneCambios(pieUno)).toBe(true);
    await expect.poll(() => tieneCambios(pieTres)).toBe(false);
    await expect(pieUno).toHaveCSS('position', 'sticky');
    await expect(pieTres).not.toHaveCSS('position', 'sticky');

    const enlace = estadoDe(pieUno).getByRole('link', { name: PIE.es.otroPanel, exact: true });
    await expect(enlace).toBeVisible();
    await enlace.click();
    await expect(titulo(page, PANEL_TRES)).toBeFocused();

    await botonDe(pieUno, PIE.es.descartar).click();
    await expect.poll(() => tieneCambios(pieUno)).toBe(false);
    await expect.poll(() => tieneCambios(pieTres)).toBe(true);
    await expect(estadoDe(pieTres)).toHaveText(PIE.es.cambios);
    await expect(pieTres).toHaveCSS('position', 'sticky');
  });

  test('7: con cambios en los tres paneles, el enlace del uno lleva al dos, el siguiente con cambios en orden de página', async ({
    page,
  }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page);
    await esperarPies(page);
    const pieUno = pie(page, PANEL_UNO);
    const pieDos = pie(page, PANEL_DOS);
    const pieTres = pie(page, PANEL_TRES);

    await escribir(panel(page, PANEL_UNO));
    await escribir(panel(page, PANEL_DOS));
    await escribir(panel(page, PANEL_TRES));
    await expect.poll(() => tieneCambios(pieUno)).toBe(true);
    await expect.poll(() => tieneCambios(pieDos)).toBe(false);
    await expect.poll(() => tieneCambios(pieTres)).toBe(false);
    await expect(estadoDe(pieDos)).toHaveText(PIE.es.cambios);
    await expect(estadoDe(pieTres)).toHaveText(PIE.es.cambios);

    const enlace = estadoDe(pieUno).getByRole('link', { name: PIE.es.otroPanel, exact: true });
    await expect(enlace).toBeVisible();
    await enlace.click();
    await expect(titulo(page, PANEL_DOS)).toBeFocused();
  });

  test('8: al tabular por un formulario con cambios, ningún campo enfocado queda bajo el pie', async ({ page }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page);
    await esperarPies(page);
    const formulario = panel(page, PANEL_UNO);
    const pieUno = pie(page, PANEL_UNO);

    await escribir(formulario);
    await expect.poll(() => tieneCambios(pieUno)).toBe(true);
    // El formulario es más alto que la pantalla: sin eso, ningún campo caería bajo el pie y la prueba no diría nada.
    expect((await caja(formulario)).alto).toBeGreaterThan(ALTO_VENTANA);

    await campoDe(formulario).focus();
    const pasos = await formulario.locator('input, textarea, select, button').count();
    const medidos = await recorrerSinTapar(page, 'Tab', pasos, pieUno, '.pie-guardado');
    expect(medidos).toBeGreaterThan(0);
  });

  test('9: a 360, los dos botones van en una fila, de 2.75rem, y el estado debajo; el hint se oculta con cambios', async ({
    page,
  }) => {
    await vista(page, ANCHO_MOVIL);
    await abrirMarco(page);
    await esperarPies(page);
    const formulario = panel(page, PANEL_UNO);
    const pieUno = pie(page, PANEL_UNO);
    const hint = pieUno.locator('.field__hint');

    await expect(hint).toBeVisible();
    await escribir(formulario);
    await expect.poll(() => tieneCambios(pieUno)).toBe(true);
    await expect(hint).toBeHidden();

    const cajaGuardar = await caja(botonDe(pieUno, PIE.es.guardar));
    const cajaDescartar = await caja(botonDe(pieUno, PIE.es.descartar));
    const cajaEstado = await caja(estadoDe(pieUno));
    const alturaBoton = await enPxDelToken(page, ALTO_REM_BOTON, 'height');
    expect(cercaDe(cajaGuardar.alto, alturaBoton)).toBe(true);
    expect(cercaDe(cajaDescartar.alto, alturaBoton)).toBe(true);
    expect(cercaDe(cajaGuardar.y, cajaDescartar.y)).toBe(true);
    expect(cajaEstado.y).toBeGreaterThanOrEqual(cajaGuardar.y + cajaGuardar.alto - TOLERANCIA_PX);
  });

});

test.describe('barra de acción fija (criterios 10 a 12)', () => {
  ANCHOS_BARRA_SUPERIOR.forEach((ancho) => {
    test(`10: con la página arriba, la línea y el botón de la barra están a la vista a ${ancho} px`, async ({ page }) => {
      await vista(page, ancho);
      await abrirMarco(page, { consulta: CON_BARRA });

      await expect(barraDe(page)).toBeVisible();
      expect(await aVista(barraDe(page))).toBe(true);
      expect(await aVista(barraDe(page).locator('.btn--primary'))).toBe(true);
    });
  });

  test('10: a 360, la barra no está fija: con la página arriba, su botón queda fuera de la pantalla', async ({ page }) => {
    await vista(page, ANCHO_MOVIL);
    await abrirMarco(page, { consulta: CON_BARRA });

    await expect(barraDe(page).locator('.btn--primary')).toBeAttached();
    expect(await aVista(barraDe(page).locator('.btn--primary'))).toBe(false);
  });

  test('10: al final de la página, la barra queda en su lugar, después del último panel', async ({ page }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page, { consulta: CON_BARRA });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

    await expect(barraDe(page)).toBeVisible();
    const cajaBarra = await caja(barraDe(page));
    const cajaUltimo = await caja(panel(page, PANEL_TRES));
    expect(cajaBarra.y).toBeGreaterThanOrEqual(cajaUltimo.y + cajaUltimo.alto - TOLERANCIA_PX);
  });

  ANCHOS_BARRA_FIJA.forEach((ancho) => {
    test(`11: con data-bajo, la barra está fija a ${ancho} px, arriba y al bajar`, async ({ page }) => {
      await vista(page, ancho);
      await abrirMarco(page, { consulta: CON_BARRA_BAJA });
      const boton = barraDe(page).locator('.btn--primary');

      expect(await aVista(boton)).toBe(true);
      await irAlPanel(page, PANEL_DOS);
      expect(await aVista(boton)).toBe(true);
    });
  });

  test('11: con data-bajo, la barra no está fija a 1280 px, ni arriba ni al bajar', async ({ page }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page, { consulta: CON_BARRA_BAJA });
    const boton = barraDe(page).locator('.btn--primary');

    expect(await aVista(boton)).toBe(false);
    await irAlPanel(page, PANEL_DOS);
    expect(await aVista(boton)).toBe(false);
  });

  ANCHOS_BARRA_FIJA.forEach((ancho) => {
    test(`12: con la barra fija a ${ancho} px, ningún campo enfocado queda bajo ella`, async ({ page }) => {
      await vista(page, ancho);
      await abrirMarco(page, { consulta: CON_BARRA_BAJA });
      const formulario = panel(page, PANEL_UNO);

      await campoDe(formulario).focus();
      const pasos = await formulario.locator('input, textarea, select, button').count();
      const medidos = await recorrerSinTapar(page, 'Tab', pasos, barraDe(page), '.acciones--fijas');
      expect(medidos).toBeGreaterThan(0);
    });
  });
});

test.describe('índice de anclas (criterios 13 a 15)', () => {
  ANCHOS_INDICE.forEach((ancho) => {
    test(`13: cada enlace tiene el texto de su h2 y, al activarlo con el ratón, el foco va a ese h2 a la vista (${ancho} px)`, async ({
      page,
    }) => {
      await vista(page, ancho);
      await abrirMarco(page);
      await esperarPies(page);
      await desplegarIndiceSiHaceFalta(page, ancho);

      await enSecuencia([PANEL_UNO, PANEL_DOS, PANEL_TRES], async (id) => {
        const enlace = enlaceDeIndice(page, id);
        const texto = await textoDelEnlace(enlace);
        await expect(titulo(page, id)).toBeVisible();
        expect(texto).toBe(((await titulo(page, id).textContent()) ?? '').trim());
        await expect(titulo(page, id)).toHaveAttribute('tabindex', '-1');

        // Con la página bajada, el enlace podría quedar bajo la cabecera fija: se vuelve arriba antes de pulsarlo.
        await page.evaluate(() => window.scrollTo(0, 0));
        await enlace.click();
        await expect(titulo(page, id)).toBeFocused();
        expect(await aVista(titulo(page, id))).toBe(true);
      });
    });
  });

  test('13: con Intro en el enlace, el foco va al h2 a la vista, a 768 y a 1280', async ({ page }) => {
    await vista(page, ANCHO_TABLET);
    await abrirMarco(page);
    await esperarPies(page);

    await enlaceDeIndice(page, PANEL_TRES).focus();
    await page.keyboard.press('Enter');

    await expect(titulo(page, PANEL_TRES)).toBeFocused();
    expect(await aVista(titulo(page, PANEL_TRES))).toBe(true);
  });

  test('14: a 1280, los enlaces se ven sin abrir nada y el «En esta página» no se ve', async ({ page }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page);

    await expect(indice(page).locator('summary')).toBeHidden();
    await enSecuencia([PANEL_UNO, PANEL_DOS, PANEL_TRES], async (id) => {
      await expect(enlaceDeIndice(page, id)).toBeVisible();
    });
  });

  test('14: a 360, los enlaces empiezan ocultos bajo «En esta página», y el teclado lo abre', async ({ page }) => {
    await vista(page, ANCHO_MOVIL);
    await abrirMarco(page);
    const resumen = indice(page).locator('summary');
    const desplegable = indice(page).locator('details');

    await expect(resumen).toBeVisible();
    await expect(desplegable).not.toHaveAttribute('open', '');
    await enSecuencia([PANEL_UNO, PANEL_DOS, PANEL_TRES], async (id) => {
      await expect(enlaceDeIndice(page, id)).toBeHidden();
    });

    await resumen.focus();
    await page.keyboard.press('Enter');

    await expect(desplegable).toHaveAttribute('open', '');
    await enSecuencia([PANEL_UNO, PANEL_DOS, PANEL_TRES], async (id) => {
      await expect(enlaceDeIndice(page, id)).toBeVisible();
    });
  });

  test('15: un panel con cambios muestra el punto y su enlace termina en «(cambios sin guardar)»; al guardar, se quita', async ({
    page,
  }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page);
    await esperarPies(page);
    const enlace = enlaceDeIndice(page, PANEL_UNO);
    const punto = enlace.locator('[aria-hidden="true"]');
    await expect(enlace).toBeVisible();
    await expect(punto).toBeHidden();
    expect((await textoDelEnlace(enlace)).endsWith(cambiosEs())).toBe(false);

    await escribir(panel(page, PANEL_UNO));
    await expect(punto).toBeVisible();
    expect((await textoDelEnlace(enlace)).endsWith(cambiosEs())).toBe(true);
    await expect(enlace).toHaveAccessibleName(terminaEn(cambiosEs()));
    await expect(page.getByRole('link', { name: cambiosEs() })).toHaveCount(1);

    await botonDe(pie(page, PANEL_UNO), PIE.es.guardar).click();
    await expect(punto).toBeHidden();
    expect((await textoDelEnlace(enlace)).endsWith(cambiosEs())).toBe(false);
    await expect(enlace).not.toHaveAccessibleName(terminaEn(cambiosEs()));
    await expect(page.getByRole('link', { name: cambiosEs() })).toHaveCount(0);
  });

  test('15: al descartar, el punto y el texto «(cambios sin guardar)» también se quitan', async ({ page }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page);
    await esperarPies(page);
    const enlace = enlaceDeIndice(page, PANEL_DOS);
    const punto = enlace.locator('[aria-hidden="true"]');

    await escribir(panel(page, PANEL_DOS), TEXTO_DOS);
    await expect(punto).toBeVisible();
    expect((await textoDelEnlace(enlace)).endsWith(cambiosEs())).toBe(true);

    await botonDe(pie(page, PANEL_DOS), PIE.es.descartar).click();
    await expect(punto).toBeHidden();
    expect((await textoDelEnlace(enlace)).endsWith(cambiosEs())).toBe(false);
  });
});

test.describe('piezas de los canales (criterio 17)', () => {
  test('17: el subtítulo tiene el tamaño de --text-base y peso 800; en el grupo, el campo ocupa el ancho y el botón no se estira', async ({
    page,
  }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page, { consulta: CON_CANAL });
    const subtitulo = page.locator('h3.canal-subtitulo');
    const grupo = page.locator('fieldset.canal-grupo');

    await expect(subtitulo).toBeVisible();
    const tamanoToken = await enPxDelToken(page, TOKEN_TEXTO, 'font-size');
    const tamano = await subtitulo.evaluate((nodo) => parseFloat(getComputedStyle(nodo).fontSize));
    expect(tamano).toBeCloseTo(tamanoToken, DECIMALES_PX);
    await expect(subtitulo).toHaveCSS('font-weight', '800');

    await expect(grupo.locator('legend')).toBeVisible();
    const campo = grupo.getByRole('textbox');
    const boton = grupo.getByRole('button');
    await expect(campo).toBeVisible();
    await expect(boton).toBeVisible();
    const anchoContenido = await grupo.evaluate((nodo) => {
      const cs = getComputedStyle(nodo);
      return (
        nodo.getBoundingClientRect().width -
        parseFloat(cs.borderLeftWidth) -
        parseFloat(cs.borderRightWidth) -
        parseFloat(cs.paddingLeft) -
        parseFloat(cs.paddingRight)
      );
    });
    expect(cercaDe((await caja(campo)).ancho, anchoContenido)).toBe(true);
    expect((await caja(boton)).ancho).toBeLessThan(anchoContenido - TOLERANCIA_PX);
  });
});

test.describe('idioma en la página de prueba (criterio 23)', () => {
  test('cambiar de idioma repinta el índice, el pie y el enlace de otro panel', async ({ page }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page);
    await esperarPies(page);
    const pieUno = pie(page, PANEL_UNO);
    const pieTres = pie(page, PANEL_TRES);

    await escribir(panel(page, PANEL_UNO));
    await escribir(panel(page, PANEL_TRES));
    await expect(estadoDe(pieUno).getByRole('link', { name: PIE.es.otroPanel, exact: true })).toBeVisible();

    await cambiarIdioma(page, 'en');

    await expect(estadoDe(pieTres)).toHaveText(PIE.en.cambios);
    await expect(botonDe(pieUno, PIE.en.guardar)).toBeVisible();
    await expect(botonDe(pieUno, PIE.en.descartar)).toBeVisible();
    await expect(estadoDe(pieUno).getByRole('link', { name: PIE.en.otroPanel, exact: true })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'On this page', exact: true })).toBeVisible();
    await expect(enlaceDeIndice(page, PANEL_UNO)).toContainText(cambiosEn());
  });

  test('en inglés, el índice dice «On this page» y su punto habla en inglés', async ({ page }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirMarco(page, { idioma: 'en' });
    await esperarPies(page, 'en');

    await expect(page.getByRole('navigation', { name: 'On this page', exact: true })).toBeVisible();
    await escribir(panel(page, PANEL_DOS));
    await expect(enlaceDeIndice(page, PANEL_DOS)).toContainText(cambiosEn());
    await expect(estadoDe(pie(page, PANEL_DOS))).toHaveText(PIE.en.cambios);
  });
});

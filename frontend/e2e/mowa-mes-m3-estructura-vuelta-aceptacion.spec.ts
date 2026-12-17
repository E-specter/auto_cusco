/**
 * M-3, estructura y vuelta: los paneles en su orden, el aviso de herramientas, el índice, la pantalla sin conexión, los
 * textos que no dicen «más abajo», los enlaces que salen con su vuelta y el aviso que entra. Criterios 1 a 5, 26, 27 y
 * la parte de la pantalla del 29 de `docs/modulos/mowa_mes/cortes/M-3.md`. Contra la API falsa de la configuración.
 * Teléfonos sintéticos (900000xxx).
 */
import { expect, test, type Page } from '@playwright/test';

import { conEliminable, DESHABILITADA_EN, speechOriginal } from './api-falsa-mowa-mes';
import { versionV2Sintetica } from './api-falsa-speech-v2';
import {
  abrir,
  ALTO,
  ANCHO_ESCRITORIO,
  ANCHO_MOVIL,
  avisoHerramientas,
  avisoVuelta,
  campo,
  enlaceIndice,
  enlaceVuelta,
  enlacesDeHerramientas,
  estadoDe,
  IDIOMAS,
  RUTA,
  RUTA_CAMPANA,
  SITIO_AJENO,
  TEXTOS,
  titulo,
  vigilarPreguntas,
} from './mowa-mes-m3-apoyo';
import { aVista } from './p1-apoyo';

const TRES_ENLACES = 3;
const TOLERANCIA = 1;

/** El `volver` de un enlace, decodificado. Si el enlace no lo lleva, da `null`. */
function volverDe(href: string | null): string | null {
  return new URL(href ?? '', 'http://localhost').searchParams.get('volver');
}

/** Los `h2` (y el aviso de versiones deshabilitadas) en el orden del documento, según el selector de cada uno. */
const enOrdenDelDocumento = (page: Page, selectores: string[]) =>
  page.evaluate((lista: string[]) => {
    const nodos = lista.map((s) => document.querySelector(s)).filter((n): n is Element => n !== null);
    return (
      nodos.length === lista.length &&
      nodos.every((n, i) => i === 0 || (nodos[i - 1].compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0)
    );
  }, selectores);

// ---- Criterio 1 -------------------------------------------------------------------------------------------------

test.describe('criterio 1: los paneles van en su orden, sin panel Plataforma', () => {
  IDIOMAS.forEach((idioma) => {
    test(`en ${idioma}: Speech, Nombre de los archivos y Límites y costo, en ese orden, y no hay Plataforma`, async ({ page }) => {
      await abrir(page, { idioma });

      await expect(titulo(page, 'speech')).toHaveText(TEXTOS[idioma].speech);
      await expect(titulo(page, 'plantilla')).toHaveText(TEXTOS[idioma].plantilla);
      await expect(titulo(page, 'limites')).toHaveText(TEXTOS[idioma].limites);
      expect(await enOrdenDelDocumento(page, ['#mm-speech-title', '#mm-plantilla-title', '#mm-limites-title'])).toBe(true);

      await expect(page.locator('#mm-plataforma-title')).toHaveCount(0);
      await expect(page.locator('[aria-labelledby="mm-plataforma-title"]')).toHaveCount(0);
      await expect(page.locator('.page')).not.toContainText(TEXTOS[idioma].guardarPlataforma);
    });
  });

  test('con una versión deshabilitada, su panel va entre el speech y Nombre de los archivos', async ({ page }) => {
    await abrir(page, {
      ajustar: (api) => {
        api.versiones.push(conEliminable(versionV2Sintetica(speechOriginal(), { deshabilitada_en: DESHABILITADA_EN })));
      },
    });

    await expect(page.locator('[data-deshabilitadas]')).toContainText('Versiones deshabilitadas (1)');
    expect(
      await enOrdenDelDocumento(page, ['#mm-speech-title', '[data-deshabilitadas]', '#mm-plantilla-title']),
    ).toBe(true);
  });
});

// ---- Criterio 2 -------------------------------------------------------------------------------------------------

test.describe('criterio 2: el aviso de herramientas', () => {
  IDIOMAS.forEach((idioma) => {
    test(`en ${idioma}: su texto, tres enlaces con los nombres de la barra, y ninguno a Columnas de carga`, async ({ page }) => {
      await abrir(page, { idioma });

      const aviso = avisoHerramientas(page);
      await expect(page.locator('p.notice.notice--info[data-herramientas]')).toContainText(TEXTOS[idioma].herramientas);
      await expect(aviso.locator('a')).toHaveCount(TRES_ENLACES);
      await expect(aviso.locator('a[href^="/supervisores?"]')).toHaveText(TEXTOS[idioma].nombres.supervisores);
      await expect(aviso.locator('a[href^="/calendario?"]')).toHaveText(TEXTOS[idioma].nombres.calendario);
      await expect(aviso.locator('a[href^="/contacto?"]')).toHaveText(TEXTOS[idioma].nombres.contacto);

      await expect(aviso).not.toContainText(TEXTOS[idioma].columnas);
      // La barra de navegación enlaza a Columnas de carga: el contenido de la pantalla (`.page`) no.
      await expect(page.locator('.page a[href^="/columnas"]')).toHaveCount(0);
    });
  });
});

// ---- Criterio 3 -------------------------------------------------------------------------------------------------

test.describe('criterio 3: el índice de anclas', () => {
  test('lleva los tres paneles con el texto de su título, y en 1280 se ven sin abrir nada', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_ESCRITORIO, height: ALTO });
    await abrir(page);

    await expect(page.locator('nav[data-indice] a')).toHaveCount(3);
    await expect(enlaceIndice(page, 'speech')).toHaveText(TEXTOS.es.speech);
    await expect(enlaceIndice(page, 'plantilla')).toHaveText(TEXTOS.es.plantilla);
    await expect(enlaceIndice(page, 'limites')).toHaveText(TEXTOS.es.limites);
    await expect(enlaceIndice(page, 'limites')).toBeVisible();
  });

  test('seguir un enlace lleva el foco a su título, a la vista', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_ESCRITORIO, height: ALTO });
    await abrir(page);

    await enlaceIndice(page, 'limites').click();

    await expect(titulo(page, 'limites')).toBeFocused();
    expect(await aVista(titulo(page, 'limites'))).toBe(true);
  });

  test('a 360 empieza cerrado, se abre con el teclado, y seguir un enlace lleva el foco a su título', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO });
    await abrir(page);

    const detalles = page.locator('nav[data-indice] details');
    await expect(detalles).toHaveCount(1);
    await expect(detalles).toHaveJSProperty('open', false);

    await detalles.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(detalles).toHaveJSProperty('open', true);

    await enlaceIndice(page, 'plantilla').click();
    await expect(titulo(page, 'plantilla')).toBeFocused();
    expect(await aVista(titulo(page, 'plantilla'))).toBe(true);
  });
});

// ---- Criterio 4 -------------------------------------------------------------------------------------------------

test('criterio 4: sin API se ve el bloque «Sin conexión» bajo el encabezado; no se ven aviso, índice ni paneles; «Reintentar» los trae', async ({ page }) => {
  const { api } = await abrir(page, { sinRed: true });

  await expect(page.locator('#mm-offline-title')).toBeVisible();
  const encabezado = await page.getByRole('heading', { name: TEXTOS.es.titulo, level: 1 }).boundingBox();
  const bloque = await page.locator('#mm-offline-title').boundingBox();
  expect(encabezado).not.toBeNull();
  expect(bloque).not.toBeNull();
  expect((bloque?.y ?? 0) + TOLERANCIA).toBeGreaterThanOrEqual((encabezado?.y ?? 0) + (encabezado?.height ?? 0));

  await expect(avisoHerramientas(page)).toBeHidden();
  await expect(page.locator('nav[data-indice]')).toBeHidden();
  await expect(titulo(page, 'speech')).toBeHidden();
  await expect(titulo(page, 'plantilla')).toBeHidden();
  await expect(titulo(page, 'limites')).toBeHidden();

  api.sinRed = false;
  await page.locator('[data-reintentar]').click();

  await expect(campo(page, 'limite')).toHaveValue('2500000');
  await expect(avisoHerramientas(page)).toBeVisible();
  await expect(titulo(page, 'limites')).toBeVisible();
});

// ---- Criterio 5 -------------------------------------------------------------------------------------------------

test.describe('criterio 5: ningún texto dice «más abajo» ni «más arriba»', () => {
  test('en español, la pantalla no lo dice', async ({ page }) => {
    await abrir(page);
    await expect(page.locator('.page')).not.toContainText(/más abajo|más arriba/i);
  });

  test('en inglés, la pantalla no dice «further down» ni «further up»', async ({ page }) => {
    await abrir(page, { idioma: 'en' });
    await expect(page.locator('.page')).not.toContainText(/further (down|up)|more (down|up)\b/i);
  });
});

// ---- Criterio 26 ------------------------------------------------------------------------------------------------

test.describe('criterio 26: los enlaces salen con su vuelta, y la vuelta del aviso se conserva', () => {
  test('el aviso de herramientas lleva volver=/mowa-mes/configuracion, codificado', async ({ page }) => {
    await abrir(page);

    await expect(enlacesDeHerramientas(page)).toHaveCount(TRES_ENLACES);
    for (const enlace of await enlacesDeHerramientas(page).all()) {
      const href = await enlace.getAttribute('href');
      expect(href, 'el enlace codifica su vuelta').toContain('%2F');
      expect(volverDe(href)).toBe(RUTA);
    }
  });

  test('los dos enlaces del WhatsApp que falta también llevan la vuelta', async ({ page }) => {
    await abrir(page, {
      ajustar: (api) => {
        api.contacto = { whatsapp: null };
        api.versiones.push(versionV2Sintetica(speechOriginal()));
      },
    });
    await page.locator('#mm-version').selectOption({ label: 'Speech v2' });

    const sinWhatsapp = page.locator('[data-sin-whatsapp] a');
    const faltaWhatsapp = page.locator('[data-speech-falta-whatsapp] a');
    await expect(sinWhatsapp).toHaveCount(1);
    await expect(faltaWhatsapp).toHaveCount(1);
    expect(volverDe(await sinWhatsapp.getAttribute('href'))).toBe(RUTA);
    expect(volverDe(await faltaWhatsapp.getAttribute('href'))).toBe(RUTA);
  });

  test('con volver=/mowa-mes/campana?x=1, el volver de los enlaces conserva ese valor dentro', async ({ page }) => {
    await abrir(page, { ruta: `?volver=${encodeURIComponent('/mowa-mes/campana?x=1')}` });

    const enlaces = await enlacesDeHerramientas(page).all();
    expect(enlaces).toHaveLength(TRES_ENLACES);
    for (const enlace of enlaces) {
      const volver = volverDe(await enlace.getAttribute('href'));
      expect(volver).not.toBeNull();
      expect(volver ?? '').toMatch(new RegExp(`^${RUTA}`));
      expect(volverDe(volver ?? '')).toBe('/mowa-mes/campana?x=1');
    }
  });

  test('ida a Supervisores y vuelta: el aviso «Volver a la campaña» sigue, y lleva a /mowa-mes/campana?x=1', async ({ page }) => {
    await abrir(page, { ruta: `?volver=${encodeURIComponent('/mowa-mes/campana?x=1')}` });
    await expect(avisoVuelta(page)).toContainText(TEXTOS.es.volverCampana);
    await expect(enlaceVuelta(page)).toHaveText(TEXTOS.es.volverCampanaEnlace);
    await expect(enlaceVuelta(page)).toHaveAttribute('href', `${RUTA_CAMPANA}?x=1`);

    await page.locator('[data-herramientas] a[href^="/supervisores?"]').click();
    await page.waitForURL((url) => url.pathname === '/supervisores');
    await page.goBack();
    await page.waitForURL((url) => url.pathname === RUTA);

    await expect(avisoVuelta(page)).toContainText(TEXTOS.es.volverCampana);
    await expect(enlaceVuelta(page)).toHaveAttribute('href', `${RUTA_CAMPANA}?x=1`);
  });
});

// ---- Criterio 27 ------------------------------------------------------------------------------------------------

test.describe('criterio 27: AvisoVolver se ve con /contacto y con la campaña, y no con cualquier otro valor', () => {
  const TEXTOS_DE_VUELTA = {
    es: {
      contacto: { ruta: '?volver=/contacto', href: '/contacto', aviso: TEXTOS.es.volverContacto, enlace: TEXTOS.es.volverContactoEnlace },
      campana: {
        ruta: '?volver=/mowa-mes/campana',
        href: RUTA_CAMPANA,
        aviso: TEXTOS.es.volverCampana,
        enlace: TEXTOS.es.volverCampanaEnlace,
      },
    },
    en: {
      contacto: { ruta: '?volver=/contacto', href: '/contacto', aviso: TEXTOS.en.volverContacto, enlace: TEXTOS.en.volverContactoEnlace },
      campana: {
        ruta: '?volver=/mowa-mes/campana',
        href: RUTA_CAMPANA,
        aviso: TEXTOS.en.volverCampana,
        enlace: TEXTOS.en.volverCampanaEnlace,
      },
    },
  } as const;

  IDIOMAS.forEach((idioma) => {
    (['contacto', 'campana'] as const).forEach((destino) => {
      test(`${destino} en ${idioma}: su aviso, su enlace y su destino`, async ({ page }) => {
        const caso = TEXTOS_DE_VUELTA[idioma][destino];
        await abrir(page, { idioma, ruta: caso.ruta });

        await expect(avisoVuelta(page)).toContainText(caso.aviso);
        await expect(enlaceVuelta(page)).toHaveText(caso.enlace);
        await expect(enlaceVuelta(page)).toHaveAttribute('href', caso.href);
      });
    });
  });

  test('sin volver, con una ruta que no está en la lista, o con valores que se salen, no se ve el aviso, y no sale nada al sitio ajeno', async ({ page }) => {
    const haciaAjeno: string[] = [];
    const preguntas = vigilarPreguntas(page);
    page.on('request', (pedido) => {
      if (pedido.url().startsWith(SITIO_AJENO)) haciaAjeno.push(pedido.url());
    });
    await abrir(page);

    const sinAviso = [
      '',
      '?volver=/mowa-mes/seguimiento',
      '?volver=/whatsmkt/campana',
      `?volver=${encodeURIComponent(`${SITIO_AJENO}/mowa-mes/campana`)}`,
      `?volver=${encodeURIComponent('//evil.example/mowa-mes/campana')}`,
      `?volver=${encodeURIComponent('javascript:alert(1)')}`,
    ];
    await sinAviso.reduce<Promise<void>>(async (previo, consulta) => {
      await previo;
      await page.goto(`${RUTA}${consulta}`);
      await expect(campo(page, 'limite')).toHaveValue('2500000');
      await expect(avisoVuelta(page)).toBeHidden();
    }, Promise.resolve());

    expect(haciaAjeno).toEqual([]);
    expect(preguntas).toEqual([]);
  });
});

// ---- Criterio 29 (la pantalla) ----------------------------------------------------------------------------------

test('criterio 29: cambiar de idioma repinta índice, aviso, pie y hint, y no pierde lo escrito', async ({ page }) => {
  await abrir(page, { ruta: '?volver=/contacto' });
  await campo(page, 'limite').fill('2400000');

  await page.locator('button[data-lang="en"]').click();

  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: TEXTOS.en.titulo, level: 1 })).toBeVisible();
  await expect(enlaceIndice(page, 'limites')).toContainText(TEXTOS.en.limites);
  await expect(enlaceIndice(page, 'limites')).toContainText(TEXTOS.en.indiceCambios);
  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.en.cambios);
  await expect(page.getByText(TEXTOS.en.hintMb, { exact: true })).toBeVisible();
  await expect(avisoHerramientas(page)).toContainText(TEXTOS.en.herramientas);
  await expect(avisoVuelta(page)).toContainText(TEXTOS.en.volverContacto);
  await expect(enlaceVuelta(page)).toHaveText(TEXTOS.en.volverContactoEnlace);
  await expect(campo(page, 'limite')).toHaveValue('2400000');
});

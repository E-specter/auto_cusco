/**
 * Criterios 1 a 8 de P-5-6 (Cartera): el `h1` y la pestaña; la barra del resultado (sus cifras a 360 y a 1000, su
 * ausencia a 1280, con las métricas a la vista y sin datos); el editor sin tapar; «Ordenar por» entero; el aviso de
 * vuelta frente a la línea «Usar esta selección en»; y la pantalla sin conexión. Contra la API falsa; datos sintéticos.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { montarApi, seleccionGuardada, version } from './api-falsa';
import { ANCHO_MEDIO, enSecuencia, recorrerSinTapar, textoDe } from './p1-apoyo';
import {
  ANCHO_1024,
  CANTIDAD_MAYOR,
  CANTIDAD_MENOR,
  PASOS_EDITOR,
  SELECTOR_BARRA_CARTERA,
  abrirCartera,
  agregarFiltroDias,
  apiCartera,
  avisoDeVuelta,
  barraDeResultado,
  desplazamiento,
  medirOpcionElegida,
  type MedidaOpcion,
  diseno,
  guardadaVacia,
  hintDeGuardar,
  pegadaAlPie,
  usarEn,
} from './p56-apoyo';
import { ALTO_VENTANA, ANCHO_ESCRITORIO, ANCHO_MOVIL, fijarApariencia, ID_SELECCION, type Idioma } from './ux2-apoyo';

const IDIOMAS: Idioma[] = ['es', 'en'];
const vista = (page: Page, ancho: number) => page.setViewportSize({ width: ancho, height: ALTO_VENTANA });
const CARTERA_RUTA = '/cartera';

// ---- Criterio 1: el encabezado -------------------------------------------------------------------------------

test.describe('criterio 1: el único h1 y la pestaña', () => {
  test('en es, el h1 dice «Cartera» dentro de la cabecera de la página, igual que su enlace; la pestaña dice «Cartera — auto_cusco»', async ({
    page,
  }) => {
    await abrirCartera(page, apiCartera());

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.locator('.page__head h1')).toHaveText('Cartera');
    await expect(page.getByRole('link', { name: textoDe('es', 'nav.cartera'), exact: true }).first()).toBeVisible();
    await expect(page).toHaveTitle('Cartera — auto_cusco');
  });

  test('en en, el h1 dice «Portfolio», igual que su enlace', async ({ page }) => {
    await fijarApariencia(page, { language: 'en' });
    await abrirCartera(page, apiCartera());

    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.locator('.page__head h1')).toHaveText('Portfolio');
    await expect(page.getByRole('link', { name: textoDe('en', 'nav.cartera'), exact: true }).first()).toBeVisible();
  });
});

// ---- Criterio 2: la barra con sus cifras, pegada al pie -----------------------------------------------------

const CASOS_DE_LA_BARRA = [
  { nombre: 'con una cantidad menor que los que cumplen', cantidad: String(CANTIDAD_MENOR), texto: '5 cumplen · 2 van' },
  { nombre: 'sin cantidad', cantidad: '', texto: '5 cumplen · 5 van' },
  { nombre: 'con una cantidad mayor que los que cumplen', cantidad: String(CANTIDAD_MAYOR), texto: '5 cumplen · 5 van' },
];

test.describe('criterio 2: la barra del resultado al abrir, a 360 y a 1000', () => {
  [ANCHO_MOVIL, ANCHO_MEDIO].forEach((ancho) => {
    CASOS_DE_LA_BARRA.forEach(({ nombre, cantidad, texto }) => {
      test(`a ${ancho} px, ${nombre}: dice «${texto}» y está pegada al pie`, async ({ page }) => {
        await vista(page, ancho);
        await abrirCartera(page, apiCartera(), CARTERA_RUTA);
        if (cantidad) await page.getByLabel('Cantidad (primeros n)').fill(cantidad);

        const barra = barraDeResultado(page);
        await expect(barra).toBeVisible();
        await expect(barra).toHaveText(texto);
        expect(await pegadaAlPie(barra)).toBe(true);
      });
    });
  });

  test('a 360 px, un filtro nuevo actualiza la barra y no desplaza la página', async ({ page }) => {
    await vista(page, ANCHO_MOVIL);
    await abrirCartera(page, apiCartera({ selecciones: [guardadaVacia()] }), `${CARTERA_RUTA}?seleccion=${ID_SELECCION}`);
    await expect(barraDeResultado(page)).toHaveText('5 cumplen · 5 van');

    await agregarFiltroDias(page);
    const antes = await desplazamiento(page);

    await expect(barraDeResultado(page)).toHaveText('3 cumplen · 3 van');
    expect(await desplazamiento(page)).toBe(antes);
  });
});

// ---- Criterio 3: la barra no se ve a 1280 ni con las métricas a la vista -------------------------------------

/** Si la caja entera del elemento cae dentro de la ventana, por sus cuatro lados. */
const enteraEnLaVentana = (loc: Locator): Promise<boolean> =>
  loc.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= window.innerHeight;
  });

/** Cuánto de las cifras de «Métricas» debe quedar sobre el borde inferior en el caso a medias: un trozo, no la mitad. */
const PX_VISIBLES_DE_LAS_CIFRAS = 20;

/** La parte de las cifras que queda dentro de la ventana, de 0 a 1, medida sobre su caja. */
const fraccionVisible = (loc: Locator): Promise<number> =>
  loc.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return (Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0)) / r.height;
  });

const FRACCION_ENTERA = 1;
const FRACCION_CASI_ENTERA = 0.995;
/** El umbral del observador de Cartera (`cartera.astro`): desde aquí las cifras cuentan como a la vista. */
const UMBRAL_DE_REDONDEO = 0.99;

test.describe('criterio 3: cuándo se ve la barra', () => {
  test('a 1280 px la barra no se ve', async ({ page }) => {
    await vista(page, ANCHO_ESCRITORIO);
    await abrirCartera(page, apiCartera(), CARTERA_RUTA);

    await expect(barraDeResultado(page)).toBeHidden();
  });

  test('a 360 px, con las cifras de «Métricas» enteras a la vista la barra no se ve; al volver arriba sí, y el documento no cambia de alto ni el título se mueve', async ({
    page,
  }) => {
    await vista(page, ANCHO_MOVIL);
    await abrirCartera(page, apiCartera(), CARTERA_RUTA);
    const barra = barraDeResultado(page);
    await expect(barra).toBeVisible();
    const arriba = await diseno(page);

    const cifras = page.locator('[data-flujo]');
    await cifras.scrollIntoViewIfNeeded();
    await expect(cifras).toBeInViewport();
    expect(await enteraEnLaVentana(cifras)).toBe(true);
    await expect(barra).toBeHidden();
    expect(await diseno(page)).toEqual(arriba);

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(barra).toBeVisible();
  });

  test('a 360 px, con las cifras de «Métricas» a medias sobre el borde inferior, la barra se ve', async ({ page }) => {
    await vista(page, ANCHO_MOVIL);
    await abrirCartera(page, apiCartera(), CARTERA_RUTA);
    const cifras = page.locator('[data-flujo]');

    // Deja `PX_VISIBLES_DE_LAS_CIFRAS` de las cifras dentro de la ventana, por el borde inferior.
    await cifras.evaluate((el, px) => {
      const r = el.getBoundingClientRect();
      window.scrollBy(0, r.top - (window.innerHeight - px));
    }, PX_VISIBLES_DE_LAS_CIFRAS);
    await expect
      .poll(() =>
        cifras.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return r.top < window.innerHeight && r.bottom > window.innerHeight;
        }),
      )
      .toBe(true);
    expect(await enteraEnLaVentana(cifras)).toBe(false);

    await expect(barraDeResultado(page)).toBeVisible();
  });

  // El observador da por «a la vista» desde 0,99 (el redondeo). Con el umbral en 1, el caso de 0,995 no dispara nunca:
  // las cifras llegan sin pasar por 1 y la barra se queda donde estaba.
  test('a 360 px, con las cifras de «Métricas» al 99,5 % a la vista, la barra no se ve', async ({ page }) => {
    await vista(page, ANCHO_MOVIL);
    await abrirCartera(page, apiCartera(), CARTERA_RUTA);
    const cifras = page.locator('[data-flujo]');
    await expect(barraDeResultado(page)).toBeVisible();

    await cifras.evaluate((el, fraccion) => {
      const r = el.getBoundingClientRect();
      window.scrollBy(0, r.top - (window.innerHeight - r.height * fraccion));
    }, FRACCION_CASI_ENTERA);
    const visible = await fraccionVisible(cifras);
    expect(visible).toBeGreaterThanOrEqual(UMBRAL_DE_REDONDEO);
    expect(visible).toBeLessThan(FRACCION_ENTERA);

    await expect(barraDeResultado(page)).toBeHidden();
  });
});

// ---- Criterio 4: sin algo que mostrar, la barra no se ve ----------------------------------------------------

test.describe('criterio 4: sin fechas, sin vigente, con una parte que no aplica o sin conexión, la barra no se ve', () => {
  test('sin fechas, la barra no se ve', async ({ page }) => {
    await vista(page, ANCHO_MOVIL);
    await abrirCartera(page, apiCartera({ versiones: [] }), CARTERA_RUTA);

    await expect(barraDeResultado(page)).toBeHidden();
  });

  test('sin versión vigente, la barra no se ve', async ({ page }) => {
    await vista(page, ANCHO_MOVIL);
    await abrirCartera(page, apiCartera({ versiones: [version({ vigente: false })] }), CARTERA_RUTA);

    await expect(barraDeResultado(page)).toBeHidden();
  });

  test('con una selección que tiene partes que no aplican, la barra no se ve', async ({ page }) => {
    await vista(page, ANCHO_MOVIL);
    const api = apiCartera({
      selecciones: [
        seleccionGuardada({
          id: ID_SELECCION,
          nombre: 'Selección rota',
          filtros: ['campo_retirado:igual:x'],
          aplicable: false,
          problemas: [{ parte: 'filtro', expresion: 'campo_retirado:igual:x', detalle: 'El campo no existe' }],
        }),
      ],
    });
    await abrirCartera(page, api, `${CARTERA_RUTA}?seleccion=${ID_SELECCION}`);

    await expect(barraDeResultado(page)).toBeHidden();
  });

  test('sin conexión, la barra no se ve', async ({ page }) => {
    await vista(page, ANCHO_MOVIL);
    await montarApi(page, apiCartera());
    await page.route('**/api/**', (ruta) => ruta.abort('connectionrefused'));
    await page.goto(CARTERA_RUTA);

    await expect(page.getByRole('heading', { name: textoDe('es', 'console.offline.title') })).toBeVisible();
    await expect(barraDeResultado(page)).toBeHidden();
  });
});

// ---- Criterio 5: el editor, sin tapar ----------------------------------------------------------------------

[ANCHO_MOVIL, ANCHO_MEDIO].forEach((ancho) => {
  test(`criterio 5, a ${ancho} px: recorrer el editor con Tab no deja ningún foco bajo la barra`, async ({ page }) => {
    await vista(page, ancho);
    await abrirCartera(page, apiCartera({ selecciones: [guardadaVacia()] }), `${CARTERA_RUTA}?seleccion=${ID_SELECCION}`);
    await agregarFiltroDias(page);
    await agregarFiltroDias(page);
    const agregar = page.getByRole('button', { name: 'Agregar filtro' });
    await agregar.focus();

    const medidos = await recorrerSinTapar(page, 'Tab', PASOS_EDITOR, barraDeResultado(page), SELECTOR_BARRA_CARTERA);

    expect(medidos).toBeGreaterThan(0);
  });
});

// ---- Criterio 6: «Ordenar por» se lee entero ----------------------------------------------------------------

const ORDEN_COMUN = [{ clave: 'selector.orden.ninguno' }, { clave: 'campo.dias_atraso' }] as const;
// Solo a 1280: a 360 px, en inglés, esta etiqueta mide más que el control entero, y un `select` nativo no la parte.
const ORDEN_CON_SEGMENTO = [...ORDEN_COMUN, { clave: 'campo.segmento_financiero' }] as const;

test.describe('criterio 6: «Ordenar por» se lee entero a 360, 1024 y 1280 px, en es y en en', () => {
  [ANCHO_MOVIL, ANCHO_1024, ANCHO_ESCRITORIO].forEach((ancho) => {
    IDIOMAS.forEach((idioma) => {
      test(`a ${ancho} px, en ${idioma}`, async ({ page }) => {
        await vista(page, ancho);
        await fijarApariencia(page, { language: idioma });
        await abrirCartera(page, apiCartera(), CARTERA_RUTA);
        const orden = page.getByLabel(textoDe(idioma, 'selector.orden.campo'), { exact: true });
        const opciones = ancho === ANCHO_ESCRITORIO ? ORDEN_CON_SEGMENTO : ORDEN_COMUN;

        // En secuencia: cada opción se elige, se mide y después se pasa a la siguiente sobre el mismo `select`.
        const medidas: MedidaOpcion[] = [];
        await enSecuencia(opciones, async ({ clave }) => {
          await orden.selectOption({ label: textoDe(idioma, clave) });
          medidas.push(await medirOpcionElegida(orden));
        });
        expect(medidas.map(({ control, necesario }) => necesario <= control)).toEqual(opciones.map(() => true));
      });
    });
  });
});

// ---- Criterio 7: el aviso de vuelta frente a la línea «Usar esta selección en» -------------------------------

test.describe('criterio 7: con ?volver= válido, el aviso de vuelta y no la línea', () => {
  test('desde un canal, con la selección guardada sin cambios, se ve el aviso y no la línea ni su hint', async ({ page }) => {
    await abrirCartera(page, apiCartera({ selecciones: [guardadaVacia()] }), `${CARTERA_RUTA}?seleccion=${ID_SELECCION}&volver=%2Fmowa-mes%2Fcampana`);

    await expect(avisoDeVuelta(page)).toBeVisible();
    await expect(usarEn(page)).toBeHidden();
  });

  test('desde Generar carga, con la selección guardada sin cambios, se ve el aviso y no la línea', async ({ page }) => {
    await abrirCartera(page, apiCartera({ selecciones: [guardadaVacia()] }), `${CARTERA_RUTA}?seleccion=${ID_SELECCION}&volver=%2Fgenerar-carga`);

    await expect(avisoDeVuelta(page)).toBeVisible();
    await expect(usarEn(page)).toBeHidden();
  });

  test('con cambios sin guardar, con ?volver= de un canal, no sale ni la línea ni el hint de guardar', async ({ page }) => {
    await abrirCartera(page, apiCartera({ selecciones: [guardadaVacia()] }), `${CARTERA_RUTA}?seleccion=${ID_SELECCION}&volver=%2Fmowa-mes%2Fcampana`);
    await agregarFiltroDias(page);

    await expect(avisoDeVuelta(page)).toBeVisible();
    await expect(usarEn(page)).toBeHidden();
    await expect(hintDeGuardar(page)).toBeHidden();
  });

  test('sin ?volver=, la línea se ve con la selección guardada, y el aviso no', async ({ page }) => {
    await abrirCartera(page, apiCartera({ selecciones: [guardadaVacia()] }), `${CARTERA_RUTA}?seleccion=${ID_SELECCION}`);

    await expect(usarEn(page)).toBeVisible();
    await expect(avisoDeVuelta(page)).toBeHidden();
  });

  test('con un ?volver= que no es de un canal ni de Generar carga, sale la línea y no el aviso', async ({ page }) => {
    await abrirCartera(page, apiCartera({ selecciones: [guardadaVacia()] }), `${CARTERA_RUTA}?seleccion=${ID_SELECCION}&volver=%2Fno-existe`);

    await expect(usarEn(page)).toBeVisible();
    await expect(avisoDeVuelta(page)).toBeHidden();
  });
});

// ---- Criterio 8: sin conexión, el bloque y «Reintentar» ----------------------------------------------------

IDIOMAS.forEach((idioma) => {
  test(`criterio 8, en ${idioma}: sin API sale el bloque de «Sin conexión», y «Reintentar» deja la pantalla`, async ({ page }) => {
    await fijarApariencia(page, { language: idioma });
    let caida = true;
    await montarApi(page, apiCartera());
    await page.route('**/api/**', (ruta) => (caida ? ruta.abort('connectionrefused') : ruta.fallback()));
    await page.goto(CARTERA_RUTA);

    await expect(page.getByRole('heading', { name: textoDe(idioma, 'console.offline.title') })).toBeVisible();

    caida = false;
    await page.getByRole('button', { name: textoDe(idioma, 'console.offline.retry'), exact: true }).click();

    await expect(page.locator('[data-disponibles]')).toBeVisible();
    await expect(page.getByRole('heading', { name: textoDe(idioma, 'console.offline.title') })).toBeHidden();
  });
});

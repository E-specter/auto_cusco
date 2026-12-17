/**
 * Aceptación de T-HI-F30 (docs/modulos/herramientas/cortes/T-HI-F30.md), criterios 1 a 5. El 6 ya lo cubre
 * `mowa-mes-contacto-aceptacion.spec.ts` y no se repite aquí.
 *
 * Los avisos se montan en el DOM de la página de prueba del editor (`/pruebas/editor-texto`, con el Shell) usando las
 * clases de `ui.css`: un aviso de cada tono (info, warning, danger, success), con un enlace y un `.btn`, y, fuera de
 * ellos, un enlace suelto y un `.btn` suelto de referencia. El criterio 4 mira además «Volver a…» de AvisoVolver, en
 * `/columnas?volver=`.
 *
 * Los colores se leen con getComputedStyle y se pasan a sRGB de 8 bits con un lienzo, así la medida vale sea cual sea
 * el formato en que el CSS escribe el color (hex, hsl, oklch). El contraste se calcula fuera del navegador. Lo que va
 * dentro de `page.evaluate` se serializa: los textos que necesita van como argumento y no hay números sueltos.
 *
 * Todo es sintético.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import { apiDefiniciones, definicionFalsa, manejadorDefiniciones } from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';
import { apiMowaMes, speechOriginal } from './api-falsa-mowa-mes';
import { montarConfiguracion, versionV2Sintetica } from './api-falsa-speech-v2';
import { CONTRASTE_MINIMO, contraste, DECIMALES_RAZON, OPACO } from './hi-f30-contraste';

test.use({ reducedMotion: 'reduce' });

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) ---------------------

const TONOS = ['info', 'warning', 'danger', 'success'] as const;
const TEMAS = ['light', 'dark'] as const;
type Tema = (typeof TEMAS)[number];
/** Tabulaciones como mucho para llegar al enlace con el teclado: el editor deja unas cuantas antes de la prueba. */
const MAX_TABULACIONES = 200;
const RUTA_VOLVER = '/whatsmkt/campana';

/** El mensaje de la página de prueba: un texto corto, solo para tener su editor montado. */
const MENSAJE_CORTO = { nodos: [{ tipo: 'texto', valor: 'Hola.' }] };

// ---- Montaje ---------------------------------------------------------------------------------------

/** Fija el tema antes de cargar, para que la medida sea la del tema y no la de la preferencia del sistema. */
async function fijarTema(page: Page, tema: Tema): Promise<void> {
  await page.addInitScript((elegido) => {
    localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
  }, tema);
}

/**
 * Añade al final de `main` el bloque de prueba. El enlace y el `.btn` sueltos van primero, para que el teclado llegue
 * a ellos antes que a los avisos: así una sola pasada de Tab mide el enlace suelto y luego el de cada aviso.
 */
async function montarAvisos(page: Page): Promise<void> {
  await page.evaluate((tonos) => {
    const destino = document.querySelector('main') ?? document.body;
    const bloque = document.createElement('div');
    bloque.id = 'bloque-prueba-f30';
    const avisos = tonos
      .map(
        (tono) => `<section id="aviso-${tono}" class="notice notice--${tono}">
          <p>Texto del aviso de ${tono} con <a id="enlace-${tono}" href="#${tono}">enlace del aviso</a>.</p>
          <a id="boton-${tono}" class="btn btn--sm" href="#boton-${tono}">Botón del aviso</a>
        </section>`,
      )
      .join('');
    bloque.innerHTML = `
      <p id="parrafo-fuera">Texto suelto con <a id="enlace-fuera" href="#fuera">enlace suelto</a>.</p>
      <a id="boton-fuera" class="btn btn--sm" href="#boton-fuera">Botón suelto</a>
      ${avisos}`;
    destino.append(bloque);
  }, TONOS);
}

/** Abre la página de prueba del editor con el tema dado y le monta los avisos de prueba. */
async function abrirPagina(page: Page, tema: Tema): Promise<void> {
  await fijarTema(page, tema);
  const api = apiVacia();
  api.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia())];
  await montarApi(page, api);
  await page.goto(`/pruebas/editor-texto?componente=editor&expresion=${encodeURIComponent(JSON.stringify(MENSAJE_CORTO))}`);
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
  await montarAvisos(page);
}

/** Abre Columnas con una definición y `?volver=` de WhatsMKT, para que AvisoVolver muestre su enlace «Volver a…». */
async function abrirAvisoVolver(page: Page, tema: Tema): Promise<void> {
  await fijarTema(page, tema);
  const api = apiDefiniciones();
  api.definiciones.push(definicionFalsa({ id: 1 }));
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(api)];
  await montarApi(page, base);
  await page.goto(`/columnas?definicion=1&volver=${encodeURIComponent(RUTA_VOLVER)}`);
  await expect(page.locator('[data-volver-enlace]')).toBeVisible();
  await montarAvisos(page);
}

// ---- Medidas ---------------------------------------------------------------------------------------

/** El color del enlace, el del aviso que lo contiene y el primer fondo opaco hacia arriba, en sRGB de 8 bits. */
function coloresDelEnlace(page: Page, selector: string) {
  return page.evaluate((sel) => {
    const lienzo = document.createElement('canvas');
    const ctx = lienzo.getContext('2d', { willReadFrequently: true })!;
    const enRgba = (css: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a };
    };
    const primerFondo = (n: HTMLElement | null): { r: number; g: number; b: number; a: number } => {
      if (!n) return enRgba('rgba(0, 0, 0, 0)');
      const c = enRgba(getComputedStyle(n).backgroundColor);
      return c.a === 0 ? primerFondo(n.parentElement) : c;
    };
    const el = document.querySelector<HTMLElement>(sel)!;
    const aviso = el.closest<HTMLElement>('.notice')!;
    return {
      enlace: enRgba(getComputedStyle(el).color),
      colorAviso: enRgba(getComputedStyle(aviso).color),
      fondo: primerFondo(aviso),
    };
  }, selector);
}

/** El estilo calculado de un elemento que importa para el criterio: texto, subrayado, caja, contorno y foco. */
function estiloDe(page: Page, selector: string) {
  return page.evaluate((sel) => {
    const el = document.querySelector<HTMLElement>(sel)!;
    const s = getComputedStyle(el);
    return {
      color: s.color,
      backgroundColor: s.backgroundColor,
      textDecorationLine: s.textDecorationLine,
      fontWeight: s.fontWeight,
      fontSize: s.fontSize,
      borderTopColor: s.borderTopColor,
      borderTopWidth: s.borderTopWidth,
      borderTopStyle: s.borderTopStyle,
      paddingTop: s.paddingTop,
      paddingInlineStart: s.paddingInlineStart,
      outlineStyle: s.outlineStyle,
      outlineWidth: s.outlineWidth,
      enfocadoVisible: el.matches(':focus-visible'),
    };
  }, selector);
}

/** Espera a que terminen las transiciones del elemento: una medida tomada a medio camino no vale. */
async function esperarQueTermine(page: Page, selector: string): Promise<void> {
  await page.locator(selector).evaluate(async (el) => {
    await Promise.all(el.getAnimations({ subtree: true }).map((animacion) => animacion.finished.catch(() => undefined)));
  });
}

/** Pasa el foco con Tab hasta el elemento, como quien usa el teclado. */
async function tabHasta(page: Page, selector: string, restantes = MAX_TABULACIONES): Promise<void> {
  const enfocado = await page.locator(selector).evaluate((el) => el === document.activeElement);
  if (enfocado) return;
  if (restantes === 0) throw new Error(`Con Tab no se llegó a ${selector}`);
  await page.keyboard.press('Tab');
  return tabHasta(page, selector, restantes - 1);
}

// ---- Criterio 1: el color y el subrayado ----------------------------------------------------------

TONOS.forEach((tono) =>
  TEMAS.forEach((tema) =>
    test(`1 (${tono}, ${tema}): el enlace del aviso tiene el color del aviso y va subrayado`, async ({ page }) => {
      await abrirPagina(page, tema);

      const medida = await coloresDelEnlace(page, `#enlace-${tono}`);
      const estilo = await estiloDe(page, `#enlace-${tono}`);

      expect(medida.enlace, 'el enlace y el aviso no tienen el mismo color').toEqual(medida.colorAviso);
      expect(estilo.textDecorationLine).toContain('underline');
    }),
  ),
);

// ---- Criterio 2: el contraste del enlace sobre el fondo del aviso ---------------------------------

TONOS.forEach((tono) =>
  TEMAS.forEach((tema) =>
    test(`2 (${tono}, ${tema}): el enlace tiene al menos 4.5:1 sobre el fondo del aviso`, async ({ page }) => {
      await abrirPagina(page, tema);

      const medida = await coloresDelEnlace(page, `#enlace-${tono}`);
      const razon = contraste(medida.enlace, medida.fondo);

      expect(medida.fondo.a, 'el fondo del aviso no es opaco: la medida no vale').toBe(OPACO);
      expect(
        razon,
        `contraste medido ${razon.toFixed(DECIMALES_RAZON)}:1 (enlace ${JSON.stringify(medida.enlace)} sobre ${JSON.stringify(medida.fondo)}); no se cambia ningún color, lo decide leader_designer`,
      ).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
    }),
  ),
);

// ---- Criterio 3: el puntero y el teclado ----------------------------------------------------------

TONOS.forEach((tono) =>
  TEMAS.forEach((tema) =>
    test(`3 (${tono}, ${tema}): al pasar el puntero, el color se queda y el subrayado se separa como en un enlace suelto; el foco por teclado se ve igual`, async ({
      page,
    }) => {
      await abrirPagina(page, tema);

      await page.locator('#enlace-fuera').hover();
      await esperarQueTermine(page, '#enlace-fuera');
      const sueltoConPuntero = await estiloDe(page, '#enlace-fuera');
      await page.locator(`#enlace-${tono}`).hover();
      await esperarQueTermine(page, `#enlace-${tono}`);
      const dentroConPuntero = await estiloDe(page, `#enlace-${tono}`);
      const aviso = await estiloDe(page, `#aviso-${tono}`);

      expect(dentroConPuntero.color, 'al pasar el puntero, el enlace no conserva el color del aviso').toBe(aviso.color);
      expect(dentroConPuntero.textDecorationLine).toBe(sueltoConPuntero.textDecorationLine);

      await tabHasta(page, '#enlace-fuera');
      const sueltoConTeclado = await estiloDe(page, '#enlace-fuera');
      await tabHasta(page, `#enlace-${tono}`);
      const dentroConTeclado = await estiloDe(page, `#enlace-${tono}`);

      expect(sueltoConTeclado.enfocadoVisible, 'el enlace suelto no muestra su foco por teclado').toBe(true);
      expect(dentroConTeclado.enfocadoVisible).toBe(true);
      expect({ estilo: dentroConTeclado.outlineStyle, ancho: dentroConTeclado.outlineWidth }).toEqual({
        estilo: sueltoConTeclado.outlineStyle,
        ancho: sueltoConTeclado.outlineWidth,
      });
      expect(dentroConTeclado.outlineStyle).not.toBe('none');
    }),
  ),
);

// ---- Criterio 4: un .btn dentro de un aviso se ve como fuera --------------------------------------

TONOS.forEach((tono) =>
  TEMAS.forEach((tema) =>
    test(`4 (${tono}, ${tema}): un .btn dentro del aviso se ve igual que el mismo .btn fuera`, async ({ page }) => {
      await abrirPagina(page, tema);

      const dentro = await estiloDe(page, `#boton-${tono}`);
      const fuera = await estiloDe(page, '#boton-fuera');

      expect(dentro).toEqual(fuera);
    }),
  ),
);

TEMAS.forEach((tema) =>
  test(`4 (AvisoVolver, ${tema}): «Volver a…» se ve igual que un .btn suelto`, async ({ page }) => {
    await abrirAvisoVolver(page, tema);

    const volver = await estiloDe(page, '[data-volver-enlace]');
    const suelto = await estiloDe(page, '#boton-fuera');

    expect(volver).toEqual(suelto);
  }),
);

// ---- Criterio 5: un enlace fuera de un aviso no cambia --------------------------------------------

TEMAS.forEach((tema) =>
  test(`5 (${tema}): un enlace fuera de un aviso conserva el color y el subrayado de un enlace suelto`, async ({ page }) => {
    await abrirPagina(page, tema);

    // Referencia: un enlace puesto en el cuerpo, sin ningún aviso por encima. Sin la regla, los dos son iguales.
    const referencia = await page.evaluate(() => {
      const a = document.createElement('a');
      a.href = '#referencia';
      a.textContent = 'referencia';
      document.body.append(a);
      const s = getComputedStyle(a);
      const medida = { color: s.color, textDecorationLine: s.textDecorationLine };
      a.remove();
      return medida;
    });
    const fuera = await estiloDe(page, '#enlace-fuera');
    const parrafo = await page.evaluate(() => getComputedStyle(document.querySelector('#parrafo-fuera')!).color);

    expect(fuera.color).toBe(referencia.color);
    expect(fuera.textDecorationLine).toBe(referencia.textDecorationLine);
    expect(fuera.color, 'el enlace suelto ha tomado el color de su párrafo').not.toBe(parrafo);
  }),
);

// ---- Criterio 6: los dos avisos de la configuración de MOWA MES ------------------------------------

const RUTA_CONFIGURACION = '/mowa-mes/configuracion';
const TITULO_CONFIGURACION = 'Configuración de MOWA MES';
const AVISOS_MOWA = ['[data-sin-whatsapp-texto] a', '[data-falta-whatsapp-texto] a'] as const;

/**
 * Sin número compartido y con la versión 2 del speech, los dos avisos de la configuración se ven a la vez: el de
 * «Speech por segmento» (sin WhatsApp) y el del segmento que usa [whatsapp] (falta el WhatsApp).
 */
async function abrirConfiguracionSinNumero(page: Page, tema: Tema): Promise<void> {
  await fijarTema(page, tema);
  const api = apiMowaMes();
  api.contacto = { whatsapp: null };
  api.versiones.push(versionV2Sintetica(speechOriginal()));
  await montarConfiguracion(page, api);
  await page.goto(RUTA_CONFIGURACION);
  await expect(page.getByRole('heading', { name: TITULO_CONFIGURACION })).toBeVisible();
  await page.locator('#mm-version').selectOption({ label: 'Speech v2' });
  await expect(page.locator('[data-sin-whatsapp]')).toBeVisible();
  await expect(page.locator('[data-speech-falta-whatsapp]')).toBeVisible();
}

AVISOS_MOWA.forEach((selector) =>
  TEMAS.forEach((tema) =>
    test(`6 (${selector}, ${tema}): el enlace de la configuración de MOWA MES tiene el color del aviso y va subrayado`, async ({
      page,
    }) => {
      await abrirConfiguracionSinNumero(page, tema);

      const medida = await coloresDelEnlace(page, selector);
      const estilo = await estiloDe(page, selector);

      expect(medida.enlace, 'el enlace y su aviso no tienen el mismo color').toEqual(medida.colorAviso);
      expect(estilo.textDecorationLine).toContain('underline');
    }),
  ),
);

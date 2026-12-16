/**
 * T-HI-F17: pulido de la interfaz a 360 px (docs/interfaz-comun.md, §1 y §2; corte
 * docs/modulos/herramientas/cortes/T-HI-F17.md).
 *
 * Escrito por el audit antes de leer la solución. Cada prueba lleva el número del criterio del corte
 * en su título («C1», «C2»…). Mide con cajas (boundingBox) y estilos computados, no con capturas.
 * La regresión de las pruebas existentes (criterio 16) no vive aquí: se corre con las specs del módulo.
 * Datos sintéticos (900000xxx).
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { apiMowaMes, type ApiFalsaMowaMes } from './api-falsa-mowa-mes';
import { montarConfiguracion, versionV2Sintetica, type ApiFalsaSpeechV2 } from './api-falsa-speech-v2';
import {
  apiSupervisionCalendario,
  apiVacia,
  montarApi,
  montarApiSupervisionCalendario,
  productosSinteticos,
  version,
  type ApiFalsaSupervisionCalendario,
} from './api-falsa';

const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const ANCHO_MOVIL = 360;
const ANCHO_ESCRITORIO = 1280;
const ALTO_VENTANA = 720;
const ALTO_MOVIL = 800;
const ALTO_CONFIGURACION = 900;
const PRODUCTOS_CARTERA = 120;
/** Redondeo de los pixeles fraccionarios del navegador. */
const TOLERANCIA = 1;
const TOLERANCIA_FILA = 2;
const MEDIO_PIXEL = 0.5;
/** 44 px con medio pixel de margen: el mínimo para el dedo. */
const MINIMO_TOQUE = 43.5;
/** El alto de una acción de Supervisores, en rem (2.75rem = 44 px con la raíz a 16 px). */
const ALTURA_ACCION_REM = 2.75;
const RELLENO_PX = 2400;
const SOBRA_MINIMA_PX = 1000;
const DESPLAZADO_MINIMO_PX = 500;
const TIEMPO_REINTENTO_MS = 1500;
const CONFLICTO = 409;
/** El texto que muestra la página ante un 409 al crear (es.json, mowaMes.speech.error.nombreRepetido). */
const TEXTO_NOMBRE_REPETIDO = 'Ya existe una versión con ese nombre. Elige otro.';
const N_SECCIONES = 3;
const N_SEGMENTOS = 6;
const N_PROCEDENCIAS = 3;
const N_ACCIONES = 3;
/** El tercer segmento del speech es 9 a 30. */
const SEGMENTO_9_A_30 = 2;
const RUTA_CONFIGURACION = '/mowa-mes/configuracion';

// Con movimiento reducido cada pantalla llega a su estado final de una vez, como en las demás specs de axe.
test.use({ reducedMotion: 'reduce' });

type Idioma = 'es' | 'en';
type Tema = 'light' | 'dark';
interface Caja {
  x: number;
  y: number;
  width: number;
  height: number;
}
interface Ajustes {
  ancho?: number;
  alto?: number;
  idioma?: Idioma;
  tema?: Tema;
}

// ---- Preparación -------------------------------------------------------------------------------------------

async function preparar(page: Page, { ancho = ANCHO_MOVIL, alto = ALTO_VENTANA, idioma = 'es', tema = 'light' }: Ajustes = {}): Promise<void> {
  await page.setViewportSize({ width: ancho, height: alto });
  await page.addInitScript((ajuste: { idioma: string; tema: string }) => {
    localStorage.setItem('app:appearance', JSON.stringify({ theme: ajuste.tema, language: ajuste.idioma }));
  }, { idioma, tema });
}

async function abrirCartera(page: Page, ajustes: Ajustes = {}): Promise<void> {
  await preparar(page, ajustes);
  const api = apiVacia();
  api.versiones = [version()];
  api.productos = productosSinteticos(PRODUCTOS_CARTERA);
  await montarApi(page, api);
  await page.goto('/cartera');
  await expect(page.locator('.productos__tabla')).toBeVisible();
}

// ---- Localizadores y medidas --------------------------------------------------------------------------------

const cabecera = (page: Page) => page.locator('header.chrome');
const secciones = (page: Page) => page.locator('nav[data-navegacion] ul.nav__seccion');
const modulo = (page: Page, nombre: string) =>
  page.locator('nav[data-navegacion] .nav__modulo').filter({ has: page.getByRole('button', { name: nombre }) });
const whatsmkt = (page: Page) => modulo(page, 'WhatsMKT');
const disparadorWhatsmkt = (page: Page) => whatsmkt(page).locator('[data-disparador]');
const panelWhatsmkt = (page: Page) => whatsmkt(page).locator('[data-panel]');

async function cajaDe(loc: Locator): Promise<Caja> {
  const caja = await loc.boundingBox();
  if (!caja) throw new Error('El elemento no tiene caja: no se muestra.');
  return caja;
}

/** Los elementos que el navegador pinta (no `display: none` ni `visibility: hidden`). */
async function seMuestra(loc: Locator): Promise<boolean> {
  return loc.evaluate((el) => {
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  });
}

async function visibles(loc: Locator): Promise<Locator[]> {
  const todos = await loc.all();
  const estado = await Promise.all(todos.map((el) => el.isVisible()));
  return todos.filter((_, i) => estado[i]);
}

/** Dos cajas comparten fila si sus alturas se cruzan. */
const enLaMismaFila = (a: Caja, b: Caja) => a.y < b.y + b.height && b.y < a.y + a.height;

const desborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** La página mide más que la ventana: hace falta para bajar hasta el final y ver la cabecera salir. */
async function paginaMasAlta(page: Page): Promise<void> {
  await page.evaluate((alto) => {
    const relleno = document.createElement('div');
    relleno.setAttribute('aria-hidden', 'true');
    relleno.style.height = `${alto}px`;
    document.body.append(relleno);
  }, RELLENO_PX);
  const sobra = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  expect(sobra, 'la página debe ser más alta que la ventana').toBeGreaterThan(SOBRA_MINIMA_PX);
}

async function bajarHastaElFinal(page: Page): Promise<void> {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForFunction((minimo) => window.scrollY > minimo, DESPLAZADO_MINIMO_PX);
}

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(resumen).toEqual([]);
}

// ---- C1 a C4: la barra a 360 px, en es y en -----------------------------------------------------------------

(['es', 'en'] as const).forEach((idioma) => {
  test.describe(`la barra a 360 px, en ${idioma}`, () => {
    test('C1: la página no desborda en horizontal', async ({ page }) => {
      await abrirCartera(page, { ancho: ANCHO_MOVIL, idioma });
      expect(await desborde(page)).toBeLessThanOrEqual(0);
    });

    test('C2: ningún «|» ni «·» se ve: cada divisor y cada punto tiene caja vacía o no se muestra', async ({ page }) => {
      await abrirCartera(page, { ancho: ANCHO_MOVIL, idioma });
      const signos = await page.locator('nav[data-navegacion] .nav__divisor, nav[data-navegacion] .nav__punto').all();
      expect(signos.length).toBeGreaterThan(0);

      const mostrados = (await Promise.all(signos.map(async (signo) => ((await seMuestra(signo)) ? signo : null)))).filter(
        (signo): signo is Locator => signo !== null,
      );
      await Promise.all(
        mostrados.map(async (signo) => {
          const caja = await signo.boundingBox();
          const texto = (await signo.textContent()) ?? '';
          expect(caja === null || caja.width * caja.height === 0, `«${texto}» se ve a 360 px`).toBe(true);
        }),
      );
    });

    test('C3: cada sección empieza en su propia fila, en el orden de la navegación', async ({ page }) => {
      await abrirCartera(page, { ancho: ANCHO_MOVIL, idioma });
      const lista = secciones(page);
      await expect(lista).toHaveCount(N_SECCIONES);
      // El orden se comprueba por contenido, no por nombre: así sirve en es y en en.
      await expect(lista.nth(0).locator('a[href="/generar-carga"]')).toBeVisible();
      await expect(lista.nth(1).getByRole('button', { name: 'MOWA MES' })).toBeVisible();
      await expect(lista.nth(N_SECCIONES - 1).locator('[data-modulo="herramientas"]')).toBeVisible();

      const cajas = await Promise.all((await lista.all()).map(cajaDe));
      cajas.slice(1).forEach((caja, i) => {
        expect(caja.y, 'una sección empieza dentro de la anterior').toBeGreaterThanOrEqual(
          cajas[i].y + cajas[i].height - TOLERANCIA,
        );
      });
    });

    test('C4: cada enlace y botón visible de la barra mide al menos 44 px de alto', async ({ page }) => {
      await abrirCartera(page, { ancho: ANCHO_MOVIL, idioma });
      const controles = await visibles(page.locator('nav[data-navegacion] .nav__enlace, nav[data-navegacion] .nav__disparador'));
      expect(controles.length).toBeGreaterThan(0);

      await Promise.all(
        controles.map(async (control) => {
          const texto = ((await control.textContent()) ?? '').trim();
          expect((await cajaDe(control)).height, `alto de «${texto}»`).toBeGreaterThanOrEqual(MINIMO_TOQUE);
        }),
      );
    });
  });
});

test('C5: a 360 px la cabecera es static y sale de la vista al bajar hasta el final', async ({ page }) => {
  await abrirCartera(page, { ancho: ANCHO_MOVIL });
  await paginaMasAlta(page);
  await expect(cabecera(page)).toHaveCSS('position', 'static');

  await bajarHastaElFinal(page);
  await expect(cabecera(page)).not.toBeInViewport();
});

// ---- C6 a C8: el desplegable de WhatsMKT abierto a 360 px ---------------------------------------------------

test('C6: con el desplegable de WhatsMKT abierto a 360 px, ningún enlace ni botón de la barra se cruza con el panel, y el panel cabe a lo ancho', async ({ page }) => {
  await abrirCartera(page, { ancho: ANCHO_MOVIL });
  await disparadorWhatsmkt(page).click();
  await expect(disparadorWhatsmkt(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(panelWhatsmkt(page)).toBeVisible();

  // El panel es el que controla el botón abierto (aria-controls); los controles de la barra son los que no están dentro de un panel.
  const medidas = await page.evaluate(() => {
    const abierto = document.querySelector('nav[data-navegacion] [data-disparador][aria-expanded="true"]');
    const panel = abierto ? document.getElementById(abierto.getAttribute('aria-controls') ?? '') : null;
    if (!panel) return null;
    const p = panel.getBoundingClientRect();
    const cruces = [...document.querySelectorAll('nav[data-navegacion] .nav__enlace, nav[data-navegacion] .nav__disparador')]
      .filter((el) => !el.closest('[data-panel]') && el.getClientRects().length > 0)
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top;
      })
      .map((el) => el.textContent?.trim() ?? '');
    return { cruces, izquierda: p.left, derecha: p.right, ventana: window.innerWidth };
  });

  expect(medidas, 'el botón abierto debe controlar un panel').not.toBeNull();
  expect(medidas!.cruces, 'enlaces o botones tapados por el panel').toEqual([]);
  expect(medidas!.izquierda).toBeGreaterThanOrEqual(-MEDIO_PIXEL);
  expect(medidas!.derecha).toBeLessThanOrEqual(medidas!.ventana + MEDIO_PIXEL);
});

test('C7: con el panel abierto a 360 px, cada entrada mide al menos 44 px de alto', async ({ page }) => {
  await abrirCartera(page, { ancho: ANCHO_MOVIL });
  await disparadorWhatsmkt(page).click();
  await expect(panelWhatsmkt(page)).toBeVisible();

  const entradas = await visibles(panelWhatsmkt(page).locator('.nav__item'));
  expect(entradas.length).toBeGreaterThan(0);
  await Promise.all(
    entradas.map(async (entrada) => {
      const texto = ((await entrada.textContent()) ?? '').trim();
      expect((await cajaDe(entrada)).height, `alto de «${texto}»`).toBeGreaterThanOrEqual(MINIMO_TOQUE);
    }),
  );
});

test('C8: Escape cierra el panel, devuelve el foco a su botón y la barra vuelve a su alto', async ({ page }) => {
  await abrirCartera(page, { ancho: ANCHO_MOVIL });
  const altoCerrada = (await cajaDe(cabecera(page))).height;

  // Con el foco en el botón, la flecha abajo lo abre y pasa el foco a su primera entrada (como en navegacion.spec.ts).
  await disparadorWhatsmkt(page).focus();
  await page.keyboard.press('ArrowDown');
  await expect(panelWhatsmkt(page).locator('.nav__item').first()).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(disparadorWhatsmkt(page)).toHaveAttribute('aria-expanded', 'false');
  await expect(panelWhatsmkt(page)).toBeHidden();
  await expect(disparadorWhatsmkt(page)).toBeFocused();

  const altoDespues = (await cajaDe(cabecera(page))).height;
  expect(Math.abs(altoDespues - altoCerrada)).toBeLessThanOrEqual(TOLERANCIA);
});

// ---- C9: a 1280 px, todo como hoy --------------------------------------------------------------------------

test('C9: a 1280 px se ven los divisores y los puntos, las secciones van en una línea, el panel flota y la cabecera sigue fija', async ({ page }) => {
  await abrirCartera(page, { ancho: ANCHO_ESCRITORIO, alto: ALTO_VENTANA });
  const nav = page.locator('nav[data-navegacion]');

  const divisores = nav.locator('.nav__divisor');
  await expect(divisores).toHaveText(['|', '|']);
  await Promise.all((await divisores.all()).map((divisor) => expect(divisor).toBeVisible()));
  await expect(nav.locator('.nav__punto').first()).toHaveText('·');
  await expect(nav.locator('.nav__punto').first()).toBeVisible();

  const cajas = await Promise.all((await secciones(page).all()).map(cajaDe));
  expect(cajas).toHaveLength(N_SECCIONES);
  cajas.forEach((caja) => {
    expect(Math.abs(caja.y - cajas[0].y), 'las secciones no van en una línea').toBeLessThanOrEqual(TOLERANCIA_FILA);
  });

  await expect(cabecera(page)).toHaveCSS('position', 'sticky');
  await paginaMasAlta(page);
  await bajarHastaElFinal(page);
  expect(Math.abs((await cajaDe(cabecera(page))).y)).toBeLessThanOrEqual(TOLERANCIA);
  await expect(cabecera(page)).toBeInViewport();

  await disparadorWhatsmkt(page).click();
  await expect(panelWhatsmkt(page)).toBeVisible();
  await expect(panelWhatsmkt(page)).toHaveCSS('position', 'absolute');
  const boton = await cajaDe(disparadorWhatsmkt(page));
  const panel = await cajaDe(panelWhatsmkt(page));
  expect(panel.y, 'el panel no cae bajo su botón').toBeGreaterThanOrEqual(boton.y + boton.height - TOLERANCIA);
});

// ---- C10 y C11: Supervisores con tres procedencias ---------------------------------------------------------

function apiTresProcedencias(): ApiFalsaSupervisionCalendario {
  const api = apiSupervisionCalendario();
  api.supervision = {
    procedencias: ['Procedencia A', 'Procedencia B', 'Procedencia C'],
    supervisores: [
      { numero: '900000101', procedencia: 'Procedencia A', documento: '00000001' },
      { numero: '900000102', procedencia: 'Procedencia B', documento: '00000002' },
      { numero: '900000103', procedencia: 'Procedencia C', documento: '00000003' },
    ],
  };
  return api;
}

const filasSupervisores = (page: Page) => page.locator('ol[data-procedencias] > li.supervisores-fila');
const alturaDeBoton = (page: Page) =>
  page.evaluate((rem) => parseFloat(getComputedStyle(document.documentElement).fontSize) * rem, ALTURA_ACCION_REM);

test('C10: a 360 px, número y campo en una fila; Subir, Bajar y Quitar debajo, en ese orden, de 2.75rem y alineados con el campo', async ({ page }) => {
  await preparar(page, { ancho: ANCHO_MOVIL, alto: ALTO_MOVIL });
  await montarApiSupervisionCalendario(page, apiTresProcedencias());
  await page.goto('/supervisores');
  const filas = filasSupervisores(page);
  await expect(filas).toHaveCount(N_PROCEDENCIAS);
  const alto = await alturaDeBoton(page);

  await Promise.all(
    (await filas.all()).map(async (fila) => {
      const orden = await cajaDe(fila.locator('.supervisores-fila__orden'));
      const campo = await cajaDe(fila.locator('input[data-procedencia]'));
      expect(enLaMismaFila(orden, campo), 'el número y el campo no comparten fila').toBe(true);

      const botones = fila.locator('.supervisores-fila__acciones button');
      await expect(botones).toHaveCount(N_ACCIONES);
      const nombres = await botones.evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') ?? ''));
      expect(nombres.map((n) => n.split(' ')[0])).toEqual(['Subir', 'Bajar', 'Quitar']);

      const cajas = await Promise.all((await botones.all()).map(cajaDe));
      cajas.forEach((caja) => {
        expect(Math.abs(caja.height - alto), 'alto de una acción').toBeLessThanOrEqual(TOLERANCIA);
        expect(caja.y, 'una acción no va debajo del campo').toBeGreaterThanOrEqual(campo.y + campo.height - TOLERANCIA);
        // Una sola fila de acciones, alineada con el campo, en el orden de siempre.
        expect(Math.abs(caja.y - cajas[0].y)).toBeLessThanOrEqual(TOLERANCIA);
      });
      expect(Math.abs(cajas[0].x - campo.x)).toBeLessThanOrEqual(TOLERANCIA);
      cajas.slice(1).forEach((caja, i) => expect(cajas[i].x).toBeLessThan(caja.x));
    }),
  );

  expect(await desborde(page)).toBeLessThanOrEqual(0);
});

test('C11: a 1280 px la fila se ve como hoy, con número, campo y acciones en una sola fila, y los tres botones del mismo alto', async ({ page }) => {
  await preparar(page, { ancho: ANCHO_ESCRITORIO, alto: ALTO_MOVIL });
  await montarApiSupervisionCalendario(page, apiTresProcedencias());
  await page.goto('/supervisores');
  const filas = filasSupervisores(page);
  await expect(filas).toHaveCount(N_PROCEDENCIAS);

  await Promise.all(
    (await filas.all()).map(async (fila) => {
      const orden = await cajaDe(fila.locator('.supervisores-fila__orden'));
      const campo = await cajaDe(fila.locator('input[data-procedencia]'));
      const cajas = await Promise.all((await fila.locator('.supervisores-fila__acciones button').all()).map(cajaDe));

      expect(cajas).toHaveLength(N_ACCIONES);
      expect(enLaMismaFila(orden, campo)).toBe(true);
      cajas.forEach((caja) => {
        expect(enLaMismaFila(caja, campo), 'una acción no está en la fila del campo').toBe(true);
        expect(Math.abs(caja.height - cajas[0].height)).toBeLessThanOrEqual(TOLERANCIA);
      });
      expect(orden.x).toBeLessThan(campo.x);
      expect(campo.x).toBeLessThan(cajas[0].x);
    }),
  );
});

// ---- C12 a C14: el nombre de la versión del speech (MOWA MES) -----------------------------------------------

const nombreVersion = (page: Page) => page.locator('#mm-speech-nombre');
const pistaVersion = (page: Page) => page.locator('#mm-speech-nombre-hint');
const segmentos = (page: Page) => page.locator('#mm-speech-v2 [data-segmento-botones] button');
const idsDescripcion = async (campo: Locator): Promise<string[]> =>
  ((await campo.getAttribute('aria-describedby')) ?? '').split(' ').filter(Boolean);

async function abrirConfiguracion(
  page: Page,
  ajustes: Ajustes = {},
  ajustar?: (api: ApiFalsaMowaMes) => void,
): Promise<ApiFalsaSpeechV2> {
  await preparar(page, { ancho: ANCHO_ESCRITORIO, alto: ALTO_CONFIGURACION, ...ajustes });
  const api = apiMowaMes();
  const { v2 } = await montarConfiguracion(page, api);
  ajustar?.(api);
  await page.goto(RUTA_CONFIGURACION);
  await expect(segmentos(page)).toHaveCount(N_SEGMENTOS);
  return v2;
}

test('C12: con una versión nueva, el nombre no lleva placeholder y el hint dice lo que pasa con el campo vacío (es)', async ({ page }) => {
  await abrirConfiguracion(page, { idioma: 'es' });
  await expect(nombreVersion(page)).toBeVisible();

  expect((await nombreVersion(page).getAttribute('placeholder')) ?? '').toBe('');
  await expect(pistaVersion(page)).toBeVisible();
  await expect(pistaVersion(page)).toHaveText('Vacío: se llamará Speech N');
  expect(await idsDescripcion(nombreVersion(page))).toContain('mm-speech-nombre-hint');
  await expect(nombreVersion(page)).toHaveAccessibleDescription('Vacío: se llamará Speech N');
});

test('C12: con una versión nueva, el hint sale en inglés cuando el idioma es en', async ({ page }) => {
  await abrirConfiguracion(page, { idioma: 'en' });
  await expect(nombreVersion(page)).toBeVisible();

  expect((await nombreVersion(page).getAttribute('placeholder')) ?? '').toBe('');
  await expect(pistaVersion(page)).toHaveText('Empty: it will be named Speech N');
  await expect(nombreVersion(page)).toHaveAccessibleDescription('Empty: it will be named Speech N');
});

test('C13: al editar una versión que ya existe, el hint no se ve y no está en aria-describedby', async ({ page }) => {
  await abrirConfiguracion(page, {}, (api) => {
    api.versiones.push(versionV2Sintetica(api.versiones[0]));
  });
  await page.locator('#mm-version').selectOption({ label: 'Speech v2' });
  await expect(page.locator('#mm-speech-v2')).toBeVisible();
  await expect(segmentos(page)).toHaveCount(N_SEGMENTOS);

  await expect(pistaVersion(page)).toBeHidden();
  expect(await idsDescripcion(nombreVersion(page))).not.toContain('mm-speech-nombre-hint');
});

test('C14: con el nombre en error, aria-describedby lleva el hint y el error; al corregir el nombre, el error sale y el hint queda', async ({ page }) => {
  const v2 = await abrirConfiguracion(page);
  // El backend rechaza el nombre repetido; la respuesta se repite mientras haya guion.
  v2.respuestasCrear = [{ estado: CONFLICTO, cuerpo: { detail: 'Ya existe una version con ese nombre', codigo: null } }];

  await segmentos(page).nth(SEGMENTO_9_A_30).click();
  await page.locator('#mm-speech-v2').getByRole('textbox').last().fill(', pague ya y evite el cobro.');
  await nombreVersion(page).fill('Repetido');
  // Mientras el editor revisa el texto, Guardar no envía y muestra «pendiente»: se pulsa hasta que llegue la respuesta 409,
  // y se espera su texto exacto, no cualquier error.
  await expect(async () => {
    await page.locator('[data-speech-guardar]').click();
    await expect(page.locator('#mm-speech-error')).toHaveText(TEXTO_NOMBRE_REPETIDO, { timeout: TIEMPO_REINTENTO_MS });
  }).toPass();

  await expect(page.locator('#mm-speech-error')).toHaveText(TEXTO_NOMBRE_REPETIDO);
  const conError = await idsDescripcion(nombreVersion(page));
  expect(conError).toContain('mm-speech-error');
  await expect(pistaVersion(page)).toBeVisible();
  expect(conError).toContain('mm-speech-nombre-hint');

  await nombreVersion(page).fill('Nombre corregido');
  await expect(page.locator('#mm-speech-error')).toBeHidden();
  expect(await idsDescripcion(nombreVersion(page))).not.toContain('mm-speech-error');
  await expect(pistaVersion(page)).toBeVisible();
  expect(await idsDescripcion(nombreVersion(page))).toContain('mm-speech-nombre-hint');
});

// ---- C17: a 1280 px, los botones del pie alineados con el campo del nombre ----------------------------------

const botonGuardar = (page: Page) => page.locator('[data-speech-guardar]');
const botonDescartar = (page: Page) => page.locator('[data-speech-descartar]');
const pieVersion = (page: Page) => page.locator('[data-speech-pie]');
/** El borde inferior de una caja: su y más su alto. */
const fondoDe = (caja: Caja) => caja.y + caja.height;

/** Guardar y Descartar cambios tienen su borde inferior en el del campo del nombre, con una tolerancia de 1 px. */
async function expectBotonesAlineadosConElCampo(page: Page): Promise<void> {
  const fondoCampo = fondoDe(await cajaDe(nombreVersion(page)));
  await Promise.all(
    [botonGuardar(page), botonDescartar(page)].map(async (boton) => {
      const texto = ((await boton.textContent()) ?? '').trim();
      const fondoBoton = fondoDe(await cajaDe(boton));
      expect(Math.abs(fondoBoton - fondoCampo), `borde inferior de «${texto}» frente al campo`).toBeLessThanOrEqual(TOLERANCIA);
    }),
  );
}

test('C17: a 1280 px, con el hint visible, Guardar y Descartar alinean su borde inferior con el campo; el hint queda bajo el campo, dentro del pie', async ({ page }) => {
  await abrirConfiguracion(page);
  await expect(pistaVersion(page)).toBeVisible();
  await expect(botonGuardar(page)).toBeVisible();
  await expectBotonesAlineadosConElCampo(page);

  const campo = await cajaDe(nombreVersion(page));
  const pista = await cajaDe(pistaVersion(page));
  const pie = await cajaDe(pieVersion(page));
  expect(pista.y, 'el hint no queda bajo el campo').toBeGreaterThanOrEqual(fondoDe(campo) - TOLERANCIA);
  expect(fondoDe(pista), 'el hint se sale del pie y se tapa con lo que sigue').toBeLessThanOrEqual(fondoDe(pie) + TOLERANCIA);
});

test('C17: a 1280 px, con una versión existente (hint oculto), Guardar y Descartar siguen alineados con el campo', async ({ page }) => {
  await abrirConfiguracion(page, {}, (api) => {
    api.versiones.push(versionV2Sintetica(api.versiones[0]));
  });
  await page.locator('#mm-version').selectOption({ label: 'Speech v2' });
  await expect(pieVersion(page)).toBeVisible();
  await expect(botonGuardar(page)).toBeVisible();
  await expect(pistaVersion(page)).toBeHidden();
  await expectBotonesAlineadosConElCampo(page);
});

test('C18: a 1280 px, con el hint visible, el hint queda separado del campo al menos lo que mide el row-gap de .field', async ({ page }) => {
  await abrirConfiguracion(page);
  await expect(pistaVersion(page)).toBeVisible();

  const espacio = await page.locator('.mm-speech__nombre').evaluate((el) => parseFloat(getComputedStyle(el).rowGap));
  expect(espacio, 'el row-gap de .field debe ser una medida en px').toBeGreaterThan(0);
  const campo = await cajaDe(nombreVersion(page));
  const pista = await cajaDe(pistaVersion(page));
  expect(pista.y - fondoDe(campo), 'distancia entre el campo y el hint').toBeGreaterThanOrEqual(espacio - TOLERANCIA);
});

test('C19: sin hint ni error, #mm-speech-nombre no tiene el atributo aria-describedby (ni siquiera vacío)', async ({ page }) => {
  await abrirConfiguracion(page, {}, (api) => {
    api.versiones.push(versionV2Sintetica(api.versiones[0]));
  });
  await page.locator('#mm-version').selectOption({ label: 'Speech v2' });
  await expect(pistaVersion(page)).toBeHidden();
  await expect(nombreVersion(page)).not.toHaveAttribute('aria-describedby');

  await nombreVersion(page).fill('Nombre editado');
  await expect(nombreVersion(page)).not.toHaveAttribute('aria-describedby');
});

// ---- C15: accesibilidad (axe) ------------------------------------------------------------------------------

const etiquetaTema: Record<Tema, string> = { light: 'claro', dark: 'oscuro' };

(['light', 'dark'] as const).forEach((tema) => {
  ([ANCHO_MOVIL, ANCHO_ESCRITORIO] as const).forEach((ancho) => {
    ([false, true] as const).forEach((abierto) => {
      test(`C15: la barra sin violaciones WCAG AA, tema ${etiquetaTema[tema]}, a ${ancho} px, desplegable de WhatsMKT ${abierto ? 'abierto' : 'cerrado'}`, async ({ page }) => {
        await abrirCartera(page, { ancho, tema });
        if (abierto) {
          await disparadorWhatsmkt(page).click();
          await expect(disparadorWhatsmkt(page)).toHaveAttribute('aria-expanded', 'true');
        }
        await sinViolaciones(page);
      });
    });
  });

  test(`C15: /supervisores a 360 px sin violaciones WCAG AA, tema ${etiquetaTema[tema]}`, async ({ page }) => {
    await preparar(page, { ancho: ANCHO_MOVIL, alto: ALTO_MOVIL, tema });
    await montarApiSupervisionCalendario(page, apiTresProcedencias());
    await page.goto('/supervisores');
    await expect(page.getByLabel('Número del supervisor 1')).toBeVisible();
    await sinViolaciones(page);
  });

  test(`C15: /mowa-mes/configuracion a 360 px sin violaciones WCAG AA, tema ${etiquetaTema[tema]}`, async ({ page }) => {
    await abrirConfiguracion(page, { ancho: ANCHO_MOVIL, alto: ALTO_CONFIGURACION, tema });
    await expect(nombreVersion(page)).toBeVisible();
    await sinViolaciones(page);
  });
});

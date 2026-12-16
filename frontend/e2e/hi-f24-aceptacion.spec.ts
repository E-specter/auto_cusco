/**
 * Aceptación de T-HI-F24 (docs/modulos/herramientas/cortes/T-HI-F24.md), criterios 1 a 10, sobre la página de prueba
 * `/pruebas/editor-texto`. Dos partes: el foco al repintar (criterios 1 a 4) y el alto de la línea (criterios 5 a 10),
 * más axe con el panel abierto después de repintar.
 *
 * Las medidas de la línea salen de sondas: el token `--space-2`, `lh`, `dvh` y la caja real. Ningún criterio usa un
 * número fijo de píxeles. El criterio 2 usa el gancho `window.sinFuncionesPrueba` de la página de prueba: con el flag
 * en `true`, `decorarPieza` vuelve a pedir el panel sin funciones en cada repintado.
 *
 * Todo es sintético. Lo que va dentro de `page.evaluate` se serializa: no puede usar constantes de este archivo, así
 * que los números que necesita se le pasan como argumento.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

test.use({ reducedMotion: 'reduce' });

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) ---------------------

const DOS = 2;
const TRES = 3;
const SEIS = 6;
const OCHO = 8;
/** Lo que cabe de error en píxeles por redondeo de la sonda; no es el tope en sí. */
const TOLERANCIA = 1;
const MUCHAS = 30;
const MUCHAS_MAS = 60;
const PALABRAS = 40;
const ANCHO_MOVIL = 360;
const ALTO_MOVIL = 800;
const ALTO_BAJO = 300;
const ANCHO_ESCRITORIO = 1280;
const ALTO_ESCRITORIO = 800;
/** Tabulaciones como mucho para llegar a la última píldora con el teclado (con 30 píldoras son unas 60). */
const MAX_TABULACIONES = 200;
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const TEMAS = ['light', 'dark'] as const;
const ETIQUETA_TEMA: Record<(typeof TEMAS)[number], string> = { light: 'claro', dark: 'oscuro' };

// ---- Expresiones sintéticas ------------------------------------------------------------------------

/** Un mensaje con `n` pares de texto y píldora: pasa el tope a 360 px con `n` grande. */
const muchas = (n: number) => ({
  nodos: Array.from({ length: n }, (_, i) => [
    { tipo: 'texto', valor: `Texto ${i} ` },
    { tipo: 'variable', nombre: 'titular', funciones: [{ nombre: 'primeros', args: [OCHO] }] },
  ]).flat(),
});

/** El mensaje de las capturas: «Hola [Titular · mayúsculas], vence el [Vencimiento de la cuota].» (§13.5). */
const CAPTURA = {
  nodos: [
    { tipo: 'texto', valor: 'Hola ' },
    { tipo: 'variable', nombre: 'titular', funciones: [{ nombre: 'mayusculas', args: [] }] },
    { tipo: 'texto', valor: ', vence el ' },
    { tipo: 'variable', nombre: 'fecha_vencimiento_cuota', funciones: [] },
    { tipo: 'texto', valor: '.' },
  ],
};

const MENSAJE_CORTO = { nodos: [{ tipo: 'texto', valor: 'Hola.' }] };
const MENSAJE_LARGO = { nodos: [{ tipo: 'texto', valor: 'palabra '.repeat(PALABRAS) }] };

// ---- Montaje ---------------------------------------------------------------------------------------

/** Monta la API falsa una vez por prueba; `tema` fija el tema claro u oscuro antes de cargar. */
async function montar(page: Page, tema?: (typeof TEMAS)[number]): Promise<void> {
  if (tema) {
    await page.addInitScript((elegido) => {
      localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
    }, tema);
  }
  const api = apiVacia();
  api.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia())];
  await montarApi(page, api);
}

/** Abre la página de prueba con la expresión dada; `extra` añade parámetros (p. ej. `&vistaPrevia=0`). */
async function irA(page: Page, expresion: unknown, extra = ''): Promise<void> {
  await page.goto(`/pruebas/editor-texto?componente=editor&expresion=${encodeURIComponent(JSON.stringify(expresion))}${extra}`);
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
}

async function abrir(page: Page, expresion: unknown, extra = ''): Promise<void> {
  await montar(page);
  await irA(page, expresion, extra);
}

// ---- Localizadores ---------------------------------------------------------------------------------

const editor = (page: Page) => page.locator('#editor-prueba');
const linea = (page: Page) => editor(page).locator('.editor-texto__linea');
const pildoras = (page: Page) => linea(page).locator('[data-pieza]');
const panel = (page: Page) => editor(page).locator('.editor-texto__panel');
const botonFuncion = (page: Page) => editor(page).getByRole('button', { name: 'Agregar función', exact: true });
const repintar = (page: Page) =>
  page.evaluate(() => (window as unknown as { controladorPrueba: { repintarPiezas(): void } }).controladorPrueba.repintarPiezas());

/** Lo que mide la línea con sondas del propio navegador: el token, `lh`, `dvh` y la caja. Sin números fijos. */
const medidas = (page: Page) =>
  page.evaluate(() => {
    const linea = document.querySelector<HTMLElement>('#editor-prueba .editor-texto__linea')!;
    const sonda = (css: string) => {
      const d = document.createElement('div');
      d.style.cssText = `position:absolute;visibility:hidden;box-sizing:content-box;block-size:${css}`;
      linea.appendChild(d);
      const alto = d.getBoundingClientRect().height;
      d.remove();
      return alto;
    };
    const estilo = getComputedStyle(linea);
    return {
      maximo: parseFloat(estilo.maxBlockSize),
      minimo: parseFloat(estilo.minBlockSize),
      overflowBloque: estilo.overflowBlock,
      alto: linea.getBoundingClientRect().height,
      scrollAlto: linea.scrollHeight,
      clienteAlto: linea.clientHeight,
      unaLinea: sonda('1lh'),
      tresLineas: sonda('3lh'),
      diezLineas: sonda('10lh'),
      token: sonda('var(--space-2)'),
      mitadVentana: sonda('50dvh'),
    };
  });

/** Si la caja del elemento cabe entera dentro del rectángulo visible de la línea. */
const entera = (locator: Locator) =>
  locator.evaluate((el, tolerancia) => {
    const caja = el.closest('.editor-texto__linea')!.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return (
      r.top >= caja.top - tolerancia &&
      r.bottom <= caja.bottom + tolerancia &&
      r.left >= caja.left - tolerancia &&
      r.right <= caja.right + tolerancia
    );
  }, TOLERANCIA);

/** La última píldora frente a la caja: si cabe entera y cuánto se ha desplazado la caja. */
const datosDeLaUltima = (page: Page) =>
  page.evaluate((tolerancia) => {
    const caja = document.querySelector<HTMLElement>('#editor-prueba .editor-texto__linea')!;
    const piezas = caja.querySelectorAll<HTMLElement>('[data-pieza]');
    const r = piezas[piezas.length - 1].getBoundingClientRect();
    const c = caja.getBoundingClientRect();
    return {
      entera: r.top >= c.top - tolerancia && r.bottom <= c.bottom + tolerancia,
      pildoraArriba: Math.round(r.top),
      pildoraAbajo: Math.round(r.bottom),
      cajaArriba: Math.round(c.top),
      cajaAbajo: Math.round(c.bottom),
      desplazamiento: caja.scrollTop,
      desplazamientoMaximo: caja.scrollHeight - caja.clientHeight,
    };
  }, TOLERANCIA);

/**
 * Los renglones de la línea: los elementos que se solapan en vertical forman un renglón. Cuenta los renglones que no
 * tienen píldora ni texto más largo que un signo (un signo de puntuación suelto en su renglón).
 */
const renglones = (page: Page) =>
  page.evaluate(() => {
    const linea = document.querySelector<HTMLElement>('#editor-prueba .editor-texto__linea')!;
    const elementos = Array.from(linea.querySelectorAll<HTMLElement>('[data-pieza], textarea')).map((el) => ({
      caja: el.getBoundingClientRect(),
      pieza: el.hasAttribute('data-pieza'),
      texto: el instanceof HTMLTextAreaElement ? el.value.trim() : '',
    }));
    const filas: Array<{ top: number; bottom: number; pieza: boolean; textoLargo: boolean }> = [];
    elementos.forEach((e) => {
      const fila = filas[filas.length - 1];
      if (fila && e.caja.top < fila.bottom && fila.top < e.caja.bottom) {
        fila.top = Math.min(fila.top, e.caja.top);
        fila.bottom = Math.max(fila.bottom, e.caja.bottom);
        fila.pieza = fila.pieza || e.pieza;
        fila.textoLargo = fila.textoLargo || e.texto.length > 1;
      } else {
        filas.push({ top: e.caja.top, bottom: e.caja.bottom, pieza: e.pieza, textoLargo: !e.pieza && e.texto.length > 1 });
      }
    });
    return { renglones: filas.length, soloSigno: filas.filter((f) => !f.pieza && !f.textoLargo).length };
  });

/** Pasa el foco con Tab hasta `destino`, como lo haría quien usa el teclado. */
async function tabHasta(page: Page, destino: Locator, restantes: number): Promise<void> {
  if (await destino.evaluate((el) => el === document.activeElement)) return;
  if (restantes === 0) throw new Error('Con Tab no se llegó a la píldora de destino');
  await page.keyboard.press('Tab');
  return tabHasta(page, destino, restantes - 1);
}

/** Inserta una variable con el botón «Insertar variable», como en el resto de las pruebas del editor. */
async function insertarVariable(page: Page, busqueda: string): Promise<void> {
  await editor(page).getByRole('button', { name: 'Insertar variable', exact: true }).click();
  await page.keyboard.type(busqueda);
  await expect(editor(page).getByRole('option')).toHaveCount(1);
  await editor(page).getByRole('option').click();
}

/** Lo que axe reporta en la página. Vacío es que no hay nada que corregir. */
async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(resumen, 'axe no encuentra violaciones con el panel abierto tras repintar').toEqual([]);
}

// ---- Criterios 1 a 4: el foco al repintar ----------------------------------------------------------

test.describe('el foco al repintar (criterios 1 a 4)', () => {
  test('1: con el foco en un control del panel, repintarPiezas deja el mismo panel y el foco en el control equivalente', async ({ page }) => {
    await abrir(page, muchas(1));
    await pildoras(page).first().click();
    const control = () => editor(page).getByRole('textbox', { name: 'Cantidad de caracteres', exact: true });
    await control().focus();

    await repintar(page);

    await expect(control()).toHaveCount(1);
    await expect(control()).toBeFocused();
    await expect(panel(page)).toHaveCount(1);
    await expect(pildoras(page).first()).toHaveAttribute('aria-expanded', 'true');
  });

  test('1 (otro control del panel): el botón «Agregar función» conserva el foco tras repintar', async ({ page }) => {
    await abrir(page, muchas(1));
    await pildoras(page).first().click();
    await botonFuncion(page).focus();

    await repintar(page);

    await expect(botonFuncion(page)).toBeFocused();
    await expect(pildoras(page).first()).toHaveAttribute('aria-expanded', 'true');
  });

  test('2: si el control ya no está en el panel rehecho, el foco va al primer control del panel y nunca a body', async ({ page }) => {
    // `&ganchos=1`: sin el parámetro la página no pasa `decorarPieza` al editor y el flag no hace nada.
    await abrir(page, muchas(1), '&ganchos=1');
    await pildoras(page).first().click();
    await botonFuncion(page).focus();
    await page.evaluate(() => {
      (window as unknown as { sinFuncionesPrueba: boolean }).sinFuncionesPrueba = true;
    });

    await repintar(page);

    // El panel rehecho ya no tiene «Agregar función»: su primer control, en orden del DOM, es «Cerrar».
    await expect(botonFuncion(page)).toHaveCount(0);
    await expect(editor(page).getByRole('button', { name: 'Cerrar las funciones de Titular', exact: true })).toBeFocused();
    await expect(pildoras(page).first()).toHaveAttribute('aria-expanded', 'true');
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
  });

  test('1 (enlace del panel sin funciones): el enlace conserva el foco tras repintar, con su mismo rol y nombre', async ({ page }) => {
    await abrir(page, muchas(1), '&ganchos=1');
    await page.evaluate(() => {
      (window as unknown as { sinFuncionesPrueba: boolean }).sinFuncionesPrueba = true;
    });
    // Con el panel cerrado, repintar invalida la decoración guardada: la pastilla se abre ya con el panel sin funciones.
    await repintar(page);
    await pildoras(page).first().click();
    const enlace = () => editor(page).getByRole('link', { name: 'Ir a la prueba', exact: true });
    await enlace().focus();

    await repintar(page);

    await expect(enlace()).toBeFocused();
    expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
  });

  test('3: con el foco en el texto o fuera del editor, repintarPiezas no lo mueve', async ({ page }) => {
    await abrir(page, muchas(1));
    await pildoras(page).first().click();
    const tramo = linea(page).getByRole('textbox', { name: 'Texto al final', exact: true });

    await tramo.focus();
    await repintar(page);
    await expect(tramo).toBeFocused();

    const fuera = page.locator('summary').first();
    await fuera.focus();
    await repintar(page);
    await expect(fuera).toBeFocused();
  });

  test('4: sin panel abierto, repintarPiezas no abre ninguno ni mueve el foco', async ({ page }) => {
    await abrir(page, muchas(1));
    const tramo = linea(page).getByRole('textbox', { name: 'Texto al inicio', exact: true });
    await tramo.focus();

    await repintar(page);

    await expect(tramo).toBeFocused();
    await expect(panel(page)).toHaveCount(0);
    await expect(pildoras(page).first()).toHaveAttribute('aria-expanded', 'false');
  });
});

// ---- Criterios 5 y 6: el tope y el desplazamiento -------------------------------------------------

test.describe('el alto de la línea (criterios 5 y 6)', () => {
  test('5: a 360 × 800, con muchas píldoras, la caja llega a la mitad de la ventana y no se corta al quinto o sexto renglón', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await abrir(page, muchas(MUCHAS));

    const m = await medidas(page);

    expect(Math.abs(m.maximo - Math.max(m.diezLineas + DOS * m.token, m.mitadVentana))).toBeLessThanOrEqual(TOLERANCIA);
    expect(m.maximo).toBeGreaterThanOrEqual(m.mitadVentana - TOLERANCIA);
    expect(m.maximo).toBeGreaterThan(SEIS * m.unaLinea);
    expect(Math.abs(m.alto - m.maximo)).toBeLessThanOrEqual(TOLERANCIA);
  });

  test('5 (ventana baja): con 50dvh menor que 10 líneas, el tope es el de 10 líneas', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_BAJO });
    await abrir(page, muchas(MUCHAS));

    const m = await medidas(page);

    // Precondición: en esta ventana la mitad es menor que el tope de 10 líneas; si no, la prueba no distingue nada.
    expect(m.mitadVentana).toBeLessThan(m.diezLineas + DOS * m.token);
    expect(Math.abs(m.maximo - (m.diezLineas + DOS * m.token))).toBeLessThanOrEqual(TOLERANCIA);
  });

  test('6: pasado el tope, la caja se desplaza por dentro y la página no crece más que ella', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await montar(page);
    await irA(page, muchas(MUCHAS), '&vistaPrevia=0');
    const a = await medidas(page);
    const paginaA = await page.evaluate(() => document.documentElement.scrollHeight);

    await irA(page, muchas(MUCHAS_MAS), '&vistaPrevia=0');
    const b = await medidas(page);
    const paginaB = await page.evaluate(() => document.documentElement.scrollHeight);

    expect(['auto', 'scroll']).toContain(a.overflowBloque);
    expect(a.scrollAlto).toBeGreaterThan(a.clienteAlto);
    expect(Math.abs(b.alto - a.alto)).toBeLessThanOrEqual(TOLERANCIA);
    expect(Math.abs(paginaB - paginaA)).toBeLessThanOrEqual(TOLERANCIA);
  });
});

// ---- Criterios 7 y 8: lo que tiene el foco queda a la vista ---------------------------------------

test.describe('lo que tiene el foco queda a la vista (criterios 7 y 8)', () => {
  test('7: insertar una píldora al final de un mensaje que pasa el tope la deja entera dentro de la caja', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await abrir(page, muchas(MUCHAS));

    await insertarVariable(page, 'fecha_vencimiento_cuota');

    await expect(pildoras(page)).toHaveCount(MUCHAS + 1);
    // Con las medidas a la vista: si falla, se ve dónde quedó la píldora y cuánto se desplazó la caja.
    expect(await datosDeLaUltima(page)).toMatchObject({ entera: true });
  });

  test('7 (con [@): el tramo donde queda el cursor después de insertar con [@ queda dentro de la caja', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await abrir(page, muchas(MUCHAS));
    await linea(page).getByRole('textbox').last().click();

    await page.keyboard.type('[@fecha_vencimiento');
    await expect(editor(page).getByRole('listbox', { name: 'Elegir una variable' })).toBeVisible();
    await page.keyboard.press('Enter');

    await expect(pildoras(page)).toHaveCount(MUCHAS + 1);
    const cursorDentro = await page.evaluate((tolerancia) => {
      const caja = document.querySelector('#editor-prueba .editor-texto__linea')!.getBoundingClientRect();
      const r = (document.activeElement as HTMLElement).getBoundingClientRect();
      return r.top >= caja.top - tolerancia && r.bottom <= caja.bottom + tolerancia;
    }, TOLERANCIA);
    expect(cursorDentro).toBe(true);
  });

  test('8: con el teclado, enfocar una píldora fuera de la vista de la caja la muestra entera', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await abrir(page, muchas(MUCHAS));
    const ultima = pildoras(page).last();
    expect(await entera(ultima)).toBe(false);

    await pildoras(page).first().focus();
    await tabHasta(page, ultima, MAX_TABULACIONES);

    expect(await entera(ultima)).toBe(true);
  });
});

// ---- Criterios 9 y 10: el mensaje corto y las capturas --------------------------------------------

test.describe('el mensaje corto y las capturas (criterios 9 y 10)', () => {
  test('9: con un mensaje corto, la caja empieza en 3 líneas y crece con el texto', async ({ page }) => {
    // A 360 px: en el escritorio, 40 palabras no pasan de 3 renglones y no se vería crecer nada.
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await abrir(page, MENSAJE_CORTO);
    const corta = await medidas(page);

    expect(Math.abs(corta.minimo - (corta.tresLineas + DOS * corta.token))).toBeLessThanOrEqual(TOLERANCIA);
    expect(corta.alto).toBeGreaterThanOrEqual(corta.minimo - TOLERANCIA);

    await irA(page, MENSAJE_LARGO);
    const larga = await medidas(page);
    expect(larga.alto).toBeGreaterThan(corta.alto + TOLERANCIA);
  });

  test('10: a 1280, «Hola [Titular · mayúsculas], vence el [Vencimiento de la cuota].» cabe en 1 renglón', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_ESCRITORIO, height: ALTO_ESCRITORIO });
    await abrir(page, CAPTURA);

    const r = await renglones(page);

    expect(r.renglones).toBe(1);
    expect(r.soloSigno).toBe(0);
  });

  test('10: a 360, la misma frase ocupa 3 renglones como mucho, y ninguno tiene solo un signo', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await abrir(page, CAPTURA);

    const r = await renglones(page);

    expect(r.renglones).toBeLessThanOrEqual(TRES);
    expect(r.renglones).toBeGreaterThanOrEqual(1);
    expect(r.soloSigno).toBe(0);
  });
});

// ---- Axe con el panel abierto tras repintar -------------------------------------------------------

test.describe('axe con el panel abierto tras repintar', () => {
  TEMAS.forEach((tema) => {
    test(`tema ${ETIQUETA_TEMA[tema]}: sin violaciones de axe con el panel abierto y repintado`, async ({ page }) => {
      await montar(page, tema);
      await irA(page, CAPTURA);
      await pildoras(page).first().click();
      await repintar(page);

      await sinViolaciones(page);
    });
  });

  test('a 360 px: sin violaciones de axe con el panel abierto y repintado', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await abrir(page, CAPTURA);
    await pildoras(page).first().click();
    await repintar(page);

    await sinViolaciones(page);
  });
});

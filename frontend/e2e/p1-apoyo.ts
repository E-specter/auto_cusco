/**
 * Apoyo de las pruebas de aceptación de P-1 (Marco): la página `/pruebas/marco`, los textos de las claves leídos de
 * es.json y en.json, y las medidas que las pruebas repiten (a la vista, no tapado, el token en px, el alfa del fondo,
 * la tabulación). No registra pruebas. Datos sintéticos: nada de esto sale de un archivo real.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { expect, type Locator, type Page } from '@playwright/test';

import { caja, fijarApariencia, TOLERANCIA_PX, type Idioma, type Tema } from './ux2-apoyo';

export type Caja = Awaited<ReturnType<typeof caja>>;

// ---- Medidas y datos sintéticos -------------------------------------------------------------------------------

/** 48rem: desde aquí la cabecera es fija y la barra de Generar carga y las campañas son fijas. */
export const ANCHO_TABLET = 768;
/** Bajo 64rem, la barra de Cartera (`data-bajo="64rem"`) es fija. */
export const ANCHO_MEDIO = 1000;
/** El alto de cada control del pie y de la barra, en rem: se mide con una sonda, no en px. */
export const ALTO_REM_BOTON = '2.75rem';
/** Los tokens que mide la regla, en su propia unidad (`--space-4` es 1.309rem, no 16 px). */
export const TOKEN_ESPACIO = 'var(--space-3)';
export const TOKEN_TEXTO = 'var(--text-base)';
/** Cifras de decimales de un valor en px que se compara con un token: el redondeo del navegador. */
export const DECIMALES_PX = 0;
/** La mitad de una caja, para el punto del centro que mira `elementFromPoint`. */
export const MITAD = 2;
/** Cuántas pulsaciones de Mayús+Tab recorren la cabecera de Cartera (sin contar las de la propia cabecera). */
export const PASOS_CABECERA = 60;
/** Dónde se mira un elemento enfocado, como fracción de su caja: cerca de cada borde y en el centro. */
export const PUNTOS_DEL_FOCO: readonly number[] = [0.01, 0.5, 0.99];

export const RUTA_MARCO = '/pruebas/marco';
export const PANEL_UNO = 'pr-uno';
export const PANEL_DOS = 'pr-dos';
export const PANEL_TRES = 'pr-tres';
export const HORA_GUARDADO = '10:30';
export const TEXTO_UNO = 'Texto de prueba uno';
export const TEXTO_DOS = 'Texto de prueba dos';

/**
 * Los textos del pie y de la barra por idioma. Son los de la tabla de `common.*` del corte (T-HI-F27 y P-1), copiados
 * tal cual. Los que todavía esperan confirmación (`common.indice.cambios`, `cartera.volver.avisoGenerar`) se leen de
 * es.json y en.json con `textoDe`.
 */
export const PIE = {
  es: {
    guardar: 'Guardar',
    descartar: 'Descartar cambios',
    sinCambios: 'Sin cambios',
    cambios: 'Cambios sin guardar',
    guardado: `Guardado ${HORA_GUARDADO}`,
    otroPanel: 'Hay otro panel con cambios sin guardar',
  },
  en: {
    guardar: 'Save',
    descartar: 'Discard changes',
    sinCambios: 'No changes',
    cambios: 'Unsaved changes',
    guardado: `Saved ${HORA_GUARDADO}`,
    otroPanel: 'Another panel has unsaved changes',
  },
} as const;

// ---- Textos leídos de las claves ----------------------------------------------------------------------------

type Textos = Record<string, string>;

const leerTextos = (archivo: string): Textos =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../src/i18n/${archivo}`, import.meta.url)), 'utf8')) as Textos;

const TEXTOS: Record<Idioma, Textos> = { es: leerTextos('es.json'), en: leerTextos('en.json') };

/** El texto de una clave en el idioma. Si la clave no existe, falla con su nombre (no devuelve `undefined`). */
export function textoDe(idioma: Idioma, clave: string): string {
  const texto = TEXTOS[idioma][clave];
  if (texto === undefined) throw new Error(`Falta la clave ${clave} en ${idioma}.json`);
  return texto;
}

// ---- Página de prueba ---------------------------------------------------------------------------------------

/** El formulario del panel: el `h2` va en la sección (`[data-panel-prueba]`), fuera del `form` que lleva los campos y el pie. */
export const panel = (page: Page, id: string): Locator => page.locator(`[data-panel-prueba]:has(#${id}) form`);
export const pie = (page: Page, id: string): Locator => panel(page, id).locator('.pie-guardado');
export const estadoDe = (pieLoc: Locator): Locator => pieLoc.locator('[role="status"]');
export const botonDe = (pieLoc: Locator, nombre: string): Locator => pieLoc.getByRole('button', { name: nombre, exact: true });
export const titulo = (page: Page, id: string): Locator => page.locator(`#${id}`);
export const campoDe = (panelLoc: Locator): Locator => panelLoc.getByRole('textbox').first();
export const indice = (page: Page): Locator => page.locator('nav[data-indice]');
export const enlaceDeIndice = (page: Page, id: string): Locator => page.locator(`nav[data-indice] a[href="#${id}"]`);
export const barraDe = (page: Page): Locator => page.locator('.acciones--fijas');

/** Abre la página de prueba con el idioma y el tema, y espera a que el primer panel esté en pantalla. */
export async function abrirMarco(
  page: Page,
  opciones: { consulta?: string; idioma?: Idioma; tema?: Tema } = {},
): Promise<void> {
  await fijarApariencia(page, { language: opciones.idioma ?? 'es', theme: opciones.tema ?? 'light' });
  await page.goto(`${RUTA_MARCO}${opciones.consulta ?? ''}`);
  await expect(titulo(page, PANEL_UNO)).toBeVisible();
}

/** Espera a que los tres pies hayan pintado su estado: hasta entonces el script de la página no ha corrido. */
export async function esperarPies(page: Page, idioma: Idioma = 'es'): Promise<void> {
  const textos = PIE[idioma];
  await enSecuencia([PANEL_UNO, PANEL_DOS, PANEL_TRES], async (id) => {
    await expect(estadoDe(pie(page, id))).toHaveText(textos.sinCambios);
  });
}

/** Escribe en el primer campo del panel, cuando ya está visible. */
export async function escribir(panelLoc: Locator, texto: string = TEXTO_UNO): Promise<void> {
  await expect(campoDe(panelLoc)).toBeVisible();
  await campoDe(panelLoc).fill(texto);
}

/** Lleva el título del panel al principio de la pantalla. */
export async function irAlPanel(page: Page, id: string): Promise<void> {
  await titulo(page, id).evaluate((nodo) => nodo.scrollIntoView({ block: 'start' }));
}

/** Si el pie tiene `data-cambios`: solo el primero con cambios lo lleva. */
export const tieneCambios = (pieLoc: Locator): Promise<boolean> =>
  pieLoc.evaluate((nodo) => nodo.hasAttribute('data-cambios'));

/** Cambia de idioma con el botón de la cabecera, por DOM (el mismo manejador del Shell que el del ratón). */
export async function cambiarIdioma(page: Page, idioma: Idioma): Promise<void> {
  await page.evaluate((lengua) => {
    document.querySelector<HTMLElement>(`[data-lang="${lengua}"]`)!.click();
  }, idioma);
  await expect(page.locator('html')).toHaveAttribute('lang', idioma);
}

// ---- Medidas: a la vista, no tapado, tokens --------------------------------------------------------------------

/**
 * A la vista: su caja cae dentro de la ventana y, en su centro, lo que se ve es el elemento o algo suyo. Un elemento
 * tapado por la cabecera o por el pie no cuenta, aunque su caja esté dentro de la ventana.
 */
export function aVista(loc: Locator): Promise<boolean> {
  return loc.evaluate(
    (el, medidas: { tolerancia: number; mitad: number }) => {
      const r = el.getBoundingClientRect();
      const dentro =
        r.top >= -medidas.tolerancia &&
        r.left >= -medidas.tolerancia &&
        r.bottom <= window.innerHeight + medidas.tolerancia &&
        r.right <= window.innerWidth + medidas.tolerancia;
      if (!dentro) return false;
      const tope = document.elementFromPoint(r.left + r.width / medidas.mitad, r.top + r.height / medidas.mitad);
      return Boolean(tope && (tope === el || el.contains(tope)));
    },
    { tolerancia: TOLERANCIA_PX, mitad: MITAD },
  );
}

/** Dos cajas se solapan si comparten área, con la tolerancia de redondeo. */
export function solapan(a: Caja, b: Caja): boolean {
  return (
    a.x < b.x + b.ancho - TOLERANCIA_PX &&
    b.x < a.x + a.ancho - TOLERANCIA_PX &&
    a.y < b.y + b.alto - TOLERANCIA_PX &&
    b.y < a.y + a.alto - TOLERANCIA_PX
  );
}

/** Dos medidas coinciden con la tolerancia de redondeo de las cajas. */
export const cercaDe = (a: number, b: number): boolean => Math.abs(a - b) <= TOLERANCIA_PX;

/** El valor en px de un token o de una medida en rem, medido con una sonda dentro de la página. */
export const enPxDelToken = (page: Page, valor: string, propiedad: string): Promise<number> =>
  page.evaluate(
    ({ valor: v, propiedad: p }) => {
      const sonda = document.createElement('div');
      sonda.style.setProperty(p, v);
      document.body.append(sonda);
      const px = parseFloat(getComputedStyle(sonda).getPropertyValue(p));
      sonda.remove();
      return px;
    },
    { valor, propiedad },
  );

/**
 * El alfa del fondo calculado: 255 si es opaco. Lo pinta en un lienzo de 1 px, así vale cualquier formato de color
 * que dé el navegador. Si el navegador no entiende el color, devuelve `null` y la prueba falla en vez de pasar.
 */
export const alfaDelFondo = (loc: Locator): Promise<number | null> =>
  loc.evaluate((el) => {
    const lienzo = document.createElement('canvas');
    lienzo.width = 1;
    lienzo.height = 1;
    const ctx = lienzo.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#010203';
    const marca = ctx.fillStyle;
    ctx.fillStyle = getComputedStyle(el).backgroundColor;
    if (ctx.fillStyle === marca) return null;
    ctx.fillRect(0, 0, 1, 1);
    return ctx.getImageData(0, 0, 1, 1).data[3];
  });

/** El ancho y el estilo del borde superior calculados. */
export const bordeSuperior = (loc: Locator): Promise<{ ancho: number; estilo: string }> =>
  loc.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { ancho: parseFloat(cs.borderTopWidth), estilo: cs.borderTopStyle };
  });

// ---- Tabulación ---------------------------------------------------------------------------------------------

/** Lo enfocado ahora: su caja y si está dentro de `excluir` (el propio pie o la propia barra no cuentan como tapados). */
export const focoActual = (page: Page, excluir: string) =>
  page.evaluate((selector) => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const r = el.getBoundingClientRect();
    return {
      x: r.x,
      y: r.y,
      ancho: r.width,
      alto: r.height,
      etiqueta: el.tagName.toLowerCase(),
      descripcion: el.outerHTML.slice(0, 160),
      enExcluido: el.closest(selector) !== null,
    };
  }, excluir);

/** Corre las acciones una tras otra, esperando cada una, con `reduce` y no con un bucle. */
export async function enSecuencia<T>(elementos: readonly T[], accion: (elemento: T) => Promise<void>): Promise<void> {
  await elementos.reduce<Promise<void>>((previo, elemento) => previo.then(() => accion(elemento)), Promise.resolve());
}

/**
 * Pulsa `tecla` `pasos` veces y, tras cada una, llama a `revisar`. Va en cadena: cada foco se mide con el
 * desplazamiento que dejó el anterior.
 */
export async function pulsarRepetido(
  page: Page,
  tecla: 'Tab' | 'Shift+Tab',
  pasos: number,
  revisar: () => Promise<void>,
): Promise<void> {
  await Array.from({ length: pasos }).reduce<Promise<void>>(async (previo) => {
    await previo;
    await page.keyboard.press(tecla);
    await revisar();
  }, Promise.resolve());
}

/**
 * Recorre `pasos` pulsaciones y comprueba que ningún elemento enfocado (fuera de `excluir`) queda bajo `tapa`.
 * Devuelve cuántos focos se midieron: si es 0, la prueba no midió nada y no vale como verde.
 */
export async function recorrerSinTapar(
  page: Page,
  tecla: 'Tab' | 'Shift+Tab',
  pasos: number,
  tapa: Locator,
  excluir: string,
): Promise<number> {
  const medidos: string[] = [];
  await pulsarRepetido(page, tecla, pasos, async () => {
    const foco = await focoActual(page, excluir);
    if (!foco || foco.enExcluido) return;
    medidos.push(foco.etiqueta);
    // Tapado es lo que se ve encima del elemento, no solo que las cajas se crucen: un enlace de salto con z-index por
    // encima de la cabecera se ve, y no cuenta. Se miran nueve puntos del elemento (bordes y centro).
    const tapado = await tapa.evaluate(
      (
        tapaEl,
        medidas: { caja: { x: number; y: number; ancho: number; alto: number }; fracciones: readonly number[] },
      ) =>
        medidas.fracciones.some((fx) =>
          medidas.fracciones.some((fy) => {
            const encima = document.elementFromPoint(
              medidas.caja.x + medidas.caja.ancho * fx,
              medidas.caja.y + medidas.caja.alto * fy,
            );
            return encima !== null && tapaEl.contains(encima);
          }),
        ),
      { caja: { x: foco.x, y: foco.y, ancho: foco.ancho, alto: foco.alto }, fracciones: PUNTOS_DEL_FOCO },
    );
    expect(tapado, `un ${foco.etiqueta} enfocado queda bajo ${excluir}: ${foco.descripcion}, caja ${JSON.stringify(foco)}`).toBe(false);
  });
  return medidos.length;
}

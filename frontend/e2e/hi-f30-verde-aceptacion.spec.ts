/**
 * Aceptación de T-HI-F30 (docs/modulos/herramientas/cortes/T-HI-F30.md), criterios 11 y 12: el verde de acción.
 *
 * 11: `--color-accent-text` tiene al menos 4.5:1 sobre `--color-bg` y sobre `--color-surface`, en claro y en oscuro,
 *     medido en el navegador. En oscuro su valor no cambia: sigue siendo el de hoy, `--primary-400`.
 * 12: «Agregar contenido» tiene al menos 4.5:1 sobre su fila en reposo, con el puntero en la fila, con el puntero en el
 *     botón y con la fila abierta, en los dos temas. En todos esos estados su color es el del token. El fondo que se
 *     mide es el que de verdad se ve detrás del botón: se componen las capas desde la página hasta el botón, y se
 *     comprueba antes que el puntero está donde dice el estado.
 *
 * Corre en Columnas (`/columnas`) con una columna sin contenido, con el apoyo de CO-1 (`co1-apoyo.ts`), que solo monta
 * la API falsa. Las transiciones se esperan antes de medir: una medida a medio camino no vale. Todo es sintético.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { arrancar, COLUMNAS_CON_VACIA, botonAbrir, colorDeToken, estiloDe, TEXTOS, type Tema } from './co1-apoyo';
import { CONTRASTE_MINIMO, contraste, DECIMALES_RAZON, OPACO, type Canal } from './hi-f30-contraste';

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) ---------------------

const T = TEXTOS.es;
const TEMAS: Tema[] = ['light', 'dark'];
const ESTADOS = ['reposo', 'fila', 'boton', 'abierta'] as const;
type Estado = (typeof ESTADOS)[number];
/** Con el puntero aquí no hay ninguna fila ni ningún botón de la tabla debajo. */
const ORIGEN = 0;
const TOKEN_VERDE = '--color-accent-text';
const TOKEN_FONDO = '--color-bg';
const TOKEN_SUPERFICIE = '--color-surface';
/** El valor de hoy del verde en oscuro: el tono 400 de la escala. El criterio 11 pide que no cambie. */
const VERDE_OSCURO_DE_HOY = '--primary-400';
const COLUMNA_VACIA = 'vacia';

/** Qué debe estar en `:hover` en cada estado. Se comprueba antes de medir: si el puntero no está, la medida es otra. */
const HOVER_ESPERADO: Record<Estado, { fila: boolean; boton: boolean }> = {
  reposo: { fila: false, boton: false },
  fila: { fila: true, boton: false },
  boton: { fila: true, boton: true },
  abierta: { fila: false, boton: false },
};

const SUPERFICIES = [
  { nombre: 'bg', token: TOKEN_FONDO },
  { nombre: 'surface', token: TOKEN_SUPERFICIE },
] as const;

// ---- Montaje y estados -----------------------------------------------------------------------------

const botonAgregar = (page: Page): Locator => page.getByRole('button', { name: T.agregarA(COLUMNA_VACIA), exact: true });
const filaDe = (boton: Locator): Locator => boton.locator('xpath=ancestor::tr[1]');

/** Pone el puntero en el estado pedido. «Abierta» abre la fila con «Editar» y luego aparta el puntero. */
async function ponerEstado(page: Page, estado: Estado, boton: Locator): Promise<void> {
  if (estado === 'abierta') await botonAbrir(page, T, COLUMNA_VACIA).click();
  if (estado === 'fila') await filaDe(boton).locator('td').first().hover();
  if (estado === 'boton') await boton.hover();
  if (estado === 'reposo' || estado === 'abierta') await page.mouse.move(ORIGEN, ORIGEN);
}

/** Dos cuadros y a que terminen las transiciones de la fila (y de sus hijos): una medida a medio camino no vale. */
function esperarQueTermine(fila: Locator): Promise<void> {
  return fila.evaluate(async (el: Element) => {
    await new Promise<void>((resolver) => requestAnimationFrame(() => requestAnimationFrame(() => resolver())));
    await Promise.all(el.getAnimations({ subtree: true }).map((animacion) => animacion.finished.catch(() => undefined)));
  });
}

// ---- Medidas ---------------------------------------------------------------------------------------

/**
 * El texto del botón y el fondo que de verdad se ve detrás de él: se pintan, desde la página hasta el botón, las capas
 * con fondo. El fondo de la propia celda y el del botón también cuentan, porque el texto va encima de ellos.
 */
function medirBoton(boton: Locator): Promise<{ texto: Canal; fondo: Canal }> {
  return boton.evaluate((el: HTMLElement) => {
    const lienzo = document.createElement('canvas');
    lienzo.width = 1;
    lienzo.height = 1;
    const ctx = lienzo.getContext('2d', { willReadFrequently: true })!;
    const enRgba = (css: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return { r, g, b, a };
    };
    const cadena = (n: HTMLElement | null): HTMLElement[] => (n === null ? [] : [...cadena(n.parentElement), n]);
    ctx.clearRect(0, 0, 1, 1);
    cadena(el).forEach((n) => {
      ctx.fillStyle = getComputedStyle(n).backgroundColor;
      ctx.fillRect(0, 0, 1, 1);
    });
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return { texto: enRgba(getComputedStyle(el).color), fondo: { r, g, b, a } };
  });
}

/** Un color de texto y uno de fondo dados como tokens, medidos con una sonda en la página y pasados a sRGB de 8 bits. */
function colorDeTokens(page: Page, token: string, fondo: string): Promise<{ texto: Canal; fondo: Canal }> {
  return page.evaluate(
    ([tokenTexto, tokenFondo]: string[]) => {
      const sonda = document.createElement('div');
      sonda.style.color = `var(${tokenTexto})`;
      sonda.style.backgroundColor = `var(${tokenFondo})`;
      document.body.append(sonda);
      const estilo = getComputedStyle(sonda);
      const lienzo = document.createElement('canvas');
      lienzo.width = 1;
      lienzo.height = 1;
      const ctx = lienzo.getContext('2d', { willReadFrequently: true })!;
      const enRgba = (css: string) => {
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = css;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        return { r, g, b, a };
      };
      const medida = { texto: enRgba(estilo.color), fondo: enRgba(estilo.backgroundColor) };
      sonda.remove();
      return medida;
    },
    [token, fondo],
  );
}

// ---- Criterio 11: el token sobre el fondo y la superficie -----------------------------------------

TEMAS.forEach((tema) =>
  SUPERFICIES.forEach((superficie) =>
    test(`11 (${tema}): --color-accent-text tiene al menos 4.5:1 sobre --color-${superficie.nombre}`, async ({ page }) => {
      await arrancar(page, { tema });

      const medida = await colorDeTokens(page, TOKEN_VERDE, superficie.token);
      const razon = contraste(medida.texto, medida.fondo);

      expect(medida.fondo.a, 'el fondo no es opaco: la medida no vale').toBe(OPACO);
      expect(
        razon,
        `contraste medido ${razon.toFixed(DECIMALES_RAZON)}:1 (${JSON.stringify(medida.texto)} sobre ${JSON.stringify(medida.fondo)})`,
      ).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
    }),
  ),
);

test('11 (oscuro): en oscuro el verde no cambia: sigue siendo el tono 400 de hoy', async ({ page }) => {
  await arrancar(page, { tema: 'dark' });

  const token = await colorDeToken(page, TOKEN_VERDE);
  const valorDeHoy = await colorDeToken(page, VERDE_OSCURO_DE_HOY);

  expect(token).toBe(valorDeHoy);
});

// ---- Criterio 12: «Agregar contenido» en cada estado de su fila ------------------------------------

TEMAS.forEach((tema) =>
  ESTADOS.forEach((estado) =>
    test(`12 (${estado}, ${tema}): «Agregar contenido» tiene al menos 4.5:1 sobre el fondo que se ve detrás y su color es el del token`, async ({
      page,
    }) => {
      await arrancar(page, { columnas: COLUMNAS_CON_VACIA, tema });
      const boton = botonAgregar(page);
      await expect(boton).toBeVisible();

      await ponerEstado(page, estado, boton);
      if (estado === 'abierta') await expect(page.locator('#columna-editor')).toBeVisible();
      await expect.poll(() => filaDe(boton).evaluate((el) => el.matches(':hover'))).toBe(HOVER_ESPERADO[estado].fila);
      await expect.poll(() => boton.evaluate((el) => el.matches(':hover'))).toBe(HOVER_ESPERADO[estado].boton);
      await esperarQueTermine(filaDe(boton));

      const medida = await medirBoton(boton);
      const razon = contraste(medida.texto, medida.fondo);

      expect(medida.fondo.a, 'el fondo que se ve detrás del botón no es opaco: la medida no vale').toBe(OPACO);
      expect(
        razon,
        `contraste medido ${razon.toFixed(DECIMALES_RAZON)}:1 (texto ${JSON.stringify(medida.texto)} sobre ${JSON.stringify(medida.fondo)})`,
      ).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
      expect(await estiloDe(boton, 'color'), 'el color del texto no es el del token').toBe(await colorDeToken(page, TOKEN_VERDE));
    }),
  ),
);

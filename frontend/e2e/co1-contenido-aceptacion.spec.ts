/**
 * Criterios 1 a 6 de T-UX-2-CO-1: el resumen de «Contenido» es un botón que abre y cierra la misma fila que
 * «Editar», con su foco, su texto, su nombre accesible, la llamada «Agregar contenido» y el error de la
 * expresión unido por aria-describedby (motor-texto-enriquecido-interfaz.md §15.1, §15.3 y §15.6).
 *
 * Escrito desde el corte y la regla, sin leer la implementación. Los datos son sintéticos.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { apiDefiniciones } from './api-falsa-definiciones';
import {
  abrir,
  alguno,
  arrancar,
  botonAbrir,
  celdaContenido,
  colorDeToken,
  COLUMNAS_CON_VACIA,
  ESTADO_INVALIDO,
  estiloDe,
  MENSAJE,
  PREFIJO_DETALLE,
  primerTrazoDe,
  TELEFONO,
  TEXTO_LARGO,
  TEXTOS,
  texto,
  tieneClases,
  TOLERANCIA_PX,
  trazoDe,
  variable,
  ALTO,
  ANCHO_MOVIL,
  DOS,
} from './co1-apoyo';

const T = TEXTOS.es;
const DETALLE_EXPRESION = 'La expresión no puede quedar vacía.';
// La pantalla pinta el texto traducido del código, no el `detalle` de la API (regla de sitio): se lee de es.json.
const TEXTO_EXPRESION = (JSON.parse(readFileSync(path.resolve('src/i18n/es.json'), 'utf8')) as Record<string, string>)[
  'textoEnriquecido.codigo.expresion_invalida'
];
const PROBLEMA_EXPRESION = {
  codigo: 'expresion_invalida',
  detalle: DETALLE_EXPRESION,
  ubicacion: null,
  nombre: null,
  columna: TELEFONO,
  segmento: null,
  campo: 'expresion',
};
const COLUMNAS_CON_VARIANTES = [
  {
    nombre: 'telefono',
    nodos: [variable('telefono')],
    variantes: [
      { segmento: 'a', nodos: [texto('Tramo A')] },
      { segmento: 'b', nodos: [texto('Tramo B')] },
    ],
  },
  { nombre: 'mensaje', nodos: [texto('Te recordamos tu cuota')] },
];
const COLUMNAS_TEXTO_LARGO = [
  { nombre: 'telefono', nodos: [variable('telefono')] },
  { nombre: 'mensaje', nodos: [texto(TEXTO_LARGO)] },
];

/** Dónde se pulsa para abrir la fila de «mensaje»: su resumen o su «Editar». */
type Origen = 'resumen' | 'editar';
const CRUCES: Array<{ abre: Origen; cierra: Origen }> = [
  { abre: 'resumen', cierra: 'editar' },
  { abre: 'editar', cierra: 'resumen' },
];
const disparador = (page: Page, origen: Origen) =>
  origen === 'resumen' ? celdaContenido(page, MENSAJE) : botonAbrir(page, T, 'mensaje');

test.describe('criterios 1 y 2: el resumen abre y cierra la fila', () => {
  test('1: pulsarlo abre la fila, y «Editar» y el resumen quedan con aria-expanded y el mismo aria-controls', async ({ page }) => {
    await arrancar(page);
    const resumen = celdaContenido(page, MENSAJE);
    const editar = page.getByRole('button', { name: T.editar('mensaje'), exact: true });
    const detalle = await resumen.getAttribute('aria-controls');

    await expect(resumen).toHaveAttribute('aria-expanded', 'false');
    await expect(editar).toHaveAttribute('aria-expanded', 'false');
    expect(detalle?.startsWith(PREFIJO_DETALLE)).toBe(true);
    expect(await editar.getAttribute('aria-controls')).toBe(detalle);

    await resumen.click();

    await expect(resumen).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('button', { name: T.cerrar('mensaje'), exact: true })).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator(`[id="${detalle}"]`)).toBeVisible();
  });

  test('2: pulsarlo otra vez la cierra, y el foco queda en él', async ({ page }) => {
    await arrancar(page);
    const resumen = celdaContenido(page, MENSAJE);
    const detalle = await resumen.getAttribute('aria-controls');

    await resumen.click();
    await expect(resumen).toHaveAttribute('aria-expanded', 'true');
    await resumen.click();

    await expect(resumen).toHaveAttribute('aria-expanded', 'false');
    await expect(resumen).toBeFocused();
    await expect(page.locator(`[id="${detalle}"]`)).toBeHidden();
  });

  CRUCES.forEach((cruce) => {
    test(`2: abrir con el ${cruce.abre} y cerrar con el ${cruce.cierra} deja el foco en el que se pulsó`, async ({ page }) => {
      await arrancar(page);
      const abre = disparador(page, cruce.abre);
      const cierra = disparador(page, cruce.cierra);

      await abre.click();
      await expect(abre).toBeFocused();
      await cierra.click();

      await expect(cierra).toBeFocused();
      await expect(page.getByRole('button', { name: T.editar('mensaje'), exact: true })).toHaveAttribute('aria-expanded', 'false');
    });
  });
});

test.describe('criterio 3: el resumen se ve como texto', () => {
  test('lleva .btn--quiet, va alineado a la izquierda y con el color --color-text', async ({ page }) => {
    await arrancar(page);
    const resumen = celdaContenido(page, MENSAJE);

    expect(await tieneClases(resumen, ['btn--quiet'])).toBe(true);
    expect(['left', 'start']).toContain(await estiloDe(resumen, 'text-align'));
    expect(await estiloDe(resumen, 'color')).toBe(await colorDeToken(page, '--color-text'));
  });

  test('se subraya al pasar el puntero y con el foco, y no en reposo', async ({ page }) => {
    await arrancar(page);
    const resumen = celdaContenido(page, MENSAJE);

    await page.mouse.move(0, 0);
    expect(await alguno(resumen, 'text-decoration-line', 'underline')).toBe(false);
    await resumen.hover();
    expect(await alguno(resumen, 'text-decoration-line', 'underline')).toBe(true);

    await page.mouse.move(0, 0);
    await resumen.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(resumen).toBeFocused();
    expect(await alguno(resumen, 'text-decoration-line', 'underline')).toBe(true);
  });

  test('el .tag de variantes va dentro del botón', async ({ page }) => {
    await arrancar(page, { columnas: COLUMNAS_CON_VARIANTES, segmentada: true });
    const resumen = celdaContenido(page, TELEFONO);

    await expect(resumen.locator('.tag')).toHaveText(T.variantes(DOS));
  });

  test('a 360 px el texto se parte en renglones y no lo corta un «…» de CSS', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO });
    await arrancar(page, { columnas: COLUMNAS_TEXTO_LARGO });
    const resumen = celdaContenido(page, MENSAJE);

    expect(await alguno(resumen, 'overflow-wrap', 'anywhere')).toBe(true);
    expect(await alguno(resumen, 'text-overflow', 'ellipsis')).toBe(false);
    expect(await resumen.evaluate((el: Element) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
});

test.describe('criterio 4: el nombre accesible empieza por el texto visible', () => {
  test('«{resumen}, contenido de {nombre}»', async ({ page }) => {
    await arrancar(page);
    const resumen = celdaContenido(page, MENSAJE);

    await expect(resumen).toHaveText(T.textoMensaje);
    await expect(resumen).toHaveAccessibleName(T.resumen(T.textoMensaje, 'mensaje'));
  });

  test('con variantes, el nombre lleva el resumen, «{n} variantes» y luego «, contenido de {nombre}»', async ({ page }) => {
    await arrancar(page, { columnas: COLUMNAS_CON_VARIANTES, segmentada: true });
    const resumen = celdaContenido(page, TELEFONO);
    // Primero el tag, que solo está cuando la fila ya se pintó con variantes: leer el texto antes da un estado viejo.
    await expect(resumen.locator('.tag')).toHaveText(T.variantes(DOS));
    const base = (await resumen.locator('span').first().textContent()) ?? '';

    expect(base).toMatch(/\S/);
    await expect(resumen).toHaveAccessibleName(`${base} ${T.variantes(DOS)}, contenido de telefono`);
  });
});

test.describe('criterio 5: una columna sin contenido', () => {
  test('dice «Agregar contenido» con el icono plus y el color de acción', async ({ page }) => {
    await arrancar(page, { columnas: COLUMNAS_CON_VACIA });
    const llamada = page.getByRole('button', { name: T.agregarA('vacia'), exact: true });

    await expect(llamada).toHaveText(T.corto.agregar);
    expect(await trazoDe(llamada.locator('svg').first())).toBe(primerTrazoDe('plus'));
    expect(await estiloDe(llamada, 'color')).toBe(await colorDeToken(page, '--color-accent-text'));
  });

  test('pulsarlo abre la fila con el editor', async ({ page }) => {
    await arrancar(page, { columnas: COLUMNAS_CON_VACIA });

    await page.getByRole('button', { name: T.agregarA('vacia'), exact: true }).click();

    await expect(page.locator('#columna-editor')).toBeVisible();
    await expect(page.getByRole('button', { name: T.cerrar('vacia'), exact: true })).toHaveAttribute('aria-expanded', 'true');
  });
});

test.describe('criterio 6: el error de la expresión va debajo del botón', () => {
  test('el field__error queda fuera del botón, debajo, y unido por aria-describedby', async ({ page }) => {
    const api = apiDefiniciones();
    api.respuestas.crear = [
      {
        estado: ESTADO_INVALIDO,
        cuerpo: { detail: 'La definición no se puede guardar.', codigo: 'definicion_invalida', problemas: [PROBLEMA_EXPRESION] },
      },
    ];
    await abrir(page, api);
    await page.getByLabel('Nombre', { exact: true }).fill('SMS preventivo');
    await page.getByLabel('Nombre de la columna 1').fill('telefono');

    await page.getByRole('button', { name: 'Guardar' }).click();

    await expect(page.locator('.field__error', { hasText: TEXTO_EXPRESION }).first()).toBeVisible();
    const llamada = page.getByRole('button', { name: T.agregarA('telefono'), exact: true });
    const cruce = await llamada.evaluate((el: Element, detalle: string) => {
      const errores = (el.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id))
        .filter((n): n is HTMLElement => n !== null);
      const error = errores.find((n) => n.classList.contains('field__error') && (n.textContent ?? '').includes(detalle));
      if (error === undefined) return null;
      return {
        dentro: el.contains(error),
        errorArriba: error.getBoundingClientRect().top,
        botonAbajo: el.getBoundingClientRect().bottom,
      };
    }, TEXTO_EXPRESION);

    expect(cruce).not.toBeNull();
    if (cruce === null) return;
    expect(cruce.dentro).toBe(false);
    expect(cruce.errorArriba).toBeGreaterThanOrEqual(cruce.botonAbajo - TOLERANCIA_PX);
  });
});

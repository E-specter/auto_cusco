/**
 * Aceptación de T-HI-F32 (docs/modulos/herramientas/cortes/T-HI-F32.md), criterios 1 a 9, en `/columnas`: el resumen de
 * problemas y el aviso del 409 pasan a ser el primer elemento del pie `.cl-pie`, encima de «Guardar».
 *
 * Escrita desde el acta y la regla (docs/motor-texto-enriquecido-interfaz.md §9.4, §17.1 y §17.4), sin leer la
 * implementación. Los textos esperados se leen de `src/i18n/es.json` y `en.json`. La API falsa de definiciones da el
 * 400 y el 409 con `respuestas.guardarVersion`. Todo es sintético.
 *
 * El resumen de la pantalla se busca con `.cl-pie [data-resumen]:visible`: el editor abierto de una fila tiene su propio
 * `[data-resumen]`, oculto, que no cuenta.
 */
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';

import type { components } from '../src/lib/contrato-api';
import { apiVacia, montarApi } from './api-falsa';
import {
  apiDefiniciones,
  contenidoSintetico,
  definicionFalsa,
  manejadorDefiniciones,
  type ApiFalsaDefiniciones,
  type DefinicionFalsa,
  type Respuesta,
} from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) ---------------------

type Idioma = 'es' | 'en';
type Tema = 'light' | 'dark';
type Caja = { x: number; y: number; width: number; height: number };
type Problema = components['schemas']['ProblemaTextoRespuesta'];

const RUTA = '/columnas';
const ID_DEFINICION = 1;
const NOMBRES_COLUMNAS = ['a', 'b'];
const NUMERO_PRIMERA = 1;
const NUMERO_SEGUNDA = 2;
const INDICE_PRIMERA = 0;
const VERSION_BASE = 2;
const VERSION_VIGENTE = 3;
const VERSION_SIGUIENTE = VERSION_VIGENTE + 1;
const DOS_PROBLEMAS = 2;
const ESTADO_INVALIDO = 400;
const ESTADO_CONFLICTO = 409;
const ANCHO_ESCRITORIO = 1280;
const ANCHO_MOVIL = 360;
const ALTO_PANTALLA = 800;
const ANCHOS = [ANCHO_ESCRITORIO, ANCHO_MOVIL];
const TEMAS: readonly Tema[] = ['light', 'dark'];
const IDIOMAS: readonly Idioma[] = ['es', 'en'];
const TOLERANCIA_PX = 1;
/** Los dos botones del aviso a 360 px ocupan casi todo el ancho del aviso (criterio 8). */
const FRACCION_ANCHO_MINIMA = 0.7;
const REGLAS_WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const PANEL_COLUMNAS = 'section[aria-labelledby="cl-columnas-title"]';

const DETALLE_COLUMNA = 'Frase del servidor: la columna no tiene nombre';
const DETALLE_DEFINICION = 'Frase del servidor: el nombre de la definición no sirve';
const DETALLE_EXPRESION = 'Frase del servidor sobre la expresión';
const DETALLE_VETO = 'Veto de prueba sobre la primera columna';

// ---- Textos: se leen del diccionario, no se copian ---------------------------------------------------

const leerDiccionario = (idioma: Idioma) =>
  JSON.parse(readFileSync(join(process.cwd(), 'src', 'i18n', `${idioma}.json`), 'utf8')) as Record<string, string>;

/** El texto de una clave, con sus marcadores `{nombre}` sustituidos. Falla si la clave no existe. */
function textoDe(idioma: Idioma, clave: string, valores: Record<string, string | number> = {}): string {
  const plantilla = leerDiccionario(idioma)[clave];
  if (!plantilla) throw new Error(`Falta la clave ${clave} en ${idioma}.json`);
  return Object.entries(valores).reduce((texto, [nombre, valor]) => texto.replace(`{${nombre}}`, String(valor)), plantilla);
}

/** Lo que la fila muestra por un `variable_desconocida`: la frase de su código, no su `detalle`. */
const TEXTO_VARIABLE = textoDe('es', 'textoEnriquecido.codigo.variable_desconocida');

// ---- Respuestas guionadas: el 400 con problemas, el 409 y el veto de una plataforma -------------------

/** Problema de la columna 1, en su campo «nombre». */
const PROBLEMA_COLUMNA_NOMBRE: Problema = {
  codigo: 'definicion_invalida',
  detalle: DETALLE_COLUMNA,
  ubicacion: null,
  nombre: null,
  columna: INDICE_PRIMERA,
  segmento: null,
  campo: 'nombre',
};

/** Problema de la definición (no de una columna): el nombre de la definición. */
const PROBLEMA_DEFINICION_NOMBRE: Problema = { ...PROBLEMA_COLUMNA_NOMBRE, detalle: DETALLE_DEFINICION, columna: null };

/** Problema de la expresión de la columna 1, con su nodo: `variable_desconocida` tiene texto propio. */
const PROBLEMA_EXPRESION: Problema = {
  codigo: 'variable_desconocida',
  detalle: DETALLE_EXPRESION,
  ubicacion: { nodo: 0, funcion: null, parametro: null },
  nombre: 'variable_inexistente',
  columna: INDICE_PRIMERA,
  segmento: null,
  campo: 'expresion',
};

/** Un veto de la plataforma sobre la columna 1, sin texto propio: sale su `detalle`. */
const VETO: Record<string, unknown> = {
  codigo: 'regla_de_la_plataforma',
  detalle: DETALLE_VETO,
  codigo_contexto: 'veto_de_prueba',
  columna: INDICE_PRIMERA,
  segmento: null,
  campo: null,
  ubicacion: null,
  nombre: null,
  parametros: null,
};

const rechazo = (problemas: readonly unknown[]): Respuesta => ({
  estado: ESTADO_INVALIDO,
  cuerpo: { detail: 'La definición no se puede guardar', codigo: 'definicion_invalida', problemas },
});

const conflicto = (): Respuesta => ({
  estado: ESTADO_CONFLICTO,
  cuerpo: {
    detail: 'La versión cambió mientras editabas',
    codigo: 'version_desactualizada',
    version_base: VERSION_BASE,
    vigente: VERSION_VIGENTE,
  },
});

// ---- Datos y montaje ----------------------------------------------------------------------------------

/** Una definición con dos columnas en cada una de sus versiones. */
function definicionCon(): DefinicionFalsa {
  const definicion = definicionFalsa({ id: ID_DEFINICION, nombre: 'SMS F32', versiones: VERSION_BASE, plataforma: null });
  const [modelo] = contenidoSintetico().columnas;
  const columnas = NOMBRES_COLUMNAS.map((nombre, orden) => ({ ...modelo, nombre, orden }));
  return {
    ...definicion,
    versiones: definicion.versiones.map((version) => ({ ...version, contenido: { ...version.contenido, columnas } })),
  };
}

/** La API falsa de definiciones, con la definición de arriba y las respuestas de guardar que se pidan, en orden. */
function apiCon(respuestas: Respuesta[]): ApiFalsaDefiniciones {
  const api = apiDefiniciones();
  api.definiciones.push(definicionCon());
  api.respuestas.guardarVersion = respuestas;
  return api;
}

interface Montaje {
  idioma?: Idioma;
  tema?: Tema;
  ancho?: number;
}

/** Fija idioma y tema antes de cargar, monta las APIs falsas y abre `/columnas` con la definición elegida. */
async function abrir(page: Page, api: ApiFalsaDefiniciones, { idioma = 'es', tema = 'light', ancho = ANCHO_ESCRITORIO }: Montaje = {}) {
  await page.addInitScript((ajuste) => localStorage.setItem('app:appearance', JSON.stringify(ajuste)), {
    theme: tema,
    language: idioma,
  });
  await page.setViewportSize({ width: ancho, height: ALTO_PANTALLA });
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(api)];
  await montarApi(page, base);
  await page.goto(RUTA);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel(textoDe(idioma, 'columnas.definicion.elegir')).selectOption(String(ID_DEFINICION));
  await expect(nombreDe(page, NUMERO_PRIMERA, idioma)).not.toHaveValue('');
}

// ---- Localizadores ------------------------------------------------------------------------------------

const pie = (page: Page) => page.locator('.cl-pie');
const botonGuardar = (page: Page) => page.locator('.cl-pie [data-guardar]');
/** El resumen de problemas de la pantalla, visible: el del pie. */
const resumenVisible = (page: Page) => page.locator('.cl-pie [data-resumen]:visible');
/** El aviso del 409, visible: el del pie. */
const avisoVisible = (page: Page) => page.locator('.cl-pie [data-desactualizada]:visible');
const alertasVisibles = (page: Page) => page.locator('[role="alert"]:visible');
const irAlProblema = (page: Page, idioma: Idioma = 'es') =>
  resumenVisible(page).getByRole('button', { name: textoDe(idioma, 'columnas.problemas.ir'), exact: true }).first();
const nombreDe = (page: Page, numero: number, idioma: Idioma = 'es') =>
  page.getByLabel(textoDe(idioma, 'columnas.col.nombreDe', { numero }), { exact: true });

/** Cambia el nombre de la columna 2 (la 1 conserva el suyo, para que el resumen diga «Columna 1 (a)») y guarda. */
async function guardarCambio(page: Page, { idioma = 'es', valor = 'b editada' }: { idioma?: Idioma; valor?: string } = {}) {
  await nombreDe(page, NUMERO_SEGUNDA, idioma).fill(valor);
  await botonGuardar(page).click();
}

// ---- Medidas en el DOM y en pantalla -----------------------------------------------------------------

async function caja(localizador: Locator): Promise<Caja> {
  const medida = await localizador.boundingBox();
  if (!medida) throw new Error('El elemento no tiene caja: no está a la vista');
  return medida;
}

/** `true` si el primer elemento de `selector` dentro del pie va antes de «Guardar» en el DOM. */
const ordenEnPie = (page: Page, selector: string) =>
  page.locator('.cl-pie').evaluate((elemento, sel) => {
    const primero = elemento.querySelector(sel);
    const guardar = elemento.querySelector('[data-guardar]');
    return Boolean(primero && guardar && (primero.compareDocumentPosition(guardar) & Node.DOCUMENT_POSITION_FOLLOWING));
  }, selector);

/** `true` si el primer elemento visible del pie es el de `selector` (el resumen y el aviso comparten ese lugar). */
const primerVisibleEs = (page: Page, selector: string) =>
  page.locator('.cl-pie').evaluate((elemento, sel) => Array.from(elemento.children).find((hijo) => hijo.getClientRects().length > 0)?.matches(sel) ?? false, selector);

const tieneClase = (localizador: Locator, clase: string) =>
  localizador.evaluate((elemento, nombre) => elemento.classList.contains(nombre), clase);

const sinScrollHorizontal = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);

// ---- Criterios 1 a 3: el orden en el DOM y en pantalla, a 1280 y a 360 ----------------------------------

ANCHOS.forEach((ancho) => {
  test.describe(`a ${ancho} px`, () => {
    test('1: el resumen es el primer elemento visible de .cl-pie, antes de «Guardar», y ningún resumen queda en el panel Columnas', async ({
      page,
    }) => {
      await abrir(page, apiCon([rechazo([PROBLEMA_COLUMNA_NOMBRE, PROBLEMA_DEFINICION_NOMBRE])]), { ancho });
      await guardarCambio(page);
      await expect(resumenVisible(page)).toBeVisible();

      expect(await primerVisibleEs(page, '[data-resumen]')).toBe(true);
      expect(await ordenEnPie(page, '[data-resumen]')).toBe(true);
      await expect(page.locator(`${PANEL_COLUMNAS} [data-resumen]:visible`)).toHaveCount(0);
    });

    test('2: el resumen queda por encima de «Guardar» y ocupa todo el ancho del pie', async ({ page }) => {
      await abrir(page, apiCon([rechazo([PROBLEMA_COLUMNA_NOMBRE, PROBLEMA_DEFINICION_NOMBRE])]), { ancho });
      await guardarCambio(page);
      await expect(resumenVisible(page)).toBeVisible();

      const resumen = await caja(resumenVisible(page));
      const guardar = await caja(botonGuardar(page));
      const piecaja = await caja(pie(page));
      expect(resumen.y + resumen.height).toBeLessThanOrEqual(guardar.y);
      expect(Math.abs(resumen.width - piecaja.width)).toBeLessThanOrEqual(TOLERANCIA_PX);
    });

    test('3: con un 409, el aviso es el primer elemento visible de .cl-pie, va encima de «Guardar» y a todo el ancho; no hay otro aviso arriba', async ({
      page,
    }) => {
      await abrir(page, apiCon([conflicto()]), { ancho });
      await guardarCambio(page);
      await expect(avisoVisible(page)).toBeVisible();

      expect(await primerVisibleEs(page, '[data-desactualizada]')).toBe(true);
      expect(await ordenEnPie(page, '[data-desactualizada]')).toBe(true);
      await expect(page.locator('[data-desactualizada]:visible')).toHaveCount(1);

      const aviso = await caja(avisoVisible(page));
      const guardar = await caja(botonGuardar(page));
      const piecaja = await caja(pie(page));
      const seleccion = await caja(page.getByLabel(textoDe('es', 'columnas.definicion.elegir')));
      expect(aviso.y + aviso.height).toBeLessThanOrEqual(guardar.y);
      expect(Math.abs(aviso.width - piecaja.width)).toBeLessThanOrEqual(TOLERANCIA_PX);
      expect(aviso.y).toBeGreaterThan(seleccion.y);
    });
  });
});

test('1: con una fila abierta, el resumen de la pantalla sale en el pie y no en el editor de la fila', async ({ page }) => {
  await abrir(page, apiCon([rechazo([PROBLEMA_COLUMNA_NOMBRE])]));
  await page.locator('[data-filas]').getByRole('button', { name: 'Editar a', exact: true }).click();
  await guardarCambio(page);

  await expect(resumenVisible(page)).toBeVisible();
  await expect(page.locator(`${PANEL_COLUMNAS} [data-resumen]:visible`)).toHaveCount(0);
});

// ---- Criterio 4: nunca los dos a la vez --------------------------------------------------------------

test('4: con el aviso a la vista el resumen está oculto, y un solo role="alert" se ve', async ({ page }) => {
  await abrir(page, apiCon([rechazo([PROBLEMA_COLUMNA_NOMBRE, PROBLEMA_DEFINICION_NOMBRE]), conflicto()]));
  await guardarCambio(page, { valor: 'b editada 1' });
  await expect(resumenVisible(page)).toBeVisible();
  await expect(alertasVisibles(page)).toHaveCount(1);

  await guardarCambio(page, { valor: 'b editada 2' });
  await expect(avisoVisible(page)).toBeVisible();
  await expect(resumenVisible(page)).toHaveCount(0);
  await expect(alertasVisibles(page)).toHaveCount(1);
});

test('4: un 409 seguido de un veto (400) quita el aviso, deja el resumen y un solo role="alert"', async ({ page }) => {
  await abrir(page, apiCon([conflicto(), rechazo([VETO])]));
  await guardarCambio(page);
  await expect(avisoVisible(page)).toBeVisible();
  await expect(alertasVisibles(page)).toHaveCount(1);

  await page.locator('.cl-pie [data-desactualizada-guardar]').click();

  await expect(resumenVisible(page)).toContainText(DETALLE_VETO);
  await expect(page.locator('[data-desactualizada]:visible')).toHaveCount(0);
  await expect(alertasVisibles(page)).toHaveCount(1);
});

// ---- Criterio 5: el foco tras un guardado que falla --------------------------------------------------

test('5: con un 400, el foco queda en el primer «Ir al problema» del resumen', async ({ page }) => {
  await abrir(page, apiCon([rechazo([PROBLEMA_COLUMNA_NOMBRE, PROBLEMA_DEFINICION_NOMBRE])]));
  await guardarCambio(page);
  await expect(resumenVisible(page)).toBeVisible();

  await expect(irAlProblema(page)).toBeFocused();
});

test('5: con un 409, el foco queda en el aviso', async ({ page }) => {
  await abrir(page, apiCon([conflicto()]));
  await guardarCambio(page);
  await expect(avisoVisible(page)).toBeVisible();

  await expect(avisoVisible(page)).toBeFocused();
});

// ---- Criterio 6: «Ir al problema» como hoy -----------------------------------------------------------

// Decisión de leader_designer (§9.4): un campo que ya se ve en la fila cerrada, como el nombre, se enfoca sin abrirla.
test('6: «Ir al problema» de un campo de una columna visible en la fila cerrada lleva el foco a su nombre, con el error en su lugar, sin abrir la fila', async ({
  page,
}) => {
  await abrir(page, apiCon([rechazo([PROBLEMA_COLUMNA_NOMBRE])]));
  await guardarCambio(page);
  await expect(resumenVisible(page)).toBeVisible();

  await irAlProblema(page).click();

  // La fila sigue cerrada: primero se afirma eso, para que un fallo diga que la fila se abrió.
  await expect(page.locator('[data-filas]').getByRole('button', { name: 'Cerrar a', exact: true })).toHaveCount(0);
  const botonEditar = page.locator('[data-filas]').getByRole('button', { name: 'Editar a', exact: true });
  await expect(botonEditar).toBeVisible();
  expect(await botonEditar.getAttribute('aria-expanded')).not.toBe('true');
  await expect(nombreDe(page, NUMERO_PRIMERA)).toBeFocused();
  await expect(page.locator('[data-filas]').getByText(DETALLE_COLUMNA, { exact: true })).toBeVisible();
});

// T-HI-F33 (criterio 2): «Ir al problema» de la expresión de una columna abre su fila y lleva el foco dentro de su editor
// (`#columna-editor`), no a un botón de la fila. Antes, el foco caía en body. Su prueba completa está en hi-f33-aceptacion.spec.ts.
test('6: «Ir al problema» de la expresión de una columna abre su fila y lleva el foco dentro de su editor (T-HI-F33)', async ({
  page,
}) => {
  await abrir(page, apiCon([rechazo([PROBLEMA_EXPRESION])]));
  await guardarCambio(page);
  await expect(resumenVisible(page)).toBeVisible();
  // El texto sale de la respuesta del guardado, en la celda «Contenido» de la fila de la columna (no de la validación del editor).
  await expect(page.locator('[data-filas] > tr[data-columna]').first().getByText(TEXTO_VARIABLE, { exact: true })).toBeVisible();

  await irAlProblema(page).click();

  await expect(page.locator('#columna-editor')).toHaveCount(1);
  await expect
    .poll(() => page.locator('#columna-editor').evaluate((el) => el.contains(document.activeElement)))
    .toBe(true);
});

test('6: «Ir al problema» de la definición lleva el foco a su nombre', async ({ page }) => {
  await abrir(page, apiCon([rechazo([PROBLEMA_DEFINICION_NOMBRE])]));
  await guardarCambio(page);
  await expect(resumenVisible(page)).toBeVisible();

  await irAlProblema(page).click();

  await expect(page.getByLabel(textoDe('es', 'columnas.definicion.nombre'), { exact: true })).toBeFocused();
});

// ---- Criterio 7: el contenido no cambia, en es y en ---------------------------------------------------

IDIOMAS.forEach((idioma) => {
  test(`7: el resumen conserva su estilo, su título, su lugar de cada problema y su «Ir al problema» (${idioma})`, async ({
    page,
  }) => {
    await abrir(page, apiCon([rechazo([PROBLEMA_COLUMNA_NOMBRE, PROBLEMA_DEFINICION_NOMBRE])]), { idioma });
    await guardarCambio(page, { idioma });
    const resumen = resumenVisible(page);
    await expect(resumen).toBeVisible();

    expect(await tieneClase(resumen, 'notice--danger')).toBe(true);
    await expect(resumen.locator('[data-resumen-titulo]')).toHaveText(
      textoDe(idioma, 'columnas.problemas.resumen.otros', { n: DOS_PROBLEMAS }),
    );
    const items = resumen.locator('[data-resumen-lista] li');
    await expect(items).toHaveCount(DOS_PROBLEMAS);
    // Sin orden fijo entre los dos: el acta no lo fija y hoy la definición sale primero.
    const deColumna = items.filter({ hasText: textoDe(idioma, 'columnas.problemas.enColumna', { numero: NUMERO_PRIMERA, nombre: 'a' }) });
    await expect(deColumna).toHaveCount(1);
    await expect(deColumna).toContainText(DETALLE_COLUMNA);
    await expect(items.filter({ hasText: textoDe(idioma, 'columnas.problemas.enDefinicion') })).toHaveCount(1);
    await expect(items.filter({ hasText: DETALLE_DEFINICION })).toHaveCount(1);
    await expect(resumen.getByRole('button', { name: textoDe(idioma, 'columnas.problemas.ir'), exact: true })).toHaveCount(DOS_PROBLEMAS);
    await expect(page.locator('body')).not.toContainText('columnas.problemas.');
    await expect(page.locator('body')).not.toContainText('textoEnriquecido.codigo.');
  });

  test(`7: el aviso conserva su estilo, su título, su cuerpo y sus dos acciones con los números (${idioma})`, async ({ page }) => {
    await abrir(page, apiCon([conflicto()]), { idioma });
    await guardarCambio(page, { idioma });
    const aviso = avisoVisible(page);
    await expect(aviso).toBeVisible();

    expect(await tieneClase(aviso, 'notice--warning')).toBe(true);
    await expect(aviso).toContainText(textoDe(idioma, 'columnas.desactualizada.titulo'));
    await expect(aviso).toContainText(textoDe(idioma, 'columnas.desactualizada.cuerpo', { vigente: VERSION_VIGENTE, base: VERSION_BASE }));
    await expect(aviso.locator('[data-desactualizada-guardar]')).toHaveText(
      textoDe(idioma, 'columnas.desactualizada.guardar', { siguiente: VERSION_SIGUIENTE }),
    );
    await expect(aviso.locator('[data-desactualizada-descartar]')).toHaveText(
      textoDe(idioma, 'columnas.desactualizada.descartar', { vigente: VERSION_VIGENTE }),
    );
    await expect(page.locator('body')).not.toContainText('columnas.desactualizada.');
  });
});

// ---- Criterio 8: a 360 px el pie se apila ------------------------------------------------------------

test('8: a 360 px el resumen va a todo el ancho, y debajo «Guardar», «Descartar cambios» y el hint, sin scroll horizontal', async ({
  page,
}) => {
  await abrir(page, apiCon([rechazo([PROBLEMA_COLUMNA_NOMBRE, PROBLEMA_DEFINICION_NOMBRE])]), { ancho: ANCHO_MOVIL });
  await guardarCambio(page);
  await expect(resumenVisible(page)).toBeVisible();

  const resumen = await caja(resumenVisible(page));
  const piecaja = await caja(pie(page));
  const borde = resumen.y + resumen.height;
  expect(Math.abs(resumen.width - piecaja.width)).toBeLessThanOrEqual(TOLERANCIA_PX);
  expect((await caja(botonGuardar(page))).y).toBeGreaterThanOrEqual(borde);
  expect((await caja(page.locator('.cl-pie [data-descartar]'))).y).toBeGreaterThanOrEqual(borde);
  expect((await caja(page.locator('.cl-pie [data-guardar-hint]'))).y).toBeGreaterThanOrEqual(borde);
  expect(await sinScrollHorizontal(page)).toBe(true);
  expect(
    await pie(page).evaluate((elemento) =>
      Math.max(...Array.from(elemento.children, (hijo) => hijo.getBoundingClientRect().right)) <= document.documentElement.clientWidth,
    ),
  ).toBe(true);
});

test('8: a 360 px, en el aviso, las dos acciones van una debajo de la otra, a todo el ancho, y primero «Guardar los míos»', async ({
  page,
}) => {
  await abrir(page, apiCon([conflicto()]), { ancho: ANCHO_MOVIL });
  await guardarCambio(page);
  const aviso = avisoVisible(page);
  await expect(aviso).toBeVisible();

  const primera = await caja(aviso.locator('[data-desactualizada-guardar]'));
  const segunda = await caja(aviso.locator('[data-desactualizada-descartar]'));
  const cajaAviso = await caja(aviso);
  expect(primera.y + primera.height).toBeLessThanOrEqual(segunda.y);
  expect(Math.abs(primera.width - segunda.width)).toBeLessThanOrEqual(TOLERANCIA_PX);
  expect(primera.width).toBeGreaterThan(cajaAviso.width * FRACCION_ANCHO_MINIMA);
  await expect(aviso.getByRole('button').first()).toHaveText(textoDe('es', 'columnas.desactualizada.guardar', { siguiente: VERSION_SIGUIENTE }));
  expect(await sinScrollHorizontal(page)).toBe(true);
});

// ---- Criterio 9: axe con el resumen y con el aviso, en claro y oscuro, a 1280 y a 360 ---------------

ANCHOS.forEach((ancho) => {
  TEMAS.forEach((tema) => {
    test(`9: axe sin violaciones con el resumen, ${tema} a ${ancho} px`, async ({ page }) => {
      await abrir(page, apiCon([rechazo([PROBLEMA_COLUMNA_NOMBRE, PROBLEMA_DEFINICION_NOMBRE])]), { ancho, tema });
      await guardarCambio(page);
      await expect(resumenVisible(page)).toBeVisible();

      const resultado = await new AxeBuilder({ page }).withTags(REGLAS_WCAG).analyze();
      expect(resultado.violations.map((violacion) => violacion.id)).toEqual([]);
    });

    test(`9: axe sin violaciones con el aviso del 409, ${tema} a ${ancho} px`, async ({ page }) => {
      await abrir(page, apiCon([conflicto()]), { ancho, tema });
      await guardarCambio(page);
      await expect(avisoVisible(page)).toBeVisible();

      const resultado = await new AxeBuilder({ page }).withTags(REGLAS_WCAG).analyze();
      expect(resultado.violations.map((violacion) => violacion.id)).toEqual([]);
    });
  });
});

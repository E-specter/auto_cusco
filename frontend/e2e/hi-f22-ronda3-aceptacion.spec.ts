/**
 * Aceptación de T-HI-F22, ronda 3 (docs/modulos/herramientas/cortes/T-HI-F22.md), criterios 45 a 50, 52 a 56 y 58, sobre la página de
 * prueba `/pruebas/editor-texto`. Son los ganchos que salieron de usarlos en WhatsMKT (docs/motor-texto-enriquecido-interfaz.md
 * §14.1, ronda 3): el nombre entero en el panel, `admiteObligatoria`, `piezaAlInsertar`, el panel `sinFunciones`, el ancho del
 * enlace, el foco tras insertar, y `repintarPiezas` con `medirLargo`. El 51 y los 59 a 64 están en
 * `hi-f22-nombre-aceptacion.spec.ts`. El criterio 57 (regresión) no tiene prueba nueva: lo cubren las specs existentes, que deben
 * pasar sin cambios.
 *
 * Parámetros de la página que usa este archivo: `ganchos=nombre|null|sinFunciones|sinFuncionesTexto`, `admiteObligatoria=0`,
 * `piezaAlInsertar=1` y `medirLargo=1`. El controlador queda en `window.controladorPrueba`; las llamadas a `piezaAlInsertar`,
 * en `window.llamadasPiezaAlInsertarPrueba`, y el número que devuelve `medirLargo`, en `window.largoMedidoPrueba`.
 *
 * Lo que va dentro de `page.evaluate` se serializa: no puede usar constantes ni helpers de este archivo, así que cada función
 * lee la ventana con su propio cast. Todo el texto y el catálogo son sintéticos (api-falsa).
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import {
  apiTextoEnriquecidoVacia,
  manejarTextoEnriquecido,
  type ApiFalsaTextoEnriquecido,
} from './api-falsa-texto-enriquecido';

test.use({ reducedMotion: 'reduce' });

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) ---------------------

const NINGUNA = 0;
const ANCHO_NULO = 0;
/** Lo que puede diferir el ancho de un elemento de su máximo natural por redondeo de subpíxeles. */
const TOLERANCIA_PX = 1;
const DOS = 2;
const CINCO = 5;
const OCHO = 8;
const ANCHO_ESCRITORIO = 1280;
const ALTO_VENTANA = 800;
const ANCHO_MOVIL = 360;
const ALTO_MOVIL = 640;
/** Tope y números del contador: `medirLargo` devuelve uno de ellos según el umbral (150) y el tope (160) de la API falsa. */
const TOPE = 160;
const DENTRO = 100;
const CERCA = 155;
const CERCA_OTRA = 158;
const PASA = 170;
const TEXTO_DENTRO = `${DENTRO} / ${TOPE} caracteres`;
const TEXTO_CERCA = `${CERCA} / ${TOPE} caracteres`;
const TEXTO_CERCA_OTRA = `${CERCA_OTRA} / ${TOPE} caracteres`;
const CERCA_DEL_TOPE = 'Cerca del tope';
const PASA_EL_TOPE = 'Pasa el tope';

const NOMBRE_LARGO = 'Nombre de prueba demasiado largo para caber';
const NOMBRE_SEGUNDA_VEZ = `${NOMBRE_LARGO} (2.ª vez)`;
const TITULAR_SEGUNDA_VEZ = 'Titular (2.ª vez)';
const CERRAR_PANEL = 'Cerrar las funciones de';
const CERRAR_PANEL_CON_NOMBRE = `Cerrar las funciones de ${NOMBRE_LARGO}`;
const ENLACE = 'Ir a la prueba';
const SIN_FUNCIONES = 'Esta pieza no lleva funciones.';
const NOTA_UNO = 'Nota de prueba uno';
const AGREGAR = 'Agregar función';
const MAYUSCULAS = 'Mayúsculas';
const QUITAR_MAYUSCULAS = 'Quitar Mayúsculas';
const QUITAR_VARIABLE = 'Quitar variable';
const RESULTADO = 'Resultado con el registro';
const OBLIGATORIA = 'Obligatoria';
const OBLIGATORIA_HINT = 'Si falta este dato, el producto se informa con su motivo.';
const CANTIDAD = 'Cantidad de caracteres';
const SALDO = 'saldo';
const SALDO_TECNICO = 'saldo_capital_pendiente';
const TELEFONO = 'telefono';
const TEXTO_INICIAL = 'Hola ';

const REGLAS_AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const TEMAS = ['light', 'dark'] as const;
const ETIQUETA_TEMA: Record<(typeof TEMAS)[number], string> = { light: 'claro', dark: 'oscuro' };

// ---- Expresiones sintéticas ------------------------------------------------------------------------

/** Un tramo de texto y nada más: insertar sin cursor la deja al final. */
const TEXTO_SOLO = { nodos: [{ tipo: 'texto', valor: TEXTO_INICIAL }] };

/** Dos píldoras de la misma variable: la segunda lleva «(2.ª vez)». */
const DOS_TITULARES = {
  nodos: [
    { tipo: 'texto', valor: 'A ' },
    { tipo: 'variable', nombre: 'titular', funciones: [] },
    { tipo: 'texto', valor: ' B ' },
    { tipo: 'variable', nombre: 'titular', funciones: [] },
    { tipo: 'texto', valor: '.' },
  ],
};

/** Como la aceptación de T-HI-F22: la primera píldora tiene una función; la segunda, ninguna. */
const SPEECH = {
  nodos: [
    { tipo: 'texto', valor: TEXTO_INICIAL },
    { tipo: 'variable', nombre: 'titular', funciones: [{ nombre: 'primeros', args: [OCHO] }] },
    { tipo: 'texto', valor: ', vence el ' },
    {
      tipo: 'variable',
      nombre: 'fecha_vencimiento_cuota',
      funciones: [{ nombre: 'formato_fecha', args: ['dd/mm/aaaa'] }],
    },
    { tipo: 'texto', valor: '.' },
  ],
};

/** Una píldora ya marcada como obligatoria, sin funciones. */
const MARCADA = {
  nodos: [
    { tipo: 'texto', valor: TEXTO_INICIAL },
    { tipo: 'variable', nombre: 'titular', funciones: [], obligatoria: true },
    { tipo: 'texto', valor: '.' },
  ],
};

const MARCADA_CON_MAYUSCULAS = {
  nodos: [
    { tipo: 'texto', valor: TEXTO_INICIAL },
    { tipo: 'variable', nombre: 'titular', funciones: [{ nombre: 'mayusculas', args: [] }], obligatoria: true },
    { tipo: 'texto', valor: '.' },
  ],
};

const MARCADA_CON_PRIMEROS = {
  nodos: [
    { tipo: 'texto', valor: TEXTO_INICIAL },
    { tipo: 'variable', nombre: 'titular', funciones: [{ nombre: 'primeros', args: [OCHO] }], obligatoria: true },
    { tipo: 'texto', valor: '.' },
  ],
};

// ---- Tipos y montaje -------------------------------------------------------------------------------

interface NodoEnPrueba {
  tipo: string;
  nombre?: string;
  valor?: string;
  funciones?: Array<{ nombre: string; args: unknown[] }>;
  obligatoria?: boolean;
}

interface ControladorPrueba {
  repintarPiezas(): void;
  expresion(): unknown;
}

interface Caso {
  expresion?: unknown;
  /** Parámetros de la página además de `componente` y `expresion`: `ganchos`, `admiteObligatoria`, `piezaAlInsertar`, `medirLargo`. */
  params?: Record<string, string>;
}

/** Monta la API falsa una sola vez por prueba y abre la página de prueba con el caso. */
async function abrir(page: Page, caso: Caso = {}): Promise<ApiFalsaTextoEnriquecido> {
  const motor: ApiFalsaTextoEnriquecido = apiTextoEnriquecidoVacia();
  const api = apiVacia();
  api.manejadores = [manejarTextoEnriquecido(motor)];
  await montarApi(page, api);
  await irAlCaso(page, caso);
  return motor;
}

async function irAlCaso(page: Page, caso: Caso): Promise<void> {
  const consulta = new URLSearchParams({ componente: 'editor', ...caso.params });
  if (caso.expresion) consulta.set('expresion', JSON.stringify(caso.expresion));
  await page.goto(`/pruebas/editor-texto?${consulta}`);
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
}

// ---- Localizadores ---------------------------------------------------------------------------------

const editor = (page: Page) => page.locator('#editor-prueba');
const linea = (page: Page) => editor(page).locator('[data-linea]');
const pildoras = (page: Page) => linea(page).locator('[data-pieza]');
const pildora = (page: Page, indice: number) => pildoras(page).nth(indice);
const panel = (page: Page) => editor(page).locator('[data-panel-hueco]');
const resultado = (page: Page) => editor(page).locator('[data-resultado]');
const botonFuncion = (page: Page) => editor(page).getByRole('button', { name: AGREGAR, exact: true });
const enlace = (page: Page) => panel(page).getByRole('link', { name: ENLACE });
const contador = (page: Page) => editor(page).locator('.editor-texto__largo');
const textoDelContador = (page: Page) => contador(page).locator('[data-largo-texto]');
const etiquetaDelContador = (page: Page) => contador(page).locator('.tag');
const anuncioDelContador = (page: Page) => editor(page).locator('[data-largo-anuncio]');

// ---- Acceso a la página de prueba ------------------------------------------------------------------

const repintar = (page: Page) =>
  page.evaluate(() => (window as unknown as { controladorPrueba: ControladorPrueba }).controladorPrueba.repintarPiezas());

const expresionActual = (page: Page) =>
  page.evaluate(() => (window as unknown as { controladorPrueba: ControladorPrueba }).controladorPrueba.expresion());

/** Los nombres que la página recibió en `piezaAlInsertar`, en orden. Sin la opción, la lista no existe. */
const llamadasPiezaAlInsertar = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { llamadasPiezaAlInsertarPrueba?: string[] }).llamadasPiezaAlInsertarPrueba ?? [],
  );

/** Fija lo que devuelve `medirLargo`: un número, o `null` para que el contador quede como hoy. */
const fijarNumero = (page: Page, numero: number | null) =>
  page.evaluate((n) => {
    (window as unknown as { largoMedidoPrueba: number | null }).largoMedidoPrueba = n;
  }, numero);

/** Cuenta los lotes de cambios en la región del anuncio del contador: un lote es un momento en que su DOM cambió. */
const observarAnuncio = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { lotesAnuncio: number };
    w.lotesAnuncio = 0;
    const region = document.querySelector('#editor-prueba [data-largo-anuncio]')!;
    new MutationObserver(() => {
      w.lotesAnuncio += 1;
    }).observe(region, { childList: true, characterData: true, subtree: true });
  });

const lotesAnuncio = (page: Page) =>
  page.evaluate(() => (window as unknown as { lotesAnuncio: number }).lotesAnuncio);

/** Lo que el editor dice de sí mismo en `body`: cuántos eventos de expresión cambiada salieron. */
async function contarEventos(page: Page): Promise<number> {
  return Number((await page.locator('body').getAttribute('data-eventos')) ?? '0');
}

async function nodosActuales(page: Page): Promise<NodoEnPrueba[]> {
  const expresion = (await expresionActual(page)) as { nodos: NodoEnPrueba[] };
  return expresion.nodos;
}

async function nodoVariable(page: Page, nombre: string): Promise<NodoEnPrueba | undefined> {
  return (await nodosActuales(page)).find((n) => n.tipo === 'variable' && n.nombre === nombre);
}

async function funcionesDe(page: Page, nombre: string): Promise<Array<{ nombre: string; args: unknown[] }>> {
  return (await nodoVariable(page, nombre))?.funciones ?? [];
}

async function obligatoriaDe(page: Page, nombre: string): Promise<boolean | undefined> {
  return (await nodoVariable(page, nombre))?.obligatoria;
}

/** Si el foco está en un tramo de texto de la línea. */
const enfoqueEnUnTramo = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return el instanceof HTMLTextAreaElement && el.closest('#editor-prueba') !== null;
  });

/** El ancho de una caja, o 0 si no está en pantalla: así una caja que falta no pasa la comparación. */
async function anchoDe(localizador: Locator): Promise<number> {
  const caja = await localizador.boundingBox();
  return caja?.width ?? ANCHO_NULO;
}

/**
 * El ancho que tomaría el elemento a su contenido (`max-content`). Lo mide y vuelve a poner su `style` como estaba, así que
 * no cambia lo que la prueba mira después.
 */
const anchoNatural = (localizador: Locator) =>
  localizador.evaluate((el: HTMLElement) => {
    const previo = el.style.getPropertyValue('inline-size');
    el.style.setProperty('inline-size', 'max-content');
    const ancho = el.getBoundingClientRect().width;
    el.style.setProperty('inline-size', previo);
    return ancho;
  });

/** Cada evento `expresioncambiada` como texto JSON, desde que se instala el oyente (captura: llega aunque no burbujee). */
const escucharEventos = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { detallesExpresion: string[] };
    w.detallesExpresion = [];
    window.addEventListener(
      'expresioncambiada',
      (e) => {
        w.detallesExpresion.push(JSON.stringify((e as CustomEvent).detail) ?? '');
      },
      true,
    );
  });

const detallesDeEventos = (page: Page) =>
  page.evaluate(() => (window as unknown as { detallesExpresion: string[] }).detallesExpresion);

/**
 * Monta la página con el caso, escucha los eventos, hace la inserción y espera a que el editor se asiente. Devuelve el detalle
 * de cada evento, en orden: el primero es el que sale de la inserción.
 */
async function eventosAlInsertar(
  page: Page,
  motor: ApiFalsaTextoEnriquecido,
  caso: Caso,
  insertar: () => Promise<void>,
): Promise<string[]> {
  await irAlCaso(page, caso);
  await expect(resultado(page)).not.toHaveText('');
  await escucharEventos(page);
  await insertar();
  await asentarConEventos(page, motor);
  return detallesDeEventos(page);
}

/**
 * Como `eventosAlInsertar`, con `[@` y la palabra tecleada. Lo que se teclea emite sus propios eventos, así que la escucha
 * empieza después de teclear y cuenta solo desde el Enter: el primero es el de la inserción.
 */
async function eventosTrasArroba(page: Page, motor: ApiFalsaTextoEnriquecido, caso: Caso, busqueda: string): Promise<string[]> {
  await irAlCaso(page, caso);
  await expect(resultado(page)).not.toHaveText('');
  await escribirArroba(page, linea(page).getByRole('textbox').last(), 'End', busqueda);
  await escucharEventos(page);
  await page.keyboard.press('Enter');
  await asentarConEventos(page, motor);
  return detallesDeEventos(page);
}

// ---- Acciones --------------------------------------------------------------------------------------

async function abrirPieza(page: Page, indice: number): Promise<void> {
  await pildora(page, indice).click();
}

async function agregarFuncion(page: Page, nombre: string): Promise<void> {
  await botonFuncion(page).click();
  await editor(page).getByRole('option', { name: nombre }).click();
}

/** Inserta una variable con el botón: escribe su nombre técnico en el buscador y elige la única opción. */
async function insertarVariable(page: Page, busqueda: string): Promise<void> {
  await editor(page).getByRole('button', { name: 'Insertar variable', exact: true }).click();
  await page.keyboard.type(busqueda);
  await expect(editor(page).getByRole('option')).toHaveCount(1);
  await editor(page).getByRole('option').click();
}

/**
 * Escribe `[@` más la búsqueda en el tramo dado, con el cursor al inicio (`Home`) o al final (`End`), y espera la lista de una
 * sola opción. No elige: el llamador toma la foto de los contadores después de escribir, porque cada tecla cambia el texto.
 */
async function escribirArroba(page: Page, tramo: Locator, tecla: 'Home' | 'End', busqueda: string): Promise<void> {
  await tramo.click();
  await page.keyboard.press(tecla);
  await page.keyboard.type(`[@${busqueda}`);
  await expect(editor(page).getByRole('option')).toHaveCount(1);
}

/** Pone el cursor al inicio del primer tramo, como lo pondría quien va a insertar ahí. */
async function cursorAlInicio(page: Page): Promise<void> {
  const tramo = linea(page).getByRole('textbox').first();
  await tramo.click();
  await tramo.evaluate((area: HTMLTextAreaElement) => {
    area.setSelectionRange(0, 0);
    area.dispatchEvent(new Event('select'));
  });
}

/**
 * Espera a que la página deje de pedir y de emitir: el número de eventos y de peticiones no cambia entre dos lecturas.
 * Es una aproximación, como en `hi-f22-medir-largo-aceptacion.spec.ts`: por eso antes se espera la petición de la validación y
 * de la vista previa de la edición que se mide.
 */
async function asentarConEventos(page: Page, motor: ApiFalsaTextoEnriquecido): Promise<void> {
  let ultimo = '';
  await expect
    .poll(async () => {
      const actual = `${await contarEventos(page)}|${motor.pedidos.length}`;
      const quieto = actual === ultimo;
      ultimo = actual;
      return quieto;
    })
    .toBe(true);
}

/** Lo que axe reporta, con el nodo para encontrarlo. Vacío es que no hay nada que corregir. */
async function sinViolaciones(page: Page): Promise<void> {
  const resultadoAxe = await new AxeBuilder({ page }).withTags(REGLAS_AXE).analyze();
  const resumen = resultadoAxe.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(resumen, 'axe no encuentra violaciones').toEqual([]);
}

// ---- 45 y 46: con nombre, el panel dice el nombre entero -------------------------------------------

test.describe('con nombre, el panel dice el nombre entero (criterios 45 y 46)', () => {
  test('45: el título del panel dice el nombre entero, sin el recorte de la píldora', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'nombre' } });
    await abrirPieza(page, 0);

    await expect(editor(page).getByRole('heading', { name: NOMBRE_LARGO })).toBeVisible();
  });

  test('45: el nombre accesible de «Cerrar» y de la lista de funciones dicen el nombre entero', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'nombre' } });
    await abrirPieza(page, 0);

    await expect(editor(page).getByRole('button', { name: CERRAR_PANEL_CON_NOMBRE })).toBeVisible();
    await expect(editor(page).getByRole('list', { name: NOMBRE_LARGO })).toBeVisible();
  });

  test('45: el atributo title de «Cerrar» dice el nombre entero', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'nombre' } });
    await abrirPieza(page, 0);

    const cerrar = editor(page).getByRole('button', { name: CERRAR_PANEL_CON_NOMBRE });
    expect(await cerrar.getAttribute('title'), 'el title de «Cerrar»').toContain(NOMBRE_LARGO);
  });

  test('46: la segunda vez que aparece la misma variable, el título lleva el nombre y «(2.ª vez)»', async ({ page }) => {
    await abrir(page, { expresion: DOS_TITULARES, params: { ganchos: 'nombre' } });
    await abrirPieza(page, 1);

    await expect(editor(page).getByRole('heading', { name: NOMBRE_SEGUNDA_VEZ })).toBeVisible();
  });

  test('46: con null, el título usa la etiqueta del catálogo, y la segunda vez lleva su «(2.ª vez)»', async ({ page }) => {
    await abrir(page, { expresion: DOS_TITULARES, params: { ganchos: 'null' } });
    await abrirPieza(page, 1);

    await expect(editor(page).getByRole('heading', { name: TITULAR_SEGUNDA_VEZ })).toBeVisible();
    await expect(editor(page).getByRole('heading', { name: NOMBRE_LARGO })).toHaveCount(NINGUNA);
  });
});

// ---- 47 y 48: admiteObligatoria --------------------------------------------------------------------

test.describe('admiteObligatoria (criterios 47 y 48)', () => {
  test('47: con admiteObligatoria=0, el panel no tiene la casilla «Obligatoria» ni su hint, y el resto sigue', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, params: { admiteObligatoria: '0' } });
    await abrirPieza(page, 0);

    await expect(panel(page).getByRole('checkbox', { name: OBLIGATORIA })).toHaveCount(NINGUNA);
    await expect(panel(page).getByText(OBLIGATORIA_HINT)).toHaveCount(NINGUNA);
    await expect(botonFuncion(page)).toBeVisible();
    await expect(panel(page).getByText(RESULTADO)).toBeVisible();
  });

  test('47: sin la opción, la casilla «Obligatoria» y su hint siguen como hoy', async ({ page }) => {
    await abrir(page, { expresion: SPEECH });
    await abrirPieza(page, 0);

    await expect(panel(page).getByRole('checkbox', { name: OBLIGATORIA })).toBeVisible();
    await expect(panel(page).getByText(OBLIGATORIA_HINT)).toBeVisible();
  });

  test('48: una pieza que ya viene marcada conserva obligatoria al montar, con admiteObligatoria=0', async ({ page }) => {
    await abrir(page, { expresion: MARCADA, params: { admiteObligatoria: '0' } });

    expect(await obligatoriaDe(page, 'titular'), 'la marca sale de expresion() al montar').toBe(true);
  });

  test('48: la marca sobrevive a agregar una función, con admiteObligatoria=0', async ({ page }) => {
    await abrir(page, { expresion: MARCADA, params: { admiteObligatoria: '0' } });
    await abrirPieza(page, 0);

    await agregarFuncion(page, MAYUSCULAS);
    await expect.poll(() => funcionesDe(page, 'titular')).toHaveLength(1);
    expect(await obligatoriaDe(page, 'titular'), 'la marca tras agregar').toBe(true);
  });

  test('48: la marca sobrevive a quitar una función, con admiteObligatoria=0', async ({ page }) => {
    await abrir(page, { expresion: MARCADA_CON_MAYUSCULAS, params: { admiteObligatoria: '0' } });
    await abrirPieza(page, 0);

    await editor(page).getByRole('button', { name: QUITAR_MAYUSCULAS }).click();
    await expect.poll(() => funcionesDe(page, 'titular')).toHaveLength(NINGUNA);
    expect(await obligatoriaDe(page, 'titular'), 'la marca tras quitar').toBe(true);
  });

  test('48: la marca sobrevive a cambiar el parámetro de una función, con admiteObligatoria=0', async ({ page }) => {
    await abrir(page, { expresion: MARCADA_CON_PRIMEROS, params: { admiteObligatoria: '0' } });
    await abrirPieza(page, 0);

    await editor(page).getByRole('textbox', { name: CANTIDAD }).fill(String(CINCO));
    await expect.poll(async () => String((await funcionesDe(page, 'titular'))[0]?.args[0])).toBe(String(CINCO));
    expect(await obligatoriaDe(page, 'titular'), 'la marca tras cambiar el parámetro').toBe(true);
  });

  test('48: una pieza nueva entra sin marcar, con admiteObligatoria=0', async ({ page }) => {
    await abrir(page, { expresion: TEXTO_SOLO, params: { admiteObligatoria: '0' } });
    await insertarVariable(page, TELEFONO);

    await expect.poll(() => nodoVariable(page, TELEFONO)).not.toBeUndefined();
    expect((await obligatoriaDe(page, TELEFONO)) ?? false, 'la pieza nueva no sale marcada').toBe(false);
  });
});

// ---- 49 a 52: piezaAlInsertar ----------------------------------------------------------------------

test.describe('piezaAlInsertar (criterios 49 a 52)', () => {
  test('49: con el botón, se llama una vez, con el nombre técnico elegido', async ({ page }) => {
    await abrir(page, { expresion: TEXTO_SOLO, params: { piezaAlInsertar: '1' } });
    await insertarVariable(page, SALDO);

    await expect.poll(() => llamadasPiezaAlInsertar(page)).toEqual([SALDO_TECNICO]);
  });

  test('49: con [@, se llama una vez, con el nombre técnico elegido', async ({ page }) => {
    await abrir(page, { expresion: TEXTO_SOLO, params: { piezaAlInsertar: '1' } });
    await escribirArroba(page, linea(page).getByRole('textbox').last(), 'End', SALDO);
    await page.keyboard.press('Enter');

    await expect.poll(() => llamadasPiezaAlInsertar(page)).toEqual([SALDO_TECNICO]);
  });

  test('50: con el botón, una sola inserción: el primer evento ya trae la pieza completa, y hay tantos como sin la opción', async ({ page }) => {
    const motor = await abrir(page, { expresion: TEXTO_SOLO });
    const sin = await eventosAlInsertar(page, motor, { expresion: TEXTO_SOLO }, () => insertarVariable(page, TELEFONO));
    const con = await eventosAlInsertar(page, motor, { expresion: TEXTO_SOLO, params: { piezaAlInsertar: '1' } }, () =>
      insertarVariable(page, SALDO),
    );

    expect(sin.length, 'sin la opción la inserción sí emite').toBeGreaterThan(NINGUNA);
    expect(con.length, 'tantos eventos como al insertar sin la opción').toBe(sin.length);
    expect(con[NINGUNA], 'el primer evento trae la variable que entró, con su función').toContain('"nombre":"titular"');
    expect(con[NINGUNA], 'y su función').toContain('"nombre":"mayusculas"');
    expect(con[NINGUNA], 'y su marca').toContain('"obligatoria":true');
    expect(con[NINGUNA], 'nunca el estado con la variable elegida').not.toContain(SALDO_TECNICO);
    expect(await funcionesDe(page, 'titular'), 'la pieza entra con su función').toEqual([{ nombre: 'mayusculas', args: [] }]);
  });

  test('50: con [@, una sola inserción: el primer evento ya trae la pieza completa, y hay tantos como sin la opción', async ({ page }) => {
    const motor = await abrir(page, { expresion: TEXTO_SOLO });
    // La misma palabra en los dos casos, y solo los eventos desde el Enter: lo tecleado emite los suyos antes de la inserción.
    const sin = await eventosTrasArroba(page, motor, { expresion: TEXTO_SOLO }, SALDO);
    const con = await eventosTrasArroba(page, motor, { expresion: TEXTO_SOLO, params: { piezaAlInsertar: '1' } }, SALDO);

    expect(sin.length, 'sin la opción la inserción sí emite').toBeGreaterThan(NINGUNA);
    expect(con.length, 'tantos eventos como al insertar sin la opción').toBe(sin.length);
    expect(con[NINGUNA], 'el primer evento trae la variable que entró, con su función').toContain('"nombre":"titular"');
    expect(con[NINGUNA], 'y su función').toContain('"nombre":"mayusculas"');
    expect(con[NINGUNA], 'nunca el estado con la variable elegida').not.toContain(SALDO_TECNICO);
    expect(await funcionesDe(page, 'titular'), 'la pieza entra con su función').toEqual([{ nombre: 'mayusculas', args: [] }]);
  });

  test('50: con [@, lo tecleado para buscar desaparece y el cursor queda después de la pieza', async ({ page }) => {
    await abrir(page, { expresion: TEXTO_SOLO, params: { piezaAlInsertar: '1' } });
    await escribirArroba(page, linea(page).getByRole('textbox').last(), 'End', SALDO);
    await page.keyboard.press('Enter');

    await expect(linea(page)).not.toContainText('[@');
    await expect(linea(page)).not.toContainText(SALDO);
    await expect(linea(page).getByRole('textbox').first()).toHaveValue(TEXTO_INICIAL);
    await page.keyboard.type('Z');
    await expect(linea(page).getByRole('textbox').last()).toHaveValue('Z');
    await expect(linea(page).getByRole('textbox').last()).toBeFocused();
  });

  test('52: con null, entra la variable elegida, sin funciones y sin marcar', async ({ page }) => {
    await abrir(page, { expresion: TEXTO_SOLO, params: { piezaAlInsertar: '1' } });
    await insertarVariable(page, TELEFONO);

    await expect.poll(() => llamadasPiezaAlInsertar(page)).toEqual([TELEFONO]);
    await expect.poll(() => nodoVariable(page, TELEFONO)).not.toBeUndefined();
    expect(await funcionesDe(page, TELEFONO), 'sin funciones').toEqual([]);
    expect((await obligatoriaDe(page, TELEFONO)) ?? false, 'sin marcar').toBe(false);
  });

  test('52: sin la opción, entra la variable elegida, sin funciones y sin marcar', async ({ page }) => {
    await abrir(page, { expresion: TEXTO_SOLO });
    await insertarVariable(page, SALDO);

    await expect.poll(() => nodoVariable(page, SALDO_TECNICO)).not.toBeUndefined();
    expect(await funcionesDe(page, SALDO_TECNICO), 'sin funciones').toEqual([]);
    expect((await obligatoriaDe(page, SALDO_TECNICO)) ?? false, 'sin marcar').toBe(false);
  });
});

// ---- 53 y 54: el panel sinFunciones ----------------------------------------------------------------

test.describe('el panel sinFunciones (criterios 53 y 54)', () => {
  test('53: el panel sin funciones no tiene «Agregar función», lista, «Obligatoria» ni el resultado; sí el texto, el enlace y «Quitar variable»', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'sinFunciones' } });
    await abrirPieza(page, 0);

    await expect(botonFuncion(page)).toHaveCount(NINGUNA);
    await expect(editor(page).locator('.editor-texto__cadena')).toHaveCount(NINGUNA);
    await expect(panel(page).getByRole('checkbox', { name: OBLIGATORIA })).toHaveCount(NINGUNA);
    await expect(panel(page).getByText(OBLIGATORIA_HINT)).toHaveCount(NINGUNA);
    await expect(panel(page).getByText(RESULTADO)).toHaveCount(NINGUNA);
    await expect(panel(page)).toContainText(SIN_FUNCIONES);
    await expect(enlace(page)).toBeVisible();
    await expect(panel(page).getByRole('button', { name: QUITAR_VARIABLE })).toBeVisible();
  });

  test('53: sin enlace (sinFuncionesTexto), el panel tiene el texto y «Quitar variable», y no tiene enlace', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'sinFuncionesTexto' } });
    await abrirPieza(page, 0);

    await expect(panel(page)).toContainText(SIN_FUNCIONES);
    await expect(panel(page).getByRole('link')).toHaveCount(NINGUNA);
    await expect(panel(page).getByRole('button', { name: QUITAR_VARIABLE })).toBeVisible();
  });

  test('53: con notas (sinFuncionesTexto), el panel muestra la nota bajo el encabezado y antes del texto, sin funciones', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'sinFuncionesTexto' } });
    await abrirPieza(page, 0);

    const notas = editor(page).locator('[data-nota-panel]');
    await expect(notas).toHaveText([NOTA_UNO]);
    await expect(botonFuncion(page)).toHaveCount(NINGUNA);
    const orden = await panel(page).evaluate((p: HTMLElement) => {
      const nota = p.querySelector('[data-nota-panel]')!;
      const texto = Array.from(p.querySelectorAll<HTMLElement>('*')).find(
        (el) => el.children.length === 0 && el.textContent?.includes('no lleva funciones'),
      )!;
      return (nota.compareDocumentPosition(texto) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    });
    expect(orden, 'la nota va antes del texto de la pieza').toBe(true);
  });

  test('53: la otra píldora sigue con su panel normal, con «Obligatoria» y «Agregar función»', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'sinFunciones' } });
    await abrirPieza(page, 1);

    await expect(botonFuncion(page)).toBeVisible();
    await expect(panel(page).getByRole('checkbox', { name: OBLIGATORIA })).toBeVisible();
    await expect(panel(page)).not.toContainText(SIN_FUNCIONES);
  });

  test('54: a 1280 px, el enlace mide su ancho natural (max-content), no el del panel ni uno fijo', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_ESCRITORIO, height: ALTO_VENTANA });
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'sinFunciones' } });
    await abrirPieza(page, 0);

    await expect(enlace(page)).toBeVisible();
    const ancho = await anchoDe(enlace(page));
    expect(Math.abs(ancho - (await anchoNatural(enlace(page)))), 'el ancho del enlace es el natural').toBeLessThanOrEqual(TOLERANCIA_PX);
    expect(ancho, 'el enlace más angosto que el panel').toBeLessThan(await anchoDe(panel(page)));
  });

  test('54: a 360 px, el enlace mide su ancho natural (max-content), no el del panel ni uno fijo', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'sinFunciones' } });
    await abrirPieza(page, 0);

    await expect(enlace(page)).toBeVisible();
    const ancho = await anchoDe(enlace(page));
    expect(Math.abs(ancho - (await anchoNatural(enlace(page)))), 'el ancho del enlace es el natural').toBeLessThanOrEqual(TOLERANCIA_PX);
    expect(ancho, 'el enlace más angosto que el panel').toBeLessThan(await anchoDe(panel(page)));
  });
});

// ---- 55: el foco tras insertar ---------------------------------------------------------------------

test.describe('el foco tras insertar (criterio 55)', () => {
  test('55: insertar desde el botón una píldora sin funciones lleva el foco al enlace del panel', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'sinFunciones' } });
    await cursorAlInicio(page);
    await insertarVariable(page, SALDO);

    await expect(enlace(page)).toBeFocused();
  });

  test('55: sin enlace (sinFuncionesTexto), el foco va a «Cerrar»', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'sinFuncionesTexto' } });
    await cursorAlInicio(page);
    await insertarVariable(page, SALDO);

    await expect(editor(page).getByRole('button', { name: CERRAR_PANEL })).toBeFocused();
  });

  test('55: una píldora normal lleva el foco a «Agregar función»', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'sinFunciones' } });
    await insertarVariable(page, SALDO);

    await expect(botonFuncion(page)).toBeFocused();
  });

  test('55: con [@, el foco sigue en el texto', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'sinFunciones' } });
    await escribirArroba(page, linea(page).getByRole('textbox').first(), 'Home', SALDO);
    await page.keyboard.press('Enter');

    await expect(pildora(page, 0)).toHaveAttribute('aria-expanded', 'false');
    expect(await enfoqueEnUnTramo(page), 'el foco sigue en un tramo de texto').toBe(true);
  });
});

// ---- 56: repintarPiezas repinta el contador con medirLargo -----------------------------------------

test.describe('repintarPiezas y medirLargo (criterio 56)', () => {
  test('56: con medirLargo, repintarPiezas repinta el contador con el número fijado, sin teclear ni pedir nada', async ({ page }) => {
    const motor = await abrir(page, { expresion: TEXTO_SOLO, params: { medirLargo: '1' } });
    await expect(resultado(page)).not.toHaveText('');
    await asentarConEventos(page, motor);
    await fijarNumero(page, CERCA);
    await expect(textoDelContador(page)).not.toHaveText(TEXTO_CERCA);
    const pedidosAntes = motor.pedidos.length;
    const eventosAntes = await contarEventos(page);

    await repintar(page);

    await expect(textoDelContador(page), 'el contador repintado en el momento').toHaveText(TEXTO_CERCA);
    await expect(etiquetaDelContador(page)).toHaveText(CERCA_DEL_TOPE);
    expect(motor.pedidos.length, 'sin peticiones por su causa').toBe(pedidosAntes);
    expect(await contarEventos(page), 'sin evento de expresión').toBe(eventosAntes);
  });

  test('56: repintarPiezas cruza el umbral y el tope, y anuncia solo al cruzarlos', async ({ page }) => {
    await abrir(page, { expresion: TEXTO_SOLO, params: { medirLargo: '1' } });
    await expect(resultado(page)).not.toHaveText('');
    await fijarNumero(page, DENTRO);
    await repintar(page);
    await expect(textoDelContador(page)).toHaveText(TEXTO_DENTRO);
    await observarAnuncio(page);

    await fijarNumero(page, CERCA);
    await repintar(page);
    await expect(anuncioDelContador(page)).toHaveText(CERCA_DEL_TOPE);
    await expect.poll(() => lotesAnuncio(page), { message: 'cruzar el umbral anuncia una vez' }).toBe(1);

    await fijarNumero(page, CERCA_OTRA);
    await repintar(page);
    await expect(textoDelContador(page)).toHaveText(TEXTO_CERCA_OTRA);
    await expect.poll(() => lotesAnuncio(page), { message: 'seguir en cerca no anuncia' }).toBe(1);

    await fijarNumero(page, PASA);
    await repintar(page);
    await expect(anuncioDelContador(page)).toHaveText(PASA_EL_TOPE);
    await expect.poll(() => lotesAnuncio(page), { message: 'cruzar el tope anuncia otra vez' }).toBe(DOS);
  });

  test('56: sin medirLargo, repintarPiezas no cambia el contador', async ({ page }) => {
    const motor = await abrir(page, { expresion: TEXTO_SOLO });
    await expect(resultado(page)).not.toHaveText('');
    await asentarConEventos(page, motor);
    const antes = await textoDelContador(page).innerText();
    const pedidosAntes = motor.pedidos.length;

    await repintar(page);

    await expect(textoDelContador(page)).toHaveText(antes);
    expect(motor.pedidos.length, 'sin peticiones').toBe(pedidosAntes);
  });
});

// ---- 58: axe con el panel sinFunciones abierto -----------------------------------------------------

test.describe('axe con el panel sinFunciones abierto (criterio 58)', () => {
  TEMAS.forEach((tema) => {
    test(`58: tema ${ETIQUETA_TEMA[tema]}: sin violaciones de axe con el panel abierto`, async ({ page }) => {
      await page.addInitScript((elegido) => {
        localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
      }, tema);
      await abrir(page, { expresion: SPEECH, params: { ganchos: 'sinFunciones' } });
      await abrirPieza(page, 0);
      await expect(enlace(page)).toBeVisible();
      await sinViolaciones(page);
    });

    test(`58: tema ${ETIQUETA_TEMA[tema]} a 360 px: sin violaciones de axe con el panel abierto`, async ({ page }) => {
      await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
      await page.addInitScript((elegido) => {
        localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
      }, tema);
      await abrir(page, { expresion: SPEECH, params: { ganchos: 'sinFunciones' } });
      await abrirPieza(page, 0);
      await expect(enlace(page)).toBeVisible();
      await sinViolaciones(page);
    });
  });
});

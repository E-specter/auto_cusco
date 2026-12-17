/**
 * Aceptación de T-HI-F22 (docs/modulos/herramientas/cortes/T-HI-F22.md), criterios 1 a 34 salvo el 4 y el 35, sobre la página de
 * prueba `/pruebas/editor-texto`. Ganchos del editor para un canal: `decorarPieza`, `fijarAviso`, `fijarContadorExtra` e
 * `irAPieza` (docs/motor-texto-enriquecido-interfaz.md §14.1). El criterio 4 y el 28 a 34 están en
 * `hi-f22-textos-aceptacion.spec.ts`; el 35, en `hi-f22-axe-aceptacion.spec.ts`.
 *
 * Parámetros de la página: `&ganchos=1|nombre|sinFunciones|parcial|null`. El controlador queda en `window.controladorPrueba`,
 * y las llamadas a `decorarPieza` en `window.llamadasDecorarPrueba`. Todo el catálogo y las respuestas son sintéticos (api-falsa).
 *
 * Los colores se miden con una sonda del token, no con un valor fijo. Las pruebas de la forma del DOM usan el elemento que la
 * página entrega, no un selector genérico.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import type { components } from '../src/lib/contrato-api';
import { apiVacia, montarApi } from './api-falsa';
import {
  apiTextoEnriquecidoVacia,
  manejarTextoEnriquecido,
  type ApiFalsaTextoEnriquecido,
} from './api-falsa-texto-enriquecido';

test.use({ reducedMotion: 'reduce' });

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) ---------------------

const OCHO = 8;
const CINCO = 5;
const TRES = 3;
const DOS = 2;
/** Índices de nodo de SPEECH: 0 texto, 1 titular, 2 texto, 3 fecha, 4 texto. */
const NODO_TITULAR = 1;
const NODO_FECHA = 3;
/** Índices de nodo de TRES_PIEZAS: 1 titular, 3 teléfono, 5 saldo. */
const NODO_TELEFONO = 3;
/** Índice (0 es la primera) de la tercera píldora de TRES_PIEZAS, la que lleva la insignia en error con `ganchos=1`. */
const PIEZA_TERCERA = 2;
/** Con «Insertar» al final de SPEECH, la nueva píldora cae en el nodo 5. */
const NODO_NUEVA_AL_FINAL = 5;
/**
 * Con el cursor al inicio de «Hola », la expresión queda [saldo, «Hola », titular, …]: el tramo vacío que `insertarVariable`
 * deja delante de «Hola » no cuenta como nodo (`aExpresion` lo descarta), así que el titular pasa del 1 al 2. Lo comprueba
 * también «la expresión con la pieza delante», más abajo.
 */
const NODO_TITULAR_TRAS_INSERTAR_DELANTE = 2;
const NODO_FUERA_DE_RANGO = 99;
const ALTO_NULO = 0;
const TRANSPARENTE = 'rgba(0, 0, 0, 0)';
const NOTA_UNO = 'Nota de prueba uno';
const NOTA_DOS = 'Nota de prueba dos';
const SEPARADOR = '·';
const AVISO = 'Aviso de prueba de la pantalla';
const EXTRA = 'Extra de prueba';
const ANUNCIO_NINGUNO = 0;
const ANUNCIO_UNO = 1;
/** Ventana de escritorio para el criterio 22: a 1280 px el contador extra comparte la línea del de caracteres. */
const ANCHO_ESCRITORIO = 1280;
const ALTO_VENTANA = 800;

// ---- Expresiones sintéticas ------------------------------------------------------------------------

const SPEECH = {
  nodos: [
    { tipo: 'texto', valor: 'Hola ' },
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

const TRES_PIEZAS = {
  nodos: [
    { tipo: 'texto', valor: 'A ' },
    { tipo: 'variable', nombre: 'titular', funciones: [] },
    { tipo: 'texto', valor: ' B ' },
    { tipo: 'variable', nombre: 'telefono', funciones: [] },
    { tipo: 'texto', valor: ' C ' },
    { tipo: 'variable', nombre: 'saldo_capital_pendiente', funciones: [] },
    { tipo: 'texto', valor: ' D' },
  ],
};

// ---- Tipos de la página de prueba ------------------------------------------------------------------

interface Llamada {
  nodo: number;
  nombre: string;
  funciones: number;
}

type Problema = components['schemas']['ProblemaTextoRespuesta'];

interface CasoEditor {
  expresion?: unknown;
  ganchos?: string;
  /** Lo que cambia de la API falsa para este caso (la validación, sobre todo). */
  ajustes?: Partial<ApiFalsaTextoEnriquecido>;
}

// ---- Montaje ---------------------------------------------------------------------------------------

/** Monta la API falsa una sola vez por página y abre la página de prueba con el caso. */
async function abrir(page: Page, caso: CasoEditor = {}): Promise<ApiFalsaTextoEnriquecido> {
  const motor: ApiFalsaTextoEnriquecido = { ...apiTextoEnriquecidoVacia(), ...caso.ajustes };
  const api = apiVacia();
  api.manejadores = [manejarTextoEnriquecido(motor)];
  await montarApi(page, api);
  await irAlCaso(page, caso);
  return motor;
}

/** Vuelve a cargar la página de prueba con otro caso, sobre la misma API falsa. */
async function irAlCaso(page: Page, caso: CasoEditor): Promise<void> {
  const consulta = new URLSearchParams({ componente: 'editor' });
  if (caso.expresion) consulta.set('expresion', JSON.stringify(caso.expresion));
  if (caso.ganchos !== undefined) consulta.set('ganchos', caso.ganchos);
  await page.goto(`/pruebas/editor-texto?${consulta}`);
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
}

// ---- Localizadores ---------------------------------------------------------------------------------

const editor = (page: Page) => page.locator('#editor-prueba');
const linea = (page: Page) => editor(page).locator('[data-linea]');
const pildoras = (page: Page) => linea(page).locator('[data-pieza]');
const pildora = (page: Page, indice: number) => pildoras(page).nth(indice);
const insignias = (page: Page) => linea(page).locator('[data-insignia]');
const panel = (page: Page) => editor(page).locator('[data-panel-hueco]');
const botonFuncion = (page: Page) => editor(page).getByRole('button', { name: 'Agregar función', exact: true });
const contador = (page: Page) => editor(page).locator('[data-contador-extra]');
const aviso = (page: Page) => editor(page).locator('[data-aviso]');

// ---- Acceso a la página de prueba ------------------------------------------------------------------

interface ControladorPrueba {
  repintarPiezas(): void;
  fijarAviso(aviso: { texto: string; nivel: 'hint' | 'warning' } | null): void;
  fijarContadorExtra(contador: { texto: string; error: boolean } | null): void;
  irAPieza(nodo: number): void;
  expresion(): unknown;
  estado(): unknown;
}

// Lo que va dentro de page.evaluate se serializa: no puede usar constantes ni helpers de este archivo.
// Por eso cada función lee la ventana de la página de prueba con su propio cast.

/** Cada llamada a `decorarPieza` que recibió la página, en orden. */
const llamadas = (page: Page) =>
  page.evaluate(() => (window as unknown as { llamadasDecorarPrueba: Llamada[] }).llamadasDecorarPrueba);

/** Los nodos decorados desde la última vaciada, en orden de la expresión, sin repetir. */
const nodosLlamados = (page: Page) =>
  page.evaluate(() =>
    Array.from(new Set((window as unknown as { llamadasDecorarPrueba: Llamada[] }).llamadasDecorarPrueba.map((l) => l.nodo))).sort(
      (a, b) => a - b,
    ),
  );

const vaciarLlamadas = (page: Page) =>
  page.evaluate(() => (window as unknown as { llamadasDecorarPrueba: Llamada[] }).llamadasDecorarPrueba.splice(0));

const repintar = (page: Page) =>
  page.evaluate(() => (window as unknown as { controladorPrueba: ControladorPrueba }).controladorPrueba.repintarPiezas());

const irAPieza = (page: Page, nodo: number) =>
  page.evaluate(
    (n) => (window as unknown as { controladorPrueba: ControladorPrueba }).controladorPrueba.irAPieza(n),
    nodo,
  );

const fijarAviso = (page: Page, valor: { texto: string; nivel: 'hint' | 'warning' } | null) =>
  page.evaluate(
    (v) => (window as unknown as { controladorPrueba: ControladorPrueba }).controladorPrueba.fijarAviso(v),
    valor,
  );

const fijarContador = (page: Page, valor: { texto: string; error: boolean } | null) =>
  page.evaluate(
    (v) => (window as unknown as { controladorPrueba: ControladorPrueba }).controladorPrueba.fijarContadorExtra(v),
    valor,
  );

/** Cuántas veces cambió la expresión: el evento que escucha la página de prueba. */
const eventos = (page: Page) => page.locator('body').getAttribute('data-eventos');

const expresionActual = (page: Page) =>
  page.evaluate(() => (window as unknown as { controladorPrueba: ControladorPrueba }).controladorPrueba.expresion());

const estadoActual = (page: Page) =>
  page.evaluate(() => (window as unknown as { controladorPrueba: ControladorPrueba }).controladorPrueba.estado());

/** Los nombres de los nodos de la expresión, en orden: el nombre de la variable o el texto del tramo. */
async function nombresDeNodos(page: Page): Promise<string[]> {
  const expresion = (await expresionActual(page)) as { nodos: Array<{ tipo: string; valor?: string; nombre?: string }> };
  return expresion.nodos.map((nodo) => (nodo.tipo === 'texto' ? (nodo.valor ?? '') : (nodo.nombre ?? '')));
}

/** Cuenta los `·` sueltos: un elemento sin hijos cuyo texto es solo el separador. */
const separadoresSueltos = (page: Page) =>
  editor(page).locator('*').evaluateAll(
    (nodos: Element[], separador: string) =>
      nodos.filter((n) => n.children.length === 0 && n.textContent?.trim() === separador).length,
    SEPARADOR,
  );

/** Color del token de error de la página (`--color-danger-text`), medido con una sonda: nunca un valor fijo. */
const colorDeError = (page: Page) =>
  page.evaluate(() => {
    const sonda = document.createElement('span');
    sonda.style.color = 'var(--color-danger-text)';
    document.body.append(sonda);
    const color = getComputedStyle(sonda).color;
    sonda.remove();
    return color;
  });

/** Las cajas de la línea de piezas y de la sección de la vista previa, en vertical. */
const cajas = (page: Page) =>
  page.evaluate(() => {
    const medir = (selector: string) => {
      const caja = document.querySelector('#editor-prueba ' + selector)!.getBoundingClientRect();
      return { top: caja.top, height: caja.height };
    };
    return { linea: medir('[data-linea]'), vista: medir('.editor-texto__vista') };
  });

/** El primer trazo del icono lucide que la página inlinea, leído del archivo que lo define. */
function primerTrazoDe(icono: string): string {
  const archivo = path.resolve('node_modules/lucide-static/icons', `${icono}.svg`);
  return readFileSync(archivo, 'utf8').split(' d="')[1].split('"')[0];
}

/** Abre la píldora por su posición en la línea (0 es la primera). */
async function abrirPieza(page: Page, indice: number): Promise<void> {
  await pildora(page, indice).click();
}

async function agregarFuncion(page: Page, nombre: string): Promise<void> {
  await botonFuncion(page).click();
  await editor(page).getByRole('option', { name: nombre }).click();
}

/** Inserta una variable: escribe su nombre técnico en el buscador y elige la única opción. */
async function insertarVariable(page: Page, busqueda: string): Promise<void> {
  await editor(page).getByRole('button', { name: 'Insertar variable', exact: true }).click();
  await page.keyboard.type(busqueda);
  await expect(editor(page).getByRole('option')).toHaveCount(1);
  await editor(page).getByRole('option').click();
}

/** Pone el cursor al inicio del primer tramo de texto, como lo pondría quien va a insertar ahí. */
async function cursorAlInicio(page: Page): Promise<void> {
  const tramo = linea(page).getByRole('textbox').first();
  await tramo.click();
  await tramo.evaluate((area: HTMLTextAreaElement) => {
    area.setSelectionRange(0, 0);
    area.dispatchEvent(new Event('select'));
  });
}

/** Un problema del backend sobre un nodo, con los campos que el contrato exige. */
function problemaEn(nodo: number, codigo: Problema['codigo'], detalle: string): Problema {
  return { codigo, detalle, ubicacion: { nodo, funcion: null, parametro: null }, nombre: null, columna: null, segmento: null, campo: null };
}

// ---- Sin ganchos: la condición dura (criterios 1 a 3) ----------------------------------------------

test.describe('sin ganchos, todo queda como hoy', () => {
  test('sin decorarPieza, las píldoras no llevan insignia ni notas y su nombre y su panel son los de siempre', async ({ page }) => {
    await abrir(page, { expresion: SPEECH });

    await expect(insignias(page)).toHaveCount(ALTO_NULO);
    await expect(editor(page).locator('[data-nota-panel]')).toHaveCount(ALTO_NULO);
    await expect(pildora(page, 0)).toHaveText('Titular · primeros caracteres');
    await expect(page.getByRole('button', { name: 'Variable Titular' })).toHaveCount(1);
    await abrirPieza(page, 0);
    await expect(botonFuncion(page)).toBeVisible();
    await expect(editor(page).locator('[data-nota-panel]')).toHaveCount(ALTO_NULO);
  });

  test('sin fijarAviso, el aviso vacío no ocupa alto: la línea y la vista previa están donde estarían sin el nodo', async ({ page }) => {
    await abrir(page, { expresion: SPEECH });
    await expect(editor(page).locator('[data-resultado]')).not.toHaveText('');
    await expect(aviso(page)).toHaveAttribute('aria-live', 'polite');
    // Sigue renderizado: con `display: none` la región sale del árbol de accesibilidad y no se anuncia lo que se llena después.
    expect(await aviso(page).evaluate((el) => getComputedStyle(el).display), 'el aviso vacío sigue renderizado').not.toBe('none');
    expect((await aviso(page).boundingBox())?.height, 'el aviso vacío mide 0 de alto').toBe(ALTO_NULO);

    const conAviso = await cajas(page);
    // El marcado de hoy no tiene `[data-aviso]`: quitarlo es ver la página como estaba.
    await page.evaluate(() => document.querySelector('#editor-prueba [data-aviso]')!.remove());
    expect(await cajas(page), 'la línea y la vista previa no se mueven por el aviso vacío').toEqual(conAviso);
  });

  test('tras fijar un aviso de cada nivel y vaciarlo con null, la vista previa queda en la misma y que sin aviso', async ({ page }) => {
    await abrir(page, { expresion: SPEECH });
    await expect(editor(page).locator('[data-resultado]')).not.toHaveText('');
    const sinAviso = await cajas(page);

    await fijarAviso(page, { texto: AVISO, nivel: 'hint' });
    await expect(aviso(page)).toContainText(AVISO);
    await fijarAviso(page, { texto: AVISO, nivel: 'warning' });
    await expect(aviso(page)).toContainText(AVISO);
    await fijarAviso(page, null);
    await expect(aviso(page)).toBeEmpty();

    expect((await aviso(page).boundingBox())?.height, 'vaciado, el aviso vuelve a medir 0 de alto').toBe(ALTO_NULO);
    expect(await aviso(page).evaluate((el) => getComputedStyle(el).display), 'vaciado, sigue fuera de display: none').not.toBe('none');
    expect(await cajas(page), 'la vista previa queda en la misma y que sin aviso').toEqual(sinAviso);
  });

  test('sin fijarContadorExtra, no hay contador extra ni el · que lo separaría del de caracteres', async ({ page }) => {
    await abrir(page, { expresion: SPEECH });

    await expect(contador(page)).toHaveCount(ALTO_NULO);
    expect(await separadoresSueltos(page), 'ningún · suelto junto al contador').toBe(ALTO_NULO);
  });
});

// ---- decorarPieza (criterios 6 a 17) ---------------------------------------------------------------

test.describe('decorarPieza', () => {
  test('se llama una vez por cada píldora al montar, con una expresión que tiene píldoras', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, ganchos: '1' });
    await expect(editor(page).locator('[data-resultado]')).not.toHaveText('');

    expect(await llamadas(page), 'una llamada por píldora, sin repetir').toEqual([
      { nodo: NODO_TITULAR, nombre: 'titular', funciones: 1 },
      { nodo: NODO_FECHA, nombre: 'fecha_vencimiento_cuota', funciones: 1 },
    ]);
  });

  test('se vuelve a llamar para todas las píldoras al agregar función, cambiar un parámetro, insertar y quitar', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, ganchos: '1' });
    await expect(editor(page).locator('[data-resultado]')).not.toHaveText('');

    await vaciarLlamadas(page);
    await abrirPieza(page, 0);
    await agregarFuncion(page, 'Mayúsculas');
    await expect.poll(() => nodosLlamados(page), 'agregar una función decora todas').toEqual([NODO_TITULAR, NODO_FECHA]);

    await vaciarLlamadas(page);
    await editor(page).getByRole('textbox', { name: 'Cantidad de caracteres' }).fill(String(CINCO));
    await expect.poll(() => nodosLlamados(page), 'cambiar un parámetro decora todas').toEqual([NODO_TITULAR, NODO_FECHA]);

    await vaciarLlamadas(page);
    await insertarVariable(page, 'telefono');
    await expect.poll(() => nodosLlamados(page), 'insertar decora todas').toEqual([NODO_TITULAR, NODO_FECHA, NODO_NUEVA_AL_FINAL]);

    await vaciarLlamadas(page);
    await editor(page).getByRole('button', { name: 'Quitar variable' }).click();
    await expect.poll(() => nodosLlamados(page), 'quitar decora las que quedan').toEqual([NODO_TITULAR, NODO_FECHA]);
  });

  test('nodo es el índice en la expresión y las insignias se renumeran en vivo al insertar delante', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, ganchos: '1' });
    await expect(insignias(page)).toHaveText(['1', '2']);

    await cursorAlInicio(page);
    await insertarVariable(page, 'saldo');

    await expect(pildoras(page)).toHaveCount(TRES);
    await expect(insignias(page)).toHaveText(['1', '2', '3']);
    expect(await nombresDeNodos(page), 'la expresión con la pieza delante, sin tramo vacío').toEqual([
      'saldo_capital_pendiente',
      'Hola ',
      'titular',
      ', vence el ',
      'fecha_vencimiento_cuota',
      '.',
    ]);
    expect(await llamadas(page), 'el titular, en el nodo 2, sigue con su nombre').toContainEqual({
      nodo: NODO_TITULAR_TRAS_INSERTAR_DELANTE,
      nombre: 'titular',
      funciones: 1,
    });
  });

  test('con null, la píldora queda como sin gancho y la expresión no cambia', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, ganchos: 'null' });
    await expect(editor(page).locator('[data-resultado]')).not.toHaveText('');

    await expect(insignias(page)).toHaveCount(ALTO_NULO);
    await expect(pildora(page, 0)).toHaveText('Titular · primeros caracteres');
    expect(await expresionActual(page)).toEqual(SPEECH);
  });

  test('con parcial, la píldora trae solo la insignia: nombre, nombre accesible y panel quedan como sin gancho', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, ganchos: 'parcial' });
    await expect(insignias(page)).toHaveText(['1', '2']);

    // El texto de la píldora incluye la insignia: el nombre se mira en su propio tramo.
    await expect(pildora(page, 0).locator('.editor-texto__piezaTexto')).toHaveText('Titular · primeros caracteres');
    await expect(page.getByRole('button', { name: 'Variable Titular' })).toHaveCount(1);
    await abrirPieza(page, 0);
    await expect(editor(page).locator('[data-nota-panel]')).toHaveCount(ALTO_NULO);
    await expect(botonFuncion(page)).toBeVisible();
  });

  test('con y sin ganchos, la misma edición deja la misma validación y el mismo resumen de problemas', async ({ page }) => {
    const ajustes: Partial<ApiFalsaTextoEnriquecido> = {
      validacion: () => ({
        problemas: [problemaEn(NODO_TITULAR, 'variable_desconocida', 'La variable no existe en este contexto.')],
        tipo: 'texto',
        cota: null,
        sin_cota: null,
        variables: ['titular'],
      }),
    };
    const motor = await abrir(page, { expresion: SPEECH, ajustes });
    const sin = await editarYLeer(page, motor);
    const expresionSin = await expresionActual(page);
    const estadoSin = await estadoActual(page);

    await irAlCaso(page, { expresion: SPEECH, ganchos: '1', ajustes });
    const con = await editarYLeer(page, motor);

    expect(con, 'la validación y el resumen son los mismos con y sin ganchos').toEqual(sin);
    expect(await expresionActual(page), 'expresion() es la misma con y sin ganchos').toEqual(expresionSin);
    expect(await estadoActual(page), 'estado() es el mismo con y sin ganchos').toEqual(estadoSin);
  });

  test('con nombre, la píldora muestra ese nombre, lo recorta con puntos suspensivos y la insignia queda entera', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, ganchos: 'nombre' });
    const primera = pildora(page, 0);

    await expect(primera).toContainText('Nombre de prueba');
    await expect(primera).not.toContainText('Titular');
    const recortada = await primera.evaluate((el: HTMLElement) =>
      Array.from(el.querySelectorAll<HTMLElement>('*')).some((n) => getComputedStyle(n).textOverflow === 'ellipsis'),
    );
    expect(recortada, 'el nombre largo se recorta con puntos suspensivos').toBe(true);
    await expect(primera.locator('[data-insignia]'), 'la insignia conserva su texto entero').toHaveText('1');
  });

  test('la insignia va fuera del recorte del nombre, es span.mono y aria-hidden', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, ganchos: 'nombre' });
    const insignia = pildora(page, 0).locator('[data-insignia]');

    await expect(insignia).toHaveAttribute('aria-hidden', 'true');
    expect(await insignia.evaluate((el: HTMLElement) => el.matches('span.mono')), 'es span.mono').toBe(true);
    const libre = await insignia.evaluate((el: HTMLElement) => {
      const pieza = el.closest<HTMLElement>('[data-pieza]')!;
      const recorta = (n: HTMLElement): boolean => {
        const estilo = getComputedStyle(n);
        return [estilo.overflow, estilo.overflowX].some((v) => v === 'hidden' || v === 'clip');
      };
      const subir = (n: HTMLElement | null): boolean => n === null || n === pieza || (!recorta(n) && subir(n.parentElement));
      return subir(el);
    });
    expect(libre, 'ningún ancestro entre la insignia y la píldora la recorta').toBe(true);
  });

  test('la insignia con error toma el color de error sin caja; sin error, no', async ({ page }) => {
    await abrir(page, { expresion: TRES_PIEZAS, ganchos: '1' });
    const error = await colorDeError(page);
    const conError = pildora(page, PIEZA_TERCERA).locator('[data-insignia]');
    const sinError = pildora(page, 0).locator('[data-insignia]');

    await expect(conError).toHaveText('3');
    expect(await conError.evaluate((el: HTMLElement) => getComputedStyle(el).color), 'color de error').toBe(error);
    expect(await conError.evaluate((el: HTMLElement) => getComputedStyle(el).borderTopStyle), 'sin borde').toBe('none');
    expect(await conError.evaluate((el: HTMLElement) => getComputedStyle(el).backgroundColor), 'sin fondo').toBe(TRANSPARENTE);
    expect(await sinError.evaluate((el: HTMLElement) => getComputedStyle(el).color), 'sin error no es el color de error').not.toBe(error);
  });

  test('nombre reemplaza la etiqueta del catálogo en lo visible', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, ganchos: 'nombre' });
    await expect(pildora(page, 0)).not.toContainText('Titular');
    await expect(pildora(page, 0)).toContainText('Nombre de prueba');
  });

  test('accesible reemplaza el nombre que arma el editor, y el editor le suma su «Abre sus funciones»', async ({ page }) => {
    await abrir(page, { expresion: TRES_PIEZAS, ganchos: '1' });

    await expect(page.getByRole('button', { name: 'Pieza 1' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Variable Titular' })).toHaveCount(ALTO_NULO);
    // El sufijo es `editorTexto.pieza.abre` («Abre sus funciones», criterio 14).
    await expect(page.getByRole('button', { name: 'Abre sus funciones' })).toHaveCount(TRES);
  });

  test('accesible con un problema conserva el sufijo «con un problema»', async ({ page }) => {
    const ajustes: Partial<ApiFalsaTextoEnriquecido> = {
      validacion: () => ({
        problemas: [problemaEn(NODO_TELEFONO, 'variable_desconocida', 'La variable no existe en este contexto.')],
        tipo: 'texto',
        cota: null,
        sin_cota: null,
        variables: ['telefono'],
      }),
    };
    await abrir(page, { expresion: TRES_PIEZAS, ganchos: '1', ajustes });

    const conProblema = page.getByRole('button', { name: 'Pieza 2' }).and(page.getByRole('button', { name: 'con un problema' }));
    await expect(conProblema).toHaveCount(1);
  });

  test('notasPanel: al abrir el panel, cada nota es un .field__hint en orden, antes de la lista de funciones', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, ganchos: '1' });
    await abrirPieza(page, 0);

    const notas = editor(page).locator('[data-nota-panel]');
    await expect(notas).toHaveCount(DOS);
    await expect(notas.nth(0)).toHaveText(NOTA_UNO);
    await expect(notas.nth(1)).toHaveText(NOTA_DOS);
    const orden = await panel(page).evaluate((p: HTMLElement) => {
      const primera = p.querySelector('[data-nota-panel]')!;
      const boton = Array.from(p.querySelectorAll('button')).find((b) => b.textContent?.includes('Agregar función'))!;
      return {
        esFieldHint: primera.classList.contains('field__hint'),
        antesQueLaLista: (primera.compareDocumentPosition(boton) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
      };
    });
    expect(orden).toEqual({ esFieldHint: true, antesQueLaLista: true });
  });

  test('sinFunciones: el panel no tiene «Agregar función» ni lista, y muestra el texto y el enlace con square-pen', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, ganchos: 'sinFunciones' });
    await abrirPieza(page, 0);

    await expect(botonFuncion(page)).toHaveCount(ALTO_NULO);
    // La primera pieza de SPEECH tiene una función: sin ganchos, su panel traería la lista. Con sinFunciones, no.
    await expect(editor(page).locator('.editor-texto__cadena')).toHaveCount(ALTO_NULO);
    await expect(panel(page)).toContainText('Esta pieza no lleva funciones.');
    const enlace = panel(page).getByRole('link', { name: 'Ir a la prueba' });
    await expect(enlace).toHaveAttribute('href', '/pruebas/editor-texto');
    expect(await enlace.evaluate((el: HTMLElement) => el.classList.contains('btn--sm')), 'es .btn--sm').toBe(true);
    const trazo = await enlace.locator('svg').evaluate((el: Element) => el.innerHTML);
    expect(trazo.includes(primerTrazoDe('square-pen')), 'el icono es square-pen').toBe(true);
  });

  test('sinFunciones: solo la primera píldora cambia; la segunda abre su panel normal, con «Agregar función»', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, ganchos: 'sinFunciones' });
    await abrirPieza(page, 1);

    await expect(botonFuncion(page)).toBeVisible();
    await expect(panel(page)).not.toContainText('Esta pieza no lleva funciones.');
    await expect(editor(page).locator('[data-nota-panel]')).toHaveCount(ALTO_NULO);
  });

  test('repintarPiezas vuelve a llamar a decorarPieza para todas, sin cambiar la expresión ni emitir el evento', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, ganchos: '1' });
    await expect(editor(page).locator('[data-resultado]')).not.toHaveText('');
    await vaciarLlamadas(page);
    const eventosAntes = await eventos(page);
    const expresionAntes = await expresionActual(page);

    await repintar(page);

    await expect.poll(() => nodosLlamados(page), 'todas las píldoras, otra vez').toEqual([NODO_TITULAR, NODO_FECHA]);
    expect(await llamadas(page), 'una llamada por píldora').toHaveLength(DOS);
    expect(await eventos(page), 'no emite el evento de expresión').toBe(eventosAntes);
    expect(await expresionActual(page), 'la expresión no cambia').toEqual(expresionAntes);
  });
});

// ---- fijarAviso (criterios 18 a 21) ----------------------------------------------------------------

test.describe('fijarAviso', () => {
  test('el contenedor tiene aria-live polite desde el montaje y en ningún nivel usa role alert', async ({ page }) => {
    await abrir(page, { expresion: SPEECH });
    await expect(aviso(page)).toHaveAttribute('aria-live', 'polite');
    await expect(aviso(page)).not.toHaveAttribute('role', 'alert');

    await fijarAviso(page, { texto: AVISO, nivel: 'hint' });
    await expect(aviso(page).locator('[role="alert"]')).toHaveCount(ALTO_NULO);
    await expect(aviso(page)).not.toHaveAttribute('role', 'alert');

    await fijarAviso(page, { texto: AVISO, nivel: 'warning' });
    await expect(aviso(page).locator('[role="alert"]')).toHaveCount(ALTO_NULO);
    await expect(aviso(page)).not.toHaveAttribute('role', 'alert');
  });

  test('con nivel hint, adentro hay un p.field__hint con el texto', async ({ page }) => {
    await abrir(page, { expresion: SPEECH });
    await fijarAviso(page, { texto: AVISO, nivel: 'hint' });

    const pista = aviso(page).locator('p.field__hint');
    await expect(pista).toHaveCount(1);
    await expect(pista).toHaveText(AVISO);
  });

  test('con nivel warning, adentro hay un .notice--warning compacto con triangle-alert y el texto', async ({ page }) => {
    await abrir(page, { expresion: SPEECH });
    await fijarAviso(page, { texto: AVISO, nivel: 'warning' });

    const notice = aviso(page).locator('.notice--warning');
    await expect(notice).toHaveCount(1);
    await expect(notice).toContainText(AVISO);
    const trazo = await notice.locator('svg').evaluate((el: Element) => el.innerHTML);
    expect(trazo.includes(primerTrazoDe('triangle-alert')), 'el icono es triangle-alert').toBe(true);
  });

  test('null lo vacía, y ni editar la expresión ni repintar lo quitan', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, ganchos: '1' });
    await fijarAviso(page, { texto: AVISO, nivel: 'warning' });

    await cursorAlInicio(page);
    await page.keyboard.type('X');
    await expect(aviso(page), 'editar no lo quita').toContainText(AVISO);
    await repintar(page);
    await expect(aviso(page), 'repintar no lo quita').toContainText(AVISO);

    await fijarAviso(page, null);
    await expect(aviso(page)).toBeEmpty();
    expect((await aviso(page).boundingBox())?.height, 'vacío, sin alto').toBe(ALTO_NULO);
  });

  test('con un cambio de idioma, el aviso y el contador extra siguen: el editor no los vacía', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, ganchos: '1' });
    await fijarAviso(page, { texto: AVISO, nivel: 'warning' });
    await fijarContador(page, { texto: EXTRA, error: false });

    await page.locator('[data-lang="en"]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    // El editor sí se traduce (su botón de insertar), y lo que dio la página sigue donde estaba.
    await expect(editor(page).getByRole('button', { name: 'Insert variable', exact: true })).toBeVisible();
    await expect(aviso(page)).toContainText(AVISO);
    await expect(contador(page)).toHaveText(EXTRA);
  });
});

// ---- fijarContadorExtra (criterios 22 a 25) --------------------------------------------------------

test.describe('fijarContadorExtra', () => {
  test('a 1280 px, va en la línea del contador de caracteres, después de él, con un · aria-hidden entre los dos', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_ESCRITORIO, height: ALTO_VENTANA });
    await abrir(page, { expresion: SPEECH });
    await fijarContador(page, { texto: EXTRA, error: false });

    await expect(contador(page)).toHaveText(EXTRA);
    const junto = await contador(page).evaluate((el: HTMLElement, separador: string) => {
      const padre = el.parentElement!;
      const largoTexto = padre.querySelector('[data-largo-texto]')!;
      const cajaLargo = largoTexto.getBoundingClientRect();
      const cajaExtra = el.getBoundingClientRect();
      // El · es una hoja de texto del mismo padre, con su propio elemento (no un texto suelto), para poder marcarlo aria-hidden.
      const sep = Array.from(padre.querySelectorAll('*')).find((n) => n.children.length === 0 && n.textContent?.trim() === separador);
      return {
        mismaLinea: largoTexto.parentElement === padre,
        despues: (largoTexto.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
        // A 1280 px, nada se apila: las dos cajas comparten alguna franja vertical.
        compartenLinea: cajaExtra.top < cajaLargo.bottom && cajaExtra.bottom > cajaLargo.top,
        separadorExiste: sep !== undefined,
        entreAmbos:
          sep !== undefined &&
          (largoTexto.compareDocumentPosition(sep) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 &&
          (sep.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0,
        separadorOculto: sep?.getAttribute('aria-hidden') === 'true' || sep?.closest('[aria-hidden="true"]') != null,
      };
    }, SEPARADOR);
    expect(junto.mismaLinea, 'misma línea que el de caracteres').toBe(true);
    expect(junto.despues, 'después del de caracteres').toBe(true);
    expect(junto.compartenLinea, 'a 1280 px, las dos cajas comparten la línea, como antes').toBe(true);
    expect(junto.separadorExiste, 'el separador es un elemento').toBe(true);
    expect(junto.entreAmbos, 'el separador queda entre los dos').toBe(true);
    expect(junto.separadorOculto, 'el · es aria-hidden').toBe(true);
  });

  test('con error, el texto va en el color de error sin caja y con el tag «Pasa el tope»', async ({ page }) => {
    await abrir(page, { expresion: SPEECH });
    await fijarContador(page, { texto: EXTRA, error: true });

    const error = await colorDeError(page);
    expect(await contador(page).evaluate((el: HTMLElement) => getComputedStyle(el).color), 'color de error').toBe(error);
    expect(await contador(page).evaluate((el: HTMLElement) => getComputedStyle(el).borderTopStyle), 'sin borde').toBe('none');
    expect(await contador(page).evaluate((el: HTMLElement) => getComputedStyle(el).backgroundColor), 'sin fondo').toBe(TRANSPARENTE);
    await expect(editor(page).locator('.tag--error', { hasText: 'Pasa el tope' })).toBeVisible();
  });

  test('se anuncia una sola vez al pasar a error: no en cada llamada en error ni al volver a false', async ({ page }) => {
    await abrir(page, { expresion: SPEECH });
    // Los avisos de la vista previa no cuentan: se espera a que llegue antes de empezar a contar.
    await expect(editor(page).locator('[data-resultado]')).not.toHaveText('');
    await page.evaluate(() => {
      const w = window as unknown as { cambios: number };
      w.cambios = 0;
      const observador = new MutationObserver((registros) => {
        w.cambios += registros.filter((r) => {
          const elemento = r.target instanceof Element ? r.target : r.target.parentElement;
          return elemento?.closest('[aria-live]') != null;
        }).length;
      });
      observador.observe(document.getElementById('editor-prueba')!, { subtree: true, childList: true, characterData: true });
    });

    const anuncios = await page.evaluate(async () => {
      const w = window as unknown as { cambios: number; controladorPrueba: ControladorPrueba };
      const tras = () => new Promise<void>((resolver) => setTimeout(resolver, 0));
      const pasos: number[] = [];
      const paso = async (valor: { texto: string; error: boolean } | null) => {
        w.cambios = 0;
        w.controladorPrueba.fijarContadorExtra(valor);
        await tras();
        pasos.push(w.cambios);
      };
      await paso({ texto: 'Extra A', error: false });
      await paso({ texto: 'Extra A', error: true });
      await paso({ texto: 'Extra B', error: true });
      await paso({ texto: 'Extra B', error: false });
      await paso({ texto: 'Extra B', error: true });
      return pasos;
    });

    expect(anuncios, 'sin anuncio al entrar en false, uno al pasar a error, ninguno en error, uno al volver a error').toEqual([
      ANUNCIO_NINGUNO,
      ANUNCIO_UNO,
      ANUNCIO_NINGUNO,
      ANUNCIO_NINGUNO,
      ANUNCIO_UNO,
    ]);
  });

  test('null lo quita con su separador', async ({ page }) => {
    await abrir(page, { expresion: SPEECH });
    await fijarContador(page, { texto: EXTRA, error: false });
    await expect(contador(page)).toHaveCount(1);

    await fijarContador(page, null);
    await expect(contador(page)).toHaveCount(ALTO_NULO);
    expect(await separadoresSueltos(page), 'el · también se quita').toBe(ALTO_NULO);
  });
});

// ---- irAPieza (criterios 26 y 27) ------------------------------------------------------------------

test.describe('irAPieza', () => {
  test('deja el foco en la píldora del nodo, sin abrir su panel; Enter, después, lo abre', async ({ page }) => {
    await abrir(page, { expresion: SPEECH });

    await irAPieza(page, NODO_TITULAR);
    await expect(pildora(page, 0)).toBeFocused();
    await expect(pildora(page, 0)).toHaveAttribute('aria-expanded', 'false');
    await expect(panel(page)).toBeEmpty();

    await page.keyboard.press('Enter');
    await expect(pildora(page, 0)).toHaveAttribute('aria-expanded', 'true');
    await expect(botonFuncion(page)).toBeVisible();
  });

  test('si el nodo no es una píldora, no hace nada y no lanza error', async ({ page }) => {
    const errores: string[] = [];
    page.on('pageerror', (error) => errores.push(error.message));
    await abrir(page, { expresion: SPEECH });
    const tramo = linea(page).getByRole('textbox').first();
    await tramo.focus();

    await irAPieza(page, 0);
    await irAPieza(page, NODO_FUERA_DE_RANGO);

    await expect(tramo, 'el foco se queda donde estaba').toBeFocused();
    expect(errores, 'ningún error de página').toEqual([]);
  });
});

/**
 * Edita el texto de la primera zona y lee lo que el editor mandó a validar y lo que muestra del resumen.
 * Sirve para comparar un caso con ganchos y uno sin ellos, con la misma edición.
 */
async function editarYLeer(page: Page, motor: ApiFalsaTextoEnriquecido): Promise<{ resumen: string; ultimaValidacion: unknown }> {
  await editor(page).getByRole('textbox').first().fill('Hola, ');
  await expect(editor(page).locator('[data-resumen]')).toContainText('problema');
  const validaciones = motor.pedidos.filter((p) => p.ruta.startsWith('/texto-enriquecido/validacion'));
  return {
    resumen: (await editor(page).locator('[data-resumen-titulo]').textContent()) ?? '',
    ultimaValidacion: validaciones.at(-1)?.cuerpo,
  };
}

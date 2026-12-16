/**
 * Aceptación de T-HI-F22, ronda 3: el nombre que la página pone a cada pieza ya puesta, criterios 51 y 59 a 64
 * (docs/modulos/herramientas/cortes/T-HI-F22.md), sobre `/pruebas/editor-texto`. Con `&ganchos=nombrePorPieza` la página devuelve
 * `nombre: '<prefijo> k con f funciones, nombre de prueba'`: `k` es el número de la pieza y `f`, sus funciones. El prefijo es
 * `window.prefijoNombrePrueba` o, si no está, «Pieza». Es lo que docs/motor-texto-enriquecido-interfaz.md §14.1 pide en todo lugar
 * donde el editor nombra una pieza ya puesta: el anuncio al insertar, el tramo que la sigue, el lugar de un problema en el resumen
 * y la nota de dato faltante. El buscador y un parámetro de función siguen con la etiqueta del catálogo.
 *
 * Lo que va dentro de `page.evaluate` se serializa: no puede usar constantes de este archivo; cada función lee la ventana con su
 * propio cast y recibe los valores como argumento. Todo el texto y el catálogo son sintéticos (api-falsa).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import type { components } from '../src/lib/contrato-api';
import { apiVacia, montarApi } from './api-falsa';
import {
  apiTextoEnriquecidoVacia,
  manejarTextoEnriquecido,
  type ApiFalsaTextoEnriquecido,
} from './api-falsa-texto-enriquecido';

test.use({ reducedMotion: 'reduce' });

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) ---------------------

const NINGUNA = 0;
const UNA = 1;
const DOS = 2;
const OCHO = 8;
const NODO_TITULAR = 1;
const NODO_TRAMO_TRAS_TITULAR = 2;
const PREFIJO = 'Pieza';
const PREFIJO_NUEVO = 'Renombrada';
const SUFIJO = ', nombre de prueba';
const nombreDe = (prefijo: string, k: number, funciones: number) => `${prefijo} ${k} con ${funciones} funciones${SUFIJO}`;
const NOMBRE_1_CON_0 = nombreDe(PREFIJO, UNA, NINGUNA);
const NOMBRE_1_CON_1 = nombreDe(PREFIJO, UNA, UNA);
const NOMBRE_2_CON_0 = nombreDe(PREFIJO, DOS, NINGUNA);
const NOMBRE_NUEVO_1_CON_0 = nombreDe(PREFIJO_NUEVO, UNA, NINGUNA);
const TITULAR = 'Titular';
const SALDO = 'saldo';
const TELEFONO = 'telefono';
const MAYUSCULAS = 'Mayúsculas';
const SUMAR_DIAS = 'sumar días';
const AGREGAR = 'Agregar función';
const VALIDACION_CON_NOMBRE = 'Revisa esta variable.';
const PROBLEMA_DE_TRAMO = 'Revisa este tramo.';
const NOTA_FALTANTE = 'Con este producto, falta el dato de';
const TEXTO_TRAS = 'Texto después de';
const ANUNCIO_SE_INSERTO = 'Se insertó';
const PROBLEMA_TRAMO = 'expresion_invalida';
/** El texto del código `expresion_invalida`: el resumen lo muestra completo, después del lugar. */
const MENSAJE_FORMA = 'El texto no tiene una forma válida. Quita la pieza marcada y vuelve a armarla.';
const ABRE_FUNCIONES = 'Abre sus funciones';
const VALOR_MARCADO = 'viva';
const CURSOR_TRAS_EDITAR = 1;

// ---- Expresiones sintéticas ------------------------------------------------------------------------

const TEXTO_SOLO = { nodos: [{ tipo: 'texto', valor: 'Hola ' }] };

/** Dos píldoras de la misma variable, sin funciones: la segunda lleva «(2.ª vez)» en el título. */
const DOS_TITULARES = {
  nodos: [
    { tipo: 'texto', valor: 'A ' },
    { tipo: 'variable', nombre: 'titular', funciones: [] },
    { tipo: 'texto', valor: ' B ' },
    { tipo: 'variable', nombre: 'titular', funciones: [] },
    { tipo: 'texto', valor: '.' },
  ],
};

/**
 * Tres píldoras de la misma variable. El tramo que sigue a la segunda no es el último de la línea: la página le pone
 * «Texto al final» a un tramo que cierra la expresión, y el criterio 60 pide «Texto después de» en cada tramo intermedio.
 */
const TRES_TITULARES = {
  nodos: [
    { tipo: 'texto', valor: 'A ' },
    { tipo: 'variable', nombre: 'titular', funciones: [] },
    { tipo: 'texto', valor: ' B ' },
    { tipo: 'variable', nombre: 'titular', funciones: [] },
    { tipo: 'texto', valor: ' C ' },
    { tipo: 'variable', nombre: 'titular', funciones: [] },
    { tipo: 'texto', valor: '.' },
  ],
};

/** Tres variables distintas: la línea con la que se edita a mano. */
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

/** Como la aceptación de T-HI-F22: la primera píldora tiene una función; la segunda, una. */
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

/** Una función cuyo parámetro toma el valor de otra variable (`{variable: …}`, la forma que viaja por la API). */
const CON_PARAMETRO_VARIABLE = {
  nodos: [
    { tipo: 'texto', valor: 'A ' },
    {
      tipo: 'variable',
      nombre: 'fecha_vencimiento_cuota',
      funciones: [{ nombre: 'sumar_dias', args: [{ variable: 'titular' }] }],
    },
    { tipo: 'texto', valor: '.' },
  ],
};

// ---- Tipos y montaje -------------------------------------------------------------------------------

type Problema = components['schemas']['ProblemaTextoRespuesta'];
type Validacion = components['schemas']['ValidacionRespuesta'];
/** Lo que cambia de la API falsa para un caso. Devuelve partes nuevas: no muta la API base. */
type Ajuste = () => Partial<ApiFalsaTextoEnriquecido>;

interface ControladorPrueba {
  repintarPiezas(): void;
  expresion(): unknown;
}

interface Caso {
  expresion?: unknown;
  /** Parámetros de la página además de `componente` y `expresion`: `ganchos`, `piezaAlInsertar`, etc. */
  params?: Record<string, string>;
  /** Lo que cambia de la API falsa para este caso: la validación, o el ejemplo sin un dato. */
  ajustar?: Ajuste;
}

/** Monta la API falsa una sola vez por prueba y abre la página de prueba con el caso. */
async function abrir(page: Page, caso: Caso = {}): Promise<ApiFalsaTextoEnriquecido> {
  const motor: ApiFalsaTextoEnriquecido = { ...apiTextoEnriquecidoVacia(), ...caso.ajustar?.() };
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

/** Un problema con su ubicación; el resto de los campos, vacíos. */
function problemaEn(nodo: number, codigo: Problema['codigo'], detalle: string): Problema {
  return { codigo, detalle, ubicacion: { nodo, funcion: null, parametro: null }, nombre: null, columna: null, segmento: null, campo: null };
}

/** Una validación con esos problemas, para el caso en que la página la pide. */
function conProblemas(...problemas: Problema[]): Ajuste {
  const validacion = (): Validacion => ({ problemas, tipo: 'texto', cota: null, sin_cota: null, variables: [] });
  return () => ({ validacion });
}

/** El ejemplo de cada contexto sin el dato del titular: la vista previa lo marca como vacío y la página pide la nota. */
const SIN_TITULAR_EN_EJEMPLO: Ajuste = () => {
  const base = apiTextoEnriquecidoVacia();
  const catalogos = Object.fromEntries(
    Object.entries(base.catalogos).map(([contexto, catalogo]) => [
      contexto,
      { ...catalogo, contexto: { ...catalogo.contexto, ejemplo: { ...catalogo.contexto.ejemplo, titular: null } } },
    ]),
  );
  return { catalogos };
};

// ---- Localizadores ---------------------------------------------------------------------------------

const editor = (page: Page) => page.locator('#editor-prueba');
const linea = (page: Page) => editor(page).locator('[data-linea]');
const pildora = (page: Page, indice: number) => linea(page).locator('[data-pieza]').nth(indice);
const tramo = (page: Page, indice: number) => editor(page).locator(`[data-tramo="${indice}"]`);
const panel = (page: Page) => editor(page).locator('[data-panel-hueco]');
const botonFuncion = (page: Page) => editor(page).getByRole('button', { name: AGREGAR, exact: true });
const anuncio = (page: Page) => editor(page).locator('[data-disparador-anuncio]');
const resumenLista = (page: Page) => editor(page).locator('[data-resumen-lista]');
/** El texto de la primera línea del resumen: «{lugar}: {mensaje}», sin el botón «Ir». */
const resumenItem = (page: Page) => resumenLista(page).locator('li > span').first();
const notaDelDato = (page: Page) => editor(page).locator('.editor-texto__datos .field__hint');
/** El tramo que sigue a una pieza, por el nombre accesible completo que pide el criterio 60. */
const tramoDespues = (page: Page, nombre: string) =>
  editor(page).getByRole('textbox', { name: `${TEXTO_TRAS} ${nombre}`, exact: true });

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
  await expect(editor(page).getByRole('option')).toHaveCount(UNA);
  await editor(page).getByRole('option').click();
}

/** Escribe `[@` más la búsqueda en el tramo dado, con el cursor al inicio (`Home`) o al final (`End`), y espera la lista de una opción. */
async function escribirArroba(page: Page, tramoLocal: Locator, tecla: 'Home' | 'End', busqueda: string): Promise<void> {
  await tramoLocal.click();
  await page.keyboard.press(tecla);
  await page.keyboard.type(`[@${busqueda}`);
  await expect(editor(page).getByRole('option')).toHaveCount(UNA);
}

/** Pone el cursor al inicio del primer tramo, como lo pondría quien va a insertar ahí. */
async function cursorAlInicio(page: Page): Promise<void> {
  const primero = linea(page).getByRole('textbox').first();
  await primero.click();
  await primero.evaluate((area: HTMLTextAreaElement) => {
    area.setSelectionRange(0, 0);
    area.dispatchEvent(new Event('select'));
  });
}

const repintar = (page: Page) =>
  page.evaluate(() => (window as unknown as { controladorPrueba: ControladorPrueba }).controladorPrueba.repintarPiezas());

/** Fija el prefijo que usa `nombrePorPieza` y deja que la siguiente repintada lo tome. */
const fijarPrefijo = (page: Page, prefijo: string) =>
  page.evaluate((valor) => {
    (window as unknown as { prefijoNombrePrueba: string }).prefijoNombrePrueba = valor;
  }, prefijo);

/**
 * Cuenta los lotes de cambios de una región: un lote es un momento en que su DOM cambió. La guarda en `window[clave]`, para leerla
 * después de la acción. Lo que va en `evaluate` no puede usar constantes de este archivo: la región y la clave llegan como argumento.
 */
const observarRegion = (page: Page, selector: string, clave: string) =>
  page.evaluate(
    ({ region, nombre }) => {
      const w = window as unknown as Record<string, number>;
      w[nombre] = 0;
      const nodo = document.querySelector(region)!;
      new MutationObserver(() => {
        w[nombre] += 1;
      }).observe(nodo, { childList: true, characterData: true, subtree: true });
    },
    { region: selector, nombre: clave },
  );

const lotes = (page: Page, clave: string) =>
  page.evaluate((nombre) => (window as unknown as Record<string, number>)[nombre], clave);

// ---- 51 y 59: el anuncio al insertar dice el nombre de la pieza que entró -------------------------

test.describe('el anuncio al insertar dice el nombre de la pieza que entró (criterios 51 y 59)', () => {
  test('59: con el botón, el anuncio dice el nombre de la pieza, no la etiqueta del catálogo', async ({ page }) => {
    await abrir(page, { expresion: TEXTO_SOLO, params: { ganchos: 'nombrePorPieza' } });
    await insertarVariable(page, TELEFONO);

    await expect(anuncio(page)).toHaveText(`${ANUNCIO_SE_INSERTO} ${NOMBRE_1_CON_0}.`);
  });

  test('59: con [@, el anuncio dice el nombre de la pieza, no la etiqueta del catálogo', async ({ page }) => {
    await abrir(page, { expresion: TEXTO_SOLO, params: { ganchos: 'nombrePorPieza' } });
    await escribirArroba(page, linea(page).getByRole('textbox').last(), 'End', TELEFONO);
    await page.keyboard.press('Enter');

    await expect(anuncio(page)).toHaveText(`${ANUNCIO_SE_INSERTO} ${NOMBRE_1_CON_0}.`);
  });

  test('51: con piezaAlInsertar, la píldora, el panel y el anuncio hablan de la variable que entró, con su nombre', async ({ page }) => {
    await abrir(page, { expresion: TEXTO_SOLO, params: { ganchos: 'nombrePorPieza', piezaAlInsertar: '1' } });
    await escribirArroba(page, linea(page).getByRole('textbox').last(), 'End', SALDO);
    await page.keyboard.press('Enter');

    await expect(anuncio(page)).toHaveText(`${ANUNCIO_SE_INSERTO} ${NOMBRE_1_CON_1}.`);
    await expect(pildora(page, 0)).toContainText(NOMBRE_1_CON_1);
    await expect(pildora(page, 0), 'no habla de la elegida').not.toContainText('Saldo');
    await abrirPieza(page, 0);
    await expect(editor(page).getByRole('heading', { name: NOMBRE_1_CON_1 })).toBeVisible();
    await expect(editor(page).getByRole('heading', { name: 'Saldo' })).toHaveCount(NINGUNA);
  });

  test('51: sin nombre, la píldora y el anuncio dicen la etiqueta de la variable que entró', async ({ page }) => {
    await abrir(page, { expresion: TEXTO_SOLO, params: { piezaAlInsertar: '1' } });
    await escribirArroba(page, linea(page).getByRole('textbox').last(), 'End', SALDO);
    await page.keyboard.press('Enter');

    await expect(anuncio(page)).toHaveText(`${ANUNCIO_SE_INSERTO} ${TITULAR}.`);
    await expect(pildora(page, 0)).toContainText(TITULAR);
    await expect(pildora(page, 0)).not.toContainText('Saldo');
  });
});

// ---- 60: el tramo que sigue a la pieza dice su nombre ---------------------------------------------

test.describe('el tramo que sigue a una pieza dice su nombre (criterio 60)', () => {
  test('60: con la misma variable tres veces y un nombre distinto en cada una, cada tramo dice el de su pieza', async ({ page }) => {
    await abrir(page, { expresion: TRES_TITULARES, params: { ganchos: 'nombrePorPieza' } });

    await expect(tramoDespues(page, NOMBRE_1_CON_0)).toHaveCount(UNA);
    await expect(tramoDespues(page, NOMBRE_2_CON_0)).toHaveCount(UNA);
  });

  test('60: al agregar una función a la pieza, el tramo que la sigue se actualiza con su nombre nuevo', async ({ page }) => {
    await abrir(page, { expresion: DOS_TITULARES, params: { ganchos: 'nombrePorPieza' } });
    await abrirPieza(page, NINGUNA);
    await agregarFuncion(page, MAYUSCULAS);

    await expect(tramoDespues(page, NOMBRE_1_CON_1)).toHaveCount(UNA);
    await expect(tramoDespues(page, NOMBRE_1_CON_0)).toHaveCount(NINGUNA);
  });

  test('60: al insertar delante de la pieza, el tramo de la pieza que queda atrás se renumera con su nombre', async ({ page }) => {
    await abrir(page, { expresion: DOS_TITULARES, params: { ganchos: 'nombrePorPieza' } });
    await cursorAlInicio(page);
    await insertarVariable(page, SALDO);

    await expect(tramoDespues(page, NOMBRE_2_CON_0)).toHaveCount(UNA);
  });
});

// ---- 61: el lugar de un problema en el resumen dice el nombre de su pieza -------------------------

test.describe('el lugar de un problema en el resumen dice el nombre de la pieza (criterio 61)', () => {
  test('61: un problema de la pieza dice su nombre entero, exacto, y no la etiqueta del catálogo', async ({ page }) => {
    await abrir(page, {
      expresion: SPEECH,
      params: { ganchos: 'nombrePorPieza' },
      ajustar: conProblemas(problemaEn(NODO_TITULAR, PROBLEMA_TRAMO, VALIDACION_CON_NOMBRE)),
    });

    // Exacta: una insignia o un sufijo de más en el lugar tendría que fallar aquí, no pasar por contener el nombre.
    await expect(resumenItem(page)).toHaveText(`${NOMBRE_1_CON_1}: ${MENSAJE_FORMA}`);
  });

  test('61: un problema del tramo que sigue a la pieza dice «Texto después de» con el nombre de la pieza, exacto', async ({ page }) => {
    await abrir(page, {
      expresion: SPEECH,
      params: { ganchos: 'nombrePorPieza' },
      ajustar: conProblemas(problemaEn(NODO_TRAMO_TRAS_TITULAR, PROBLEMA_TRAMO, PROBLEMA_DE_TRAMO)),
    });

    await expect(resumenItem(page)).toHaveText(`${TEXTO_TRAS} ${NOMBRE_1_CON_1}: ${MENSAJE_FORMA}`);
  });
});

// ---- 62: la nota de dato faltante dice el nombre de la pieza --------------------------------------

test.describe('la nota de dato faltante dice el nombre de la pieza (criterio 62)', () => {
  test('62: «Con este producto, falta el dato de» dice el nombre de la pieza, no la etiqueta', async ({ page }) => {
    await abrir(page, {
      expresion: SPEECH,
      params: { ganchos: 'nombrePorPieza' },
      ajustar: SIN_TITULAR_EN_EJEMPLO,
    });

    await expect(notaDelDato(page)).toHaveText(`${NOTA_FALTANTE} ${NOMBRE_1_CON_1}.`);
  });
});

// ---- 63: repintarPiezas no rehace la línea, ni mueve el foco, ni repite un anuncio ------------------

test.describe('repintarPiezas no toca lo que se está escribiendo (criterio 63)', () => {
  test('63: repintarPiezas actualiza los nombres de los tramos y de las piezas, sin cambiar la expresión', async ({ page }) => {
    await abrir(page, { expresion: DOS_TITULARES, params: { ganchos: 'nombrePorPieza' } });
    const antes = await page.evaluate(() => (window as unknown as { controladorPrueba: ControladorPrueba }).controladorPrueba.expresion());

    await fijarPrefijo(page, PREFIJO_NUEVO);
    const alRepintar = await page.evaluate(() => {
      (window as unknown as { controladorPrueba: { repintarPiezas(): void } }).controladorPrueba.repintarPiezas();
      return Array.from(document.querySelectorAll<HTMLElement>('#editor-prueba [data-tramo]')).map((a) => a.getAttribute('aria-label'));
    });
    // Se lee en el mismo paso, sin esperar: la vista previa repone estas etiquetas 500 ms después y taparía que no cambiaron.
    expect(alRepintar, 'los nombres de los tramos cambian al instante').toContain(`${TEXTO_TRAS} ${NOMBRE_NUEVO_1_CON_0}`);
    expect(alRepintar.filter((etiqueta) => etiqueta?.includes(PREFIJO_NUEVO)), 'solo el tramo de la primera pieza dice «después de»').toHaveLength(UNA);

    await expect(tramoDespues(page, NOMBRE_NUEVO_1_CON_0)).toHaveCount(UNA);
    await expect(pildora(page, NINGUNA)).toContainText(NOMBRE_NUEVO_1_CON_0);
    const despues = await page.evaluate(() => (window as unknown as { controladorPrueba: ControladorPrueba }).controladorPrueba.expresion());
    expect(despues, 'la expresión no cambia').toEqual(antes);
  });

  test('63: repintarPiezas no rehace el tramo que se escribe: el foco, el cursor y el texto siguen', async ({ page }) => {
    await abrir(page, { expresion: TRES_PIEZAS, params: { ganchos: 'nombrePorPieza' } });
    await tramo(page, NINGUNA).click();
    await page.keyboard.press('End');
    await page.keyboard.type('Z');
    await page.evaluate((cursor) => {
      const activo = document.activeElement as HTMLTextAreaElement;
      activo.dataset.marca = 'viva';
      activo.setSelectionRange(cursor, cursor);
    }, CURSOR_TRAS_EDITAR);

    await repintar(page);

    const despues = await page.evaluate(() => {
      const activo = document.activeElement as HTMLTextAreaElement;
      return { marca: activo.dataset.marca ?? null, cursor: activo.selectionStart, valor: activo.value };
    });
    expect(despues.marca, 'el mismo tramo sigue con el foco').toBe(VALOR_MARCADO);
    expect(despues.cursor, 'el cursor sigue donde estaba').toBe(CURSOR_TRAS_EDITAR);
    expect(despues.valor, 'el texto escrito sigue').toBe('A Z');
  });

  test('63: repintarPiezas no repite un anuncio ya dicho', async ({ page }) => {
    await abrir(page, { expresion: TEXTO_SOLO, params: { ganchos: 'nombrePorPieza' } });
    await insertarVariable(page, TELEFONO);
    await expect(anuncio(page)).toHaveText(`${ANUNCIO_SE_INSERTO} ${NOMBRE_1_CON_0}.`);
    await observarRegion(page, '#editor-prueba [data-disparador-anuncio]', 'lotesAnuncioNombre');

    await repintar(page);

    await expect(anuncio(page)).toHaveText(`${ANUNCIO_SE_INSERTO} ${NOMBRE_1_CON_0}.`);
    expect(await lotes(page, 'lotesAnuncioNombre'), 'el anuncio no se reescribe').toBe(NINGUNA);
  });
});

// ---- 64: el buscador y el parámetro de una función siguen con la etiqueta del catálogo -------------

test.describe('el buscador y un parámetro siguen con la etiqueta del catálogo (criterio 64)', () => {
  test('64: el buscador del botón nombra la variable por su etiqueta, aunque ya esté en la línea con un nombre', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'nombrePorPieza' } });
    await editor(page).getByRole('button', { name: 'Insertar variable', exact: true }).click();
    await page.keyboard.type('titu');

    await expect(editor(page).getByRole('option', { name: TITULAR })).toHaveCount(UNA);
    await expect(editor(page).getByRole('option', { name: NOMBRE_1_CON_1 })).toHaveCount(NINGUNA);
  });

  test('64: el buscador de [@ nombra la variable por su etiqueta, aunque ya esté en la línea con un nombre', async ({ page }) => {
    await abrir(page, { expresion: SPEECH, params: { ganchos: 'nombrePorPieza' } });
    await escribirArroba(page, tramo(page, NINGUNA), 'Home', 'titu');

    await expect(editor(page).getByRole('option', { name: TITULAR })).toHaveCount(UNA);
    await expect(editor(page).getByRole('option', { name: NOMBRE_1_CON_1 })).toHaveCount(NINGUNA);
  });

  test('64: en la pieza, la variable usada como parámetro dice su etiqueta del catálogo, y la pieza, su nombre', async ({ page }) => {
    await abrir(page, { expresion: CON_PARAMETRO_VARIABLE, params: { ganchos: 'nombrePorPieza' } });

    // El nombre accesible de la píldora: el nombre de la pieza, y la función con su parámetro «Titular» del catálogo.
    await expect(pildora(page, NINGUNA)).toHaveAccessibleName(
      `Variable ${NOMBRE_1_CON_1}, ${SUMAR_DIAS} ${TITULAR}. ${ABRE_FUNCIONES}`,
    );
  });
});

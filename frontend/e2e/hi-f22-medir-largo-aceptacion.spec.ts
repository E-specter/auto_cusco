/**
 * Aceptación de T-HI-F22, criterios 36 a 41 (docs/modulos/herramientas/cortes/T-HI-F22.md): el gancho `medirLargo` del editor
 * (docs/motor-texto-enriquecido-interfaz.md §14.1). Se prueba sobre la página de prueba `/pruebas/editor-texto` con
 * `&medirLargo=1`: la página devuelve `window.largoMedidoPrueba` si es un número, y si no, `null`; cada llamada suma 1 a
 * `window.llamadasMedirLargoPrueba`.
 *
 * El contexto de prueba es `mowa_mes.speech` de la API falsa: tope `limite_largo` 160 y umbral `umbral_advertencia` 150. La API
 * falsa común no trae un caso con «· hasta» ni con `sin_cota`: cada prueba que los necesita sobrescribe `validacion` con
 * `ajustes`, en este archivo, sin tocar `api-falsa-texto-enriquecido.ts`.
 *
 * Lo que va dentro de `page.evaluate` se serializa: no puede usar constantes ni helpers de este archivo, así que cada función
 * lee la ventana con su propio cast.
 */
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';

import type { components } from '../src/lib/contrato-api';
import { apiVacia, montarApi } from './api-falsa';
import {
  apiTextoEnriquecidoVacia,
  manejarTextoEnriquecido,
  type ApiFalsaTextoEnriquecido,
} from './api-falsa-texto-enriquecido';

test.use({ reducedMotion: 'reduce' });

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) ---------------------

/** Tope y umbral del contexto `mowa_mes.speech` de la API falsa. */
const TOPE = 160;
const UMBRAL = 150;
/** Cota que devuelve la validación: lo que los datos pueden alargar el texto. */
const COTA = 120;
/** Números que el gancho devuelve: dentro del umbral, cerca (entre el umbral y el tope) y pasa el tope. */
const DENTRO = 100;
const CERCA = 155;
const CERCA_OTRA = 158;
const PASA = 170;
const PASA_OTRA = 171;
/** Un número que no es ni el tope ni la cota: si aparece, el contador sale de `medirLargo`. */
const LARGO_MEDIDO = 42;
const TRANSPARENTE = 'rgba(0, 0, 0, 0)';
const SIN_LOTES = 0;
const UN_LOTE = 1;
const NINGUNA_LLAMADA = 0;
const RESUMEN_UNO = 'Hay 1 problema en el texto.';
const NOTA_SIN_COTA = 'sin máximo calculable';

// ---- Expresión y validaciones sintéticas ----------------------------------------------------------

const EXPRESION = {
  nodos: [
    { tipo: 'texto', valor: 'Hola ' },
    { tipo: 'variable', nombre: 'titular', funciones: [] },
    { tipo: 'texto', valor: '.' },
  ],
};

type Validacion = components['schemas']['ValidacionRespuesta'];
type Problema = components['schemas']['ProblemaTextoRespuesta'];
type SinCota = components['schemas']['SinCotaRespuesta'];

interface Caso {
  expresion?: unknown;
  /** Con `true`, la página se abre con `&medirLargo=1`. Sin él, la opción no existe. */
  medirLargo?: boolean;
  /** Lo que cambia de la API falsa para este caso: la validación, sobre todo. */
  ajustes?: Partial<ApiFalsaTextoEnriquecido>;
}

const problema = (codigo: Problema['codigo'], ubicacion: Problema['ubicacion']): Problema => ({
  codigo,
  detalle: codigo,
  ubicacion,
  nombre: null,
  columna: null,
  segmento: null,
  campo: null,
});

/** Una validación con cota, nota de `sin_cota` y problemas a elección. */
const validacionCon = (cota: number | null, sinCota: SinCota | null, problemas: Problema[] = []): Validacion => ({
  problemas,
  tipo: 'texto',
  cota,
  sin_cota: sinCota,
  variables: [],
});

/** Índice del nodo de la variable «titular» y del tramo final «.» en EXPRESION. */
const NODO_TITULAR = 1;
const NODO_TRAMO_FINAL = 2;

const SIN_COTA_DE_VARIABLE: SinCota = {
  codigo: 'sin_cota_variable',
  detalle: 'El largo depende del dato',
  ubicacion: { nodo: NODO_TITULAR, funcion: null, parametro: null },
};

const PROBLEMA_DE_TOPE = problema('limite_excedido', { nodo: NODO_TRAMO_FINAL, funcion: null, parametro: null });

const CLASE_ERROR_CONTADOR = 'editor-texto__largo--error';
const CLASE_TAG_ADVERTENCIA = 'tag--advertencia';
const CLASE_TAG_ERROR = 'tag--error';

// ---- Montaje ---------------------------------------------------------------------------------------

/** Monta la API falsa una sola vez por prueba y abre la página de prueba con el caso. */
async function abrir(page: Page, caso: Caso = {}): Promise<ApiFalsaTextoEnriquecido> {
  const motor: ApiFalsaTextoEnriquecido = { ...apiTextoEnriquecidoVacia(), ...caso.ajustes };
  const api = apiVacia();
  api.manejadores = [manejarTextoEnriquecido(motor)];
  await montarApi(page, api);
  await irAlCaso(page, caso);
  return motor;
}

/** Vuelve a cargar la página de prueba con otro caso, sobre la misma API falsa. */
async function irAlCaso(page: Page, caso: Caso): Promise<void> {
  const consulta = new URLSearchParams({ componente: 'editor' });
  if (caso.expresion) consulta.set('expresion', JSON.stringify(caso.expresion));
  if (caso.medirLargo) consulta.set('medirLargo', '1');
  await page.goto(`/pruebas/editor-texto?${consulta}`);
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
}

// ---- Localizadores ---------------------------------------------------------------------------------

const editor = (page: Page) => page.locator('#editor-prueba');
const linea = (page: Page) => editor(page).locator('[data-linea]');
const resultado = (page: Page) => editor(page).locator('[data-resultado]');
const largo = (page: Page) => editor(page).locator('.editor-texto__largo');
const texto = (page: Page) => largo(page).locator('[data-largo-texto]');
const tag = (page: Page) => largo(page).locator('.tag');
const anuncio = (page: Page) => editor(page).locator('[data-largo-anuncio]');

/**
 * Si el elemento lleva la clase. Sin regex: `toHaveClass` con una cadena exige la lista de clases completa, y con una
 * expresión regular hace falta un comentario que la explique; leer `classList` dice lo mismo sin eso.
 */
const llevaClase = (locator: Locator, clase: string) =>
  locator.evaluate((el: Element, c: string) => el.classList.contains(c), clase);

/** El último tramo de texto: la expresión termina en «.», así que editarlo cambia el texto y repinta el contador. */
const ultimoTramo = (page: Page) => linea(page).getByRole('textbox').last();

async function editarTramo(page: Page, nuevo: string): Promise<void> {
  await ultimoTramo(page).fill(nuevo);
}

// ---- Acceso al gancho en la página de prueba -------------------------------------------------------

/** Fija lo que devuelve `medirLargo`: un número, o `null` para que el contador quede como hoy. */
const fijarNumero = (page: Page, numero: number | null) =>
  page.evaluate((n) => {
    (window as unknown as { largoMedidoPrueba: number | null }).largoMedidoPrueba = n;
  }, numero);

/** Cuántas veces la página llamó a `medirLargo`. */
const llamadasMedir = (page: Page) =>
  page.evaluate(() => (window as unknown as { llamadasMedirLargoPrueba: number }).llamadasMedirLargoPrueba);

/** Cuenta los lotes de cambios en el anuncio del contador: un lote es un momento en que el DOM del anuncio cambió. */
const observarAnuncio = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { lotesAnuncio: number };
    w.lotesAnuncio = 0;
    const region = document.querySelector('#editor-prueba [data-largo-anuncio]')!;
    new MutationObserver(() => {
      w.lotesAnuncio += 1;
    }).observe(region, { childList: true, characterData: true, subtree: true });
  });

const reiniciarLotes = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { lotesAnuncio: number }).lotesAnuncio = 0;
  });

const lotesAnuncio = (page: Page) =>
  page.evaluate(() => (window as unknown as { lotesAnuncio: number }).lotesAnuncio);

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

/**
 * Espera a que la página deje de pedir cosas: el número de peticiones no cambia entre dos lecturas del sondeo.
 * Es una aproximación: una petición que tarde más que el intervalo del sondeo podría no contar.
 */
async function asentar(motor: ApiFalsaTextoEnriquecido): Promise<void> {
  let ultimo = -1;
  await expect
    .poll(() => {
      const quieto = motor.pedidos.length === ultimo;
      ultimo = motor.pedidos.length;
      return quieto;
    })
    .toBe(true);
}

/** Rutas que se retienen para ver el contador antes de que llegue la red (criterio 40 y 43). */
const RUTAS_RETENIDAS = ['**/api/texto-enriquecido/previsualizacion', '**/api/texto-enriquecido/validacion'];
const PREVISUALIZACION = 'previsualizacion';
/** Lo que se tarda en ver el contador tras una tecla: si el gancho no lo pinta ya, la prueba no lo espera más de esto. */
const ESPERA_MISMA_TECLA_MS = 1000;

interface Retencion {
  /** Cuántas peticiones retenidas tienen la ruta dada (un fragmento de la URL). */
  pausadas: (fragmento: string) => number;
  /** Cuántas peticiones retenidas tienen la ruta dada y en el cuerpo el texto dado: la de esa tecla, no una anterior. */
  pausadasCon: (fragmento: string, contenido: string) => number;
  /** Suelta las retenidas: la página recibe la respuesta de la API falsa. */
  liberar: () => Promise<void>;
}

/**
 * Retiene las peticiones de vista previa y de validación: ninguna respuesta llega hasta `liberar`. Se registra después de
 * `montarApi`, que atiende lo demás; `route.fallback()` le pasa cada petición al liberarla. Una petición que la página ya
 * canceló no se puede seguir: se omite.
 */
async function retenerPeticiones(page: Page): Promise<Retencion> {
  const retenidas: Array<{ url: string; cuerpo: string; route: Route }> = [];
  await Promise.all(
    RUTAS_RETENIDAS.map((ruta) =>
      page.route(ruta, (route) => {
        retenidas.push({ url: route.request().url(), cuerpo: route.request().postData() ?? '', route });
      }),
    ),
  );
  return {
    pausadas: (fragmento) => retenidas.filter((r) => r.url.includes(fragmento)).length,
    pausadasCon: (fragmento, contenido) =>
      retenidas.filter((r) => r.url.includes(fragmento) && r.cuerpo.includes(contenido)).length,
    liberar: async () => {
      const soltadas = retenidas.splice(0);
      await Promise.all(soltadas.map((r) => r.route.fallback().catch(() => undefined)));
    },
  };
}

// ---- Lo que el gancho no cambia por su cuenta: sin número, el contador de hoy (criterio 36) -------

test.describe('sin número, el contador es el de hoy', () => {
  test('sin la opción, el contador toma el largo de la vista previa y dice «· hasta» si los datos lo alargan', async ({ page }) => {
    await abrir(page, {
      expresion: EXPRESION,
      ajustes: { validacion: () => validacionCon(COTA, null) },
    });
    // El largo es el de la vista previa, que depende del texto de ejemplo: solo se pide que sea un número.
    await expect(texto(page)).toContainText(` / ${TOPE} caracteres · hasta ${COTA} con los datos más largos`);
    const partes = (await texto(page).innerText()).split(' / ');
    expect(Number(partes[0]), 'el largo de la vista previa, un número').toBeGreaterThan(0);
  });

  test('sin la opción, la nota de sin_cota sustituye a «· hasta» cuando el dato no tiene cota', async ({ page }) => {
    await abrir(page, {
      expresion: EXPRESION,
      ajustes: { validacion: () => validacionCon(null, SIN_COTA_DE_VARIABLE) },
    });
    await expect(texto(page)).toContainText(NOTA_SIN_COTA);
    await expect(texto(page)).not.toContainText('hasta');
  });

  test('con la opción y sin número (null), el contador queda como hoy y la página sí llamó al gancho', async ({ page }) => {
    await abrir(page, {
      expresion: EXPRESION,
      medirLargo: true,
      ajustes: { validacion: () => validacionCon(COTA, null) },
    });
    await expect(texto(page)).toContainText(` / ${TOPE} caracteres · hasta ${COTA} con los datos más largos`);
    expect(await llamadasMedir(page), 'el gancho se llamó al pintar').toBeGreaterThan(NINGUNA_LLAMADA);
  });
});

// ---- Con número, el contador dice ese número (criterio 37) -----------------------------------------

test.describe('con número, el contador dice ese número', () => {
  test('sin «· hasta» ni la nota de sin_cota, aunque la vista previa los traiga', async ({ page }) => {
    await abrir(page, {
      expresion: EXPRESION,
      medirLargo: true,
      ajustes: { validacion: () => validacionCon(COTA, SIN_COTA_DE_VARIABLE) },
    });
    await fijarNumero(page, LARGO_MEDIDO);
    await editarTramo(page, '. Gracias.');

    await expect(texto(page)).toHaveText(`${LARGO_MEDIDO} / ${TOPE} caracteres`);
    await expect(texto(page)).not.toContainText('hasta');
    await expect(texto(page)).not.toContainText(NOTA_SIN_COTA);
  });
});

// ---- Nivel, color y tag con el número (criterio 38) ------------------------------------------------

test.describe('con número, el nivel, el color y el tag siguen al número', () => {
  test('dentro del umbral: sin tag y sin color de error', async ({ page }) => {
    await abrir(page, { expresion: EXPRESION, medirLargo: true });
    await fijarNumero(page, DENTRO);
    await editarTramo(page, '. Gracias.');

    await expect(texto(page)).toHaveText(`${DENTRO} / ${TOPE} caracteres`);
    await expect(tag(page)).toBeHidden();
    await expect.poll(() => llevaClase(texto(page), CLASE_ERROR_CONTADOR)).toBe(false);
  });

  test('cerca del tope, entre el umbral y el tope: tag «Cerca del tope» de advertencia, sin color de error', async ({ page }) => {
    await abrir(page, { expresion: EXPRESION, medirLargo: true });
    await fijarNumero(page, CERCA);
    await editarTramo(page, '. Gracias.');

    await expect(texto(page)).toHaveText(`${CERCA} / ${TOPE} caracteres`);
    await expect(tag(page)).toHaveText('Cerca del tope');
    await expect.poll(() => llevaClase(tag(page), CLASE_TAG_ADVERTENCIA)).toBe(true);
    await expect.poll(() => llevaClase(texto(page), CLASE_ERROR_CONTADOR)).toBe(false);
  });

  test('pasa el tope: tag «Pasa el tope» de error, el contador en el color de error y sin caja', async ({ page }) => {
    await abrir(page, { expresion: EXPRESION, medirLargo: true });
    await fijarNumero(page, PASA);
    await editarTramo(page, '. Gracias.');

    await expect(texto(page)).toHaveText(`${PASA} / ${TOPE} caracteres`);
    await expect(tag(page)).toHaveText('Pasa el tope');
    await expect.poll(() => llevaClase(tag(page), CLASE_TAG_ERROR)).toBe(true);
    await expect.poll(() => llevaClase(texto(page), CLASE_ERROR_CONTADOR)).toBe(true);
    await expect(texto(page)).toHaveCSS('border-top-width', '0px');
    await expect(texto(page)).toHaveCSS('background-color', TRANSPARENTE);
    await expect(texto(page)).toHaveCSS('color', await colorDeError(page));
  });
});

// ---- Anuncios al cruzar el umbral y el tope (criterio 39) ------------------------------------------

test.describe('con número, los anuncios', () => {
  test('uno al cruzar el umbral y otro al cruzar el tope; ninguno en los repintados del mismo nivel', async ({ page }) => {
    await abrir(page, { expresion: EXPRESION, medirLargo: true });
    await expect(texto(page)).toBeVisible();
    await observarAnuncio(page);

    await fijarNumero(page, DENTRO);
    await editarTramo(page, '. Uno.');
    await expect(texto(page)).toHaveText(`${DENTRO} / ${TOPE} caracteres`);
    expect(await lotesAnuncio(page), 'dentro del umbral no se anuncia').toBe(SIN_LOTES);

    await reiniciarLotes(page);
    await fijarNumero(page, CERCA);
    await editarTramo(page, '. Dos.');
    await expect(anuncio(page)).toHaveText('Cerca del tope');
    expect(await lotesAnuncio(page), 'al cruzar el umbral, un anuncio').toBe(UN_LOTE);

    // Otro repintado dentro del mismo nivel: el número cambia, el nivel no, y no se anuncia de nuevo.
    await reiniciarLotes(page);
    await fijarNumero(page, CERCA_OTRA);
    await editarTramo(page, '. Tres.');
    await expect(texto(page)).toHaveText(`${CERCA_OTRA} / ${TOPE} caracteres`);
    expect(await lotesAnuncio(page), 'en el mismo nivel no se anuncia otra vez').toBe(SIN_LOTES);

    await reiniciarLotes(page);
    await fijarNumero(page, PASA);
    await editarTramo(page, '. Cuatro.');
    await expect(anuncio(page)).toHaveText('Pasa el tope');
    expect(await lotesAnuncio(page), 'al cruzar el tope, un anuncio').toBe(UN_LOTE);

    await reiniciarLotes(page);
    await fijarNumero(page, PASA_OTRA);
    await editarTramo(page, '. Cinco.');
    await expect(texto(page)).toHaveText(`${PASA_OTRA} / ${TOPE} caracteres`);
    expect(await lotesAnuncio(page), 'pasado el tope, no se anuncia otra vez').toBe(SIN_LOTES);

    // Al bajar del umbral no se anuncia nada nuevo, y el anuncio del tope sigue como estaba.
    await reiniciarLotes(page);
    await fijarNumero(page, DENTRO);
    await editarTramo(page, '. Seis.');
    await expect(texto(page)).toHaveText(`${DENTRO} / ${TOPE} caracteres`);
    expect(await lotesAnuncio(page), 'al bajar no se anuncia').toBe(SIN_LOTES);
    await expect(anuncio(page)).toHaveText('Pasa el tope');
  });
});

// ---- Peticiones al servidor y llamadas al gancho (criterio 40) -------------------------------------

test.describe('medirLargo', () => {
  test('se llama en cada cambio de la expresión, en la misma tecla, con la vista previa y la validación en pausa', async ({ page }) => {
    await abrir(page, { expresion: EXPRESION, medirLargo: true });
    const pausa = await retenerPeticiones(page);
    await fijarNumero(page, DENTRO);

    // Nada de la red puede repintar el contador aquí: lo que sube el conteo es el repintado inmediato del cambio.
    const antesUno = await llamadasMedir(page);
    await editarTramo(page, '. Uno.');
    await expect.poll(() => llamadasMedir(page), { timeout: ESPERA_MISMA_TECLA_MS, message: 'escribir llama al gancho' }).toBeGreaterThan(antesUno);
    await expect(texto(page)).toHaveText(`${DENTRO} / ${TOPE} caracteres`);
    // La vista previa sale 500 ms después del cambio: el contador ya está y la petición de ese texto aún no llegó a la red.
    await expect
      .poll(() => pausa.pausadasCon(PREVISUALIZACION, 'Uno.'), { message: 'la vista previa de ese texto llega a la red y queda en pausa' })
      .toBeGreaterThan(NINGUNA_LLAMADA);

    await fijarNumero(page, CERCA);
    const antesDos = await llamadasMedir(page);
    await editarTramo(page, '. Dos.');
    await expect.poll(() => llamadasMedir(page), { timeout: ESPERA_MISMA_TECLA_MS, message: 'un segundo cambio vuelve a llamar' }).toBeGreaterThan(antesDos);
    await expect(texto(page)).toHaveText(`${CERCA} / ${TOPE} caracteres`);

    await pausa.liberar();
  });

  test('no pide nada al servidor por su causa: la misma edición pide lo mismo con la opción y sin ella', async ({ page }) => {
    const motor = await abrir(page, { expresion: EXPRESION });
    await expect(resultado(page)).not.toHaveText('');
    await asentar(motor);
    const antes = motor.pedidos.length;
    await editarTramo(page, '. Gracias.');
    await expect(resultado(page)).toContainText('Gracias.');
    await asentar(motor);
    const sinGancho = motor.pedidos.length - antes;

    await irAlCaso(page, { expresion: EXPRESION, medirLargo: true });
    await expect(resultado(page)).not.toHaveText('');
    await asentar(motor);
    await fijarNumero(page, CERCA);
    const antesConGancho = motor.pedidos.length;
    await editarTramo(page, '. Gracias.');
    await expect(texto(page)).toHaveText(`${CERCA} / ${TOPE} caracteres`);
    // El contador ya cambió antes de la red: se espera la vista previa de esta edición para dar la red por asentada.
    await expect(resultado(page)).toContainText('Gracias.');
    await asentar(motor);
    const conGancho = motor.pedidos.length - antesConGancho;

    expect(sinGancho, 'la edición pide algo al servidor').toBeGreaterThan(NINGUNA_LLAMADA);
    expect(conGancho, 'con la opción, la misma edición pide lo mismo').toBe(sinGancho);
  });
});

// ---- La vista previa y los errores del servidor no cambian (criterio 41) ---------------------------

test.describe('con número, la vista previa y el resumen de errores', () => {
  test('siguen iguales: el número cambia solo el contador, y el problema del servidor sigue en el resumen', async ({ page }) => {
    const motor = await abrir(page, {
      expresion: EXPRESION,
      ajustes: { validacion: () => validacionCon(null, null, [PROBLEMA_DE_TOPE]) },
    });
    await editarTramo(page, '. Gracias.');
    await expect(resultado(page)).toContainText('Gracias.');
    await expect(editor(page).getByText(RESUMEN_UNO, { exact: true })).toBeVisible();
    const vistaSinGancho = await resultado(page).innerText();

    await irAlCaso(page, { expresion: EXPRESION, medirLargo: true });
    await fijarNumero(page, PASA);
    await editarTramo(page, '. Gracias.');
    await expect(texto(page)).toHaveText(`${PASA} / ${TOPE} caracteres`);
    await expect(tag(page)).toHaveText('Pasa el tope');
    // El contador ya coincide antes de que llegue la vista previa: se espera a que la vista previa de esta edición se pinte.
    await expect(resultado(page)).toContainText('Gracias.');

    expect(await resultado(page).innerText(), 'la vista previa no cambia').toBe(vistaSinGancho);
    await expect(editor(page).getByText(RESUMEN_UNO, { exact: true }), 'el resumen sigue con el problema del servidor').toBeVisible();
    expect(motor.pedidos.length, 'el servidor respondió').toBeGreaterThan(NINGUNA_LLAMADA);
  });
});

// ---- La prueba se apoya en el contexto que dice (guarda de la propia prueba) -----------------------

test('el contexto de prueba trae el tope 160 y el umbral 150 que estas pruebas suponen', () => {
  const contexto = apiTextoEnriquecidoVacia().catalogos['mowa_mes.speech'].contexto;
  expect(contexto.limite_largo, 'el tope').toBe(TOPE);
  expect(contexto.umbral_advertencia, 'el umbral').toBe(UMBRAL);
});

/**
 * Aceptación de los retoques de diseño de T-HI-F22 r1 (docs/modulos/herramientas/cortes/T-HI-F22.md, criterios 40, 42, 43 y 44;
 * docs/motor-texto-enriquecido-interfaz.md §14.1 y §14.3, commit 88a9781). Se prueba sobre `/pruebas/editor-texto`.
 *
 * - 40: `medirLargo` se llama en cada cambio de la expresión (escribir, insertar, quitar, cambiar funciones), y el conteo sube
 *   en la misma tecla. La versión que escribe está en `hi-f22-medir-largo-aceptacion.spec.ts`; aquí, las otras tres acciones.
 * - 42: bajo 48rem, a 360 px, los dos contadores van apilados y el `·` no se ve.
 * - 43: con `medirLargo`, el contador cambia en la misma tecla con la vista previa y la validación retenidas en la red.
 * - 44: los anuncios siguen siendo solo al cruzar el umbral o el tope, ahora con el repintado inmediato.
 *
 * Lo que va dentro de `page.evaluate` se serializa: no puede usar constantes ni helpers de este archivo.
 */
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import {
  apiTextoEnriquecidoVacia,
  manejarTextoEnriquecido,
  type ApiFalsaTextoEnriquecido,
} from './api-falsa-texto-enriquecido';

test.use({ reducedMotion: 'reduce' });

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) ---------------------

/** Tope del contexto `mowa_mes.speech` de la API falsa. */
const TOPE = 160;
/** Números que el gancho devuelve: dentro del umbral (150), cerca del tope y pasa el tope. */
const DENTRO = 100;
const MEDIO = 120;
const ALTO_DENTRO = 140;
const CERCA = 155;
const CERCA_OTRA = 158;
const PASA = 170;
const PASA_OTRA = 171;
const ANCHO_MOVIL = 360;
const ALTO_VENTANA = 800;
const NINGUNA_LLAMADA = 0;
const SIN_LOTES = 0;
const UN_LOTE = 1;
const ESPERA_MISMA_TECLA_MS = 1000;
const SEPARADOR = '·';
const EXTRA = 'Extra de prueba';
const TECLA_UNO = 'a';
const TECLA_DOS = 'b';
const TECLA_TRES = 'c';
const TECLA_CUATRO = 'd';
const TECLA_CINCO = 'e';
const TECLA_SEIS = 'f';
/** Lo que queda escrito tras las seis teclas del criterio 44: la vista previa de la última tecla lo lleva en el cuerpo. */
const ESCRITO_TODO = TECLA_UNO + TECLA_DOS + TECLA_TRES + TECLA_CUATRO + TECLA_CINCO + TECLA_SEIS;
/** Peticiones que se retienen: ninguna respuesta llega hasta que la prueba las suelta. */
const RUTAS_RETENIDAS = ['**/api/texto-enriquecido/previsualizacion*', '**/api/texto-enriquecido/validacion*'];
const PREVISUALIZACION = 'previsualizacion';

// ---- Expresión sintética ---------------------------------------------------------------------------

const EXPRESION = {
  nodos: [
    { tipo: 'texto', valor: 'Hola ' },
    { tipo: 'variable', nombre: 'titular', funciones: [] },
    { tipo: 'texto', valor: '.' },
  ],
};

interface Caso {
  expresion?: unknown;
  /** Con `true`, la página se abre con `&medirLargo=1`. */
  medirLargo?: boolean;
  /** Con `ganchos`, la página decora las píldoras (`&ganchos=1`). Sin él, el editor queda sin ganchos. */
  ganchos?: string;
  ajustes?: Partial<ApiFalsaTextoEnriquecido>;
}

// ---- Montaje ---------------------------------------------------------------------------------------

/** Monta la API falsa y abre la página de prueba con el caso. Devuelve el estado de la API, con sus pedidos. */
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
  if (caso.ganchos !== undefined) consulta.set('ganchos', caso.ganchos);
  if (caso.medirLargo) consulta.set('medirLargo', '1');
  await page.goto(`/pruebas/editor-texto?${consulta}`);
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
}

// ---- Localizadores ---------------------------------------------------------------------------------

const editor = (page: Page) => page.locator('#editor-prueba');
const linea = (page: Page) => editor(page).locator('[data-linea]');
const pildoras = (page: Page) => linea(page).locator('[data-pieza]');
const pildora = (page: Page, indice: number) => pildoras(page).nth(indice);
const resultado = (page: Page) => editor(page).locator('[data-resultado]');
const largo = (page: Page) => editor(page).locator('.editor-texto__largo');
const texto = (page: Page) => largo(page).locator('[data-largo-texto]');
const tag = (page: Page) => largo(page).locator('.tag');
const contador = (page: Page) => editor(page).locator('[data-contador-extra]');
const anuncio = (page: Page) => editor(page).locator('[data-largo-anuncio]');
const botonFuncion = (page: Page) => editor(page).getByRole('button', { name: 'Agregar función', exact: true });
/** El último tramo de texto: la expresión termina en «.», así que escribir ahí cambia el texto y repinta el contador. */
const ultimoTramo = (page: Page): Locator => linea(page).getByRole('textbox').last();

async function editarTramo(page: Page, nuevo: string): Promise<void> {
  await ultimoTramo(page).fill(nuevo);
}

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

// ---- Acceso al gancho en la página de prueba -------------------------------------------------------

interface ControladorPrueba {
  fijarContadorExtra(contador: { texto: string; error: boolean } | null): void;
}

const fijarContador = (page: Page, valor: { texto: string; error: boolean } | null) =>
  page.evaluate(
    (v) => (window as unknown as { controladorPrueba: ControladorPrueba }).controladorPrueba.fijarContadorExtra(v),
    valor,
  );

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

// ---- Retención de la red ---------------------------------------------------------------------------

interface Retencion {
  /** Cuántas peticiones retenidas tienen en la URL el fragmento dado. */
  pausadas: (fragmento: string) => number;
  /** Cuántas peticiones retenidas tienen en la URL el fragmento dado y en el cuerpo el texto dado (la de esa tecla). */
  pausadasCon: (fragmento: string, contenido: string) => number;
  /** Suelta las retenidas: cada una sigue por la API falsa, que responde como siempre. */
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

// ---- Criterio 40: escribir, insertar, quitar y cambiar funciones, en la misma tecla ----------------

test.describe('medirLargo en cada cambio de la expresión (criterio 40)', () => {
  test('insertar, quitar y cambiar funciones llaman a medirLargo sin esperar la vista previa', async ({ page }) => {
    await abrir(page, { expresion: EXPRESION, medirLargo: true });
    await expect(texto(page)).toBeVisible();
    const pausa = await retenerPeticiones(page);
    await fijarNumero(page, DENTRO);

    const antesInsertar = await llamadasMedir(page);
    await insertarVariable(page, 'telefono');
    await expect
      .poll(() => llamadasMedir(page), { timeout: ESPERA_MISMA_TECLA_MS, message: 'insertar llama al gancho' })
      .toBeGreaterThan(antesInsertar);

    const antesQuitar = await llamadasMedir(page);
    await editor(page).getByRole('button', { name: 'Quitar variable' }).click();
    await expect
      .poll(() => llamadasMedir(page), { timeout: ESPERA_MISMA_TECLA_MS, message: 'quitar llama al gancho' })
      .toBeGreaterThan(antesQuitar);

    const antesFuncion = await llamadasMedir(page);
    await abrirPieza(page, 0);
    await agregarFuncion(page, 'Mayúsculas');
    await expect
      .poll(() => llamadasMedir(page), { timeout: ESPERA_MISMA_TECLA_MS, message: 'cambiar una función llama al gancho' })
      .toBeGreaterThan(antesFuncion);

    expect(pausa.pausadas(PREVISUALIZACION), 'la vista previa sigue en pausa').toBeGreaterThan(NINGUNA_LLAMADA);
    await pausa.liberar();
  });
});

// ---- Criterio 42: bajo 48rem, a 360 px, los contadores apilados y el · sin verse -------------------

test.describe('contadores bajo 48rem (criterio 42)', () => {
  test('a 360 px, el contador de caracteres y el extra van apilados y el · no se ve', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_VENTANA });
    await abrir(page, { expresion: EXPRESION });
    await fijarContador(page, { texto: EXTRA, error: false });
    await expect(contador(page)).toHaveText(EXTRA);

    const medidas = await contador(page).evaluate((el: HTMLElement, separador: string) => {
      const padre = el.parentElement!;
      const cajaLargo = padre.querySelector('[data-largo-texto]')!.getBoundingClientRect();
      const cajaExtra = el.getBoundingClientRect();
      const sep = Array.from(padre.querySelectorAll('*')).find((n) => n.children.length === 0 && n.textContent?.trim() === separador);
      const cajaSep = sep?.getBoundingClientRect();
      const estilo = sep ? getComputedStyle(sep) : null;
      const seVe =
        cajaSep !== undefined &&
        cajaSep.width > 0 &&
        cajaSep.height > 0 &&
        estilo?.display !== 'none' &&
        estilo?.visibility !== 'hidden';
      return { apilados: cajaExtra.top >= cajaLargo.bottom, separadorSeVe: seVe };
    }, SEPARADOR);

    expect(medidas.apilados, 'a 360 px, el extra va debajo del de caracteres, en su propia línea').toBe(true);
    expect(medidas.separadorSeVe, 'a 360 px, el · no se ve').toBe(false);
  });

  test('sin contador extra, a 360 px el contador y su tag siguen en una línea, como hoy', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_VENTANA });
    await abrir(page, { expresion: EXPRESION, medirLargo: true });
    await fijarNumero(page, PASA);
    await editarTramo(page, '. Gracias.');
    await expect(tag(page)).toHaveText('Pasa el tope');

    const medidas = await largo(page).evaluate((contenedor: HTMLElement) => {
      const texto = contenedor.querySelector('[data-largo-texto]')!.getBoundingClientRect();
      const etiqueta = contenedor.querySelector('.tag')!.getBoundingClientRect();
      return {
        textoAncho: texto.width,
        cajaAncho: contenedor.getBoundingClientRect().width,
        mismaLinea: etiqueta.top < texto.bottom && texto.top < etiqueta.bottom,
      };
    });
    expect(medidas.textoAncho, 'el contador no ocupa toda la línea: sin extra no hay nada que apilar').toBeLessThan(medidas.cajaAncho);
    expect(medidas.mismaLinea, 'el tag va en la misma línea que el contador, como hoy').toBe(true);
  });
});

// ---- Criterio 43: el conteo cambia en la misma tecla, con la red en pausa --------------------------

test.describe('medirLargo sin esperar la red (criterio 43)', () => {
  test('con la vista previa y la validación en pausa, el contador cambia en cada tecla', async ({ page }) => {
    await abrir(page, { expresion: EXPRESION, medirLargo: true });
    await expect(texto(page)).toBeVisible();
    const pausa = await retenerPeticiones(page);
    await fijarNumero(page, DENTRO);

    await fijarNumero(page, MEDIO);
    await ultimoTramo(page).pressSequentially(TECLA_UNO);
    await expect(texto(page)).toHaveText(`${MEDIO} / ${TOPE} caracteres`, { timeout: ESPERA_MISMA_TECLA_MS });

    await fijarNumero(page, ALTO_DENTRO);
    await ultimoTramo(page).pressSequentially(TECLA_DOS);
    await expect(texto(page)).toHaveText(`${ALTO_DENTRO} / ${TOPE} caracteres`, { timeout: ESPERA_MISMA_TECLA_MS });

    await fijarNumero(page, CERCA);
    await ultimoTramo(page).pressSequentially(TECLA_TRES);
    await expect(texto(page)).toHaveText(`${CERCA} / ${TOPE} caracteres`, { timeout: ESPERA_MISMA_TECLA_MS });
    await expect(tag(page)).toHaveText('Cerca del tope');

    await fijarNumero(page, PASA);
    await ultimoTramo(page).pressSequentially(TECLA_CUATRO);
    await expect(texto(page)).toHaveText(`${PASA} / ${TOPE} caracteres`, { timeout: ESPERA_MISMA_TECLA_MS });
    await expect(tag(page)).toHaveText('Pasa el tope');

    // La prueba tiene sentido solo si la vista previa de verdad se pidió y quedó retenida mientras el conteo cambiaba.
    await expect
      .poll(() => pausa.pausadas(PREVISUALIZACION), { message: 'la vista previa se pidió y quedó retenida' })
      .toBeGreaterThan(NINGUNA_LLAMADA);
    await pausa.liberar();
  });
});

// ---- Criterio 44: los anuncios solo al cruzar el umbral o el tope, con el repintado inmediato -------

test.describe('anuncios con medirLargo (criterio 44)', () => {
  test('con la red en pausa, un anuncio al cruzar el umbral y otro al cruzar el tope, tecla a tecla', async ({ page }) => {
    await abrir(page, { expresion: EXPRESION, medirLargo: true });
    await expect(texto(page)).toBeVisible();
    const pausa = await retenerPeticiones(page);
    await observarAnuncio(page);

    await fijarNumero(page, DENTRO);
    await ultimoTramo(page).pressSequentially(TECLA_UNO);
    await expect(texto(page)).toHaveText(`${DENTRO} / ${TOPE} caracteres`, { timeout: ESPERA_MISMA_TECLA_MS });
    expect(await lotesAnuncio(page), 'dentro del umbral no se anuncia').toBe(SIN_LOTES);

    await fijarNumero(page, ALTO_DENTRO);
    await ultimoTramo(page).pressSequentially(TECLA_DOS);
    await expect(texto(page)).toHaveText(`${ALTO_DENTRO} / ${TOPE} caracteres`, { timeout: ESPERA_MISMA_TECLA_MS });
    expect(await lotesAnuncio(page), 'todavía dentro del umbral, no se anuncia').toBe(SIN_LOTES);

    await reiniciarLotes(page);
    await fijarNumero(page, CERCA);
    await ultimoTramo(page).pressSequentially(TECLA_TRES);
    await expect(anuncio(page)).toHaveText('Cerca del tope');
    expect(await lotesAnuncio(page), 'al cruzar el umbral, un anuncio').toBe(UN_LOTE);

    await reiniciarLotes(page);
    await fijarNumero(page, CERCA_OTRA);
    await ultimoTramo(page).pressSequentially(TECLA_CUATRO);
    await expect(texto(page)).toHaveText(`${CERCA_OTRA} / ${TOPE} caracteres`, { timeout: ESPERA_MISMA_TECLA_MS });
    expect(await lotesAnuncio(page), 'en el mismo nivel, no se anuncia otra vez').toBe(SIN_LOTES);

    await reiniciarLotes(page);
    await fijarNumero(page, PASA);
    await ultimoTramo(page).pressSequentially(TECLA_CINCO);
    await expect(anuncio(page)).toHaveText('Pasa el tope');
    expect(await lotesAnuncio(page), 'al cruzar el tope, un anuncio').toBe(UN_LOTE);

    await reiniciarLotes(page);
    await fijarNumero(page, PASA_OTRA);
    await ultimoTramo(page).pressSequentially(TECLA_SEIS);
    await expect(texto(page)).toHaveText(`${PASA_OTRA} / ${TOPE} caracteres`, { timeout: ESPERA_MISMA_TECLA_MS });
    expect(await lotesAnuncio(page), 'pasado el tope, no se anuncia otra vez').toBe(SIN_LOTES);

    // La vista previa de la última tecla sale 500 ms después: se espera a que llegue a la red antes de soltar la retención.
    await expect
      .poll(() => pausa.pausadasCon(PREVISUALIZACION, ESCRITO_TODO), { message: 'la vista previa de la última tecla llega a la red' })
      .toBeGreaterThan(NINGUNA_LLAMADA);

    // Al soltar las peticiones, la respuesta de la vista previa repinta la vista, pero no vuelve a anunciar.
    await reiniciarLotes(page);
    await pausa.liberar();
    await expect(resultado(page)).toContainText(await ultimoTramo(page).inputValue());
    expect(await lotesAnuncio(page), 'la respuesta de la vista previa no anuncia').toBe(SIN_LOTES);
  });
});

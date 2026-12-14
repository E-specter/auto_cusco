/**
 * Entradas y salidas entre cortes en /cargas (T-NUC-F3, criterios 11 a 18). Contra la API falsa, con
 * datos sinteticos (ningun pagare ni nombre real).
 *
 * Los textos son los de docs/cargas-interfaz.md §2.6; los estados, los de §2.5 y §2.7.
 *
 * Escrita en la fase 1 desde los criterios, sin leer la solucion; ajustada en la fase 2 a los
 * selectores reales de cargas.astro.
 */
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';

import { apiVacia, montarApi, version, type ApiFalsa } from './api-falsa';
import { json } from './apoyo';

const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const ACTIVA = '2026-09-10';
const ANTERIOR = '2026-09-08';
const PREFIJO_API = '/api';
const TITULO = { es: 'Entradas y salidas', en: 'Accounts in and out' } as const;

// Ids de las versiones sintéticas.
const ID_ACTIVA = 7; // la vigente de la fecha activa
const ID_NO_VIGENTE = 8; // otra versión de la fecha activa, sin vigente
const ID_ANTERIOR = 5; // la vigente de la fecha anterior
const NUMERO_VERSION_NO_VIGENTE = 2; // el «Versión 2» de la lista de versiones

// Niveles y columnas de la pantalla.
const NIVEL_SECCION = 2; // los títulos de cada sección son h2
const COLUMNA_PRIMERA_NUMERICA = 1; // la columna 0 es el pagaré; las demás, números
const COLUMNA_SALDO = 2; // pagaré, días de atraso, saldo, cuota

// Recuentos y paginación.
const ENTRAN = 120;
const SALEN = 60;
const ENTRAN_TRAS_CAMBIAR_VIGENTE = 3;
const POR_PAGINA = 50;
const DIGITOS_PAGARE = 18;
const PAGARE_SALIDA_INICIO = 1001;
const PAGARE_ENTRADA_INICIO = 2001;

// Datos sintéticos de cada fila, por lista.
const DIAS_SALIDA = 30;
const DIAS_ENTRADA = 40;
const SALDO_SALIDA = 1111.1;
const SALDO_ENTRADA = 2222.2;
const CUOTA_SALIDA = 11.1;
const CUOTA_ENTRADA = 22.2;

// Estados HTTP de las respuestas falsas.
const ESTADO_OK = 200;
const ESTADO_NO_ENCONTRADO = 404;
const ESTADO_ERROR_SERVIDOR = 500;

// Viewports: escritorio y el minimo de 360.
const ANCHO_ESCRITORIO = 1280;
const ALTO_ESCRITORIO = 900;
const ANCHO_MOVIL = 360;
const ALTO_MOVIL = 800;

// La accion de V-7 en la lista de versiones («Hacer vigente») abre un dialogo cuyo boton de
// confirmacion lleva el mismo texto.
const BOTON_VIGENTE = 'Hacer vigente';

interface Recuento {
  entraron: number;
  salieron: number;
}

interface Respuesta {
  estado: number;
  cuerpo?: unknown;
}

/** Pagares sinteticos y consecutivos a partir de `inicio`, con 18 digitos como en la sabana. */
function pagares(cuantos: number, inicio: number): string[] {
  return Array.from({ length: cuantos }, (_, i) => String(inicio + i).padStart(DIGITOS_PAGARE, '0'));
}

/** Recuentos de cada version: cambiar la vigente de la fecha activa recalcula el panel (V-7). */
const RECUENTO_POR_VERSION: Record<number, Recuento> = {
  [ID_ACTIVA]: { entraron: ENTRAN, salieron: SALEN },
  [ID_NO_VIGENTE]: { entraron: ENTRAN_TRAS_CAMBIAR_VIGENTE, salieron: SALEN },
};

/** La respuesta que daria el backend para esos recuentos, respetando lista, limite y desplazamiento. */
export function respuestaSintetica(url: URL, recuento: Recuento) {
  const lista = url.searchParams.get('lista') ?? 'entraron';
  const limite = Number(url.searchParams.get('limite') ?? POR_PAGINA);
  const desplazamiento = Number(url.searchParams.get('desplazamiento') ?? 0);
  const salieron = lista === 'salieron';
  const origen = salieron
    ? pagares(recuento.salieron, PAGARE_SALIDA_INICIO)
    : pagares(recuento.entraron, PAGARE_ENTRADA_INICIO);
  const filas = origen.slice(desplazamiento, desplazamiento + limite).map((pagare) => ({
    pagare,
    dias_atraso: salieron ? DIAS_SALIDA : DIAS_ENTRADA,
    saldo_capital_pendiente: salieron ? SALDO_SALIDA : SALDO_ENTRADA,
    monto_cuota: salieron ? CUOTA_SALIDA : CUOTA_ENTRADA,
  }));
  return {
    fecha_corte: ACTIVA,
    fecha_anterior: ANTERIOR,
    entraron: recuento.entraron,
    salieron: recuento.salieron,
    lista,
    limite,
    desplazamiento,
    filas,
  };
}

export interface MovimientosFalsos {
  /** GET /cartera/movimientos. Recibe la URL pedida y la versión vigente de la fecha activa. */
  consulta: (url: URL, vigente: number | null) => Respuesta;
  /** GET /cartera/movimientos/archivo. Con estado 200, el archivo sintetico. */
  descarga: (url: URL) => Respuesta;
  /** Si está, la consulta espera a resolverse (para ver el estado de carga). */
  retenerConsulta?: Promise<void>;
  /** Si está, la descarga espera a resolverse. */
  retenerDescarga?: Promise<void>;
  consultas: URL[];
  descargas: URL[];
}

export function movimientosSinteticos(): MovimientosFalsos {
  return {
    consulta: (url, vigente) => ({
      estado: ESTADO_OK,
      cuerpo: respuestaSintetica(url, RECUENTO_POR_VERSION[vigente ?? ID_ACTIVA] ?? RECUENTO_POR_VERSION[ID_ACTIVA]),
    }),
    descarga: () => ({ estado: ESTADO_OK }),
    consultas: [],
    descargas: [],
  };
}

/**
 * Las dos rutas de movimientos, con las respuestas y las esperas de `mov`. Se registra después de
 * `montarApi`: Playwright atiende primero la ruta registrada última, así que esta gana sobre el
 * hook por defecto de la API falsa (`estado.movimientos`), que no puede esperar.
 */
async function montarMovimientos(page: Page, api: ApiFalsa, mov: MovimientosFalsos): Promise<void> {
  const esMovimientos = (url: URL): boolean => url.pathname.startsWith(`${PREFIJO_API}/cartera/movimientos`);
  await page.route(esMovimientos, async (route: Route) => {
    const pedido = route.request();
    if (pedido.method() !== 'GET') return route.fallback();
    const url = new URL(pedido.url());
    const ruta = url.pathname.slice(PREFIJO_API.length);

    if (ruta === '/cartera/movimientos') {
      mov.consultas.push(url);
      if (mov.retenerConsulta) await mov.retenerConsulta;
      const vigente = api.versiones.find((v) => v.fecha_corte === ACTIVA && v.vigente)?.id ?? null;
      const respuesta = mov.consulta(url, vigente);
      return json(route, respuesta.estado, respuesta.cuerpo ?? {});
    }

    mov.descargas.push(url);
    if (mov.retenerDescarga) await mov.retenerDescarga;
    const respuesta = mov.descarga(url);
    if (respuesta.estado !== ESTADO_OK) {
      return json(route, respuesta.estado, respuesta.cuerpo ?? { detail: 'fallo sintetico' });
    }
    const formato = url.searchParams.get('formato');
    return route.fulfill({
      status: ESTADO_OK,
      headers: {
        'content-disposition': `attachment; filename="entradas-salidas-${ACTIVA}-frente-${ANTERIOR}.${formato}"`,
      },
      contentType: 'application/octet-stream',
      body: 'contenido sintetico',
    });
  });
}

interface Opciones {
  mov?: MovimientosFalsos;
  idioma?: 'es' | 'en';
  tema?: 'light' | 'dark';
}

/**
 * Abre /cargas con dos fechas: la activa, con una vigente y otra versión sin vigente, y la anterior.
 * No espera a nada: cada prueba espera lo que necesita antes de interactuar.
 */
async function abrirCargas(page: Page, opciones: Opciones = {}): Promise<ApiFalsa> {
  const mov = opciones.mov ?? movimientosSinteticos();
  const api = apiVacia();
  api.versiones = [
    version({ id: ID_ACTIVA, fecha_corte: ACTIVA, version: 1, vigente: true }),
    version({
      id: ID_NO_VIGENTE,
      fecha_corte: ACTIVA,
      version: NUMERO_VERSION_NO_VIGENTE,
      vigente: false,
      nombre_archivo: 'SABANA_sintetica_v2.xlsx',
    }),
    version({ id: ID_ANTERIOR, fecha_corte: ANTERIOR, version: 1, vigente: true }),
  ];
  await montarApi(page, api);
  await montarMovimientos(page, api, mov);
  if (opciones.idioma || opciones.tema) {
    await page.addInitScript(
      ([tema, idioma]) => localStorage.setItem('app:appearance', JSON.stringify({ theme: tema, language: idioma })),
      [opciones.tema ?? 'light', opciones.idioma ?? 'es'],
    );
  }
  await page.goto('/cargas');
  return api;
}

/** El panel: la sección cuyo título `h2` es «Entradas y salidas» (o su versión en inglés). */
const panel = (page: Page, idioma: 'es' | 'en' = 'es'): Locator =>
  page
    .locator('section')
    .filter({ has: page.getByRole('heading', { level: NIVEL_SECCION, name: TITULO[idioma], exact: true }) })
    .last();

const grupoLista = (p: Locator): Locator => p.getByRole('group', { name: 'Lista que se muestra', exact: true });
const boton = (ambito: Locator, nombre: string): Locator => ambito.getByRole('button', { name: nombre, exact: true });
const primeroDeLaTabla = (p: Locator): Locator => p.locator('tbody tr').first().locator('td').first();
const versionNumero = (page: Page, numero: number): Locator =>
  page.locator('li.version').filter({ has: page.getByText(`Versión ${numero}`, { exact: true }) });

const RUTA_I18N = (idioma: 'es' | 'en'): string => join(process.cwd(), 'src', 'i18n', `${idioma}.json`);
const catalogo = (idioma: 'es' | 'en'): Record<string, string> =>
  JSON.parse(readFileSync(RUTA_I18N(idioma), 'utf8')) as Record<string, string>;

const PAGARES_ENTRAN = pagares(ENTRAN, PAGARE_ENTRADA_INICIO);
const CLAVES_CATALOGO_DE_COLUMNAS = ['campo.pagare', 'campo.dias_atraso', 'campo.saldo_capital_pendiente', 'campo.monto_cuota'];

test.describe('11: el panel después de «Incidencias»', () => {
  test('va después de «Incidencias» y nombra la fecha activa y la anterior', async ({ page }) => {
    await abrirCargas(page);
    const p = panel(page);
    await expect(p).toBeVisible();

    const titulos = (await page.getByRole('heading', { level: NIVEL_SECCION }).allTextContents()).map((t) => t.trim());
    const incidencias = titulos.findIndex((t) => t.includes('Incidencias'));
    expect(incidencias, 'hay un título «Incidencias»').toBeGreaterThanOrEqual(0);
    expect(titulos.indexOf(TITULO.es)).toBeGreaterThan(incidencias);

    // Acepta "Corte del 10 sep 2026 frente al del 8 sep 2026" y rechaza "Corte del 9 sep 2026 frente". Probar: https://regex101.com/?regex=Corte%20del%20.*%5Cb10%5Cb&testString=Corte%20del%2010%20sep%202026%20frente%0ACorte%20del%209%20sep%202026%20frente&flavor=javascript
    await expect(p).toContainText(/Corte del .*\b10\b/);
    // Acepta "frente al del 08 set. 2026" (formatDate pone el día con dos cifras) y "frente al del 8 sep 2026", y rechaza "frente al del 09 set. 2026". Probar: https://regex101.com/?regex=frente%20al%20del%20.*%5Cb0%3F8%5Cb&testString=frente%20al%20del%2008%20set.%202026%0Afrente%20al%20del%209%20set.%202026&flavor=javascript
    await expect(p).toContainText(/frente al del .*\b0?8\b/);
  });
});

test.describe('12: el segmentado y los conteos', () => {
  test('muestra los conteos con «Entraron» elegido, y el hint de la lista', async ({ page }) => {
    await abrirCargas(page);
    const p = panel(page);
    const grupo = grupoLista(p);
    await expect(grupo).toBeVisible();

    await expect(boton(grupo, `Entraron (${ENTRAN})`)).toHaveAttribute('aria-pressed', 'true');
    await expect(boton(grupo, `Salieron (${SALEN})`)).toHaveAttribute('aria-pressed', 'false');
    await expect(p).toContainText('Están en este corte y no estaban en el anterior.');
  });

  test('al elegir «Salieron», su hint nombra la fecha anterior y la tabla cambia', async ({ page }) => {
    await abrirCargas(page);
    const p = panel(page);
    const grupo = grupoLista(p);
    await expect(boton(grupo, `Entraron (${ENTRAN})`)).toBeVisible();

    await boton(grupo, `Salieron (${SALEN})`).click();

    await expect(boton(grupo, `Salieron (${SALEN})`)).toHaveAttribute('aria-pressed', 'true');
    // Acepta "Los datos son los del corte del 08 set. 2026." y "del corte del 8 sep 2026.", y rechaza "del corte del 09 set. 2026.". Probar: https://regex101.com/?regex=Los%20datos%20son%20los%20del%20corte%20del%20.*%5Cb0%3F8%5Cb&testString=Los%20datos%20son%20los%20del%20corte%20del%2008%20set.%202026.%0ALos%20datos%20son%20los%20del%20corte%20del%2009%20set.%202026.&flavor=javascript
    await expect(p).toContainText(/Los datos son los del corte del .*\b0?8\b/);
    // Hay mas salidas que filas por pagina: la pagina muestra POR_PAGINA, y «(60)» sigue siendo el total.
    await expect(p.locator('tbody tr')).toHaveCount(POR_PAGINA);
  });
});

test.describe('13: la tabla', () => {
  test('tiene las cuatro columnas con las etiquetas del catálogo', async ({ page }) => {
    await abrirCargas(page);
    const p = panel(page);
    await expect(p.locator('tbody tr').first()).toBeVisible();

    const es = catalogo('es');
    const etiquetas = CLAVES_CATALOGO_DE_COLUMNAS.map((clave) => es[clave]);
    expect(etiquetas.every((e) => typeof e === 'string' && e.length > 0)).toBe(true);
    expect(await p.getByRole('columnheader').allTextContents()).toEqual(etiquetas);
  });

  test('los números van a la derecha y el pagaré en mono', async ({ page }) => {
    await abrirCargas(page);
    const p = panel(page);
    await expect(primeroDeLaTabla(p)).toHaveText(PAGARES_ENTRAN[0]);

    const celdas = p.locator('tbody tr').first().locator('td');
    expect(await celdas.first().evaluate((el) => getComputedStyle(el).fontFamily.toLowerCase())).toContain('mono');
    const alineaciones = await celdas.evaluateAll((els) => els.map((el) => getComputedStyle(el).textAlign));
    const numericas = alineaciones.slice(COLUMNA_PRIMERA_NUMERICA);
    // `end` es la alineacion logica de `right` en una pagina de izquierda a derecha.
    expect(numericas.every((alineacion) => alineacion === 'right' || alineacion === 'end')).toBe(true);
    await expect(celdas.nth(COLUMNA_PRIMERA_NUMERICA)).toHaveText(String(DIAS_ENTRADA));
    // Acepta "2.222,20" y "2,222.20"; rechaza "222,20". Probar: https://regex101.com/?regex=2%5B.,%5Cs%5D%3F222%5B.,%5D20&testString=2.222,20%0A2,222.20%0A222,20&flavor=javascript
    await expect(celdas.nth(COLUMNA_SALDO)).toHaveText(/2[.,\s]?222[.,]20/);
  });

  test('a 360 la tabla se apila y la pantalla no desborda', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await abrirCargas(page);
    const p = panel(page);
    await expect(p.locator('tbody tr').first()).toBeVisible();

    // Acepta la clase "table table--apilable" y rechaza "table". Probar: https://regex101.com/?regex=table--apilable&testString=table%20table--apilable%0Atable&flavor=javascript
    await expect(p.locator('table')).toHaveClass(/table--apilable/);
    const desborda = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(desborda).toBe(false);
  });
});

test.describe('14: la paginación', () => {
  test('con más de 50 filas, «Siguientes» y «Anteriores» recorren la lista', async ({ page }) => {
    const mov = movimientosSinteticos();
    await abrirCargas(page, { mov });
    const p = panel(page);
    await expect(primeroDeLaTabla(p)).toHaveText(PAGARES_ENTRAN[0]);
    await expect(p.locator('tbody tr')).toHaveCount(POR_PAGINA);

    await boton(p, 'Siguientes').click();

    await expect(primeroDeLaTabla(p)).toHaveText(PAGARES_ENTRAN[POR_PAGINA]);
    expect(mov.consultas.some((u) => u.searchParams.get('desplazamiento') === String(POR_PAGINA))).toBe(true);
    expect(mov.consultas.every((u) => u.searchParams.get('lista') !== 'salieron')).toBe(true);

    await boton(p, 'Anteriores').click();
    await expect(primeroDeLaTabla(p)).toHaveText(PAGARES_ENTRAN[0]);
  });
});

test.describe('15: la vigente', () => {
  test('cambiar la vigente de la fecha activa recalcula el panel', async ({ page }) => {
    await abrirCargas(page);
    const p = panel(page);
    await expect(boton(grupoLista(p), `Entraron (${ENTRAN})`)).toBeVisible();

    await versionNumero(page, NUMERO_VERSION_NO_VIGENTE)
      .getByRole('button', { name: BOTON_VIGENTE, exact: true })
      .click();
    // El dialogo de V-7 pide la confirmacion; el boton de la version queda detras.
    await boton(page.locator('dialog[open]'), BOTON_VIGENTE).click();

    await expect(boton(grupoLista(p), `Entraron (${ENTRAN_TRAS_CAMBIAR_VIGENTE})`)).toBeVisible();
  });

  test('elegir otra versión no vuelve a pedir el panel ni cambia su lista', async ({ page }) => {
    const mov = movimientosSinteticos();
    await abrirCargas(page, { mov });
    const p = panel(page);
    await expect(boton(grupoLista(p), `Entraron (${ENTRAN})`)).toBeVisible();
    const antes = mov.consultas.length;

    await versionNumero(page, NUMERO_VERSION_NO_VIGENTE)
      .getByText(`Versión ${NUMERO_VERSION_NO_VIGENTE}`, { exact: true })
      .click();
    await page.waitForLoadState('networkidle');

    expect(mov.consultas.length).toBe(antes);
    await expect(boton(grupoLista(p), `Entraron (${ENTRAN})`)).toBeVisible();
  });
});

test.describe('16: los estados', () => {
  test('cargando: muestra «Cargando» mientras llega la consulta', async ({ page }) => {
    let liberar = (): void => {};
    const mov = movimientosSinteticos();
    mov.retenerConsulta = new Promise<void>((resolver) => {
      liberar = resolver;
    });
    await abrirCargas(page, { mov });

    await expect(panel(page)).toContainText(catalogo('es')['common.loading']);
    liberar();
    await expect(boton(grupoLista(panel(page)), `Entraron (${ENTRAN})`)).toBeVisible();
  });

  test('sin vigente: solo el aviso, sin lista ni botones de descarga', async ({ page }) => {
    const mov = movimientosSinteticos();
    mov.consulta = () => ({ estado: ESTADO_NO_ENCONTRADO, cuerpo: { detail: 'sin vigente sintetico' } });
    await abrirCargas(page, { mov });

    const p = panel(page);
    await expect(p.locator('.empty')).toContainText(catalogo('es')['console.movimientos.sinVigente']);
    await expect(grupoLista(p)).toHaveCount(0);
    await expect(boton(p, 'Descargar .xlsx')).toHaveCount(0);
    await expect(boton(p, 'Descargar .csv')).toHaveCount(0);
  });

  test('sin anterior: solo el aviso de que no hay corte anterior', async ({ page }) => {
    const mov = movimientosSinteticos();
    mov.consulta = (url) => ({
      estado: ESTADO_OK,
      cuerpo: { ...respuestaSintetica(url, { entraron: 0, salieron: 0 }), fecha_anterior: null },
    });
    await abrirCargas(page, { mov });

    const p = panel(page);
    await expect(p.locator('.empty')).toContainText(catalogo('es')['console.movimientos.sinAnterior']);
    await expect(grupoLista(p)).toHaveCount(0);
  });

  test('lista vacía: el aviso de la lista, con el segmentado y su «(0)»', async ({ page }) => {
    const mov = movimientosSinteticos();
    mov.consulta = (url) => ({ estado: ESTADO_OK, cuerpo: respuestaSintetica(url, { entraron: 0, salieron: SALEN }) });
    await abrirCargas(page, { mov });

    const p = panel(page);
    await expect(boton(grupoLista(p), 'Entraron (0)')).toBeVisible();
    await expect(p.locator('.empty')).toContainText(catalogo('es')['console.movimientos.ningunoEntro']);
  });

  test('lista de salieron vacía: su aviso propio', async ({ page }) => {
    const mov = movimientosSinteticos();
    mov.consulta = (url) => ({ estado: ESTADO_OK, cuerpo: respuestaSintetica(url, { entraron: ENTRAN, salieron: 0 }) });
    await abrirCargas(page, { mov });

    const p = panel(page);
    await expect(boton(grupoLista(p), `Entraron (${ENTRAN})`)).toBeVisible();
    await boton(grupoLista(p), 'Salieron (0)').click();
    await expect(p.locator('.empty')).toContainText(catalogo('es')['console.movimientos.ningunoSalio']);
  });

  test('error al cargar: el error común de los paneles de /cargas', async ({ page }) => {
    const mov = movimientosSinteticos();
    mov.consulta = () => ({ estado: ESTADO_ERROR_SERVIDOR, cuerpo: { detail: 'fallo sintetico' } });
    await abrirCargas(page, { mov });

    // El error comun de los paneles de /cargas es el dialogo de error (showError), con el detalle del servidor.
    await expect(page.locator('dialog[open]').filter({ hasText: 'fallo sintetico' })).toBeVisible();
    await expect(grupoLista(panel(page))).toHaveCount(0);
  });
});

test.describe('17: las descargas', () => {
  test('«Descargar .xlsx» pide el archivo y lo baja con su nombre', async ({ page }) => {
    const mov = movimientosSinteticos();
    await abrirCargas(page, { mov });
    const p = panel(page);
    await expect(boton(grupoLista(p), `Entraron (${ENTRAN})`)).toBeVisible();

    const bajada = page.waitForEvent('download');
    await boton(p, 'Descargar .xlsx').click();

    expect((await bajada).suggestedFilename()).toBe(`entradas-salidas-${ACTIVA}-frente-${ANTERIOR}.xlsx`);
    expect(mov.descargas[mov.descargas.length - 1].searchParams.get('formato')).toBe('xlsx');
  });

  test('«Descargar .csv» pide el archivo en csv y lo baja con su nombre', async ({ page }) => {
    const mov = movimientosSinteticos();
    await abrirCargas(page, { mov });
    const p = panel(page);
    await expect(boton(grupoLista(p), `Entraron (${ENTRAN})`)).toBeVisible();

    const bajada = page.waitForEvent('download');
    await boton(p, 'Descargar .csv').click();

    expect((await bajada).suggestedFilename()).toBe(`entradas-salidas-${ACTIVA}-frente-${ANTERIOR}.csv`);
  });

  test('mientras se genera, el botón lleva data-loading; si falla, el error va bajo los botones', async ({ page }) => {
    let liberar = (): void => {};
    const mov = movimientosSinteticos();
    mov.retenerDescarga = new Promise<void>((resolver) => {
      liberar = resolver;
    });
    mov.descarga = () => ({ estado: ESTADO_ERROR_SERVIDOR, cuerpo: { detail: 'fallo sintetico' } });
    await abrirCargas(page, { mov });
    const p = panel(page);
    await expect(boton(grupoLista(p), `Entraron (${ENTRAN})`)).toBeVisible();

    await boton(p, 'Descargar .xlsx').click();
    await expect(boton(p, 'Descargar .xlsx')).toHaveAttribute('data-loading', 'true');
    liberar();

    const alerta = p.getByRole('alert');
    await expect(alerta).toBeVisible();
    await expect(alerta).not.toBeEmpty();
    // El error va bajo los botones: su caja empieza donde acaban los botones.
    const cajaBoton = await boton(p, 'Descargar .xlsx').boundingBox();
    const cajaAlerta = await alerta.boundingBox();
    expect(cajaAlerta && cajaBoton && cajaAlerta.y >= cajaBoton.y + cajaBoton.height).toBe(true);
  });

  test('con las dos listas vacías, los dos botones quedan inactivos', async ({ page }) => {
    const mov = movimientosSinteticos();
    mov.consulta = (url) => ({ estado: ESTADO_OK, cuerpo: respuestaSintetica(url, { entraron: 0, salieron: 0 }) });
    await abrirCargas(page, { mov });
    const p = panel(page);
    await expect(p.locator('.empty')).toBeVisible();

    await expect(boton(p, 'Descargar .xlsx')).toBeDisabled();
    await expect(boton(p, 'Descargar .csv')).toBeDisabled();
  });
});

test.describe('18: los textos (es y en) y la accesibilidad', () => {
  const TEXTOS: Record<'es' | 'en', Record<string, string>> = {
    es: {
      'console.movimientos.titulo': 'Entradas y salidas',
      'console.movimientos.frente':
        'Corte del {fecha} frente al del {anterior}, los dos con la suma de sus partes vigentes.',
      'console.movimientos.ver': 'Lista que se muestra',
      'console.movimientos.entraron': 'Entraron ({n})',
      'console.movimientos.salieron': 'Salieron ({n})',
      'console.movimientos.entraron.hint':
        'Están en este corte y no estaban en el anterior. Los datos son los de este corte.',
      'console.movimientos.salieron.hint':
        'Estaban en el corte anterior y ya no están. Los datos son los del corte del {anterior}. La sábana no dice por qué salieron.',
      'console.movimientos.ningunoEntro': 'Ningún pagaré entró en este corte.',
      'console.movimientos.ningunoSalio': 'Ningún pagaré salió en este corte.',
      'console.movimientos.sinVigente':
        'Esta fecha no tiene versión vigente, así que no hay entradas ni salidas que calcular.',
      'console.movimientos.sinAnterior': 'No hay un corte anterior con versión vigente para comparar.',
      'console.movimientos.descargarXlsx': 'Descargar .xlsx',
      'console.movimientos.descargarCsv': 'Descargar .csv',
    },
    en: {
      'console.movimientos.titulo': 'Accounts in and out',
      'console.movimientos.frente': '{fecha} cut-off compared with {anterior}, both with the sum of their current parts.',
      'console.movimientos.ver': 'List shown',
      'console.movimientos.entraron': 'Came in ({n})',
      'console.movimientos.salieron': 'Left ({n})',
      'console.movimientos.entraron.hint':
        'In this cut-off and not in the previous one. The data is from this cut-off.',
      'console.movimientos.salieron.hint':
        'In the previous cut-off and no longer here. The data is from the {anterior} cut-off. The source file does not say why they left.',
      'console.movimientos.ningunoEntro': 'No promissory note came in with this cut-off.',
      'console.movimientos.ningunoSalio': 'No promissory note left with this cut-off.',
      'console.movimientos.sinVigente': 'This date has no current version, so there is nothing to compare.',
      'console.movimientos.sinAnterior': 'There is no earlier cut-off with a current version to compare with.',
      'console.movimientos.descargarXlsx': 'Download .xlsx',
      'console.movimientos.descargarCsv': 'Download .csv',
    },
  };

  (['es', 'en'] as const).forEach((idioma) => {
    test(`${idioma}: las 13 claves existen con su texto`, () => {
      const datos = catalogo(idioma);
      Object.entries(TEXTOS[idioma]).forEach(([clave, texto]) => {
        expect(datos[clave], clave).toBe(texto);
      });
    });
  });

  test('no hay claves console.movimientos.* de más, en es ni en en', () => {
    (['es', 'en'] as const).forEach((idioma) => {
      const claves = Object.keys(catalogo(idioma)).filter((c) => c.startsWith('console.movimientos.'));
      expect(claves.sort(), idioma).toEqual(Object.keys(TEXTOS[idioma]).sort());
    });
  });

  test('en: el panel sale en inglés', async ({ page }) => {
    await abrirCargas(page, { idioma: 'en' });

    await expect(panel(page, 'en')).toBeVisible();
    await expect(page.getByRole('heading', { level: NIVEL_SECCION, name: TITULO.en, exact: true })).toBeVisible();
    await expect(panel(page, 'en')).toContainText(`Came in (${ENTRAN})`);
  });

  test.describe('axe con el panel abierto', () => {
    test.use({ reducedMotion: 'reduce' });

    const estados = [
      { nombre: 'claro a 1280', tema: 'light', ancho: ANCHO_ESCRITORIO, alto: ALTO_ESCRITORIO },
      { nombre: 'oscuro a 1280', tema: 'dark', ancho: ANCHO_ESCRITORIO, alto: ALTO_ESCRITORIO },
      { nombre: 'claro a 360, tabla apilada', tema: 'light', ancho: ANCHO_MOVIL, alto: ALTO_MOVIL },
      { nombre: 'oscuro a 360, tabla apilada', tema: 'dark', ancho: ANCHO_MOVIL, alto: ALTO_MOVIL },
    ] as const;

    estados.forEach((estado) => {
      test(`sin violaciones, ${estado.nombre}`, async ({ page }) => {
        await page.setViewportSize({ width: estado.ancho, height: estado.alto });
        await abrirCargas(page, { tema: estado.tema, idioma: 'es' });
        await expect(boton(grupoLista(panel(page)), `Entraron (${ENTRAN})`)).toBeVisible();

        const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
        const resumen = resultado.violations.map(
          (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
        );
        expect(resumen).toEqual([]);
      });
    });
  });
});

/**
 * Apoyo de las pruebas de aceptación de P-5-6 (Cartera y Generar carga): la API falsa de Cartera con los productos que
 * cumplen fijados, las de Generar carga sin definiciones, con dos versiones y con una selección que no aplica, los
 * localizadores de la barra de acción, y las medidas que repiten los specs. No registra pruebas. Datos sintéticos.
 */
import { expect, type Locator, type Page } from '@playwright/test';

import { apiVacia, montarApi, resumenSintetico, seleccionGuardada, version, type ApiFalsa } from './api-falsa';
import { apiDefiniciones, definicionFalsa, manejadorDefiniciones } from './api-falsa-definiciones';
import { manejadorArchivosCarga } from './api-falsa-archivos-carga';
import {
  CANTIDAD,
  DIAS_DEL_FILTRO,
  ID_DEFINICION,
  ID_SELECCION,
  NOMBRE_DEFINICION,
  RUTA_GENERAR,
  TOLERANCIA_PX,
  abrirGenerar,
  conPreviaLista,
  elegirDefinicion,
  fakeGenerar,
  type FakeGenerar,
} from './ux2-apoyo';

// ---- Medidas y datos sintéticos -------------------------------------------------------------------------------

export const RUTA_CARTERA = '/cartera';
/** Productos que cumplen los filtros en la API falsa, y los que cumplen cuando hay un filtro. */
export const CUMPLEN = 5;
export const CUMPLEN_CON_FILTRO = 3;
/** Una cantidad menor que los que cumplen, y otra mayor. */
export const CANTIDAD_MENOR = 2;
export const CANTIDAD_MAYOR = 9;
export const ANCHO_1024 = 1024;
export const ALTO_BAJO = 400;
/** `generar-carga-interfaz.md` §0.7: la barra no pasa de 40vh. */
export const FRACCION_DEL_ALTO = 0.4;
/** Lo que tarda una petición en salir tras un clic. Si en ese tiempo no sale ninguna, el botón no pidió nada. */
export const ESPERA_SIN_PEDIDO_MS = 600;
/** Pulsaciones de Tab: más que los controles de cada pantalla. */
export const PASOS_EDITOR = 24;
/** La versión que la definición de prueba tiene vigente con dos versiones. */
export const VERSIONES_USADA = 2;
export const ID_SELECCION_ROTA = 2;
/** Respuesta correcta de la API falsa. */
export const ESTADO_OK = 200;
export const NOMBRE_SELECCION_ROTA = 'Selección rota';
export const ID_DEFINICION_NUEVA = 1;
export const FECHA_ENVIO_MISMO_DIA = '2026-09-10';
export const FECHA_ENVIO_UN_DIA = '2026-09-11';
export const FECHA_ENVIO_VARIOS = '2026-09-15';
export const FECHA_ENVIO_VALIDA = '2026-09-12';
export const FECHA_ENVIO_ANTERIOR = '2026-09-09';
export const FECHA_CORTE_CAMBIADA = '2026-09-12';
export const NOMBRE_ARCHIVO_JSON = 'sms_preventivo.json';
export const NOMBRE_ARCHIVO_XLSX = 'sms_preventivo.xlsx';
export const PREVIA_RUTA = '/archivos-carga/previsualizacion';
/** El selector de la barra de acción de Generar carga, de la interfaz de `docs/generar-carga-interfaz.md` §0.7. */
export const SELECTOR_BARRA_GENERAR = 'section.acciones--fijas.gc-generar';
/** La barra del resultado de Cartera, bajo 64rem (`cartera-interfaz.md` §0). */
export const SELECTOR_BARRA_CARTERA = 'div.acciones--fijas[data-bajo="64rem"][data-resultado-barra]';

// ---- Cartera --------------------------------------------------------------------------------------------------

/** Cartera con una versión de la fecha de corte, `cumplen` productos que cumplen, y un filtro los deja en `CUMPLEN_CON_FILTRO`. */
export function apiCartera(parcial: Partial<ApiFalsa> = {}): ApiFalsa {
  const api = apiVacia();
  api.versiones = [version()];
  api.resumen = (url) => ({
    estado: ESTADO_OK,
    cuerpo: resumenSintetico(url, url.searchParams.getAll('filtro').length > 0 ? CUMPLEN_CON_FILTRO : CUMPLEN),
  });
  return { ...api, ...parcial };
}

/** La selección guardada sin filtros: el primer filtro que agrega una prueba es el único cambio. */
export const guardadaVacia = () => seleccionGuardada({ id: ID_SELECCION, filtros: [], orden: null, cantidad: null });

export const barraDeResultado = (page: Page): Locator => page.locator(SELECTOR_BARRA_CARTERA);
export const usarEn = (page: Page): Locator => page.getByText('Usar esta selección en:');
export const hintDeGuardar = (page: Page): Locator => page.getByText('Guarda los cambios para usar esta selección en una carga o una campaña.');
export const avisoDeVuelta = (page: Page): Locator => page.locator('[data-volver]');

/** Abre Cartera con su API falsa y espera a que la página tenga su título. */
export async function abrirCartera(page: Page, api: ApiFalsa, ruta: string = RUTA_CARTERA): Promise<void> {
  await montarApi(page, api);
  await page.goto(ruta);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/** Añade un filtro de «Días de atraso» mayor que `DIAS_DEL_FILTRO`, como lo haría la analista. */
export async function agregarFiltroDias(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Agregar filtro' }).click();
  const fila = page.locator('[data-filtros] > .fila').first();
  await fila.getByLabel('Campo').selectOption('dias_atraso');
  await fila.getByLabel('Operador').selectOption('mayor');
  await fila.getByLabel('Valor').fill(String(DIAS_DEL_FILTRO));
}

/** Pone la página en `y` y devuelve la posición de desplazamiento que quedó. */
export const desplazamiento = (page: Page): Promise<number> => page.evaluate(() => window.scrollY);

/**
 * Alto del documento y posición absoluta del título: lo que no debe moverse cuando la barra aparece o se va.
 * La posición absoluta es la de la caja más el desplazamiento, así no depende de dónde esté la página.
 */
export const diseno = (page: Page) =>
  page.evaluate(() => {
    const titulo = document.querySelector('h1');
    const caja = titulo ? titulo.getBoundingClientRect() : null;
    return {
      alto: document.documentElement.scrollHeight,
      titulo: caja ? caja.top + window.scrollY : -1,
    };
  });

/** Si la caja inferior de un elemento cae en el borde inferior de la ventana (su `inset-block-end` es 0). */
export const pegadaAlPie = (loc: Locator): Promise<boolean> =>
  loc.evaluate((el, { tolerancia }: { tolerancia: number }) => Math.abs(el.getBoundingClientRect().bottom - window.innerHeight) <= tolerancia, {
    tolerancia: TOLERANCIA_PX,
  });

/** El alto de la barra de Cartera y de la de Generar carga, medidos en la página. */
export const altoDe = (loc: Locator): Promise<number> => loc.evaluate((el) => el.getBoundingClientRect().height);

/** Ancho del `select` y ancho que pide la opción elegida, ambos en píxeles de caja (con relleno y flecha). */
export interface MedidaOpcion {
  control: number;
  necesario: number;
}

/**
 * Clona el `select` en el mismo sitio, con solo la opción elegida y su ancho intrínseco (`max-content`), que ya incluye
 * el relleno y la flecha. El clon no tiene restricciones de ancho ni se estira en su contenedor, y sale del DOM al terminar.
 */
export const medirOpcionElegida = (select: Locator): Promise<MedidaOpcion> =>
  select.evaluate((el) => {
    const original = el as HTMLSelectElement;
    const clon = original.cloneNode(false) as HTMLSelectElement;
    clon.removeAttribute('id');
    clon.removeAttribute('name');
    clon.append(original.selectedOptions[0].cloneNode(true));
    Object.assign(clon.style, {
      position: 'absolute',
      visibility: 'hidden',
      flex: 'none',
      minInlineSize: 'auto',
      maxInlineSize: 'none',
      inlineSize: 'max-content',
    });
    original.after(clon);
    try {
      return { control: original.getBoundingClientRect().width, necesario: clon.getBoundingClientRect().width };
    } finally {
      clon.remove();
    }
  });

// ---- Generar carga --------------------------------------------------------------------------------------------

export const barraDeGenerar = (page: Page): Locator => page.locator(SELECTOR_BARRA_GENERAR);
export const botonGenerar = (page: Page): Locator => page.getByRole('button', { name: 'Generar y descargar', exact: true });
export const lineaGenerar = (page: Page): Locator => page.locator('#gc-linea');
export const lineaDeEnvio = (page: Page): Locator => page.locator('#gc-envio-linea');
export const campoEnvio = (page: Page): Locator => page.getByLabel('Fecha de envío');
export const campoCorte = (page: Page): Locator => page.getByLabel('Fecha de corte', { exact: true });
export const botonCancelar = (page: Page): Locator => page.getByRole('button', { name: 'Cancelar', exact: true });
export const resultadoDeGenerar = (page: Page): Locator => page.locator('[data-resultado-exito]');
export const errorDeGenerar = (page: Page): Locator => page.locator('[data-resultado-error]');
export const botonDeFormato = (page: Page, nombre: string): Locator => page.getByRole('button', { name: nombre, exact: true });
export const cantidadDeGenerar = (page: Page): Locator => page.getByLabel('Cantidad a generar');

/** Lo que pidió la pantalla de generación: las descargas, y el pedido de vista previa, cada uno con su ruta. */
export const pedidosA = (fake: FakeGenerar, ruta: string) => fake.cargas.pedidos.filter((p) => p.ruta === ruta);


/** Generar carga con definiciones, una selección guardada y sin definiciones guardadas (criterio 9). */
export function fakeSinDefiniciones(): FakeGenerar {
  const fake = fakeGenerar({ conSeleccion: true });
  fake.base.manejadores = [manejadorDefiniciones(apiDefiniciones()), manejadorArchivosCarga(fake.cargas)];
  return fake;
}

/** Una definición con dos versiones: la vigente es la 2, la que dice el éxito (criterio 18). */
export function fakeConDosVersiones(): FakeGenerar {
  const fake = fakeGenerar({ conSeleccion: true });
  const definiciones = apiDefiniciones();
  definiciones.definiciones = [definicionFalsa({ id: ID_DEFINICION, nombre: NOMBRE_DEFINICION, versiones: VERSIONES_USADA })];
  fake.base.manejadores = [manejadorDefiniciones(definiciones), manejadorArchivosCarga(fake.cargas)];
  return fake;
}

/** La selección que no aplica queda en la lista junto a la buena: se corrige eligiendo la buena (criterio 16). */
export function fakeParaMotivos(): FakeGenerar {
  const fake = fakeGenerar({ conSeleccion: true });
  fake.base.selecciones.push(
    seleccionGuardada({
      id: ID_SELECCION_ROTA,
      nombre: NOMBRE_SELECCION_ROTA,
      aplicable: false,
      problemas: [{ parte: 'filtro', expresion: 'campo_retirado:igual:x', detalle: 'El campo no existe' }],
    }),
  );
  return fake;
}

/** Abre Generar carga con la selección 1 y la definición 7 elegidas, y la vista previa lista: todo válido. */
export async function abrirListo(page: Page, fake: FakeGenerar): Promise<void> {
  await abrirGenerar(page, fake, `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);
  await elegirDefinicion(page);
  await conPreviaLista(page);
}

export const CANTIDAD_TEXTO = String(CANTIDAD);

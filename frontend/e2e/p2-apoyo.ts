/**
 * Apoyo de las pruebas de aceptación de P-2 (Piezas de canal): la página de prueba `/pruebas/canal` con su API falsa, el
 * registro de los anuncios de «Antes de crear», las API de MOWA MES, WhatsMKT, Columnas y Cartera que repiten los specs,
 * y las medidas. No registra pruebas. Datos sintéticos: los teléfonos son 900000xxx.
 */
import { expect, type Locator, type Page } from '@playwright/test';

import { apiVacia, montarApi, seleccionGuardada, version, type ApiFalsa } from './api-falsa';
import { apiDefiniciones, manejadorDefiniciones } from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';
import { apiMowaMes, montarApiMowaMes, type ApiFalsaMowaMes } from './api-falsa-mowa-mes';
import { apiWhatsmkt, montarApiWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt } from './api-falsa-whatsmkt-campana';
import { montarSeleccion } from './apoyo-seleccion';
import { textoDe } from './p1-apoyo';
import type { Idioma } from './ux2-apoyo';

// ---- Medidas y datos sintéticos -------------------------------------------------------------------------------

/** La página de prueba del corte. Siempre arranca sin selección elegida: no hace falta ningún parámetro. */
export const RUTA_PRUEBA = '/pruebas/canal';
export const RUTA_COLUMNAS = '/columnas';
export const RUTA_CARTERA = '/cartera';
export const RUTA_GENERAR = '/generar-carga';
export const RUTA_CAMPANA_MOWA = '/mowa-mes/campana';
export const RUTA_CAMPANA_WHATSMKT = '/whatsmkt/campana';

/** Los destinos de los requisitos que faltan en la página de prueba, con su vuelta a la campaña. */
export const ENLACE_SUPERVISORES = '/supervisores?volver=%2Fmowa-mes%2Fcampana';
export const ENLACE_CONFIGURACION = '/mowa-mes/configuracion?volver=%2Fmowa-mes%2Fcampana';

export const ID_PRIMERA = 1;
export const ID_OTRA = 2;
export const NOMBRE_PRIMERA = 'Preventiva top 1000';
export const NOMBRE_OTRA = 'Otra selección';
export const CANTIDAD_PRIMERA = 1000;
export const CANTIDAD_OTRA = 300;
export const FECHA_CORTE = '2026-09-10';
export const CANTIDAD_CAMBIADA = 250;
export const SIN_CANTIDAD = null;

export const DESCRIPCION_PRUEBA = 'Mi campaña de prueba';
export const WHATSAPP_PRUEBA = '900000999';

/** Un número de filas que la página de prueba pinta a la vez: los tres requisitos de «Antes de crear». */
export const REQUISITOS_DE_LA_PRUEBA = 3;

// ---- Textos ----------------------------------------------------------------------------------------------------

/** El enlace de una fila que falta: «Ir a {destino}», con el nombre de la barra. */
export const enlaceDeFila = (idioma: Idioma, claveDestino: string): string =>
  textoDe(idioma, 'canal.antes.ir').replace('{destino}', textoDe(idioma, claveDestino));

// ---- Anuncios de «Antes de crear» ---------------------------------------------------------------------------------

/**
 * Registra en la página, antes de que cargue, cada cambio del texto de la región viva de «Antes de crear». Un cambio
 * que deja el mismo texto no se cuenta, y un texto vacío tampoco. Así un repintado con lo mismo no añade nada, y el
 * primer pintado sí se ve. Va en `addInitScript`: no usa nada de este módulo.
 */
export async function vigilarAnuncios(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const anuncios: string[] = [];
    let ultimo = '';
    Object.defineProperty(window, 'anunciosAntesDeCrear', { value: anuncios });
    const mirar = (): void => {
      const region = document.querySelector<HTMLElement>('[data-antes-de-crear] [role="status"]');
      const texto = region?.textContent?.trim() ?? '';
      if (texto === ultimo) return;
      ultimo = texto;
      if (texto !== '') anuncios.push(texto);
    };
    new MutationObserver(mirar).observe(document, { childList: true, characterData: true, subtree: true });
  });
}

/** Los anuncios registrados hasta ahora, en orden. */
export const leerAnuncios = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { anunciosAntesDeCrear: string[] }).anunciosAntesDeCrear.slice());

// ---- Página de prueba ------------------------------------------------------------------------------------------

export const antesDeCrear = (page: Page): Locator => page.locator('[data-antes-de-crear]');
export const filaDe = (page: Page, texto: string): Locator => antesDeCrear(page).locator('li', { hasText: texto });
export const botonDePrueba = (page: Page, id: string): Locator => page.locator(`[data-prueba="${id}"]`);
export const resumenDeLaLista = (page: Page): Locator => antesDeCrear(page).locator('summary');

/**
 * Repinta la página de prueba con los mismos requisitos sin mover el foco: el clic por DOM no toma el foco, así que lo
 * que tenía el usuario se queda donde estaba.
 */
export const repintarSinFoco = (page: Page): Promise<void> =>
  botonDePrueba(page, 'repintar').evaluate((boton) => {
    (boton as HTMLElement).click();
  });

/** La API falsa del selector de la página de prueba: dos selecciones guardadas, o ninguna. */
export function apiDePrueba(conSelecciones: boolean = true): ApiFalsa {
  const base = apiVacia();
  base.versiones = [version({ fecha_corte: FECHA_CORTE, vigente: true })];
  base.selecciones = conSelecciones
    ? [
        seleccionGuardada({ id: ID_PRIMERA, nombre: NOMBRE_PRIMERA, cantidad: CANTIDAD_PRIMERA }),
        seleccionGuardada({ id: ID_OTRA, nombre: NOMBRE_OTRA, filtros: [], orden: null, cantidad: SIN_CANTIDAD }),
      ]
    : [];
  return base;
}

/** Monta la API y abre la página de prueba (o `ruta`), esperando a que su contenido esté en pantalla. */
export async function montarPrueba(page: Page, ruta: string = RUTA_PRUEBA, conSelecciones: boolean = true): Promise<void> {
  await montarApi(page, apiDePrueba(conSelecciones));
  await page.goto(ruta);
  await expect(page.locator('[data-ruta-prueba]')).toBeVisible();
}

// ---- Medidas de la pantalla ------------------------------------------------------------------------------------

/** Cuántos píxeles de más mide la página por la derecha: 0 si no desborda. */
export const desbordeHorizontal = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// ---- Campaña de MOWA MES, con su borrador ------------------------------------------------------------------------

export interface MundoMowa {
  general: ApiFalsa;
  mowa: ApiFalsaMowaMes;
}

export function mundoMowa(): MundoMowa {
  const general = apiVacia();
  general.versiones = [version({ fecha_corte: FECHA_CORTE, vigente: true })];
  general.selecciones = [
    seleccionGuardada({ id: ID_PRIMERA, nombre: NOMBRE_PRIMERA, cantidad: CANTIDAD_PRIMERA }),
    seleccionGuardada({ id: ID_OTRA, nombre: NOMBRE_OTRA, cantidad: CANTIDAD_OTRA }),
  ];
  return { general, mowa: apiMowaMes() };
}

/** Los `/api/cartera`, `/api/selecciones` y `/api/cargas` son de la falsa general; lo demás, de MOWA MES. */
// Una ruta de la API de Cartera, de selecciones o de cargas: `/api/cartera/...`, `/api/selecciones` (sin barra final), etc.
const RUTA_DE_CARTERA = /^\/api\/(cartera|selecciones|cargas)(\/|$)/;

function soloRutas(page: Page, coincide: (ruta: string) => boolean): Page {
  return {
    // La falsa de MOWA MES fija el reloj de la página en la que se monta: es la misma página.
    clock: page.clock,
    route: (_patron: unknown, manejador: Parameters<Page['route']>[1]) => page.route((url) => coincide(url.pathname), manejador),
  } as unknown as Page;
}

export async function montarAmbas(page: Page, { general, mowa }: MundoMowa): Promise<void> {
  await montarApi(soloRutas(page, (ruta) => RUTA_DE_CARTERA.test(ruta)), general);
  await montarApiMowaMes(soloRutas(page, (ruta) => ruta.startsWith('/api/') && !RUTA_DE_CARTERA.test(ruta)), mowa);
}

export const seleccionDeLaCampana = (page: Page): Locator => page.getByLabel('Selección guardada');
export const campoDescripcion = (page: Page): Locator => page.getByLabel('Descripción de la campaña');
export const campoWhatsapp = (page: Page): Locator => page.getByLabel('WhatsApp de la campaña');
export const casillaKeyword = (page: Page): Locator => page.locator('[data-herramienta-keyword]');
export const enlaceEditarEnCartera = (page: Page): Locator => page.getByRole('link', { name: 'Editar en Cartera', exact: true });
export const enlaceVolverSinGuardar = (page: Page): Locator =>
  page.getByRole('link', { name: 'Volver a la campaña sin guardar', exact: true });
export const avisoVolver = (page: Page): Locator => page.locator('[data-volver]');

/** La campaña de MOWA MES con una selección elegida y unos campos escritos: algo que perder. */
export async function campanaConBorrador(page: Page): Promise<void> {
  await page.goto(RUTA_CAMPANA_MOWA);
  await expect(page.getByRole('heading', { name: 'Campaña de MOWA MES', level: 1 })).toBeVisible();
  await seleccionDeLaCampana(page).selectOption({ label: NOMBRE_PRIMERA });
  await expect(campoDescripcion(page)).toBeVisible();
  await campoDescripcion(page).fill(DESCRIPCION_PRUEBA);
  // La casilla es la del estilo: se pulsa su etiqueta, como lo haría la analista.
  await page.locator('label.choice', { has: casillaKeyword(page) }).click();
  await campoWhatsapp(page).fill(WHATSAPP_PRUEBA);
}

/** El mismo borrador, y después la selección «Toda la cartera del día»: sin selección guardada. */
export async function campanaConBorradorSinSeleccion(page: Page): Promise<void> {
  await campanaConBorrador(page);
  await seleccionDeLaCampana(page).selectOption({ label: textoDe('es', 'selector.guardada.todaLaCartera') });
}

/** Va a Cartera desde «Editar en Cartera»: con el ratón, o enfocando el enlace y pulsando Intro. */
export async function irACarteraPor(page: Page, por: 'raton' | 'intro'): Promise<void> {
  if (por === 'raton') {
    await enlaceEditarEnCartera(page).click();
  } else {
    await enlaceEditarEnCartera(page).focus();
    await page.keyboard.press('Enter');
  }
  await page.waitForURL((url) => url.pathname === RUTA_CARTERA);
  await expect(page.locator('[data-disponibles]')).toBeVisible();
}

/** La campaña de vuelta con lo que se escribió antes de ir a Cartera. */
export async function campanaRestaurada(page: Page): Promise<void> {
  await page.waitForURL((url) => url.pathname === RUTA_CAMPANA_MOWA);
  await expect(campoDescripcion(page)).toHaveValue(DESCRIPCION_PRUEBA);
  await expect(casillaKeyword(page)).toBeChecked();
  await expect(campoWhatsapp(page)).toHaveValue(WHATSAPP_PRUEBA);
}

// ---- Generar carga, Cartera, Columnas y WhatsMKT ----------------------------------------------------------------

/** En Cartera, con una cantidad cambiada y «Guardar cambios» habilitado: la misma edición que usa P-1. */
export async function guardarUnCambioEnCartera(page: Page): Promise<void> {
  await page.getByLabel('Cantidad (primeros n)').fill(String(CANTIDAD_CAMBIADA));
  const guardar = page.getByRole('button', { name: 'Guardar cambios' });
  await expect(guardar).toBeEnabled();
  await guardar.click();
}

/** Cartera con sus API falsas, con la selección 1 guardada: `?seleccion=1` la encuentra, y sin el parámetro sale «Nueva». */
export async function montarCartera(page: Page): Promise<void> {
  const base = apiVacia();
  base.versiones = [version({ fecha_corte: FECHA_CORTE, vigente: true })];
  base.selecciones = [seleccionGuardada({ id: ID_PRIMERA, nombre: NOMBRE_PRIMERA, cantidad: CANTIDAD_PRIMERA })];
  await montarApi(page, base);
}

/** Columnas, con las mismas API falsas que su prueba de vuelta (P-1). */
export async function montarColumnas(page: Page): Promise<void> {
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(apiDefiniciones())];
  await montarApi(page, base);
}

/** WhatsMKT, con su API falsa y una selección guardada: el selector sale y su enlace también. */
export async function montarWhatsmkt(page: Page): Promise<void> {
  await montarApiWhatsmkt(page, apiWhatsmkt());
  await montarCampanaWhatsmkt(page, campanaFalsa());
  await montarSeleccion(page);
  await page.goto(RUTA_CAMPANA_WHATSMKT);
  await expect(page.locator('h1')).toBeVisible();
}

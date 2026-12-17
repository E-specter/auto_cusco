/**
 * Aceptación en pantalla de T-WM-B17, «WhatsMKT usa el WhatsApp de contacto compartido»: los criterios 11 a 16 de
 * `docs/modulos/whatsmkt/cortes/T-WM-B17.md`, escritos desde `docs/whatsmkt-interfaz.md` §0.3 y §5, `docs/herramientas-interfaz.md` §3 y
 * §3.3 y `docs/interfaz-comun.md` §3.4, §3.8 y §4.2.1. Corre contra la API falsa de WhatsMKT, que ya sirve `GET /contacto` desde
 * `contacto.whatsapp`; los mensajes, la campaña y la selección van por sus falsas. Los textos son los de la regla. Todos los valores son
 * inventados y los teléfonos son sintéticos (900000xxx).
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { seleccionGuardada } from './api-falsa';
import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt } from './api-falsa-whatsmkt-campana';
import { mensajesFalsos, montarMensajesWhatsmkt, type MensajesFalsos } from './api-falsa-whatsmkt-mensajes';
import { montarSeleccion, seleccionFalsa } from './apoyo-seleccion';

type Idioma = 'es' | 'en';
type Tema = 'light' | 'dark';

const RUTA_CONFIGURACION = '/whatsmkt/configuracion';
const RUTA_CAMPANA = '/whatsmkt/campana';
const RUTA_CONTACTO = '/contacto';
const RUTA_API_CONTACTO = '/api/contacto';
const SITIO_AJENO = 'https://evil.example';
const BASE = 'http://localhost';
const NUMERO = '900000999';
const ENLACE_WHATSAPP = `https://wa.me/+51${NUMERO}`;
const MARCADOR_WHATSAPP = '[whatsapp]';
const FECHA_DESHABILITADO = '2026-10-01T09:00:00-05:00';
const DEFINICION_POR_DEFECTO = 11;
const TEXTO_PREVENTIVO = 101;
const SELECCION = 1;
const CANTIDAD_PREVENTIVA = 1000;
const NOMBRE_PREVENTIVA = 'Preventiva top 1000';
const VOLVER_CAMPANA = `${RUTA_CAMPANA}?seleccion=${SELECCION}`;
const TOPE_DE_PRUEBA = '4000';
const POSICION_PREVENTIVA = 0;
const ESCRITORIO = 1280;
const MOVIL = 360;
const ALTO = 900;
const ANCHOS = [ESCRITORIO, MOVIL];
const TEMAS: Tema[] = ['light', 'dark'];
const IDIOMAS: Idioma[] = ['es', 'en'];
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const RESPUESTA_ERROR = 500;
const RESPUESTA_OK = 200;
const NINGUNO = 0;
const UNO = 1;
const CAMPANA_DE_MENTIRA = '<!doctype html><title>campana</title><p>campana</p>';

// Los textos de la regla. `sinNumero` es lo que sale en «Así lo verá el cliente» sin número (§5, `whatsmkt.mensaje.sinWhatsapp`).
const TEXTOS = {
  es: {
    seccion: 'Mensaje de cada segmento',
    sinWhatsapp: 'Sin WhatsApp de contacto, los mensajes que usan el enlace de WhatsApp no se pueden enviar. Agrégalo en Datos de contacto.',
    sinNumero: '(sin WhatsApp configurado)',
    contacto: 'Datos de contacto',
    volverContacto: {
      linea: 'Llegaste desde Datos de contacto. Guarda lo que cambies antes de volver: lo que no guardes se pierde.',
      enlace: 'Volver a Datos de contacto',
    },
    volverCampana: {
      linea: 'Llegaste desde la campaña. Guarda cada bloque que cambies antes de volver: lo que no guardes se pierde.',
      enlace: 'Volver a la campaña',
    },
  },
  en: {
    seccion: 'Message of each segment',
    sinWhatsapp: 'Without a contact WhatsApp, messages that use the WhatsApp link cannot be sent. Add it in Contact details.',
    sinNumero: '(no WhatsApp set up)',
    contacto: 'Contact details',
    volverContacto: {
      linea: "You came from Contact details. Save what you change before going back: anything you don't save is lost.",
      enlace: 'Back to Contact details',
    },
    volverCampana: {
      linea: 'You came from the campaign. Save each section you change before going back: anything you do not save is lost.',
      enlace: 'Back to the campaign',
    },
  },
} as const;

const DESCARTAR = {
  titulo: 'Hay cambios sin guardar',
  seguir: 'Seguir editando',
};

interface Apertura {
  ruta: string;
  idioma?: Idioma;
  tema?: Tema;
  ancho?: number;
  ajustar?: (api: ApiFalsaWhatsmkt, mensajes: MensajesFalsos) => void;
  contactoRoto?: boolean;
}

/** La vuelta de un enlace, leída como la lee el navegador: la ruta, el `volver` y el `ir`. */
function destinoDe(href: string | null) {
  const url = new URL(href ?? '', BASE);
  return { ruta: url.pathname, volver: url.searchParams.get('volver'), ir: url.searchParams.get('ir') };
}

/** Sin número compartido: `GET /contacto` responde `null`. */
function sinNumero(api: ApiFalsaWhatsmkt): void {
  api.contacto = { whatsapp: null };
}

/** Los mensajes que llevan el enlace de WhatsApp quedan deshabilitados: el aviso no los cuenta (§0.3, «habilitado»). */
function deshabilitarConEnlace(mensajes: MensajesFalsos): void {
  mensajes.textos.textos
    .filter((texto) => JSON.stringify(texto.versiones).includes(MARCADOR_WHATSAPP))
    .forEach((texto) => {
      texto.deshabilitado_en = FECHA_DESHABILITADO;
    });
}

/** Sin número compartido y con los mensajes que llevan el enlace deshabilitados. */
function sinNumeroYDeshabilitado(api: ApiFalsaWhatsmkt, mensajes: MensajesFalsos): void {
  sinNumero(api);
  deshabilitarConEnlace(mensajes);
}

/** La configuración de una tienda ya puesta: definición por defecto, el preventivo elegido para su segmento y el número compartido. */
function apiConfigurada(): ApiFalsaWhatsmkt {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = DEFINICION_POR_DEFECTO;
  api.contacto = { whatsapp: NUMERO };
  api.segmentos.find((segmento) => segmento.clave === 'preventiva')!.texto_guardado_id = TEXTO_PREVENTIVO;
  return api;
}

const seleccionesFalsas = () =>
  seleccionFalsa({
    selecciones: [seleccionGuardada({ id: SELECCION, nombre: NOMBRE_PREVENTIVA, cantidad: CANTIDAD_PREVENTIVA })],
  });

/** La configuración abierta en la ruta pedida, con el idioma, el tema y el ancho, y la página ya cargada. */
async function abrir(
  page: Page,
  { ruta, idioma = 'es', tema = 'light', ancho = ESCRITORIO, ajustar, contactoRoto = false }: Apertura,
): Promise<ApiFalsaWhatsmkt> {
  await page.setViewportSize({ width: ancho, height: ALTO });
  await page.addInitScript(
    (valor: string) => localStorage.setItem('app:appearance', valor),
    JSON.stringify({ theme: tema, language: idioma }),
  );
  const api = apiConfigurada();
  const mensajes = mensajesFalsos();
  ajustar?.(api, mensajes);
  await montarApiWhatsmkt(page, api);
  await montarMensajesWhatsmkt(page, mensajes, api);
  await page.route(
    (url) => url.pathname === RUTA_CAMPANA,
    (pedido) => pedido.fulfill({ status: RESPUESTA_OK, contentType: 'text/html', body: CAMPANA_DE_MENTIRA }),
  );
  if (contactoRoto) {
    // Registrada después de la falsa, así que contesta primero. Solo el `GET /contacto`; lo demás sigue en la falsa.
    await page.route(
      (url) => url.pathname === RUTA_API_CONTACTO,
      (pedido) => pedido.fulfill({ status: RESPUESTA_ERROR, contentType: 'application/json', body: JSON.stringify({ detail: 'Error sintetico' }) }),
    );
  }
  await page.goto(ruta);
  // Con `GET /contacto` en error el arranque se corta antes de pintar nada: los segmentos no llegan, así que no se espera por ellos.
  if (contactoRoto) return api;
  await expect(page.locator('#wm-definicion')).toBeEnabled();
  await expect(page.locator('[data-segmentos-mensaje] button').nth(POSICION_PREVENTIVA)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#wm-mensajes-segmento-texto')).not.toHaveValue('');
  return api;
}

/** La campaña con el aviso de «Configurar el WhatsApp de contacto» (`sin_whatsapp`) y su selección guardada elegida. */
async function abrirCampana(page: Page): Promise<void> {
  await montarApiWhatsmkt(page, apiConfigurada());
  await montarCampanaWhatsmkt(
    page,
    campanaFalsa({ problemasExtra: [{ codigo: 'sin_whatsapp', detalle: 'Sin WhatsApp', segmento: '1_a_8', parametros: {} }] }),
  );
  await montarSeleccion(page, seleccionesFalsas());
  await page.goto(RUTA_CAMPANA);
  await page.locator('[data-selector-guardada]').selectOption({ label: NOMBRE_PREVENTIVA });
  await expect(page.locator('[data-campana]')).toBeVisible();
}

/** Axe con las reglas WCAG 2 A y AA, como en el resto de la suite. */
async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  expect(resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

// ---- Criterio 11 ------------------------------------------------------------------

test.describe('criterio 11: la configuración no tiene el panel de WhatsApp de contacto', () => {
  test('no hay campo de teléfono, ni encabezado ni botón de WhatsApp de contacto', async ({ page }) => {
    await abrir(page, { ruta: RUTA_CONFIGURACION });

    await expect(page.locator('input[type="tel"]')).toHaveCount(NINGUNO);
    await expect(page.getByRole('heading', { name: 'WhatsApp de contacto', exact: true })).toHaveCount(NINGUNO);
    await expect(page.getByRole('button', { name: 'Guardar WhatsApp', exact: true })).toHaveCount(NINGUNO);
  });

  test('guardar otro bloque no manda whatsapp_contacto', async ({ page }) => {
    const api = await abrir(page, { ruta: RUTA_CONFIGURACION });

    await page.locator('#wm-tope-mensaje').fill(TOPE_DE_PRUEBA);
    await page.getByRole('button', { name: 'Guardar topes', exact: true }).click();

    const guardados = () => api.pedidos.filter((p) => p.metodo === 'PUT' && p.ruta === RUTA_CONFIGURACION);
    await expect.poll(() => guardados().length).toBeGreaterThan(NINGUNO);
    guardados().forEach((pedido) => expect(pedido.cuerpo).not.toHaveProperty('whatsapp_contacto'));
  });

  test('con cambios sin guardar en otro panel, el enlace de vuelta sigue preguntando, y «Seguir editando» se queda', async ({ page }) => {
    await abrir(page, { ruta: `${RUTA_CONFIGURACION}?volver=${encodeURIComponent(VOLVER_CAMPANA)}` });

    await page.locator('#wm-tope-mensaje').fill(TOPE_DE_PRUEBA);
    await page.locator('[data-volver-enlace]').click();

    const dialogo = page.getByRole('dialog', { name: DESCARTAR.titulo });
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: DESCARTAR.seguir, exact: true }).click();
    await expect(dialogo).toBeHidden();
    await expect(page).toHaveURL((url) => url.pathname === RUTA_CONFIGURACION);
    await expect(page.locator('#wm-tope-mensaje')).toHaveValue(TOPE_DE_PRUEBA);
  });
});

// ---- Criterio 12 ------------------------------------------------------------------

test.describe('criterio 12: el aviso sin número, bajo «Mensaje de cada segmento»', () => {
  IDIOMAS.forEach((idioma) => {
    test(`sin número y con un mensaje habilitado con el enlace, el aviso va en su sección y «Datos de contacto» es un enlace real (${idioma})`, async ({
      page,
    }) => {
      await abrir(page, { ruta: RUTA_CONFIGURACION, idioma, ajustar: sinNumero });

      const seccion = page.getByRole('region', { name: TEXTOS[idioma].seccion, exact: true });
      await expect(seccion.getByText(TEXTOS[idioma].sinWhatsapp, { exact: true })).toBeVisible();
      const enlace = seccion.getByRole('link', { name: TEXTOS[idioma].contacto, exact: true });
      await expect(enlace).toHaveCount(UNO);
      await expect.poll(async () => destinoDe(await enlace.getAttribute('href'))).toEqual({
        ruta: RUTA_CONTACTO,
        volver: RUTA_CONFIGURACION,
        ir: null,
      });
    });
  });

  test('con número compartido el aviso no se ve, aunque el mensaje lleve el enlace', async ({ page }) => {
    await abrir(page, { ruta: RUTA_CONFIGURACION });

    await expect(page.getByText(TEXTOS.es.sinWhatsapp, { exact: true })).toBeHidden();
  });

  test('un mensaje deshabilitado con el enlace no cuenta: sin número, el aviso no se ve', async ({ page }) => {
    await abrir(page, { ruta: RUTA_CONFIGURACION, ajustar: sinNumeroYDeshabilitado });

    await expect(page.getByText(TEXTOS.es.sinWhatsapp, { exact: true })).toBeHidden();
  });

  test('cambiar a inglés repinta el aviso con un solo enlace, y no queda {enlace} a la vista', async ({ page }) => {
    await abrir(page, { ruta: RUTA_CONFIGURACION, ajustar: sinNumero });

    await page.locator('button[data-lang="en"]').click();

    const seccion = page.getByRole('region', { name: TEXTOS.en.seccion, exact: true });
    await expect(seccion.getByText(TEXTOS.en.sinWhatsapp, { exact: true })).toBeVisible();
    await expect(seccion.getByRole('link', { name: TEXTOS.en.contacto, exact: true })).toHaveCount(UNO);
    await expect(page.getByText('{enlace}')).toHaveCount(NINGUNO);
  });

  test('con GET /contacto en error, el aviso no afirma que falta el número', async ({ page }) => {
    await abrir(page, { ruta: RUTA_CONFIGURACION, contactoRoto: true });

    // Primero el diálogo de error: así lo oculto se mira con la pantalla ya asentada y no pasa en vacío.
    await expect(page.locator('[data-dialog="error"]')).toBeVisible();
    await expect(page.getByText(TEXTOS.es.sinWhatsapp, { exact: true })).toBeHidden();
    await expect(page.getByText(TEXTOS.es.sinNumero, { exact: true })).toBeHidden();
  });
});

// ---- Criterio 13 ------------------------------------------------------------------

test.describe('criterio 13: «Así lo verá el cliente» usa el número compartido', () => {
  test('con número, la vista previa lleva el enlace con ese número', async ({ page }) => {
    await abrir(page, { ruta: RUTA_CONFIGURACION });

    await expect(page.getByText(ENLACE_WHATSAPP).first()).toBeVisible();
    await expect(page.getByText(TEXTOS.es.sinNumero, { exact: true })).toBeHidden();
  });

  test('sin número, sigue el texto de hoy: «(sin WhatsApp configurado)» y ningún enlace', async ({ page }) => {
    await abrir(page, { ruta: RUTA_CONFIGURACION, ajustar: sinNumero });

    await expect(page.getByText(TEXTOS.es.sinNumero, { exact: true })).toBeVisible();
    await expect(page.getByText('https://wa.me/+51')).toHaveCount(NINGUNO);
  });
});

// ---- Criterio 14 ------------------------------------------------------------------

test.describe('criterio 14: desde la campaña, «Configurar el WhatsApp de contacto» va a Datos de contacto y vuelve', () => {
  test('el enlace va a /contacto y trae de vuelta a la campaña con su selección', async ({ page }) => {
    await abrirCampana(page);

    const enlace = page.getByRole('link', { name: 'Configurar el WhatsApp de contacto', exact: true });
    await expect(enlace).toBeVisible();
    await expect.poll(async () => destinoDe(await enlace.getAttribute('href'))).toEqual({
      ruta: RUTA_CONTACTO,
      volver: VOLVER_CAMPANA,
      ir: null,
    });
  });

  test('desde Datos de contacto, su enlace de vuelta trae a la campaña y su selección elegida', async ({ page }) => {
    await montarApiWhatsmkt(page, apiConfigurada());
    await montarCampanaWhatsmkt(page, campanaFalsa());
    await montarSeleccion(page, seleccionesFalsas());
    await page.goto(`${RUTA_CONTACTO}?volver=${encodeURIComponent(VOLVER_CAMPANA)}`);

    const enlace = page.locator('[data-volver-enlace]');
    await expect(enlace).toBeVisible();
    await expect.poll(async () => new URL((await enlace.getAttribute('href')) ?? '', BASE).pathname).toBe(RUTA_CAMPANA);
    await enlace.click();

    await page.waitForURL((url) => url.pathname === RUTA_CAMPANA);
    await expect(page.locator('[data-campana]')).toBeVisible();
    await expect(page.locator('[data-selector-guardada] option:checked')).toHaveText(NOMBRE_PREVENTIVA);
  });
});

// ---- Criterio 15 ------------------------------------------------------------------

test.describe('criterio 15: el aviso de vuelta según de dónde se llega', () => {
  IDIOMAS.forEach((idioma) => {
    test(`con ?volver=/contacto, se ve el aviso de Datos de contacto y su enlace lleva a /contacto (${idioma})`, async ({ page }) => {
      await abrir(page, { ruta: `${RUTA_CONFIGURACION}?volver=${RUTA_CONTACTO}`, idioma });

      await expect(page.locator('[data-volver]')).toBeVisible();
      await expect(page.locator('[data-volver-linea]')).toHaveText(TEXTOS[idioma].volverContacto.linea);
      await expect(page.locator('[data-volver-enlace]')).toHaveText(TEXTOS[idioma].volverContacto.enlace);
      await expect(page.locator('[data-volver-enlace]')).toHaveAttribute('href', RUTA_CONTACTO);
    });

    test(`con la ruta de la campaña, se ve el aviso de hoy, no el de Datos de contacto (${idioma})`, async ({ page }) => {
      await abrir(page, { ruta: `${RUTA_CONFIGURACION}?volver=${encodeURIComponent(VOLVER_CAMPANA)}`, idioma });

      await expect(page.locator('[data-volver-linea]')).toHaveText(TEXTOS[idioma].volverCampana.linea);
      await expect(page.locator('[data-volver-enlace]')).toHaveText(TEXTOS[idioma].volverCampana.enlace);
    });
  });

  const CASOS_SIN_AVISO = [
    { nombre: 'un sitio ajeno', valor: `${SITIO_AJENO}/contacto` },
    { nombre: 'un prefijo de /contacto', valor: '/contactos' },
  ];

  CASOS_SIN_AVISO.forEach(({ nombre, valor }) => {
    test(`con ${nombre} en volver, no se pinta ningún aviso y no sale ninguna petición a ese sitio`, async ({ page }) => {
      const haciaAjeno: string[] = [];
      page.on('request', (pedido) => {
        if (pedido.url().startsWith(SITIO_AJENO)) haciaAjeno.push(pedido.url());
      });

      await abrir(page, { ruta: `${RUTA_CONFIGURACION}?volver=${encodeURIComponent(valor)}` });

      await expect(page.locator('[data-volver]')).toBeHidden();
      expect(haciaAjeno).toEqual([]);
    });
  });
});

// ---- Criterio 16 ------------------------------------------------------------------

test.describe('criterio 16: axe con el aviso a la vista', () => {
  test.use({ reducedMotion: 'reduce' });

  TEMAS.forEach((tema) => {
    ANCHOS.forEach((ancho) => {
      test(`en ${tema} a ${ancho} px, sin violaciones con el aviso visible`, async ({ page }) => {
        await abrir(page, { ruta: RUTA_CONFIGURACION, tema, ancho, ajustar: sinNumero });

        await expect(page.getByText(TEXTOS.es.sinWhatsapp, { exact: true })).toBeVisible();
        await sinViolaciones(page);
      });
    });
  });
});

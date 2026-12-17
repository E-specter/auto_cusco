/**
 * Salir de la configuración de WhatsMKT con cambios sin guardar (T-WM-F14, docs/interfaz-comun.md §3.8, docs/whatsmkt-interfaz.md §5 «Llegar desde la
 * campaña» y §17.13), end to end against the intercepted API: los dieciséis criterios del corte. Lo que se mira: la pregunta del navegador
 * (`beforeunload`, contada con un escucha de `dialog` que la acepta), el diálogo de siempre (`selector.descartar.*`), la vuelta de cada enlace propio
 * (leída decodificada, y codificada en crudo donde el corte lo pide), el viaje encadenado con las herramientas y Columnas de carga, y el montaje de
 * los mensajes. Las APIs son las falsas de WhatsMKT; los textos son inventados y no hay teléfonos reales.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page, type Route } from '@playwright/test';

import { apiSupervisionCalendario, apiVacia, manejadorSupervisionCalendario, montarApi, seleccionGuardada } from './api-falsa';
import { apiDefiniciones, definicionFalsa, manejadorDefiniciones, plataformaSintetica, type ApiFalsaDefiniciones } from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';
import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt } from './api-falsa-whatsmkt-campana';
import { mensajesFalsos, montarMensajesWhatsmkt, type MensajesFalsos } from './api-falsa-whatsmkt-mensajes';
import { montarSeleccion, seleccionFalsa } from './apoyo-seleccion';

const CONFIGURACION = '/whatsmkt/configuracion';
const CAMPANA = '/whatsmkt/campana';
const SEGUIMIENTO = '/whatsmkt/seguimiento';
const COLUMNAS = '/columnas';
const SUPERVISORES = '/supervisores';
const CALENDARIO = '/calendario';
const CONTACTO = '/contacto';
const DESTINOS_DE_MENTIRA = [CAMPANA, SEGUIMIENTO, COLUMNAS, SUPERVISORES, CALENDARIO, CONTACTO];
const RUTA_API_CONFIGURACION = '/api/whatsmkt/configuracion';
const RUTA_API_TEXTOS = '/api/textos-guardados';
const BASE = 'http://localhost';
const RESPUESTA_OK = 200;
const NINGUNA = 0;
const UNA = 1;
const DOS = 2;
const SIN_PREGUNTAS: string[] = [];
const SOLO_BEFOREUNLOAD = ['beforeunload'];

const SELECCION = 1;
const SELECCION_DE_LA_VUELTA = 7;
const VOLVER_CAMPANA = `${CAMPANA}?seleccion=${SELECCION}`;
const VOLVER_CAMPANA_DE_LA_VUELTA = `${CAMPANA}?seleccion=${SELECCION_DE_LA_VUELTA}`;
const DEFINICION_POR_DEFECTO = 11;
const DEFINICION_OTRA = 12;
const NOMBRE_DEFINICION_OTRA = 'Contactos WhatsMKT con apellido';
// The default one: the messages' and the campaign's fakes answer with it, so the trip's settings and theirs agree (criterio 10).
const DEFINICION_DEL_VIAJE = DEFINICION_POR_DEFECTO;
const MENSAJE_PREVENTIVO = 102;
const MENSAJE_1_A_8 = 103;
const MENSAJE_CON_COMPUESTA = 101;
// The first text the first panel opens: the list is sorted by name, and «Aviso de pago» comes first; its first tramo is «Hola ».
const PRIMER_TEXTO_DEL_PANEL = 104;
const PRIMER_TRAMO_DEL_PANEL = 'Hola ';
const NOMBRE_MENSAJE_PREVENTIVO = 'Tramo 2 inicial';
const NOMBRE_MENSAJE_1_A_8 = 'Oferta de octubre';
const TOPE_ORIGINAL = '4096';
const TOPE_NUEVO = '4000';
const HORA_ORIGINAL = '08:00';
const HORA_NUEVA = '08:30';
const PLANTILLA_NUEVA = 'CUZCO_Vencida ({segmento}) whatsapp {fecha_corte} v2';
const TEXTO_EDITADO = 'Escrito a mano';
const ETIQUETA_COMPUESTA = 'Pago mínimo';
const ETIQUETA_CUOTA = 'Monto de la cuota';
// The column the summary names for the new variable: the same as whatsmkt-guardado.spec.ts uses.
const COLUMNA_CUOTA = 4;
// The macro of the compound column, as the editor names its pill (docs/whatsmkt-interfaz.md §5.1): its label, then «macro N», where N is the
// pill's place in the message (the second macro of the text), not the column's. Same numbering as whatsmkt-guardado.spec.ts.
const PILDORA_COMPUESTA = /^Pago mínimo, macro 2\./;
const TEXTO_CON_COMPUESTA = 'Hola [$MACRO1$], paga [$MACRO3$]. INFO por [whatsapp]';
const CAMBIO_SIN_GUARDAR = 'Hay cambios sin guardar';
const SEGUIR_EDITANDO = 'Seguir editando';
const DESCARTAR_CAMBIOS = 'Descartar cambios';
const ENLACE_COLUMNAS = 'Editar en Columnas de carga';
const ENLACE_DE_LA_FILA = 'Editar en la configuración';
const CAMPANA_DE_MENTIRA = '<!doctype html><title>destino</title><p>destino</p>';

const ANCHO_ESCRITORIO = 1280;
const ANCHO_MOVIL = 360;
const ALTO = 900;
const ANCHOS: ReadonlyArray<readonly [string, number]> = [
  ['360 px', ANCHO_MOVIL],
  ['1280 px', ANCHO_ESCRITORIO],
];
const TEMAS: ReadonlyArray<readonly [string, string]> = [
  ['claro', 'light'],
  ['oscuro', 'dark'],
];
const REGLAS_AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const MODIFICADORES: Array<'Control' | 'Shift' | 'Alt' | 'Meta'> = ['Control', 'Shift', 'Alt', 'Meta'];
const INVALIDOS = ['//evil.com', 'https://evil.com/whatsmkt/', 'javascript:alert(1)', '/cartera', '/whatsmkt/../cartera'];

const CLAVES_DE_SEGMENTO = ['preventiva', '1_a_8', '9_a_30', '31_a_60', '61_a_90', '91_a_120'] as const;
type ClaveDeSegmento = (typeof CLAVES_DE_SEGMENTO)[number];

type Enlace = (page: Page) => Locator;

// ---- Localizadores ------------------------------------------------------------------------------

const segmentos = (page: Page) => page.locator('#wm-mensajes-segmento');
const globales = (page: Page) => page.locator('#wm-globales');
const editor = (page: Page) => page.locator('#wm-msg-segmento-editor');
const tramo = (page: Page, indice: number) => editor(page).locator(`[data-tramo="${indice}"]`);
const botonesDeSegmento = (page: Page) => page.locator('[data-segmentos-mensaje] button');
const botonDeSegmento = (page: Page, nombre: string) => page.locator('[data-segmentos-mensaje]').getByRole('button', { name: nombre, exact: true });
const selectDeSegmento = (page: Page) => segmentos(page).locator('[data-textos-select]');
const vinculo = (page: Page) => page.locator('[data-vinculo-texto]');
const guardarSegmento = (page: Page) => segmentos(page).locator('[data-textos-guardar]');
const pildoraCompuesta = (page: Page) => editor(page).locator('[data-linea]').getByRole('button', { name: PILDORA_COMPUESTA });
const enlaceDelPanelDeCompuesta = (page: Page) => editor(page).getByRole('link', { name: ENLACE_COLUMNAS, exact: true });
const dialogoDescartar = (page: Page) => page.getByRole('dialog', { name: CAMBIO_SIN_GUARDAR, exact: true });
const dialogoResumen = (page: Page) => page.locator('[data-guardado-resumen]');
const enlaceAviso = (page: Page) => page.locator('[data-volver-enlace]');
const avisoDeVolver = (page: Page) => page.locator('[data-volver]');
const herramienta = (page: Page, nombre: string) => page.locator('[data-herramientas]').getByRole('link', { name: nombre, exact: true });
const enlacePanel: Enlace = (page) => page.locator('section:has(#wm-definicion)').locator('a[data-columnas]');
const enlaceContacto: Enlace = (page) => page.locator('[data-sin-whatsapp]').getByRole('link');
const campoTope = (page: Page) => page.locator('#wm-tope-mensaje');

// ---- Datos ---------------------------------------------------------------------------------------

/** The configuration of a screen already set up: the default definition, and two segments with a message of their own (not the first of the list). */
function apiConfigurada(): ApiFalsaWhatsmkt {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = DEFINICION_POR_DEFECTO;
  api.segmentos.find((s) => s.clave === 'preventiva')!.texto_guardado_id = MENSAJE_PREVENTIVO;
  api.segmentos.find((s) => s.clave === '1_a_8')!.texto_guardado_id = MENSAJE_1_A_8;
  return api;
}

/** Two saved selections: the first one is «Preventiva top 1000», the one the campaign starts with. */
const seleccionesFalsas = () =>
  seleccionFalsa({
    selecciones: [
      seleccionGuardada({ id: SELECCION, nombre: 'Preventiva top 1000', cantidad: 1000 }),
      seleccionGuardada({ id: SELECCION + DOS, nombre: 'Mora alta', cantidad: 500 }),
    ],
  });

// ---- Consultas y lectura de enlaces ----------------------------------------------------------------

const volverA = (ruta: string) => `volver=${encodeURIComponent(ruta)}`;
const irA = (destino: string) => `ir=${encodeURIComponent(destino)}`;

/** The way back of a link, read as the browser reads it: its `volver`, decoded once. */
function volverDe(href: string | null): string | null {
  return new URL(href ?? '', BASE).searchParams.get('volver');
}

/**
 * The way back that goes through the settings (criterio 9): the settings' own `volver`, and the campaign's inside it, read decoded. `claves`
 * lists the parameters the settings' way back carries: only `volver` (criterio 11 leaves out `definicion` and `version`).
 */
function vueltaCompleta(href: string | null) {
  const configuracion = new URL(volverDe(href) ?? '', BASE);
  const campana = new URL(configuracion.searchParams.get('volver') ?? '', BASE);
  return {
    ruta: configuracion.pathname,
    claves: Array.from(configuracion.searchParams.keys()),
    campana: campana.pathname,
    seleccion: campana.searchParams.get('seleccion'),
  };
}

// ---- Montaje y acciones ----------------------------------------------------------------------------

/** Counts the native dialogs of the page (the browser's `beforeunload` among them) and accepts them, so the page can leave. */
function contarPreguntasDelNavegador(page: Page): string[] {
  const tipos: string[] = [];
  page.on('dialog', (dialogo) => {
    tipos.push(dialogo.type());
    void dialogo.accept();
  });
  return tipos;
}

/** A promise the test releases on purpose: a request held until the analyst has typed. */
function diferido(): { promesa: Promise<void>; soltar: () => void } {
  let soltar: () => void = () => undefined;
  const promesa = new Promise<void>((resolver) => {
    soltar = resolver;
  });
  return { promesa, soltar: () => soltar() };
}

/** Whether the first panel of messages is up: it marks itself once its own list and its first text are on screen. */
const primerPanelMontado = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.getElementById('wm-mensajes-segmento')?.dataset.montado === 'true').catch(() => false);

/** The destinations of the links answer with a bare page: the page under test is the settings, not where the link goes. */
async function destinosDeMentira(page: Page): Promise<void> {
  await page.route(
    (url) => DESTINOS_DE_MENTIRA.includes(url.pathname),
    (ruta: Route) => ruta.fulfill({ status: RESPUESTA_OK, contentType: 'text/html', body: CAMPANA_DE_MENTIRA }),
  );
}

/** The bar's link to Seguimiento sits in the WhatsMKT dropdown: the bar opens first, as the navigation spec does. */
async function irASeguimientoDesdeLaBarra(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'WhatsMKT' }).click();
  await page.getByRole('link', { name: 'WhatsMKT: seguimiento', exact: true }).click();
}

async function abrirConfiguracion(
  page: Page,
  busqueda = '',
  segmento: ClaveDeSegmento = 'preventiva',
  api: ApiFalsaWhatsmkt = apiConfigurada(),
  mensajes: MensajesFalsos = mensajesFalsos(),
): Promise<ApiFalsaWhatsmkt> {
  await montarApiWhatsmkt(page, api);
  await montarMensajesWhatsmkt(page, mensajes, api);
  await page.goto(`${CONFIGURACION}${busqueda}`);
  await expect(page.locator('#wm-definicion')).toBeEnabled();
  // Both panels have mounted: the page knows now whether a change is there, and the segment's message is the one it opens.
  await expect(segmentos(page)).toHaveAttribute('data-montado', 'true');
  await expect(globales(page)).toHaveAttribute('data-montado', 'true');
  const posicion = CLAVES_DE_SEGMENTO.indexOf(segmento);
  await expect(botonesDeSegmento(page).nth(posicion)).toHaveAttribute('aria-pressed', 'true');
  await expect(selectDeSegmento(page)).not.toHaveValue('');
  return api;
}

async function abrirCampana(page: Page, api: ApiFalsaWhatsmkt = apiConfigurada()): Promise<void> {
  await montarApiWhatsmkt(page, api);
  await montarCampanaWhatsmkt(page, campanaFalsa());
  await montarSeleccion(page, seleccionesFalsas());
  await page.goto(CAMPANA);
  // By its attribute, not by its label, so it also works in English.
  await page.locator('[data-selector-guardada]').selectOption({ label: 'Preventiva top 1000' });
  await expect(page.locator('[data-campana]')).toBeVisible();
}

/** The campaign, its row of the preventive segment, and the settings it opens (with the campaign's way back and `ir`). */
async function irDeLaCampanaALaConfiguracion(page: Page, api: ApiFalsaWhatsmkt = apiConfigurada()): Promise<void> {
  await abrirCampana(page, api);
  await page.locator('tr[data-segmento="preventiva"]').getByRole('link', { name: ENLACE_DE_LA_FILA, exact: true }).click();
  await page.waitForURL((url) => url.pathname === CONFIGURACION);
  await expect(page.locator('#wm-definicion')).toBeEnabled();
  await expect(segmentos(page)).toHaveAttribute('data-montado', 'true');
}

/** The settings save one block with its own button: a PUT of the configuration, awaited, so the next step sees what was saved. */
async function guardarBloque(page: Page, boton: string): Promise<void> {
  const guardado = page.waitForResponse(
    (respuesta) => respuesta.request().method() === 'PUT' && new URL(respuesta.url()).pathname === RUTA_API_CONFIGURACION,
  );
  await page.getByRole('button', { name: boton, exact: true }).click();
  await guardado;
}

/** A change to the default definition's select that is not the saved one (it is not saved). */
const elegirOtraDefinicion = (page: Page) => page.locator('#wm-definicion').selectOption({ label: NOMBRE_DEFINICION_OTRA });

/** Adds a variable of the portfolio at the end of the segment's message, as the editor's search offers it. */
async function agregarVariable(page: Page, etiqueta: string): Promise<void> {
  await editor(page).locator('[data-tramo]').last().click();
  await page.keyboard.press('End');
  await page.keyboard.type(` [@${etiqueta}`);
  await editor(page).getByRole('listbox').getByRole('option').filter({ hasNotText: 'MACRO' }).first().click();
}

/** The settings with the message of the preventive segment being a compound macro (a column with no variable of its own), its pill open. */
async function abrirConCompuesta(page: Page): Promise<void> {
  const api = apiConfigurada();
  api.segmentos.find((s) => s.clave === 'preventiva')!.texto_guardado_id = MENSAJE_CON_COMPUESTA;
  const mensajes = mensajesFalsos();
  mensajes.definicion.columnas.push({ etiqueta: ETIQUETA_COMPUESTA, pieza: null });
  const texto = mensajes.textos.textos.find((t) => t.id === MENSAJE_CON_COMPUESTA)!;
  texto.versiones[texto.versiones.length - UNA].contenido = { texto: TEXTO_CON_COMPUESTA };
  await abrirConfiguracion(page, '', 'preventiva', api, mensajes);
  await pildoraCompuesta(page).click();
  await expect(enlaceDelPanelDeCompuesta(page)).toBeVisible();
}

/**
 * The summary of saving the preventive message with a new column that the definition does not take (400, `definicion_invalida`): the only
 * state where the summary shows its link «Editar en Columnas de carga» (`mostrarInvalida` in whatsmkt-mensajes-guardado.ts).
 */
async function abrirResumen(page: Page): Promise<void> {
  const mensajes = mensajesFalsos();
  mensajes.guiones.resumen.push({
    estado: 400,
    cuerpo: {
      detail: 'La definición con sus columnas nuevas no vale.',
      codigo: 'definicion_invalida',
      problemas: [{ codigo: 'referencia_vacia', detalle: 'La columna nueva no tiene una referencia.', ubicacion: null, nombre: null, columna: COLUMNA_CUOTA, segmento: null, campo: null }],
      definicion_guardada: null,
    },
  });
  await abrirConfiguracion(page, '', 'preventiva', apiConfigurada(), mensajes);
  await agregarVariable(page, ETIQUETA_CUOTA);
  await guardarSegmento(page).click();
  await expect(dialogoResumen(page)).toBeVisible();
}

/** The Columnas de carga fake for the trip: the platform of WhatsMKT and one definition of it, the one the settings have as the default. */
function viajeDefiniciones(): { whatsmkt: ApiFalsaWhatsmkt; definiciones: ApiFalsaDefiniciones } {
  const whatsmkt = apiWhatsmkt();
  whatsmkt.configuracion.definicion_defecto_id = DEFINICION_DEL_VIAJE;
  const definiciones = apiDefiniciones();
  definiciones.plataformas = [
    plataformaSintetica({
      clave: 'whatsmkt',
      etiqueta: 'WhatsMKT',
      columnas_fijas: [{ posicion: 1, nombre: 'telefono', contenido_por_defecto: '[@telefono]', tipo: 'texto', celda_texto: false, contenido_editable: true }],
    }),
  ];
  definiciones.definiciones.push(definicionFalsa({ id: DEFINICION_DEL_VIAJE, nombre: 'Contactos WhatsMKT', plataforma: 'whatsmkt' }));
  return { whatsmkt, definiciones };
}

/**
 * The fakes of the campaign and the settings. Playwright consults the route registered last first, and the WhatsMKT fake answers 404 to
 * every API path it does not know, so the fakes of the tools are registered after the settings are on screen (see `montarDefinicionesColumnas`).
 */
async function montarViajeConColumnas(page: Page, whatsmkt: ApiFalsaWhatsmkt): Promise<void> {
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia())];
  await montarApi(page, base);
  await montarApiWhatsmkt(page, whatsmkt);
  await montarMensajesWhatsmkt(page, mensajesFalsos());
  await montarCampanaWhatsmkt(page, campanaFalsa());
  await montarSeleccion(page, seleccionesFalsas());
}

/** The fake of the definitions of Columnas de carga, registered after the settings: it answers first; anything else goes on to the fakes below. */
async function montarDefinicionesColumnas(page: Page, definiciones: ApiFalsaDefiniciones): Promise<void> {
  const manejar = manejadorDefiniciones(definiciones);
  await page.route('**/api/definiciones-columnas**', async (ruta) => {
    const url = new URL(ruta.request().url());
    const handled = await manejar(ruta, url.pathname.replace(/^\/api/, ''), ruta.request().method(), url);
    if (!handled) await ruta.fallback();
  });
}

/** The fake of Supervisores and Calendario, by their own API paths only: the WhatsMKT routes keep answering the rest. */
async function montarSupervisionCalendario(page: Page): Promise<void> {
  const estado = apiSupervisionCalendario();
  const manejar = manejadorSupervisionCalendario(estado);
  await page.route(
    (url) => url.pathname.startsWith('/api/supervisores') || url.pathname.startsWith('/api/calendario'),
    async (ruta) => {
      const url = new URL(ruta.request().url());
      const handled = await manejar(ruta, url.pathname.replace(/^\/api/, ''), ruta.request().method(), url);
      if (!handled) await ruta.fallback();
    },
  );
}

// ---- Los dieciséis criterios ----------------------------------------------------------------------

/** Changes that make the page ask: each one is a change in a block of the settings, made by typing or choosing, never saved. */
const BLOQUES_CON_CAMBIO: ReadonlyArray<{ bloque: string; cambiar: (page: Page) => Promise<unknown> }> = [
  { bloque: 'los horarios', cambiar: (page) => page.locator('#wm-h1-inicio').fill(HORA_NUEVA) },
  { bloque: 'la plantilla del nombre', cambiar: (page) => page.locator('#wm-plantilla').fill(PLANTILLA_NUEVA) },
  { bloque: 'la definición por defecto', cambiar: elegirOtraDefinicion },
  { bloque: 'los topes', cambiar: (page) => campoTope(page).fill(TOPE_NUEVO) },
  { bloque: 'el mensaje de un segmento', cambiar: (page) => tramo(page, 0).fill(TEXTO_EDITADO) },
  // The global panel opens its saved text, whose name is not editable: the change is in its message (its editor, as the mensajes spec edits it).
  { bloque: 'el mensaje global', cambiar: (page) => page.locator('#wm-msg-global-editor [data-tramo="0"]').fill(TEXTO_EDITADO) },
];

/** Each block saved with its own button: after saving it, the page must not ask any more (criterio 2). */
const BLOQUES_GUARDADOS: ReadonlyArray<{ bloque: string; cambiar: (page: Page) => Promise<unknown>; boton: string }> = [
  { bloque: 'los horarios', cambiar: (page) => page.locator('#wm-h1-inicio').fill(HORA_NUEVA), boton: 'Guardar horarios' },
  { bloque: 'la plantilla del nombre', cambiar: (page) => page.locator('#wm-plantilla').fill(PLANTILLA_NUEVA), boton: 'Guardar nombre' },
  { bloque: 'la definición por defecto', cambiar: elegirOtraDefinicion, boton: 'Guardar definición' },
  { bloque: 'los topes', cambiar: (page) => campoTope(page).fill(TOPE_NUEVO), boton: 'Guardar topes' },
];

/** The links of the screen that leave it with the dialog of saving (criterios 3 to 5): the way back, Archivo de carga and the three tools, and Datos de contacto. */
const ENLACES_PROPIOS: ReadonlyArray<{ nombre: string; enlace: Enlace; destino: string }> = [
  { nombre: 'el aviso «Volver a la campaña»', enlace: enlaceAviso, destino: CAMPANA },
  { nombre: '«Editar en Columnas de carga» del panel Archivo de carga', enlace: enlacePanel, destino: COLUMNAS },
  { nombre: '«Columnas de carga» de las herramientas', enlace: (page) => herramienta(page, 'Columnas de carga'), destino: COLUMNAS },
  { nombre: '«Supervisores» de las herramientas', enlace: (page) => herramienta(page, 'Supervisores'), destino: SUPERVISORES },
  { nombre: '«Calendario laboral» de las herramientas', enlace: (page) => herramienta(page, 'Calendario laboral'), destino: CALENDARIO },
  { nombre: '«Datos de contacto» del aviso sin WhatsApp', enlace: enlaceContacto, destino: CONTACTO },
];

test.describe('criterio 1: con un cambio sin guardar, recargar pregunta el navegador', () => {
  BLOQUES_CON_CAMBIO.forEach(({ bloque, cambiar }) => {
    test(`con un cambio sin guardar en ${bloque}, recargar dispara beforeunload`, async ({ page }) => {
      await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
      await cambiar(page);
      const preguntas = contarPreguntasDelNavegador(page);

      await page.reload();

      expect(preguntas, `preguntas del navegador con un cambio en ${bloque}`).toEqual(SOLO_BEFOREUNLOAD);
    });
  });

  test('con un cambio sin guardar, un enlace de la barra de navegación también pregunta, y llega a su destino', async ({ page }) => {
    await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
    await destinosDeMentira(page);
    await campoTope(page).fill(TOPE_NUEVO);
    const preguntas = contarPreguntasDelNavegador(page);

    await irASeguimientoDesdeLaBarra(page);

    await page.waitForURL((url) => url.pathname === SEGUIMIENTO);
    expect(preguntas, 'preguntas del navegador por el enlace de la barra').toEqual(SOLO_BEFOREUNLOAD);
  });
});

test.describe('criterio 2: sin cambios, o con el bloque ya guardado, no preguntan', () => {
  test('sin cambios, recargar y un enlace de la barra no preguntan, y el enlace llega a su destino', async ({ page }) => {
    await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
    await destinosDeMentira(page);
    const preguntas = contarPreguntasDelNavegador(page);

    await page.reload();
    await expect(page.locator('#wm-definicion')).toBeEnabled();
    await irASeguimientoDesdeLaBarra(page);

    await page.waitForURL((url) => url.pathname === SEGUIMIENTO);
    expect(preguntas, 'preguntas del navegador sin cambios').toEqual(SIN_PREGUNTAS);
  });

  BLOQUES_GUARDADOS.forEach(({ bloque, cambiar, boton }) => {
    test(`tras cambiar y guardar ${bloque}, recargar no pregunta`, async ({ page }) => {
      await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
      await cambiar(page);
      await guardarBloque(page, boton);
      const preguntas = contarPreguntasDelNavegador(page);

      await page.reload();

      expect(preguntas, `preguntas del navegador tras guardar ${bloque}`).toEqual(SIN_PREGUNTAS);
    });
  });

  test('si el valor de los topes vuelve a mano al que está guardado, recargar no pregunta', async ({ page }) => {
    await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
    await campoTope(page).fill(TOPE_NUEVO);
    await campoTope(page).fill(TOPE_ORIGINAL);
    const preguntas = contarPreguntasDelNavegador(page);

    await page.reload();

    expect(preguntas, 'preguntas del navegador con el valor de vuelta').toEqual(SIN_PREGUNTAS);
  });

  test('si el horario vuelve a mano al que está guardado, recargar no pregunta', async ({ page }) => {
    await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
    await page.locator('#wm-h1-inicio').fill(HORA_NUEVA);
    await page.locator('#wm-h1-inicio').fill(HORA_ORIGINAL);
    const preguntas = contarPreguntasDelNavegador(page);

    await page.reload();

    expect(preguntas, 'preguntas del navegador con el horario de vuelta').toEqual(SIN_PREGUNTAS);
  });
});

test.describe('criterio 3: con cambios, cada enlace propio abre el diálogo', () => {
  ENLACES_PROPIOS.forEach(({ nombre, enlace }) => {
    test(`con un cambio, ${nombre} abre el diálogo; «Seguir editando» se queda con el cambio y el foco en el enlace`, async ({ page }) => {
      await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
      await campoTope(page).fill(TOPE_NUEVO);

      await enlace(page).click();

      await expect(dialogoDescartar(page)).toBeVisible();
      await dialogoDescartar(page).getByRole('button', { name: SEGUIR_EDITANDO, exact: true }).click();
      await expect(dialogoDescartar(page)).toBeHidden();
      await expect(page).toHaveURL((url) => url.pathname === CONFIGURACION);
      await expect(campoTope(page)).toHaveValue(TOPE_NUEVO);
      await expect(enlace(page)).toBeFocused();
    });
  });

  test('con un cambio, el resumen de un mensaje abre el diálogo por su enlace a Columnas; «Seguir editando» deja el foco en «Guardar» (§17.13)', async ({ page }) => {
    await abrirResumen(page);
    await dialogoResumen(page).getByRole('link', { name: ENLACE_COLUMNAS, exact: true }).click();

    await expect(dialogoResumen(page)).toBeHidden();
    await expect(dialogoDescartar(page)).toBeVisible();
    await dialogoDescartar(page).getByRole('button', { name: SEGUIR_EDITANDO, exact: true }).click();
    await expect(dialogoDescartar(page)).toBeHidden();
    await expect(guardarSegmento(page)).toBeFocused();
  });

  test('con un cambio, el enlace del panel de una macro compuesta abre el diálogo; «Seguir editando» devuelve el foco a ese enlace', async ({ page }) => {
    await abrirConCompuesta(page);
    await campoTope(page).fill(TOPE_NUEVO);

    await enlaceDelPanelDeCompuesta(page).click();

    await expect(dialogoDescartar(page)).toBeVisible();
    await dialogoDescartar(page).getByRole('button', { name: SEGUIR_EDITANDO, exact: true }).click();
    await expect(dialogoDescartar(page)).toBeHidden();
    await expect(enlaceDelPanelDeCompuesta(page)).toBeFocused();
  });
});

test.describe('criterio 4: «Descartar cambios» sale al destino sin una segunda pregunta del navegador', () => {
  ENLACES_PROPIOS.forEach(({ nombre, enlace, destino }) => {
    test(`con un cambio, «Descartar cambios» desde ${nombre} sale a su destino sin beforeunload`, async ({ page }) => {
      await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
      await destinosDeMentira(page);
      await campoTope(page).fill(TOPE_NUEVO);
      const preguntas = contarPreguntasDelNavegador(page);

      await enlace(page).click();
      await dialogoDescartar(page).getByRole('button', { name: DESCARTAR_CAMBIOS, exact: true }).click();

      await page.waitForURL((url) => url.pathname === destino);
      expect(preguntas, `preguntas del navegador al descartar desde ${nombre}`).toEqual(SIN_PREGUNTAS);
    });
  });
});

test.describe('criterio 5: sin cambios, cada enlace propio sale directo', () => {
  ENLACES_PROPIOS.forEach(({ nombre, enlace, destino }) => {
    test(`sin cambios, ${nombre} sale directo a su destino, sin diálogo ni beforeunload`, async ({ page }) => {
      await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
      await destinosDeMentira(page);
      const preguntas = contarPreguntasDelNavegador(page);

      await enlace(page).click();

      await page.waitForURL((url) => url.pathname === destino);
      await expect(dialogoDescartar(page)).toHaveCount(NINGUNA);
      expect(preguntas, `preguntas del navegador sin cambios desde ${nombre}`).toEqual(SIN_PREGUNTAS);
    });
  });

  test('sin cambios, el enlace de la macro compuesta sale directo a Columnas de carga', async ({ page }) => {
    await abrirConCompuesta(page);
    await destinosDeMentira(page);

    await enlaceDelPanelDeCompuesta(page).click();

    await page.waitForURL((url) => url.pathname === COLUMNAS);
    await expect(dialogoDescartar(page)).toHaveCount(NINGUNA);
  });
});

test.describe('criterio 6: la definición elegida en su select, sin guardar, no cuenta para «Editar en Columnas de carga» del panel', () => {
  test('con solo la definición elegida, «Editar en Columnas de carga» de ese panel sale directo, sin ninguna de las dos preguntas', async ({ page }) => {
    await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
    await destinosDeMentira(page);
    await elegirOtraDefinicion(page);
    const preguntas = contarPreguntasDelNavegador(page);

    await enlacePanel(page).click();

    await page.waitForURL((url) => url.pathname === COLUMNAS);
    await expect(dialogoDescartar(page)).toHaveCount(NINGUNA);
    expect(preguntas, 'preguntas del navegador con la definición elegida y el enlace del panel').toEqual(SIN_PREGUNTAS);
  });

  test('con la definición elegida, otro enlace propio sí pregunta', async ({ page }) => {
    await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
    await elegirOtraDefinicion(page);

    await enlaceAviso(page).click();

    await expect(dialogoDescartar(page)).toBeVisible();
  });

  test('con la definición elegida, recargar sí pregunta', async ({ page }) => {
    await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
    await elegirOtraDefinicion(page);
    const preguntas = contarPreguntasDelNavegador(page);

    await page.reload();

    expect(preguntas, 'preguntas del navegador al recargar con la definición elegida').toEqual(SOLO_BEFOREUNLOAD);
  });
});

/** Only Ctrl and Shift are asked to open a tab (or a window): with Alt and Meta, Chromium over Windows does not open one. */
const CON_PESTANA: ReadonlyArray<'Control' | 'Shift' | 'Alt' | 'Meta'> = ['Control', 'Shift'];

test.describe('criterio 7: un clic con modificador abre otra pestaña y no pregunta; la página sigue protegida', () => {
  MODIFICADORES.forEach((modificador) => {
    test(`con ${modificador}, el aviso no abre el diálogo ni pregunta, y recargar después sigue preguntando`, async ({ page }) => {
      const pestanas: Page[] = [];
      page.context().on('page', (nueva) => pestanas.push(nueva));
      await page.context().route(
        (url) => url.pathname === CAMPANA,
        (ruta: Route) => ruta.fulfill({ status: RESPUESTA_OK, contentType: 'text/html', body: CAMPANA_DE_MENTIRA }),
      );
      await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
      await campoTope(page).fill(TOPE_NUEVO);
      const preguntas = contarPreguntasDelNavegador(page);

      await enlaceAviso(page).click({ modifiers: [modificador] });

      if (modificador === 'Meta') {
        // On Windows Meta opens no tab: the link is followed in this same tab. The app's dialog stays out; the browser's own question
        // about leaving is the one that protects the page, and the page leaves once it is accepted.
        await page.waitForURL((url) => url.pathname === CAMPANA);
        await expect(dialogoDescartar(page)).toHaveCount(NINGUNA);
        expect(preguntas, 'preguntas del navegador con Meta (misma pestaña)').toEqual(SOLO_BEFOREUNLOAD);
        return;
      }
      if (CON_PESTANA.includes(modificador)) await expect.poll(() => pestanas.length, { message: `pestañas con ${modificador}` }).toBe(UNA);
      await expect(dialogoDescartar(page)).toHaveCount(NINGUNA);
      await expect(page).toHaveURL((url) => url.pathname === CONFIGURACION);
      expect(preguntas, `preguntas del navegador con ${modificador}`).toEqual(SIN_PREGUNTAS);

      await page.reload();

      expect(preguntas, `preguntas del navegador al recargar tras ${modificador}`).toEqual(SOLO_BEFOREUNLOAD);
      await Promise.all(pestanas.map((nueva) => nueva.close()));
    });
  });
});

test.describe('criterio 8: tras «Seguir editando» y tras la caché, la página vuelve a preguntar', () => {
  test('después de «Seguir editando», recargar sigue preguntando', async ({ page }) => {
    await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
    await campoTope(page).fill(TOPE_NUEVO);
    await enlaceAviso(page).click();
    await dialogoDescartar(page).getByRole('button', { name: SEGUIR_EDITANDO, exact: true }).click();
    await expect(dialogoDescartar(page)).toBeHidden();
    const preguntas = contarPreguntasDelNavegador(page);

    await page.reload();

    expect(preguntas, 'preguntas del navegador tras «Seguir editando»').toEqual(SOLO_BEFOREUNLOAD);
  });

  // The aviso leaves by its own way out; the other links leave by the page's handler, which has a «Seguir editando» of its own.
  ENLACES_PROPIOS.forEach(({ nombre, enlace }) => {
    test(`después de «Seguir editando» desde ${nombre}, recargar sigue preguntando`, async ({ page }) => {
      await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
      await campoTope(page).fill(TOPE_NUEVO);
      await enlace(page).click();
      await dialogoDescartar(page).getByRole('button', { name: SEGUIR_EDITANDO, exact: true }).click();
      await expect(dialogoDescartar(page)).toBeHidden();
      const preguntas = contarPreguntasDelNavegador(page);

      await page.reload();

      expect(preguntas, `preguntas del navegador tras «Seguir editando» desde ${nombre}`).toEqual(SOLO_BEFOREUNLOAD);
    });
  });

  // Not the browser's back-forward cache: the `pageshow` is dispatched by hand, as the cache would send it (persisted: true).
  test('si llega un pageshow con persisted (despachado a mano, no la caché real) después de descartar, vuelve a preguntar', async ({ page }) => {
    await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
    // The destination is held, not answered: the settings stay on screen as the page that left, and the restore is sent to it by hand.
    // The destination is aborted, not answered: the navigation fails and the page stays on screen with its way out already decided.
    // (A route held open would leave the page evaluating behind a navigation that never commits.)
    const llego = diferido();
    await page.route(
      (url) => url.pathname === CAMPANA,
      async (ruta) => {
        await ruta.abort('aborted');
        llego.soltar();
      },
    );
    await campoTope(page).fill(TOPE_NUEVO);
    const preguntas = contarPreguntasDelNavegador(page);
    await enlaceAviso(page).click();
    await dialogoDescartar(page).getByRole('button', { name: DESCARTAR_CAMBIOS, exact: true }).click();
    await llego.promesa;
    expect(preguntas, 'preguntas del navegador al descartar').toEqual(SIN_PREGUNTAS);

    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await page.reload();

    expect(preguntas, 'preguntas del navegador tras la caché').toEqual(SOLO_BEFOREUNLOAD);
  });
});

test.describe('criterio 9: los enlaces de la configuración llevan una vuelta a ella, con la campaña y su selección dentro', () => {
  const ENLACES_CON_VUELTA: ReadonlyArray<{ nombre: string; enlace: Enlace }> = [
    { nombre: '«Editar en Columnas de carga» del panel Archivo de carga', enlace: enlacePanel },
    { nombre: '«Columnas de carga» de las herramientas', enlace: (page) => herramienta(page, 'Columnas de carga') },
    { nombre: '«Supervisores» de las herramientas', enlace: (page) => herramienta(page, 'Supervisores') },
    { nombre: '«Calendario laboral» de las herramientas', enlace: (page) => herramienta(page, 'Calendario laboral') },
    { nombre: '«Datos de contacto» del aviso sin WhatsApp', enlace: enlaceContacto },
  ];

  ENLACES_CON_VUELTA.forEach(({ nombre, enlace }) => {
    test(`${nombre} lleva un volver a la configuración, codificado, que conserva la campaña con su seleccion`, async ({ page }) => {
      await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA_DE_LA_VUELTA)}`);
      await expect(enlace(page)).toBeVisible();
      const href = await enlace(page).getAttribute('href');

      expect(vueltaCompleta(href), `vuelta de ${nombre}`).toEqual({
        ruta: CONFIGURACION,
        claves: ['volver'],
        campana: CAMPANA,
        seleccion: String(SELECCION_DE_LA_VUELTA),
      });
      // The value goes encoded in the link itself, not only once the browser decodes it.
      expect(href, `el volver de ${nombre} va codificado`).toContain(encodeURIComponent(`${CONFIGURACION}?volver=`));
    });
  });
});

test.describe('criterio 10: el viaje completo: campaña, configuración, herramienta, y vuelta a la campaña con su selección', () => {
  [
    { nombre: 'Supervisores', ruta: SUPERVISORES, herramienta: 'Supervisores' },
    { nombre: 'Calendario laboral', ruta: CALENDARIO, herramienta: 'Calendario laboral' },
  ].forEach(({ nombre, ruta, herramienta: nombreEnLaConfiguracion }) => {
    test(`ida y vuelta con ${nombre}: «Volver a WhatsMKT», luego «Volver a la campaña» lleva a la campaña con su selección`, async ({ page }) => {
      await irDeLaCampanaALaConfiguracion(page);
      await montarSupervisionCalendario(page);

      await herramienta(page, nombreEnLaConfiguracion).click();
      await page.waitForURL((url) => url.pathname === ruta);
      await expect(enlaceAviso(page)).toHaveText('Volver a WhatsMKT');
      await enlaceAviso(page).click();

      await page.waitForURL((url) => url.pathname === CONFIGURACION);
      await expect(enlaceAviso(page)).toHaveText('Volver a la campaña');
      await enlaceAviso(page).click();

      await page.waitForURL((url) => url.pathname === CAMPANA);
      await expect(page.locator('[data-selector-guardada]')).toHaveValue(String(SELECCION));
    });
  });

  test('ida y vuelta con Columnas de carga sin guardar: la configuración vuelve con la definición guardada elegida en el select', async ({ page }) => {
    const { whatsmkt, definiciones } = viajeDefiniciones();
    await montarViajeConColumnas(page, whatsmkt);
    await irDeLaCampanaALaConfiguracion(page, whatsmkt);
    await montarDefinicionesColumnas(page, definiciones);

    await enlacePanel(page).click();
    await page.waitForURL((url) => url.pathname === COLUMNAS);
    await enlaceAviso(page).click();

    await page.waitForURL((url) => url.pathname === CONFIGURACION);
    await expect(page.locator('#wm-definicion')).toHaveValue(String(DEFINICION_DEL_VIAJE));
    await expect(enlaceAviso(page)).toHaveText('Volver a la campaña');
    await enlaceAviso(page).click();

    await page.waitForURL((url) => url.pathname === CAMPANA);
    await expect(page.locator('[data-selector-guardada]')).toHaveValue(String(SELECCION));
  });

  test('ida y vuelta con Columnas de carga tras guardar: la configuración vuelve con la definición guardada elegida, y la campaña también', async ({ page }) => {
    const { whatsmkt, definiciones } = viajeDefiniciones();
    await montarViajeConColumnas(page, whatsmkt);
    await irDeLaCampanaALaConfiguracion(page, whatsmkt);
    await montarDefinicionesColumnas(page, definiciones);

    await enlacePanel(page).click();
    await page.waitForURL((url) => url.pathname === COLUMNAS);
    // A column of its own, named in the last editable name (the fixed column of the platform is read-only): the save is a real change.
    await page.getByRole('button', { name: 'Agregar columna' }).click();
    await page.locator('input[data-campo="nombre"]:not([readonly])').last().fill('mensaje_2');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();

    await page.waitForURL((url) => url.pathname === CONFIGURACION);
    await expect(page.locator('#wm-definicion')).toHaveValue(String(DEFINICION_DEL_VIAJE));
    await enlaceAviso(page).click();

    await page.waitForURL((url) => url.pathname === CAMPANA);
    await expect(page.locator('[data-selector-guardada]')).toHaveValue(String(SELECCION));
  });
});

test.describe('criterio 11: al volver de Columnas con definicion y version, los enlaces no las repiten en su vuelta', () => {
  test('con definicion y version en la dirección, la vuelta de cada enlace lleva solo su volver', async ({ page }) => {
    await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA_DE_LA_VUELTA)}&definicion=${DEFINICION_OTRA}&version=3`);

    for (const { enlace } of [{ enlace: enlacePanel }, { enlace: enlaceContacto }]) {
      expect(vueltaCompleta(await enlace(page).getAttribute('href')).claves).toEqual(['volver']);
    }
    for (const nombre of ['Columnas de carga', 'Supervisores', 'Calendario laboral']) {
      expect(vueltaCompleta(await herramienta(page, nombre).getAttribute('href')).claves, `vuelta de ${nombre}`).toEqual(['volver']);
    }
  });

  test('sin volver, con definicion y version, la vuelta de cada enlace es la configuración sin consulta', async ({ page }) => {
    await abrirConfiguracion(page, `?definicion=${DEFINICION_OTRA}&version=3`);
    await expect(herramienta(page, 'Supervisores')).toBeVisible();

    expect(volverDe(await herramienta(page, 'Supervisores').getAttribute('href'))).toBe(CONFIGURACION);
    expect(volverDe(await enlacePanel(page).getAttribute('href'))).toBe(CONFIGURACION);
    expect(volverDe(await enlaceContacto(page).getAttribute('href'))).toBe(CONFIGURACION);
  });
});

test.describe('criterio 12: un volver inválido no muestra aviso ni se lleva a los enlaces', () => {
  INVALIDOS.forEach((invalido) => {
    test(`con volver «${invalido}», no hay aviso al llegar ni al volver de la herramienta, y los enlaces llevan la configuración con su consulta`, async ({ page }) => {
      const preguntas = contarPreguntasDelNavegador(page);
      await abrirConfiguracion(page, `?${volverA(invalido)}`);
      await expect(avisoDeVolver(page)).toBeHidden();

      // The corte (§3.8): each link's way back is the settings' own path with its query, so the invalid `volver` goes on inside it.
      const vueltas = [
        await herramienta(page, 'Supervisores').getAttribute('href'),
        await enlacePanel(page).getAttribute('href'),
        await enlaceContacto(page).getAttribute('href'),
      ].map((href) => volverDe(href) ?? '');
      for (const vuelta of vueltas) {
        expect(new URL(vuelta, BASE).pathname, `vuelta ${vuelta}`).toBe(CONFIGURACION);
        // Back from the tool, the settings open with the invalid value in their query: it is read and dropped, no notice.
        await page.goto(vuelta);
        await expect(segmentos(page)).toHaveAttribute('data-montado', 'true');
        await expect(avisoDeVolver(page)).toBeHidden();
      }
      expect(preguntas, 'ningún diálogo nativo con un volver inválido').toEqual(SIN_PREGUNTAS);
    });
  });

  test('sin consulta, los enlaces son los de hoy: la vuelta es la configuración sin consulta, con el valor codificado', async ({ page }) => {
    await abrirConfiguracion(page);

    await expect(herramienta(page, 'Columnas de carga')).toHaveAttribute('href', '/columnas?volver=%2Fwhatsmkt%2Fconfiguracion');
    await expect(avisoDeVolver(page)).toBeHidden();
  });
});

test.describe('criterio 13: lo escrito antes de que termine el montaje no se pisa ni pregunta', () => {
  const VARIANTES: ReadonlyArray<{ nombre: string; busqueda: string }> = [
    { nombre: 'sin ir', busqueda: `?${volverA(VOLVER_CAMPANA)}` },
    { nombre: 'con ir=segmento:1_a_8', busqueda: `?${volverA(VOLVER_CAMPANA)}&${irA('segmento:1_a_8')}` },
  ];

  VARIANTES.forEach(({ nombre, busqueda }) => {
    test(`al abrir ${nombre}: el analista escribe con el primer panel montado, y su texto sigue al terminar sin diálogo`, async ({ page }) => {
      const api = apiConfigurada();
      // The message of the preventive segment is not the first of the list, so opening it is a real choice the page makes.
      api.segmentos.find((s) => s.clave === 'preventiva')!.texto_guardado_id = MENSAJE_1_A_8;
      await montarApiWhatsmkt(page, api);
      await montarMensajesWhatsmkt(page, mensajesFalsos(), api);
      // Once the first panel is up (it marks itself when its own list and its first text are on screen), the list reads that follow are
      // the second panel's and the assembly's: they are held until the analyst has typed. The first panel's own read is let through,
      // or it would never mount.
      const liberacion = diferido();
      let retenidas = 0;
      await page.route(
        (url) => url.pathname === RUTA_API_TEXTOS,
        async (ruta) => {
          if (ruta.request().method() === 'GET' && (await primerPanelMontado(page))) {
            retenidas += 1;
            await liberacion.promesa;
          }
          await ruta.fallback();
        },
      );
      const preguntas = contarPreguntasDelNavegador(page);

      await page.goto(`${CONFIGURACION}${busqueda}`);
      // The first panel shows its first text: «Aviso de pago» (104), the first of the list by name, whose first tramo is «Hola ».
      await expect(segmentos(page)).toHaveAttribute('data-montado', 'true');
      await expect(selectDeSegmento(page)).toHaveValue(String(PRIMER_TEXTO_DEL_PANEL));
      await expect(tramo(page, 0)).toHaveValue(PRIMER_TRAMO_DEL_PANEL);
      await expect.poll(() => retenidas, { message: 'lecturas retenidas con el primer panel montado' }).toBeGreaterThanOrEqual(UNA);
      await expect(globales(page)).not.toHaveAttribute('data-montado', 'true');
      await tramo(page, 0).fill(TEXTO_EDITADO);
      liberacion.soltar();

      await expect(globales(page)).toHaveAttribute('data-montado', 'true');
      await expect(tramo(page, 0)).toHaveValue(TEXTO_EDITADO);
      await expect(dialogoDescartar(page)).toHaveCount(NINGUNA);
      await expect(avisoDeVolver(page)).toBeVisible();
      expect(preguntas, `preguntas del navegador al montar ${nombre}`).toEqual(SIN_PREGUNTAS);
    });
  });
});

test.describe('criterio 14: sin ediciones, el montaje y ?ir=segmento abren el mensaje de su segmento', () => {
  test('sin ir, el montaje abre el mensaje del segmento preventivo', async ({ page }) => {
    await abrirConfiguracion(page);

    await expect(vinculo(page)).toHaveText(`Mensaje de Preventiva: «${NOMBRE_MENSAJE_PREVENTIVO}»`);
    await expect(selectDeSegmento(page)).toHaveValue(String(MENSAJE_PREVENTIVO));
  });

  test('con ?ir=segmento:1_a_8, abre el mensaje de ese segmento', async ({ page }) => {
    await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}&${irA('segmento:1_a_8')}`, '1_a_8');

    await expect(vinculo(page)).toHaveText(`Mensaje de 1 a 8 días: «${NOMBRE_MENSAJE_1_A_8}»`);
    await expect(selectDeSegmento(page)).toHaveValue(String(MENSAJE_1_A_8));
  });
});

test.describe('criterio 15: elegir otro segmento con cambios sin guardar sigue preguntando', () => {
  test('con un mensaje editado, elegir otro segmento abre el diálogo; «Seguir editando» deja el texto como estaba', async ({ page }) => {
    await abrirConfiguracion(page);
    await tramo(page, 0).fill(TEXTO_EDITADO);

    // The segment chosen has a message: a segment with none does not change the `select`, so it does not ask (the same as before the corte).
    await botonDeSegmento(page, '1 a 8 días').click();

    await expect(dialogoDescartar(page)).toBeVisible();
    await dialogoDescartar(page).getByRole('button', { name: SEGUIR_EDITANDO, exact: true }).click();
    await expect(dialogoDescartar(page)).toBeHidden();
    await expect(tramo(page, 0)).toHaveValue(TEXTO_EDITADO);
  });
});

test.describe('criterio 16: axe sin violaciones con el diálogo de descartar abierto desde una herramienta', () => {
  ANCHOS.forEach(([nombreAncho, ancho]) => {
    TEMAS.forEach(([nombreTema, tema]) => {
      test(`tema ${nombreTema}, ${nombreAncho}: el diálogo abierto desde Supervisores no tiene violaciones`, async ({ page }) => {
        await page.setViewportSize({ width: ancho, height: ALTO });
        await page.addInitScript((elegido) => {
          localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
        }, tema);
        await abrirConfiguracion(page, `?${volverA(VOLVER_CAMPANA)}`);
        await campoTope(page).fill(TOPE_NUEVO);
        await herramienta(page, 'Supervisores').click();
        await expect(dialogoDescartar(page)).toBeVisible();
        // The dialog's own opening animation ends before the picture axe reads: a running one would dim what it checks.
        await page.waitForFunction(() =>
          document.getAnimations().every((animacion) => animacion.playState !== 'running' || animacion.effect?.getComputedTiming().iterations === Infinity),
        );

        const resultado = await new AxeBuilder({ page }).withTags(REGLAS_AXE).analyze();

        const violaciones = resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
        expect(violaciones).toEqual([]);
        await expect(dialogoDescartar(page)).toBeVisible();
      });
    });
  });
});

/**
 * The WhatsMKT campaign screen (T-WM-F2a1, docs/whatsmkt-interfaz.md §0.1 and §3, W-1): it holds the form, asks the API for the preview of
 * the lot it would give every time something changes, draws the answer, and creates the lot. It also draws what the step pattern of the channels
 * adds: «Antes de crear», the WhatsApp of the campaign (a block of its own, `whatsapp-campana.ts`) and the supervision line.
 *
 * The rules that need no browser are in `lib/whatsmkt-campana.ts`; this binds them to the markup of `pages/whatsmkt/campana.astro`
 * by data attributes. A failure of a list (the texts, the library, the definitions) is said in its section and never takes the
 * rest of the screen down; only an API that cannot be reached at all stands the page down.
 */

import { ApiError, NetworkError, mensajeDeError } from '../lib/api';
import { obtenerContacto } from '../lib/api-contacto';
import { listarDefiniciones, obtenerDefinicion, type ResumenDefinicion } from '../lib/api-definiciones';
import { obtenerSupervision } from '../lib/api-supervision';
import { obtenerCatalogo } from '../lib/api-texto-enriquecido';
import { listarTextos, obtenerTexto, type ResumenTexto } from '../lib/api-textos-guardados';
import { etiquetaVariable } from '../lib/campos';
import {
  crearCampanas,
  listarAdjuntos,
  listarSegmentos,
  obtenerConfiguracion,
  obtenerProgramacion,
  previsualizarCampanas,
  type AdjuntoWhatsmkt,
  type CampanaPrevista,
  type ConfiguracionWhatsmkt,
  type ErrorFechaNoGestionable,
  type PrevisualizacionCampanas,
  type ProblemaCampana,
  type ProgramacionWhatsmkt,
  type SegmentoWhatsmkt,
} from '../lib/api-whatsmkt';
import { openWhenFree } from '../lib/dialogs';
import { $, ocupado } from '../lib/dom';
import { formatDate, formatNumber } from '../lib/format';
import { applyTranslations, t } from '../lib/i18n';
import { pintarBotonesDeVariables } from '../lib/mowa-mes-plantilla';
import { FILAS_POR_PAGINA, paginar, pintarPaginador } from '../lib/paginacion';
import { celda, celdaDeFila, cifra, tabla, vacio } from '../lib/tabla-dom';
import { destinoConSeleccion, seleccionDeLaUrl } from '../lib/volver';
import { MARCADOR_WHATSAPP, largoDelMensaje } from '../lib/whatsmkt-mensaje';
import { destinoDeColumnas, enlaceAConfiguracion, enlaceConVolver, vueltaDeDefinicion } from '../lib/whatsmkt-vuelta';
import { tablaDeExclusiones } from './whatsmkt-exclusiones';
import { montarFicha } from './whatsmkt-ficha';
import { montarSubida } from './whatsmkt-subida';
import { decirLaVuelta, limpiarLaUrl, olvidarLaVuelta } from './whatsmkt-vuelta';
import {
  borradorInicial,
  entradaDeCreacion,
  entradaDePrevisualizacion,
  etiquetaDeAdjunto,
  filasDeColumnas,
  mensajesQueEntran,
  motivoDeLaBarra,
  nombresDeLote,
  problemasLocales,
  requisitosDeCampana,
  seccionDeProblema,
  textoDeProblema,
  textoDeProblemaConSegmento,
  type BorradorCampana,
  type ProblemaLocal,
  type SeccionDeProblema,
  type SeleccionBase,
} from '../lib/whatsmkt-campana';
import { FECHA_DE_EJEMPLO, LARGO_MAXIMO_NOMBRE, definicionesDeWhatsmkt, errorDeModulo, etiquetaDeSegmento, etiquetaDeSegmentos, textoDeCodigo } from '../lib/whatsmkt';
import { pintarAntesDeCrear } from './antes-de-crear';
import { EVENTO_SELECCION, montarSelector, type ControladorSelector, type EstadoSeleccion } from './selector-seleccion';
import { montarWhatsappCampana } from './whatsapp-campana';

/** Long enough that a typed template or a click on a box does not ask the API for each change. */
const ESPERA_PREVIA = 400;
/** The page of the saved selection that Cartera sends the analyst back to. */
const VUELTA = '/whatsmkt/campana';

/**
 * Where Columnas, Supervisores or Calendario send the analyst back: this screen with its query, which carries what the form keeps in the URL (the
 * saved selection). The rest of the form comes back as new, as it does from Cartera.
 */
function volverActual(): string {
  const id = estado.seleccion?.guardada?.id;
  return id === undefined ? VUELTA : destinoConSeleccion(VUELTA, id);
}

const estado = {
  configuracion: null as ConfiguracionWhatsmkt | null,
  segmentos: [] as SegmentoWhatsmkt[],
  textos: [] as ResumenTexto[],
  adjuntos: [] as AdjuntoWhatsmkt[],
  /** The suggested send date and the first one that can be picked; `null` when the API did not say. */
  programacion: null as ProgramacionWhatsmkt | null,
  /** The saved definitions of the WhatsMKT platform. */
  definiciones: [] as ResumenDefinicion[],
  versionDefinicion: null as number | null,
  columnas: filasDeColumnas([]),
  borrador: null as BorradorCampana | null,
  seleccion: null as EstadoSeleccion | null,
  previa: null as PrevisualizacionCampanas | null,
  campanaElegida: 0,
  paginaExclusiones: 1,
  paginaFuera: 1,
  /** The sections the analyst already left: their local problems show under their fields (RF-WM-43). */
  tocadas: new Set<SeccionDeProblema>(),
  /** What failed reading the definitions, or a definition's columns; empty when nothing did. */
  errorDefinicion: '',
  /** What Columnas sent back that is wrong (a definition that is not WhatsMKT's); it goes under the select until another is chosen. */
  errorDeVuelta: '',
  /** What failed reading the saved texts or the library, said in their section. */
  errorMensajes: '',
  errorAdjuntos: '',
  errorProgramacion: '',
  /** The lot is being created: «Crear» waits. */
  creando: false,
  /** The WhatsApp every channel shares (`GET /contacto`), or `null` when there is none. */
  contacto: null as string | null,
  /** How many default supervisors there are (`GET /supervisores`). */
  supervisores: 0,
  /** A message that enters the lot carries `[whatsapp]`: the block of the campaign's number and its row of «Antes de crear» depend on it. */
  usaWhatsapp: false,
};

const raiz = $<HTMLElement>('[data-selector]');
const formulario = $<HTMLElement>('[data-formulario]');
const panelPrevia = $<HTMLElement>('[data-previa]');
let controlador: ControladorSelector | null = null;
let montado = false;
let temporizador = 0;
let controlPrevia: AbortController | null = null;

const borrador = (): BorradorCampana => estado.borrador!;

/** The titles that carry the platform's name (`canal.paso.nombre`, `.subir`): `data-i18n` takes no parameters, so they are written here, and again on a language change. */
function pintarTitulos(): void {
  document.querySelectorAll<HTMLElement>('[data-titulo]').forEach((titulo) => {
    titulo.textContent = t(titulo.dataset.titulo!, { plataforma: t('nav.whatsmkt') });
  });
}
pintarTitulos();

// ---- Shared helpers --------------------------------------------------------------------------------------------

function mostrarError(error: unknown): void {
  $<HTMLElement>('[data-error-body]').textContent = mensajeDeError(error);
  void openWhenFree($<HTMLDialogElement>('[data-dialog="error"]'));
}

document.querySelectorAll<HTMLElement>('[data-close]').forEach((boton) => {
  boton.addEventListener('click', () => boton.closest('dialog')?.close());
});

function opcion(valor: string, texto: string): HTMLOptionElement {
  const nodo = document.createElement('option');
  nodo.value = valor;
  nodo.textContent = texto;
  return nodo;
}

const icono = (clave: string): Node => $<HTMLTemplateElement>(`template[data-icono-${clave}]`).content.cloneNode(true);

/** Put `valor` on a select only if one of its options is it (the saved id of a disabled text is not offered). */
function elegir(select: HTMLSelectElement, valor: string): void {
  select.value = [...select.options].some((o) => o.value === valor) ? valor : '';
}

const aNumero = (valor: string): number | null => (valor === '' ? null : Number(valor));

// ---- 2. Load file: the definitions of the platform ---------------------------------------------------------------

const selectDefinicion = $<HTMLSelectElement>('#wm-definicion');
const errorDefinicion = $<HTMLElement>('[data-definicion-error]');

function pintarDefinicion(): void {
  const lista = estado.definiciones;
  selectDefinicion.replaceChildren(opcion('', lista.length === 0 ? t('whatsmkt.archivo.sinDefiniciones') : t('whatsmkt.archivo.elegirDefinicion')));
  lista.forEach((definicion) => selectDefinicion.append(opcion(String(definicion.id), definicion.nombre)));
  selectDefinicion.disabled = lista.length === 0;
  const elegida = borrador().definicionId;
  selectDefinicion.value = elegida !== null && lista.some((d) => d.id === elegida) ? String(elegida) : '';
  $<HTMLElement>('[data-sin-definiciones]').hidden = lista.length > 0;
  pintarEnlaceColumnas();
  $<HTMLElement>('[data-version-linea]').textContent =
    estado.versionDefinicion === null ? '' : t('whatsmkt.archivo.versionLinea', { n: estado.versionDefinicion });
}

/** Edits the definition chosen, or creates one of the platform when none is; either way Columnas brings the analyst back to this screen. */
function pintarEnlaceColumnas(): void {
  const { href, clave } = destinoDeColumnas(borrador().definicionId, estado.definiciones.length > 0, volverActual());
  $<HTMLAnchorElement>('[data-columnas]').href = href;
  const texto = $<HTMLElement>('[data-columnas-texto]');
  texto.dataset.i18n = clave;
  texto.textContent = t(clave);
}

function pintarColumnas(): void {
  const destino = $<HTMLElement>('[data-columnas-tabla]');
  if (estado.columnas.length === 0) {
    destino.replaceChildren();
  } else {
    const { envoltorio, cuerpo } = tabla(
      'wm-columnas',
      [
        [t('whatsmkt.archivo.col.macro'), false],
        [t('whatsmkt.archivo.col.encabezado'), false],
        [t('whatsmkt.archivo.col.etiqueta'), false],
        [t('whatsmkt.archivo.col.contenido'), false],
      ],
      { apilable: true },
    );
    envoltorio.querySelector('table')!.setAttribute('aria-label', t('whatsmkt.archivo.tabla'));
    estado.columnas.forEach((columna) => {
      const fila = document.createElement('tr');
      fila.append(
        celda('td', columna.macro === null ? '—' : String(columna.macro), 'mono', t('whatsmkt.archivo.col.macro')),
        celda('td', columna.encabezado, 'mono', t('whatsmkt.archivo.col.encabezado')),
        celda('td', columna.etiqueta || '—', '', t('whatsmkt.archivo.col.etiqueta')),
        celda('td', columna.contenido, '', t('whatsmkt.archivo.col.contenido')),
      );
      cuerpo.append(fila);
    });
    destino.replaceChildren(envoltorio);
  }
  // The macros marked in the message blocks carry the label of their column: they are drawn again once the columns are known.
  document.querySelectorAll<HTMLElement>('[data-texto-mensaje]').forEach((bloque) => {
    const id = Number(bloque.dataset.id);
    if (id > 0) void pintarTextoDeMensaje(bloque, id);
  });
}

/** The columns of the definition chosen, at its latest version (the one the preview and the creation use). */
async function cargarColumnas(): Promise<void> {
  const id = borrador().definicionId;
  estado.errorDefinicion = '';
  if (id === null) {
    estado.columnas = filasDeColumnas([]);
    estado.versionDefinicion = null;
    pintarColumnas();
    pintarDefinicion();
    pintarErroresLocales();
    return;
  }
  try {
    const definicion = await obtenerDefinicion(id);
    if (borrador().definicionId !== id) return;
    estado.versionDefinicion = definicion.version.numero;
    // The label of each variable is the catalogue's; without it (a courtesy) the portfolio's own label is used.
    const catalogo = await obtenerCatalogo('cartera').catch(() => null);
    if (borrador().definicionId !== id) return;
    const etiquetas = new Map((catalogo?.contexto.variables ?? []).map((v) => [v.nombre, etiquetaVariable(v)]));
    estado.columnas = filasDeColumnas(
      definicion.version.contenido.columnas.map((c) => ({ nombre: c.nombre, etiqueta: c.etiqueta, expresion: c.expresion, variantes: c.variantes })),
      (nombre) => etiquetas.get(nombre) ?? etiquetaVariable({ nombre, clave_nombre: null }),
    );
  } catch (caido) {
    estado.columnas = filasDeColumnas([]);
    estado.versionDefinicion = null;
    estado.errorDefinicion = mensajeDeError(caido);
  }
  pintarColumnas();
  pintarDefinicion();
  pintarErroresLocales();
}

selectDefinicion.addEventListener('change', () => {
  borrador().definicionId = aNumero(selectDefinicion.value);
  estado.errorDeVuelta = '';
  olvidarLaVuelta();
  pintarEnlaceColumnas();
  void cargarColumnas();
  cambioDelFormulario();
});

// ---- 3. Message: by segment or global, chosen from the saved texts ---------------------------------------------------

const contenedorSegmentos = $<HTMLElement>('[data-mensaje-segmentos]');
const campoGlobal = $<HTMLElement>('[data-mensaje-global]');
const selectGlobal = $<HTMLSelectElement>('#wm-mensaje-global');

/** The ids of the texts that are a segment's own (the rest are the global ones). */
const idsDeSegmentos = (): Set<number> =>
  new Set(estado.segmentos.map((s) => s.texto_guardado_id).filter((id): id is number => id !== null));

function pintarSelectGlobal(): void {
  const propios = idsDeSegmentos();
  const globales = estado.textos.filter((texto) => !propios.has(texto.id));
  const deSegmentos = estado.textos.filter((texto) => propios.has(texto.id));
  const grupo = (clave: string, textos: ResumenTexto[]): HTMLOptGroupElement => {
    const nodo = document.createElement('optgroup');
    nodo.label = t(clave);
    textos.forEach((texto) => nodo.append(opcion(String(texto.id), texto.nombre)));
    return nodo;
  };
  selectGlobal.replaceChildren(opcion('', t('whatsmkt.mensaje.elegir')));
  if (globales.length > 0) selectGlobal.append(grupo('whatsmkt.mensaje.globales', globales));
  if (deSegmentos.length > 0) selectGlobal.append(grupo('whatsmkt.mensaje.porSegmento', deSegmentos));
  const elegido = borrador().mensajeGlobal;
  elegir(selectGlobal, elegido === null ? '' : String(elegido));
  void pintarTextoDeMensaje($<HTMLElement>('[data-texto-mensaje="global"]'), elegido);
}

/** The latest version of each text read once: the block under a select shows what the message says, which a longer name cannot. */
const textosLeidos = new Map<number, Promise<string>>();
/** The same texts once they arrived: what has to be decided at once (does a message carry the link?) reads them here, with no wait. */
const textosResueltos = new Map<number, string>();
const textoDe = (id: number): Promise<string> => {
  const leido =
    textosLeidos.get(id) ??
    obtenerTexto(id).then((texto) => {
      const contenido = String(texto.version.contenido.texto ?? '');
      textosResueltos.set(id, contenido);
      return contenido;
    });
  textosLeidos.set(id, leido);
  // A failed read is forgotten so the next paint asks again.
  leido.catch(() => textosLeidos.delete(id));
  return leido;
};

/**
 * The text of the message chosen, under its select (§3.4): read only, as written, with its macros marked (their label in the `title`) and its
 * length against the limit («312 / 4096»). Without a message, or if the text cannot be read, there is no block: the select says the rest.
 */
async function pintarTextoDeMensaje(destino: HTMLElement, id: number | null): Promise<void> {
  destino.dataset.id = String(id);
  if (id === null) {
    destino.hidden = true;
    destino.replaceChildren();
    return;
  }
  let texto: string;
  try {
    texto = await textoDe(id);
  } catch {
    if (destino.dataset.id === String(id)) destino.hidden = true;
    return;
  }
  // Another message was chosen while this one was being read.
  if (destino.dataset.id !== String(id)) return;
  const cuerpo = document.createElement('p');
  cuerpo.className = 'mono wm-mensaje-texto__cuerpo';
  texto.split(/(\[\$MACRO\d+\$\]|\[whatsapp\])/).forEach((trozo) => {
    // The link of WhatsApp is marked like a macro, with the name the editor gives it (the message is shown as it is saved).
    if (trozo === MARCADOR_WHATSAPP) {
      const enlace = document.createElement('mark');
      enlace.className = 'wm-macro';
      enlace.textContent = trozo;
      enlace.title = t('textoEnriquecido.variable.whatsapp');
      return void cuerpo.append(enlace);
    }
    const macro = /^\[\$MACRO(\d+)\$\]$/.exec(trozo);
    if (!macro) return void cuerpo.append(trozo);
    const marca = document.createElement('mark');
    marca.className = 'wm-macro';
    marca.textContent = trozo;
    const etiqueta = estado.columnas.find((c) => c.macro === Number(macro[1]))?.etiqueta;
    if (etiqueta) marca.title = t('whatsmkt.mensaje.macro', { n: macro[1], etiqueta });
    cuerpo.append(marca);
  });
  const largo = document.createElement('p');
  largo.className = 'wm-contador';
  const tope = estado.configuracion?.tope_mensaje ?? 0;
  const largoTexto = largoDelMensaje(texto);
  largo.textContent = t('whatsmkt.mensaje.largo', { largo: largoTexto, maximo: tope });
  // With the configuration not loaded yet the limit is 0 and nothing is «over» it.
  const excede = tope > 0 && largoTexto > tope;
  largo.dataset.excede = String(excede);
  const fila = document.createElement('div');
  fila.className = 'wm-contador-fila';
  fila.append(largo);
  if (excede) {
    const etiqueta = document.createElement('span');
    etiqueta.className = 'tag tag--error';
    etiqueta.textContent = t('editorTexto.largo.pasa');
    fila.append(etiqueta);
  }
  destino.replaceChildren(cuerpo, fila);
  destino.hidden = false;
}

/** «Editar en la configuración»: the settings at `clave` (a segment's key or `global`), coming back to this screen. */
function enlaceEditarConfig(clave: string): HTMLAnchorElement {
  const enlace = document.createElement('a');
  enlace.className = 'btn btn--sm btn--quiet';
  enlace.dataset.editarConfig = clave;
  const etiqueta = document.createElement('span');
  etiqueta.dataset.i18n = 'whatsmkt.mensaje.editarEnConfiguracion';
  etiqueta.textContent = t('whatsmkt.mensaje.editarEnConfiguracion');
  enlace.append(icono('editar-config'), etiqueta);
  return enlace;
}

/** Their `href` carries the way back of the moment: the selection may be saved after they are drawn. */
function pintarEnlacesDeConfiguracion(): void {
  document.querySelectorAll<HTMLAnchorElement>('a[data-editar-config]').forEach((enlace) => {
    const clave = enlace.dataset.editarConfig!;
    enlace.href = enlaceAConfiguracion(volverActual(), clave === 'global' ? { tipo: 'globales' } : { tipo: 'segmento', clave });
  });
  // The links of the problems are drawn with the list, which waits for the preview: they must not point at the old selection.
  document.querySelectorAll<HTMLAnchorElement>('a[data-enlace-problema]').forEach((enlace) => {
    enlace.href = enlaceConVolver(enlace.dataset.enlaceProblema === 'supervisores' ? '/supervisores' : '/contacto', volverActual());
  });
  $<HTMLAnchorElement>('[data-supervision-editar]').href = enlaceConVolver('/supervisores', volverActual());
  pintarWhatsapp();
}

/** The name of a segment of the configuration in the language of the screen (§13.1). */
const nombreDeSegmento = (segmento: SegmentoWhatsmkt): string => etiquetaDeSegmento(segmento, t);

/** One row per range of the Financial Segment: the select of its message with its problems under it (its label already says its days). */
function pintarMensajesPorSegmento(): void {
  const { envoltorio, cuerpo } = tabla(
    'wm-mensajes',
    [
      [t('whatsmkt.seguimiento.col.segmento'), false],
      [t('canal.paso.mensaje'), false],
    ],
    { apilable: true },
  );
  estado.segmentos.forEach((segmento) => {
    const fila = document.createElement('tr');
    fila.dataset.segmento = segmento.clave;
    const identificador = `wm-mensaje-${segmento.clave}`;

    const celdaMensaje = celda('td', '', '', t('canal.paso.mensaje'));
    const select = document.createElement('select');
    select.className = 'input';
    select.id = identificador;
    select.dataset.selectMensaje = segmento.clave;
    select.setAttribute('aria-label', t('whatsmkt.mensaje.paraSegmento', { segmento: nombreDeSegmento(segmento) }));
    select.setAttribute('aria-describedby', `${identificador}-problemas`);
    select.append(opcion('', t('whatsmkt.mensaje.elegir')));
    estado.textos.forEach((texto) => select.append(opcion(String(texto.id), texto.nombre)));
    const elegido = borrador().mensajesPorSegmento[segmento.clave] ?? null;
    elegir(select, elegido === null ? '' : String(elegido));
    const textoElegido = document.createElement('div');
    textoElegido.className = 'wm-mensaje-texto';
    textoElegido.dataset.textoMensaje = segmento.clave;
    textoElegido.hidden = true;
    void pintarTextoDeMensaje(textoElegido, elegido);
    select.addEventListener('change', () => {
      borrador().mensajesPorSegmento[segmento.clave] = aNumero(select.value);
      void pintarTextoDeMensaje(textoElegido, borrador().mensajesPorSegmento[segmento.clave]);
      cambioDelFormulario();
    });
    const problemas = document.createElement('div');
    problemas.className = 'wm-problemas';
    problemas.id = `${identificador}-problemas`;
    problemas.dataset.problemasMensaje = segmento.clave;
    problemas.setAttribute('role', 'alert');
    // A segment with no products in the selection makes no campaign, which is why it has no error without a message.
    const sinProductos = document.createElement('p');
    sinProductos.className = 'field__hint wm-sin-productos';
    sinProductos.id = `${identificador}-sin-productos`;
    sinProductos.dataset.sinProductos = segmento.clave;
    sinProductos.hidden = true;
    sinProductos.textContent = t('whatsmkt.mensaje.sinProductos');
    select.setAttribute('aria-describedby', `${identificador}-problemas ${identificador}-sin-productos`);
    celdaMensaje.append(select, problemas, sinProductos, textoElegido, enlaceEditarConfig(segmento.clave));

    fila.append(celdaDeFila(nombreDeSegmento(segmento), '', t('whatsmkt.seguimiento.col.segmento')), celdaMensaje);
    cuerpo.append(fila);
  });
  contenedorSegmentos.replaceChildren(envoltorio);
  pintarEnlacesDeConfiguracion();
}

function pintarMensajes(): void {
  const porSegmento = borrador().modo === 'por_segmento';
  contenedorSegmentos.hidden = !porSegmento;
  campoGlobal.hidden = porSegmento;
  document.querySelectorAll<HTMLButtonElement>('button[data-modo]').forEach((boton) => {
    boton.setAttribute('aria-pressed', String(boton.dataset.modo === borrador().modo));
  });
  $<HTMLElement>('[data-modo-hint]').textContent = t(porSegmento ? 'whatsmkt.mensaje.modo.segmentoHint' : 'whatsmkt.mensaje.modo.globalHint');
  $<HTMLElement>('[data-sin-mensajes]').hidden = estado.textos.length > 0 || estado.errorMensajes !== '';
  $<HTMLElement>('[data-mensajes-error]').textContent = estado.errorMensajes;
  pintarMensajesPorSegmento();
  pintarSelectGlobal();
  pintarProblemasDeMensaje();
}

document.querySelectorAll<HTMLButtonElement>('button[data-modo]').forEach((boton) => {
  boton.addEventListener('click', () => {
    borrador().modo = boton.dataset.modo === 'global' ? 'global' : 'por_segmento';
    estado.campanaElegida = 0;
    pintarMensajes();
    cambioDelFormulario();
  });
});

selectGlobal.addEventListener('change', () => {
  borrador().mensajeGlobal = aNumero(selectGlobal.value);
  void pintarTextoDeMensaje($<HTMLElement>('[data-texto-mensaje="global"]'), borrador().mensajeGlobal);
  cambioDelFormulario();
});

/** The problems of the message, in the order they arrive, under the select of their segment (`null` is the global one). */
function pintarProblemasDeMensaje(): void {
  document.querySelectorAll<HTMLElement>('[data-problemas-mensaje]').forEach((caja) => {
    const clave = caja.dataset.problemasMensaje!;
    const propios = (estado.previa?.problemas ?? []).filter(
      (p) => seccionDeProblema(p.codigo) === 'mensaje' && (clave === 'global' ? p.segmento === null : p.segmento === clave),
    );
    caja.replaceChildren(
      ...propios.map((problema) => {
        const linea = document.createElement('p');
        linea.className = 'field__error';
        linea.textContent = textoDeProblema(problema);
        return linea;
      }),
    );
    const select = caja.parentElement?.querySelector('select');
    if (select) {
      if (propios.length > 0) select.setAttribute('aria-invalid', 'true');
      else select.removeAttribute('aria-invalid');
    }
    const previa = estado.previa;
    const aviso = caja.parentElement?.querySelector<HTMLElement>('[data-sin-productos]');
    if (aviso) {
      aviso.hidden = !(previa !== null && clave !== 'global' && propios.length === 0 && !previa.campanas.some((c) => c.segmentos.some((s) => s.clave === clave)));
    }
  });
}

// ---- The WhatsApp of the campaign, the supervision and «Antes de crear» (W-1) -----------------------------------------------

/** The preview when it is the one of the form as it is now; while a new one is being asked for it is stale, and the form is what says. */
const previaVigente = (): PrevisualizacionCampanas | null => (panelPrevia.dataset.calculando === 'true' ? null : estado.previa);

const whatsapp = montarWhatsappCampana($<HTMLElement>('[data-whatsapp-campana]'), {
  alCambiar: ({ numero, valido }) => {
    borrador().whatsappInvalido = !valido;
    if (!valido) {
      // The preview stays with the last number that was valid: what is typed now only stops creating.
      pintarProblemas();
      pintarRequisitos();
      return;
    }
    borrador().whatsapp = numero;
    cambioDelFormulario();
  },
});

function pintarWhatsapp(): void {
  whatsapp.pintar({ visible: estado.usaWhatsapp, compartido: estado.contacto, href: enlaceConVolver('/contacto', volverActual()) });
}

/** The latest question about the texts wins: one that arrives late is dropped. */
let lecturaDelEnlace = 0;

/**
 * Whether a message that enters the lot carries `[whatsapp]`. The texts are read once and kept, so most of the time the answer is at hand; a text
 * not read yet makes the answer wait for it, and a newer question makes the older one stale (it never paints over it).
 */
function refrescarWhatsapp(): void {
  const lectura = ++lecturaDelEnlace;
  const ids = mensajesQueEntran(borrador(), previaVigente());
  const decidir = (): void => {
    const usa = ids.some((id) => textosResueltos.get(id)?.includes(MARCADOR_WHATSAPP));
    const cambio = usa !== estado.usaWhatsapp;
    estado.usaWhatsapp = usa;
    borrador().whatsappVisible = usa;
    pintarWhatsapp();
    pintarRequisitos();
    if (!cambio) return;
    // The number typed counts as a problem, and travels, only while its block is on screen.
    pintarProblemas();
    if (borrador().whatsapp !== null) programarPrevia();
  };
  if (ids.every((id) => textosResueltos.has(id))) return decidir();
  void Promise.all(ids.map((id) => textoDe(id).catch(() => ''))).then(() => {
    if (lectura === lecturaDelEnlace) decidir();
  });
}

/** «Van los 3 supervisores por defecto», or the sentence of `sin_supervisores`: what goes in the lot is not chosen here, it is the default list. */
function pintarSupervision(): void {
  const n = estado.supervisores;
  $<HTMLElement>('[data-supervision-linea]').textContent =
    n === 0 ? t('whatsmkt.codigo.sin_supervisores') : n === 1 ? t('canal.supervision.defecto.uno') : t('canal.supervision.defecto', { n });
}

/** «Antes de crear»: informative only (what stops creating is the list of problems). It waits for the selector, so its first paint is the real one. */
function pintarRequisitos(): void {
  if (!montado || !estado.borrador) return;
  const { modo, mensajeGlobal, mensajesPorSegmento, definicionId } = borrador();
  pintarAntesDeCrear(
    $<HTMLElement>('[data-antes-de-crear]'),
    requisitosDeCampana({
      seleccion: { lista: baseDeSeleccion() !== null, id: estado.seleccion?.guardada?.id ?? null },
      supervisores: estado.supervisores,
      definicion: { id: definicionId, hayDefiniciones: estado.definiciones.length > 0 },
      mensajes: { modo, mensajeGlobal, mensajesPorSegmento, claves: estado.segmentos.map((s) => s.clave), disponibles: new Set(estado.textos.map((x) => x.id)) },
      previa: previaVigente(),
      pideWhatsapp: estado.usaWhatsapp,
      whatsapp: whatsapp.valor(),
      compartido: estado.contacto,
      volver: volverActual(),
    }),
  );
}

// ---- 4. Programming ------------------------------------------------------------------------------------------------

const campoFecha = $<HTMLInputElement>('#wm-fecha');
const errorHorarios = $<HTMLElement>('[data-horarios-error]');

function pintarHorarios(): void {
  const config = estado.configuracion!;
  const caja = $<HTMLElement>('[data-horarios]');
  caja.replaceChildren(
    ...(['horario_1', 'horario_2'] as const).map((franja) => {
      const horario = config[franja];
      const etiqueta = document.createElement('label');
      etiqueta.className = 'wm-check';
      const entrada = document.createElement('input');
      entrada.type = 'checkbox';
      entrada.dataset.franja = franja;
      entrada.checked = borrador().horarios[franja];
      entrada.addEventListener('change', () => {
        borrador().horarios[franja] = entrada.checked;
        pintarErroresLocales();
        cambioDelFormulario();
      });
      const cuerpo = document.createElement('span');
      cuerpo.className = 'wm-check__cuerpo';
      const titulo = document.createElement('span');
      titulo.className = 'wm-check__titulo';
      titulo.textContent = t('whatsmkt.programacion.horario', {
        n: franja === 'horario_1' ? 1 : 2,
        desde: horario.inicio,
        hasta: horario.fin,
      });
      cuerpo.append(titulo);
      etiqueta.append(entrada, cuerpo);
      return etiqueta;
    }),
  );
}

const errorFecha = $<HTMLElement>('[data-fecha-error]');
const botonUsarFecha = $<HTMLButtonElement>('[data-fecha-usar]');

/**
 * The send date: the API's suggestion, not before the earliest allowed. A date that is not a working day comes back from the
 * preview as a problem; it is said under the field, with the suggested day to take in one click.
 */
function pintarFecha(): void {
  campoFecha.min = estado.programacion?.minima ?? '';
  // A date being typed is not overwritten by a preview that arrives in the middle.
  if (document.activeElement !== campoFecha) campoFecha.value = borrador().fechaEnvio;
  const problema = (estado.previa?.problemas ?? []).find((p) => p.codigo === 'fecha_no_gestionable');
  const sugerida = problema ? (problema.parametros as Record<string, string | undefined>).sugerida : undefined;
  errorFecha.textContent = problema ? textoDeProblema(problema) : estado.errorProgramacion;
  if (problema) campoFecha.setAttribute('aria-invalid', 'true');
  else campoFecha.removeAttribute('aria-invalid');
  botonUsarFecha.hidden = !sugerida;
  if (sugerida) {
    botonUsarFecha.dataset.fecha = sugerida;
    botonUsarFecha.textContent = t('whatsmkt.programacion.usar', { fecha: formatDate(sugerida) });
  }
}

campoFecha.addEventListener('change', () => {
  avisoFechaVencida.hidden = true;
  borrador().fechaEnvio = campoFecha.value;
  cambioDelFormulario();
});
botonUsarFecha.addEventListener('click', () => {
  const sugerida = botonUsarFecha.dataset.fecha;
  if (!sugerida) return;
  borrador().fechaEnvio = sugerida;
  campoFecha.value = sugerida;
  campoFecha.focus();
  cambioDelFormulario();
});
$<HTMLInputElement>('#wm-antes').addEventListener('change', (evento) => {
  borrador().antes = (evento.target as HTMLInputElement).checked;
});

// ---- 5. Sending --------------------------------------------------------------------------------------------------------

const selectAdjunto = $<HTMLSelectElement>('#wm-adjunto');
const selectFoto = $<HTMLSelectElement>('#wm-foto');
const campoVcard = $<HTMLInputElement>('#wm-vcard');
const errorEnvio = $<HTMLElement>('[data-envio-error]');

function pintarEnvio(): void {
  selectAdjunto.replaceChildren(opcion('', t('whatsmkt.envio.elegirArchivo')), ...estado.adjuntos.map((a) => opcion(String(a.id), etiquetaDeAdjunto(a))));
  elegir(selectAdjunto, borrador().adjuntoId === null ? '' : String(borrador().adjuntoId));
  // With an empty library there is nothing to choose: the select waits, and «Subir un archivo» beside it fills it.
  selectAdjunto.disabled = estado.adjuntos.length === 0;
  const fotos = estado.adjuntos.filter((a) => a.tipo === 'imagen_jpeg');
  selectFoto.replaceChildren(opcion('', t('whatsmkt.envio.sinFoto')), ...fotos.map((a) => opcion(String(a.id), etiquetaDeAdjunto(a))));
  elegir(selectFoto, borrador().fotoId === null ? '' : String(borrador().fotoId));
  campoVcard.value = borrador().etiquetaVcard;
  // Each type shows only its own fields, and keeps what was written in the others while the analyst looks at another.
  document.querySelectorAll<HTMLElement>('[data-condicional]').forEach((caja) => {
    caja.hidden = caja.dataset.condicional !== borrador().tipoEnvio;
  });
  document.querySelectorAll<HTMLInputElement>('input[name="wm-tipo-envio"]').forEach((radio) => {
    radio.checked = radio.value === borrador().tipoEnvio;
  });
}

document.querySelectorAll<HTMLInputElement>('input[name="wm-tipo-envio"]').forEach((radio) => {
  radio.addEventListener('change', () => {
    if (!radio.checked) return;
    borrador().tipoEnvio = radio.value === 'archivo' ? 'archivo' : radio.value === 'vcard' ? 'vcard' : 'solo_texto';
    document.querySelectorAll<HTMLElement>('[data-condicional]').forEach((caja) => {
      caja.hidden = caja.dataset.condicional !== borrador().tipoEnvio;
    });
    pintarErroresLocales();
    cambioDelFormulario();
  });
});
selectAdjunto.addEventListener('change', () => {
  borrador().adjuntoId = aNumero(selectAdjunto.value);
  pintarErroresLocales();
  cambioDelFormulario();
});
selectFoto.addEventListener('change', () => {
  borrador().fotoId = aNumero(selectFoto.value);
  cambioDelFormulario();
});
campoVcard.addEventListener('input', () => {
  borrador().etiquetaVcard = campoVcard.value;
  pintarErroresLocales();
  cambioDelFormulario();
});

/** What an upload leaves in the library is listed and chosen in its select, as if it had been picked there (§3.6). */
function usarAdjunto(adjunto: AdjuntoWhatsmkt, comoFoto: boolean): void {
  if (!estado.adjuntos.some((a) => a.id === adjunto.id)) estado.adjuntos = [...estado.adjuntos, adjunto];
  if (comoFoto) borrador().fotoId = adjunto.id;
  else borrador().adjuntoId = adjunto.id;
  pintarEnvio();
  pintarErroresLocales();
  cambioDelFormulario();
}
montarSubida({ proposito: 'adjunto', select: selectAdjunto, alUsar: (adjunto) => usarAdjunto(adjunto, false) });
montarSubida({ proposito: 'foto', select: selectFoto, alUsar: (adjunto) => usarAdjunto(adjunto, true) });

// ---- 6. Campaign name -------------------------------------------------------------------------------------------------

const campoPlantilla = $<HTMLInputElement>('#wm-plantilla');
const errorPlantilla = $<HTMLElement>('[data-plantilla-error]');

/** The names the lot has or would have: the preview's campaigns, or the segments' (or a single one) before it arrives. */
function nombresActuales(): string[] {
  const campanas =
    estado.previa?.campanas ??
    (borrador().modo === 'global' ? [{ segmentos: [] }] : estado.segmentos.map((s) => ({ segmentos: [s] })));
  return nombresDeLote(borrador().plantilla, campanas, estado.seleccion?.fechaCorte ?? FECHA_DE_EJEMPLO.replaceAll('.', '-'));
}

function pintarNombre(): void {
  const nombres = nombresActuales();
  const largo = Math.max(0, ...nombres.map((nombre) => nombre.length));
  const contador = $<HTMLElement>('[data-contador]');
  contador.textContent = t('whatsmkt.configuracion.nombre.contador', { largo, maximo: LARGO_MAXIMO_NOMBRE });
  contador.dataset.excede = String(largo > LARGO_MAXIMO_NOMBRE);
  // In a lot, a template without {segmento} gets the segment added at the end (DU-WM-6): the hint says it.
  const enLote = (estado.previa?.campanas.length ?? (borrador().modo === 'por_segmento' ? estado.segmentos.length : 1)) > 1;
  $<HTMLElement>('[data-segmento-al-final]').hidden = !(enLote && !borrador().plantilla.includes('{segmento}'));
}

function montarNombre(): void {
  const config = estado.configuracion!;
  campoPlantilla.value = borrador().plantilla;
  pintarBotonesDeVariables(
    $<HTMLElement>('[data-variables]'),
    campoPlantilla,
    config.variables_plantilla.map((nombre) => ({ nombre, descripcion: '' })),
  );
  // The helper sets the API's sentence as a title; WhatsMKT has none, and the hint under the chips says it in view.
  $<HTMLElement>('[data-variables]').querySelectorAll('button').forEach((boton) => boton.removeAttribute('title'));
  pintarNombre();
}

campoPlantilla.addEventListener('input', () => {
  borrador().plantilla = campoPlantilla.value;
  pintarNombre();
  pintarErroresLocales();
  cambioDelFormulario();
});

// ---- The problems that stop creating -------------------------------------------------------------------------------------

const idDeSeccion = (seccion: SeccionDeProblema): string => `wm-sec-${seccion === 'whatsapp' || seccion === 'supervisores' ? 'previa' : seccion}`;

function localesActuales(): ProblemaLocal[] {
  return problemasLocales(borrador(), estado.configuracion?.variables_plantilla ?? [], nombresActuales());
}

/** The local problems of the sections already left, under their fields; each field is only told what is its. */
function pintarErroresLocales(): void {
  const visibles = localesActuales().filter((p) => estado.tocadas.has(p.seccion));
  const de = (seccion: SeccionDeProblema, codigos?: string[]): string =>
    visibles.filter((p) => p.seccion === seccion && (!codigos || codigos.includes(p.codigo))).map((p) => p.texto).join(' ');
  errorHorarios.textContent = de('programacion');
  errorEnvio.textContent = [estado.errorAdjuntos, de('envio')].filter(Boolean).join(' ');
  errorPlantilla.textContent = de('nombre');
  // What the API said about the definition (a list or a read that failed) comes before what the form says by itself.
  errorDefinicion.textContent = estado.errorDefinicion || estado.errorDeVuelta || de('archivo');
  // The field of each error is marked too, as the select of a message is when its message has a problem.
  const hay = (codigo: string): boolean => visibles.some((p) => p.codigo === codigo);
  marcar(selectDefinicion, estado.errorDefinicion !== '' || estado.errorDeVuelta !== '' || hay('sin_definicion'));
  marcar(selectAdjunto, hay('sin_adjunto'));
  marcar(campoVcard, hay('sin_etiqueta'));
  marcar(campoPlantilla, visibles.some((p) => p.seccion === 'nombre'));
}

function marcar(campo: HTMLElement, invalido: boolean): void {
  if (invalido) campo.setAttribute('aria-invalid', 'true');
  else campo.removeAttribute('aria-invalid');
}

/** Leaving a section tells it its local problems. Nothing moves at a click: «Crear» is off, so none is lost (T-WM-F2a2 will guard it). */
document.querySelectorAll<HTMLElement>('section[id^="wm-sec-"]').forEach((seccion) => {
  seccion.addEventListener('focusout', (evento) => {
    const destino = evento.relatedTarget;
    if (destino instanceof Node && seccion.contains(destino)) return;
    const nombre = seccion.id.replace('wm-sec-', '') as SeccionDeProblema;
    estado.tocadas.add(nombre);
    pintarErroresLocales();
  });
  // A section the analyst changed tells its errors as soon as they exist: a vCard without its label is said under the label.
  (['input', 'change'] as const).forEach((tipo) =>
    seccion.addEventListener(tipo, (evento) => {
      // The date is not what the time slots are about: picking it does not ask for them yet.
      if (evento.target === campoFecha) return;
      estado.tocadas.add(seccion.id.replace('wm-sec-', '') as SeccionDeProblema);
      pintarErroresLocales();
    }),
  );
});

/** The field each problem is about, when it is not the first control of its section. */
const CAMPO_DE_CODIGO: Record<string, string> = {
  sin_definicion: '#wm-definicion',
  definicion_no_whatsmkt: '#wm-definicion',
  sin_horario: '[data-franja]',
  sin_adjunto: '#wm-adjunto',
  sin_etiqueta: '#wm-vcard',
  variable_inexistente: '#wm-plantilla',
  nombre_largo: '#wm-plantilla',
  fecha_no_gestionable: '#wm-fecha',
};

/** Take the focus to the field a problem is about: the select of its segment's message, or the field its code names. */
function irAlCampo(seccion: SeccionDeProblema, codigo: string, segmento: string | null = null): void {
  const sec = document.getElementById(idDeSeccion(seccion));
  // The number of this campaign is the block's own: it knows which control is the field.
  if (codigo === 'telefono_invalido') {
    whatsapp.enfocar();
    sec?.querySelector<HTMLElement>('[data-whatsapp-campana]')?.scrollIntoView({ block: 'center' });
    return;
  }
  const destino =
    seccion === 'mensaje'
      ? `#wm-mensaje-${segmento ?? 'global'}`
      : (CAMPO_DE_CODIGO[codigo] ?? 'select, input, button');
  const campo = sec?.querySelector<HTMLElement>(destino) ?? sec?.querySelector<HTMLElement>('select, input, button') ?? sec?.querySelector<HTMLElement>('h2');
  campo?.focus();
  (campo ?? sec)?.scrollIntoView({ block: 'center' });
}

/** The prefix of a problem: each range's label by its key; the key of a joined campaign (its first segment) names all the segments it holds (§15.1). */
const etiquetasDeSegmentos = (): Record<string, string> => ({
  ...Object.fromEntries(estado.segmentos.map((s) => [s.clave, nombreDeSegmento(s)])),
  ...Object.fromEntries(
    (estado.previa?.campanas ?? [])
      .filter((c) => c.segmento !== null && c.segmentos.length > 1)
      .map((c) => [c.segmento, etiquetaDeSegmentos(c.segmentos, t)]),
  ),
});

function pintarProblemas(): void {
  const etiquetas = etiquetasDeSegmentos();
  const delServidor = (estado.previa?.problemas ?? []).filter((p) => p.codigo !== 'sin_productos');
  const lista = $<HTMLElement>('[data-problemas-lista]');
  const items: HTMLElement[] = [];
  localesActuales().forEach((problema) => items.push(itemDeProblema(problema.texto, problema.seccion, problema.codigo)));
  delServidor.forEach((problema) => {
    items.push(
      itemDeProblema(textoDeProblemaConSegmento(problema, etiquetas), seccionDeProblema(problema.codigo), problema.codigo, problema.segmento),
    );
  });
  lista.replaceChildren(...items);
  // The links of the list are drawn here, after the ones of the page were pointed: they take the way back of the moment.
  pintarEnlacesDeConfiguracion();
  $<HTMLElement>('[data-problemas]').hidden = items.length === 0;
  pintarCrear(items.length);
}

/** A problem with its text and, when it has a section, the link that takes the focus there (or to the screen that fixes it). */
function itemDeProblema(texto: string, seccion: SeccionDeProblema | null, codigo: string, segmento: string | null = null): HTMLElement {
  const item = document.createElement('li');
  item.append(texto);
  // The message has more macros than WhatsMKT takes: «Ir al campo» would leave the person at the select, and the fix is in the message itself (§17.5).
  if (codigo === 'demasiadas_macros') {
    item.append(' ', enlaceEditarConfig(segmento ?? 'global'));
    return item;
  }
  if (seccion === null) return item;
  item.append(' ');
  if (seccion === 'supervisores' || seccion === 'whatsapp') {
    // They are fixed in another screen, which brings the analyst back here.
    const enlace = document.createElement('a');
    enlace.dataset.enlaceProblema = seccion;
    enlace.href = enlaceConVolver(seccion === 'supervisores' ? '/supervisores' : '/contacto', volverActual());
    enlace.textContent = t(seccion === 'supervisores' ? 'whatsmkt.previa.irSupervisores' : 'whatsmkt.previa.irWhatsapp');
    item.append(enlace);
    return item;
  }
  const boton = document.createElement('button');
  boton.type = 'button';
  boton.className = 'wm-enlace';
  boton.textContent = t('whatsmkt.previa.irAlCampo');
  boton.addEventListener('click', () => irAlCampo(seccion, codigo, segmento));
  item.append(boton);
  return item;
}

const botonCrear = $<HTMLButtonElement>('[data-crear]');
const barraCrear = $<HTMLElement>('[data-barra]');
const alertaCrear = $<HTMLElement>('[data-crear-error]');
const avisoFechaVencida = $<HTMLElement>('[data-fecha-vencida]');
const ficha = montarFicha();
let problemasActuales = 0;

/**
 * «Crear» is on when nothing stops it and the preview on screen is the one of the form as it is now: not while a new one is being asked for
 * and not while the lot is being created. After creating, the form is inert and «Armar otra campaña» starts again.
 */
function pintarCrear(problemas = problemasActuales): void {
  problemasActuales = problemas;
  const cantidad = estado.previa?.campanas.length ?? 0;
  const calculando = panelPrevia.dataset.calculando === 'true';
  botonCrear.disabled = problemas > 0 || cantidad === 0 || calculando || estado.creando;
  // The bar says why it is off (§3.3): the problems, the failure of the preview, or that the preview has no campaign at all.
  $<HTMLElement>('[data-crear-motivo]').textContent = motivoDeLaBarra({
    ocupado: calculando || estado.creando,
    problemas,
    errorDePrevia: $<HTMLElement>('[data-previa-error]').textContent ?? '',
    sinCargas: estado.previa !== null && cantidad === 0 ? textoSinProductos(estado.previa) : '',
  });
}

/** The sentence of a preview with no campaign: the API's own problem, or the key of this build. */
function textoSinProductos(previa: PrevisualizacionCampanas): string {
  const problema = previa.problemas.find((p) => p.codigo === 'sin_productos');
  return problema ? textoDeProblema(problema) : t('whatsmkt.codigo.sin_productos');
}

function limpiarFalloDeCrear(): void {
  alertaCrear.hidden = true;
  $<HTMLElement>('[data-crear-error-lista]').replaceChildren();
  avisoFechaVencida.hidden = true;
}

/** The send date stopped being a working day between the preview and creating: the next one is offered, and what was written stays. */
function mostrarFechaVencida({ fecha, sugerida }: Pick<ErrorFechaNoGestionable, 'fecha' | 'sugerida'>): void {
  $<HTMLElement>('[data-fecha-vencida-texto]').textContent = t('whatsmkt.crear.fechaVencida', { fecha: formatDate(fecha), sugerida: formatDate(sugerida) });
  const usar = $<HTMLButtonElement>('[data-fecha-vencida-usar]');
  usar.dataset.fecha = sugerida;
  usar.textContent = t('whatsmkt.programacion.usar', { fecha: formatDate(sugerida) });
  avisoFechaVencida.hidden = false;
  avisoFechaVencida.scrollIntoView({ block: 'center' });
}

$<HTMLButtonElement>('[data-fecha-vencida-usar]').addEventListener('click', (evento) => {
  const sugerida = (evento.currentTarget as HTMLElement).dataset.fecha;
  if (!sugerida) return;
  borrador().fechaEnvio = sugerida;
  campoFecha.value = sugerida;
  avisoFechaVencida.hidden = true;
  campoFecha.focus();
  cambioDelFormulario();
});

/** The reason a lot was not created, at the top and in an alert: the problems of a 422 each on its line, or the one sentence of the rest. */
function decirFalloDeCrear(caido: unknown): void {
  if (caido instanceof ApiError && caido.status === 409 && caido.cuerpo?.codigo === 'fecha_no_gestionable') {
    mostrarFechaVencida(caido.cuerpo as unknown as ErrorFechaNoGestionable);
    return;
  }
  const etiquetas = etiquetasDeSegmentos();
  const problemas = caido instanceof ApiError && Array.isArray(caido.cuerpo?.problemas) ? (caido.cuerpo.problemas as ProblemaCampana[]) : [];
  const delModulo = errorDeModulo(caido);
  const lineas =
    problemas.length > 0
      ? problemas.map((p) => textoDeProblemaConSegmento(p, etiquetas))
      : [delModulo ? textoDeCodigo(delModulo, delModulo as unknown as Record<string, string | number | null>) : mensajeDeError(caido)];
  $<HTMLElement>('[data-crear-error-lista]').replaceChildren(
    ...lineas.map((texto) => {
      const linea = document.createElement('p');
      linea.textContent = texto;
      return linea;
    }),
  );
  alertaCrear.hidden = false;
  alertaCrear.focus();
  alertaCrear.scrollIntoView({ block: 'start' });
}

/** Creates the whole lot with what the preview on screen showed, and shows the card to upload it; if it fails nothing was created. */
async function crear(): Promise<void> {
  const base = baseDeSeleccion();
  const entrada = base ? entradaDePrevisualizacion(base, borrador()) : null;
  const previa = estado.previa;
  if (!entrada || !previa || previa.campanas.length === 0) return;
  limpiarFalloDeCrear();
  estado.creando = true;
  ocupado(botonCrear, true);
  pintarCrear();
  try {
    const creadas = await crearCampanas(entradaDeCreacion(entrada, previa, borrador(), nombresActuales()));
    cerrarFormulario();
    ficha.mostrar(
      creadas,
      estado.adjuntos,
      (campana) => etiquetaDeSegmentos(campana.segmentos, t) || campana.nombre,
    );
  } catch (caido) {
    decirFalloDeCrear(caido);
  } finally {
    estado.creando = false;
    ocupado(botonCrear, false);
    pintarCrear();
  }
}
botonCrear.addEventListener('click', () => void crear());

/**
 * The lot exists: the card takes the place of the preview and the form stops answering, so the same lot is not created twice by accident.
 * Another campaign starts from a clean page (what MOWA MES does).
 */
function cerrarFormulario(): void {
  panelPrevia.hidden = true;
  barraCrear.hidden = true;
  document.querySelectorAll<HTMLElement>('[data-formulario] > section.panel:not(#wm-sec-ficha)').forEach((seccion) => (seccion.inert = true));
  raiz.inert = true;
}
$<HTMLButtonElement>('[data-creada-otra]').addEventListener('click', () => window.location.reload());

// ---- 7. Preview ----------------------------------------------------------------------------------------------------------

const campanas = $<HTMLElement>('[data-campanas]');
const bloqueCampana = $<HTMLElement>('[data-campana]');
const pagerExclusiones = $<HTMLElement>('[data-exclusiones-pager]');
const pagerFuera = $<HTMLElement>('[data-fuera-pager]');

function marcarCalculando(si: boolean): void {
  panelPrevia.dataset.calculando = String(si);
  panelPrevia.setAttribute('aria-busy', String(si));
  pintarCrear();
}

function pintarExclusiones(campana: CampanaPrevista): void {
  const pagina = paginar(campana.exclusiones, estado.paginaExclusiones, FILAS_POR_PAGINA);
  estado.paginaExclusiones = pagina.pagina;
  $<HTMLElement>('[data-exclusiones]').replaceChildren(
    campana.exclusiones.length === 0 ? vacio(t('whatsmkt.previa.sinExclusiones')) : tablaDeExclusiones(pagina.filas, campana.segmentos),
  );
  pintarPaginador(pagerExclusiones, pagina.hayPaginador ? pagina : null);
  const truncadas = $<HTMLElement>('[data-exclusiones-truncadas]');
  const recortada = campana.total_exclusiones > campana.exclusiones.length;
  truncadas.hidden = !recortada;
  truncadas.textContent = recortada
    ? t('whatsmkt.previa.exclusionesTruncadas', { mostradas: formatNumber(campana.exclusiones.length), total: formatNumber(campana.total_exclusiones) })
    : '';
}

function pintarMuestra(campana: CampanaPrevista): void {
  const { envoltorio, cuerpo } = tabla('wm-muestra', campana.cabeceras.map((c) => [c.nombre, false] as [string, boolean]), { apilable: true });
  // Each header is the name as it goes in the file and, under it, the label of the column (muted).
  envoltorio.querySelectorAll('thead th').forEach((th, i) => {
    const etiqueta = campana.cabeceras[i].etiqueta;
    if (!etiqueta) return;
    const segunda = document.createElement('span');
    segunda.className = 'wm-cabecera__etiqueta';
    segunda.textContent = etiqueta;
    th.append(document.createElement('br'), segunda);
  });
  campana.muestra.forEach((fila) => {
    const nodo = document.createElement('tr');
    fila.celdas.forEach((valor, i) => {
      const dato = celda('td', valor ?? '', 'mono', campana.cabeceras[i]?.nombre ?? '');
      if (i === 0 && fila.supervision) {
        const marca = document.createElement('span');
        marca.className = 'tag tag--info';
        marca.textContent = t('whatsmkt.previa.cifra.supervision');
        dato.append(' ', marca);
      }
      nodo.append(dato);
    });
    cuerpo.append(nodo);
  });
  $<HTMLElement>('[data-muestra]').replaceChildren(envoltorio);
  $<HTMLElement>('[data-macros-renumeradas]').hidden = !campana.macros_renumeradas;
}

function pintarCampana(): void {
  const previa = estado.previa;
  const campana = previa?.campanas[estado.campanaElegida] ?? null;
  bloqueCampana.hidden = campana === null;
  if (!previa || !campana) return;

  $<HTMLElement>('[data-cifras]').replaceChildren(
    cifra(t('whatsmkt.previa.cifra.filas'), formatNumber(campana.cantidad), undefined, false, icono('filas')),
    cifra(t('whatsmkt.previa.cifra.supervision'), formatNumber(campana.supervisores), undefined, false, icono('supervision')),
    cifra(t('whatsmkt.previa.cifra.excluidos'), formatNumber(campana.total_exclusiones), undefined, false, icono('excluidos')),
  );
  const nombre = nombresActuales()[estado.campanaElegida] ?? '';
  // «Nombre de la campaña 9 to 30 days:» in the screen's language; the name itself keeps the label in Spanish (§13.1).
  const rango = etiquetaDeSegmentos(campana.segmentos, t);
  $<HTMLElement>('[data-nombre-rotulo]').textContent = rango === '' ? t('whatsmkt.seccion.nombre') : t('whatsmkt.nombre.resultante', { segmento: rango });
  $<HTMLElement>('[data-nombre-resultante]').textContent = nombre;
  // Why several segments came out as one campaign (§15.2); with one segment there is nothing to say.
  const unidos = $<HTMLElement>('[data-segmentos-unidos]');
  unidos.hidden = campana.segmentos.length < 2;
  unidos.textContent = unidos.hidden ? '' : t('whatsmkt.previa.segmentosUnidos', { segmentos: rango });
  // The supervisors go in the first campaign only; the others say why theirs is 0 (not in a global lot, which has one campaign).
  const soloPrimera = $<HTMLElement>('[data-supervision-solo-primera]');
  soloPrimera.hidden = !(borrador().modo === 'por_segmento' && estado.campanaElegida > 0 && campana.supervisores === 0);
  const ejemplo = $<HTMLElement>('[data-ejemplo]');
  $<HTMLElement>('[data-ejemplo-bloque]').hidden = campana.mensaje_ejemplo === null;
  ejemplo.textContent = campana.mensaje_ejemplo ?? '';
  pintarMuestra(campana);
  pintarExclusiones(campana);
}

function pintarSelectorDeCampanas(): void {
  const lista = estado.previa?.campanas ?? [];
  campanas.hidden = lista.length < 2;
  campanas.replaceChildren(
    ...lista.map((campana, indice) => {
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'segmented__item';
      boton.setAttribute('aria-pressed', String(indice === estado.campanaElegida));
      boton.textContent = `${etiquetaDeSegmentos(campana.segmentos, t)} (${formatNumber(campana.cantidad)})`;
      boton.addEventListener('click', () => {
        estado.campanaElegida = indice;
        estado.paginaExclusiones = 1;
        pintarSelectorDeCampanas();
        pintarCampana();
        // Drawn again: the focus goes back to the one chosen, and the box scrolls to show it whole (§13.4).
        const elegida = campanas.querySelectorAll<HTMLElement>('button')[indice];
        elegida?.focus({ preventScroll: true });
        elegida?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      });
      return boton;
    }),
  );
}

function pintarFuera(): void {
  const previa = estado.previa;
  const visible = previa !== null && borrador().modo === 'por_segmento' && previa.total_exclusiones_sin_campana > 0;
  $<HTMLElement>('[data-fuera]').hidden = !visible;
  if (!previa || !visible) return;
  $<HTMLElement>('[data-fuera-titulo]').textContent = t('whatsmkt.previa.fuera.titulo', { n: formatNumber(previa.total_exclusiones_sin_campana) });
  const pagina = paginar(previa.exclusiones_sin_campana, estado.paginaFuera, FILAS_POR_PAGINA);
  estado.paginaFuera = pagina.pagina;
  $<HTMLElement>('[data-fuera-tabla]').replaceChildren(tablaDeExclusiones(pagina.filas));
  pintarPaginador(pagerFuera, pagina.hayPaginador ? pagina : null);
  const recortada = previa.total_exclusiones_sin_campana > previa.exclusiones_sin_campana.length;
  const aviso = $<HTMLElement>('[data-fuera-truncadas]');
  aviso.hidden = !recortada;
  aviso.textContent = recortada
    ? t('whatsmkt.previa.fuera.truncadas', {
        mostradas: formatNumber(previa.exclusiones_sin_campana.length),
        total: formatNumber(previa.total_exclusiones_sin_campana),
      })
    : '';
}

function pintarResumen(): void {
  const resumen = $<HTMLElement>('[data-resumen]');
  const previa = estado.previa;
  if (!previa || previa.campanas.length === 0) {
    resumen.replaceChildren();
    return;
  }
  const filas = previa.campanas.reduce((suma, c) => suma + c.cantidad, 0);
  const principal =
    previa.campanas.length > 1
      ? t('whatsmkt.previa.resumenVarias', { n: previa.campanas.length, filas: formatNumber(filas) })
      : t('whatsmkt.previa.resumenUna', { filas: formatNumber(filas) });
  resumen.replaceChildren(document.createTextNode(principal));
  const fuera = previa.total_exclusiones_sin_campana;
  if (fuera > 0 && borrador().modo === 'por_segmento') {
    // The products out of every campaign are counted here and listed below: the sentence links to their table.
    const enlace = document.createElement('a');
    enlace.href = '#wm-fuera-titulo';
    enlace.textContent = t(fuera === 1 ? 'whatsmkt.previa.resumenFueraUno' : 'whatsmkt.previa.resumenFuera', { n: formatNumber(fuera) }).replace(/^·\s*/, '');
    resumen.append(' · ', enlace);
  }
}

function pintarPrevia(): void {
  const previa = estado.previa;
  pintarResumen();
  const sinCampanas = previa !== null && previa.campanas.length === 0;
  const aviso = $<HTMLElement>('[data-sin-campanas]');
  aviso.hidden = !sinCampanas;
  if (sinCampanas) $<HTMLElement>('[data-sin-campanas-texto]').textContent = textoSinProductos(previa);
  if (previa && estado.campanaElegida >= previa.campanas.length) estado.campanaElegida = 0;
  pintarSelectorDeCampanas();
  pintarCampana();
  pintarFuera();
  pintarProblemasDeMensaje();
  pintarFecha();
  pintarProblemas();
  pintarNombre();
  // The campaigns of the preview are the messages that enter: the block of the WhatsApp and its row follow them.
  refrescarWhatsapp();
}

/** What the selection says, if it is enough to ask for a preview. */
function baseDeSeleccion(): SeleccionBase | null {
  const seleccion = estado.seleccion;
  if (!seleccion || !seleccion.fechaCorte || !seleccion.guardada || !seleccion.aplicable || seleccion.consulta.cantidad === null) return null;
  return { fechaCorte: seleccion.fechaCorte, consulta: seleccion.consulta, guardadaId: seleccion.guardada.id };
}

/**
 * Why the form is not there, in the guard notice (neutral: not having chosen yet is a normal state): none chosen, or one without a quantity. A saved
 * selection that does not apply says so in the selector itself.
 */
function pintarGuardia(): void {
  const seleccion = estado.seleccion;
  const clave = !seleccion?.guardada
    ? 'whatsmkt.campana.sinSeleccion'
    : !seleccion.fechaCorte || !seleccion.aplicable
      ? null
      : seleccion.consulta.cantidad === null
        ? 'whatsmkt.campana.sinCantidad'
        : null;
  $<HTMLElement>('[data-guardia]').hidden = clave === null;
  if (clave !== null) $<HTMLElement>('[data-guardia-texto]').textContent = t(clave);
}

/** Ask for the preview of what the form holds now; a newer ask cancels the older one. */
function programarPrevia(espera = ESPERA_PREVIA): void {
  window.clearTimeout(temporizador);
  controlPrevia?.abort();
  const base = baseDeSeleccion();
  formulario.hidden = base === null;
  pintarGuardia();
  pintarRequisitos();
  const entrada = base ? entradaDePrevisualizacion(base, borrador()) : null;
  $<HTMLElement>('[data-previa-error]').textContent = '';
  if (!entrada) {
    estado.previa = null;
    marcarCalculando(false);
    pintarPrevia();
    return;
  }
  const control = new AbortController();
  controlPrevia = control;
  marcarCalculando(true);
  temporizador = window.setTimeout(async () => {
    try {
      const respuesta = await previsualizarCampanas(entrada, control.signal);
      if (control.signal.aborted) return;
      estado.previa = respuesta;
    } catch (caido) {
      if (caido instanceof DOMException && caido.name === 'AbortError') return;
      estado.previa = null;
      $<HTMLElement>('[data-previa-error]').textContent = mensajeDeError(caido);
    }
    if (controlPrevia === control) marcarCalculando(false);
    pintarPrevia();
  }, espera);
}

/** Every field that changes what the preview says asks again; the problems and the counter are painted at once. */
function cambioDelFormulario(): void {
  pintarProblemas();
  pintarNombre();
  refrescarWhatsapp();
  programarPrevia();
}

pagerExclusiones.querySelector('[data-page-prev]')!.addEventListener('click', () => {
  estado.paginaExclusiones -= 1;
  const campana = estado.previa?.campanas[estado.campanaElegida];
  if (campana) pintarExclusiones(campana);
});
pagerExclusiones.querySelector('[data-page-next]')!.addEventListener('click', () => {
  estado.paginaExclusiones += 1;
  const campana = estado.previa?.campanas[estado.campanaElegida];
  if (campana) pintarExclusiones(campana);
});
pagerFuera.querySelector('[data-page-prev]')!.addEventListener('click', () => {
  estado.paginaFuera -= 1;
  pintarFuera();
});
pagerFuera.querySelector('[data-page-next]')!.addEventListener('click', () => {
  estado.paginaFuera += 1;
  pintarFuera();
});

// ---- 1. Base: the selection (its «Editar en Cartera» link is the selector's own) ----------------------------------------

raiz.addEventListener(EVENTO_SELECCION, (evento) => {
  estado.seleccion = (evento as CustomEvent<EstadoSeleccion>).detail ?? controlador?.estado() ?? null;
  // The way back of the other tools carries the selection saved.
  if (estado.borrador) pintarEnlaceColumnas();
  pintarEnlacesDeConfiguracion();
  pintarSupervision();
  estado.campanaElegida = 0;
  programarPrevia(0);
});

/** Coming back from Cartera: the selection `?seleccion=` names is loaded; if it is gone, none is chosen and a notice says why. */
function restaurarAlVolver(): void {
  if (!controlador) return;
  const id = seleccionDeLaUrl(window.location.search);
  if (id !== null && !controlador.cargarGuardada(id)) $<HTMLElement>('[data-seleccion-borrada]').hidden = false;
  if (new URLSearchParams(window.location.search).has('seleccion')) window.history.replaceState(null, '', window.location.pathname);
}

// ---- Boot -----------------------------------------------------------------------------------------------------------------

function sinConexion(si: boolean): void {
  $<HTMLElement>('[data-offline]').hidden = !si;
  $<HTMLElement>('[data-contenido]').hidden = si;
  document.dispatchEvent(new CustomEvent('healthchanged'));
}

/** A list that fails is said in its section; the rest of the screen goes on. */
async function leer<T>(pedido: Promise<T>, vacio: T, alFallar: (texto: string) => void): Promise<T> {
  try {
    return await pedido;
  } catch (caido) {
    if (caido instanceof NetworkError) throw caido;
    alFallar(mensajeDeError(caido));
    return vacio;
  }
}

function repintarTodo(): void {
  pintarTitulos();
  if (!estado.configuracion || !estado.borrador) return;
  pintarSupervision();
  pintarDefinicion();
  pintarColumnas();
  pintarMensajes();
  pintarHorarios();
  pintarFecha();
  pintarEnvio();
  pintarNombre();
  pintarPrevia();
  pintarWhatsapp();
  pintarRequisitos();
  ficha.repintar();
}

/** The two lists of the other screens that this one reads at once: the shared WhatsApp and the supervisors. */
async function leerContactoYSupervision(): Promise<void> {
  const [contacto, supervision] = await Promise.all([obtenerContacto(), obtenerSupervision()]);
  estado.contacto = contacto.whatsapp ?? null;
  estado.supervisores = supervision.supervisores.length;
}

/**
 * Back with the browser's button the page may come from its cache: Contacto, Supervisores, Columnas or the configuration may have changed what
 * this screen shows. The draft stays; what it reads is read again, and a choice that no longer exists is dropped.
 */
async function releerAlVolver(): Promise<void> {
  if (!estado.configuracion || !estado.borrador) return;
  textosLeidos.clear();
  textosResueltos.clear();
  // A list that reads again is not still carrying the failure of the last read.
  estado.errorMensajes = '';
  estado.errorDefinicion = '';
  try {
    const [segmentos] = await Promise.all([listarSegmentos(), leerContactoYSupervision()]);
    const [textos, definiciones] = await Promise.all([
      leer(listarTextos('whatsmkt.mensaje'), estado.textos, (texto) => (estado.errorMensajes = texto)),
      leer(listarDefiniciones(), estado.definiciones as ResumenDefinicion[], (texto) => (estado.errorDefinicion = texto)),
    ]);
    estado.segmentos = segmentos;
    estado.textos = textos;
    estado.definiciones = definicionesDeWhatsmkt(definiciones);
    if (!estado.definiciones.some((d) => d.id === borrador().definicionId)) borrador().definicionId = null;
    // A segment with no message chosen takes the one the configuration has now.
    segmentos.forEach((segmento) => {
      if (borrador().mensajesPorSegmento[segmento.clave] == null) borrador().mensajesPorSegmento[segmento.clave] = segmento.texto_guardado_id;
    });
    repintarTodo();
    void cargarColumnas();
    programarPrevia(0);
  } catch (caido) {
    if (caido instanceof NetworkError) sinConexion(true);
    else mostrarError(caido);
  }
}

window.addEventListener('pageshow', (evento) => {
  if (evento.persisted) void releerAlVolver();
});

async function arrancar(): Promise<void> {
  try {
    const [configuracion, segmentos] = await Promise.all([obtenerConfiguracion(), listarSegmentos(), leerContactoYSupervision()]);
    estado.configuracion = configuracion;
    estado.segmentos = segmentos;
    estado.borrador = borradorInicial(configuracion, segmentos);
    const [textos, adjuntos, definiciones, programacion] = await Promise.all([
      leer(listarTextos('whatsmkt.mensaje'), [] as ResumenTexto[], (texto) => (estado.errorMensajes = texto)),
      leer(listarAdjuntos(false), [] as AdjuntoWhatsmkt[], (texto) => (estado.errorAdjuntos = texto)),
      leer(listarDefiniciones(), [] as ResumenDefinicion[], (texto) => (estado.errorDefinicion = texto)),
      leer(obtenerProgramacion(), null as ProgramacionWhatsmkt | null, (texto) => (estado.errorProgramacion = texto)),
    ]);
    estado.textos = textos;
    estado.adjuntos = adjuntos;
    estado.definiciones = definicionesDeWhatsmkt(definiciones);
    estado.programacion = programacion;
    // The date comes filled with the suggested working day; the analyst can change it.
    if (programacion && borrador().fechaEnvio === '') borrador().fechaEnvio = programacion.sugerida;
    // The default definition, if it is still one of the platform's.
    if (!estado.definiciones.some((d) => d.id === borrador().definicionId)) borrador().definicionId = null;
    // Back from Columnas de carga: the definition it saved is the one chosen, or the screen says why not. Not read when the list itself failed.
    if (estado.errorDefinicion === '') {
      const vuelta = vueltaDeDefinicion(window.location.search, definiciones);
      // A definition that is gone or is not WhatsMKT's leaves the select with none chosen (§12.4), not with the default.
      if (vuelta.tipo === 'elegida') borrador().definicionId = vuelta.id;
      else if (vuelta.tipo !== 'ninguna') borrador().definicionId = null;
      estado.errorDeVuelta = decirLaVuelta(vuelta);
    }
    limpiarLaUrl();

    sinConexion(false);
    pintarDefinicion();
    pintarMensajes();
    pintarHorarios();
    pintarFecha();
    pintarEnvio();
    montarNombre();
    pintarSupervision();
    pintarProblemas();
    refrescarWhatsapp();
    void cargarColumnas();

    if (!montado) {
      controlador = await montarSelector(raiz);
      montado = true;
      restaurarAlVolver();
      estado.seleccion = controlador.estado();
      programarPrevia(0);
    }
  } catch (caido) {
    if (caido instanceof NetworkError) {
      sinConexion(true);
    } else {
      sinConexion(false);
      mostrarError(caido);
    }
  }
}

const reintentar = $<HTMLButtonElement>('[data-reintentar]');
reintentar.addEventListener('click', async () => {
  ocupado(reintentar, true);
  try {
    await arrancar();
  } finally {
    ocupado(reintentar, false);
  }
});

document.addEventListener('languagechange', () => {
  applyTranslations();
  repintarTodo();
});

void arrancar();

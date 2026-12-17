/**
 * The rules of the WhatsMKT campaign screen that need no browser (T-WM-F2a1, docs/whatsmkt-interfaz.md §3): what the
 * form holds, the request for the preview it builds, the problems that stop creating (the API's and the ones the form
 * can say on its own), the names the lot would have, and how a definition's columns and an attachment read on screen.
 *
 * The API stays the judge of every rule; the preview is its answer. What is checked here is what the fields can say
 * before asking, and the text of what comes back.
 */

import type {
  AdjuntoSubido,
  AdjuntoWhatsmkt,
  CampanaPrevista,
  ConfiguracionWhatsmkt,
  FichaCampana,
  MensajeEntrada,
  ModoCampana,
  PeticionCreacion,
  PeticionPrevisualizacion,
  PrevisualizacionCampanas,
  ProblemaCampana,
  SegmentoWhatsmkt,
  TipoEnvio,
} from './api-whatsmkt';
import type { Expresion } from './expresion';
import { textoDeContenido } from './constructor-pantalla';
import { whatsappValido } from './contacto';
import { formatDate } from './format';
import { t } from './i18n';
import type { Consulta } from './seleccion';
import { enlaceEditarEnCartera } from './volver';
import { destinoDeColumnas, enlaceAConfiguracion, enlaceConVolver } from './whatsmkt-vuelta';
import {
  LARGO_MAXIMO_NOMBRE,
  esImagen,
  nombreDeCampana,
  nombreDeSegmentos,
  nombreDeFranja,
  nombreDeTipo,
  tamanoLegible,
  textoDeCodigo,
  type Franja,
} from './whatsmkt';

// ---- What the form holds ------------------------------------------------------------------------------

export interface BorradorCampana {
  modo: ModoCampana;
  /** The definition of the platform chosen; `null` until one is. */
  definicionId: number | null;
  /** The text of the global message (`texto_guardado_id`), or `null`. */
  mensajeGlobal: number | null;
  /** The text of each segment's message by the segment's key; the segment's own from the configuration to begin with. */
  mensajesPorSegmento: Record<string, number | null>;
  /** `YYYY-MM-DD` or `''` while none is chosen. */
  fechaEnvio: string;
  horarios: Record<Franja, boolean>;
  antes: boolean;
  tipoEnvio: TipoEnvio;
  /** What each type keeps while the analyst looks at another: only the chosen type's is sent. */
  adjuntoId: number | null;
  fotoId: number | null;
  etiquetaVcard: string;
  plantilla: string;
  /**
   * The number this campaign uses instead of the shared one (W-1): the last VALID one typed, which is what the requests carry; `null` when there is none.
   * While what is typed is not valid the requests keep carrying the last valid one, and `whatsappInvalido` stops creating.
   */
  whatsapp: string | null;
  whatsappInvalido: boolean;
  /** The block of the WhatsApp is on screen (a message that enters carries the link): only then does the number travel and count as a problem. */
  whatsappVisible: boolean;
}

/**
 * The form as it opens: by segment, each segment with its own message, the configuration's default definition and name
 * template. No time slot is chosen (the analyst decides, RF-WM-07), and no date until one is picked.
 */
export function borradorInicial(configuracion: ConfiguracionWhatsmkt, segmentos: readonly SegmentoWhatsmkt[]): BorradorCampana {
  return {
    modo: 'por_segmento',
    definicionId: configuracion.definicion_defecto_id,
    mensajeGlobal: null,
    mensajesPorSegmento: Object.fromEntries(segmentos.map((segmento) => [segmento.clave, segmento.texto_guardado_id])),
    fechaEnvio: '',
    horarios: { horario_1: false, horario_2: false },
    antes: false,
    tipoEnvio: 'solo_texto',
    adjuntoId: null,
    fotoId: null,
    etiquetaVcard: '',
    plantilla: configuracion.plantilla_nombre,
    whatsapp: null,
    whatsappInvalido: false,
    whatsappVisible: false,
  };
}

export const horariosElegidos = (borrador: BorradorCampana): Franja[] =>
  (['horario_1', 'horario_2'] as const).filter((franja) => borrador.horarios[franja]);

// ---- The request ------------------------------------------------------------------------------------------

/** What the selection says: a cut-off date, its parts in the API's syntax and, if it came from one, its id. */
export interface SeleccionBase {
  fechaCorte: string;
  consulta: Consulta;
  guardadaId: number | null;
}

/**
 * The preview request, or `null` while it cannot be asked: no cut-off date, no top n in the selection (a campaign takes
 * a fixed number of products) or no definition. The message goes by mode (one for the lot, or one per segment, leaving
 * out a segment that has none: the API then takes the one of the configuration). A date that is not typed is not sent.
 */
export function entradaDePrevisualizacion(base: SeleccionBase, borrador: BorradorCampana): PeticionPrevisualizacion | null {
  if (base.consulta.cantidad === null || borrador.definicionId === null) return null;
  const entrada: PeticionPrevisualizacion = {
    fecha_corte: base.fechaCorte,
    filtros: base.consulta.filtros,
    orden: base.consulta.orden,
    cantidad: base.consulta.cantidad,
    seleccion_id: base.guardadaId,
    definicion: { id: borrador.definicionId },
    modo: borrador.modo,
  };
  if (borrador.fechaEnvio !== '') entrada.fecha_envio = borrador.fechaEnvio;
  // The number of this campaign only travels while its block is on screen: without it the shared one is the one that counts.
  if (borrador.whatsappVisible && borrador.whatsapp !== null) entrada.whatsapp = borrador.whatsapp;
  if (borrador.modo === 'global') {
    if (borrador.mensajeGlobal !== null) entrada.mensaje = { texto_guardado_id: borrador.mensajeGlobal };
  } else {
    const elegidos = Object.entries(borrador.mensajesPorSegmento).filter(
      (par): par is [string, number] => par[1] !== null,
    );
    entrada.mensajes = Object.fromEntries(elegidos.map(([clave, id]) => [clave, { texto_guardado_id: id }]));
  }
  return entrada;
}

// ---- Names of the lot (RF-WM-33, DU-WM-6) -------------------------------------------------------------------

/**
 * The name each campaign of the lot would have. In a lot, a template that does not use `{segmento}` gets the segment
 * added at the end so the names do not repeat (DU-WM-6). A campaign with several segments names all of them (§15.1).
 *
 * shortcut: this mirrors the backend's rule to show the names before creating; the real ones are the API's, and the sheet
 * of F2a2 shows them. Upgrade if the rule stops being this one (the preview could return the names).
 */
export function nombresDeLote(
  plantilla: string,
  campanas: ReadonlyArray<{ segmentos: ReadonlyArray<{ etiqueta: string | null }> }>,
  fechaCorte: string,
): string[] {
  const fecha = fechaCorte.replaceAll('-', '.');
  const agregarSegmento = campanas.length > 1 && !plantilla.includes('{segmento}');
  return campanas.map((campana) => {
    const etiqueta = nombreDeSegmentos(campana.segmentos);
    const nombre = nombreDeCampana(plantilla, { fecha_corte: fecha, segmento: etiqueta });
    return agregarSegmento ? `${nombre} ${etiqueta}` : nombre;
  });
}

/** `{variable}` names the template uses that the API does not list, each once, in order. */
export function variablesDesconocidasDeNombre(plantilla: string, validas: readonly string[]): string[] {
  const vistas: string[] = [];
  for (const [, nombre] of plantilla.matchAll(/\{([^{}]*)\}/g)) {
    if (!validas.includes(nombre) && !vistas.includes(nombre)) vistas.push(nombre);
  }
  return vistas;
}

// ---- Problems -----------------------------------------------------------------------------------------------

/** The section of the screen a problem is about, where its «Ir al campo» takes the focus. */
export type SeccionDeProblema = 'archivo' | 'mensaje' | 'programacion' | 'envio' | 'nombre' | 'supervisores' | 'whatsapp';

export function seccionDeProblema(codigo: string): SeccionDeProblema | null {
  if (codigo === 'definicion_no_whatsmkt') return 'archivo';
  if (['sin_mensaje', 'mensaje_deshabilitado', 'macro_inexistente', 'mensaje_con_emoji', 'mensaje_largo'].includes(codigo)) return 'mensaje';
  if (codigo === 'sin_horario' || codigo === 'fecha_no_gestionable') return 'programacion';
  if (codigo === 'nombre_largo' || codigo === 'variable_inexistente') return 'nombre';
  if (codigo.startsWith('foto_') || codigo.startsWith('adjunto_')) return 'envio';
  if (codigo === 'sin_supervisores') return 'supervisores';
  if (codigo === 'sin_whatsapp') return 'whatsapp';
  return null;
}

/**
 * The text of a problem the API answered. A message missing in a global campaign has its own sentence (there is no
 * segment to name); every other code reads under `whatsmkt.codigo.<codigo>` with its parameters, or in the API's own words.
 */
export function textoDeProblema(problema: Pick<ProblemaCampana, 'codigo' | 'detalle' | 'segmento' | 'parametros'>): string {
  if (problema.codigo === 'sin_mensaje' && problema.segmento === null) return t('whatsmkt.problema.sin_mensaje.global');
  if (problema.codigo === 'fecha_no_gestionable') {
    // The API sends both dates as AAAA-MM-DD; the sentence reads them as the rest of the app does («16 oct 2026»).
    const { fecha, sugerida } = problema.parametros as Record<string, string | undefined>;
    return textoDeCodigo(
      { codigo: problema.codigo, detail: problema.detalle },
      { fecha: fecha ? formatDate(fecha) : undefined, sugerida: sugerida ? formatDate(sugerida) : undefined },
    );
  }
  return textoDeCodigo({ codigo: problema.codigo, detail: problema.detalle }, problema.parametros);
}

/** A problem with its segment's name in front when it has one: «Tramo 2 · El mensaje usa [whatsapp] y…». */
export function textoDeProblemaConSegmento(
  problema: Pick<ProblemaCampana, 'codigo' | 'detalle' | 'segmento' | 'parametros'>,
  etiquetas: Readonly<Record<string, string>>,
): string {
  const texto = textoDeProblema(problema);
  return problema.segmento === null ? texto : `${etiquetas[problema.segmento] ?? problema.segmento} · ${texto}`;
}

/** A problem the form finds without asking: where it is, its code (for the text) and what it says. */
export interface ProblemaLocal {
  seccion: SeccionDeProblema;
  codigo: string;
  texto: string;
}

/**
 * What stops creating that the form knows by itself: no definition, a number for this campaign that is not valid (only while its block is
 * on screen), no time slot chosen, a type of sending that lacks its file or its label, a template with a variable the API does not list,
 * or a name over the 75 characters WhatsMKT takes.
 */
export function problemasLocales(
  borrador: BorradorCampana,
  variablesValidas: readonly string[],
  nombres: readonly string[],
): ProblemaLocal[] {
  const problemas: ProblemaLocal[] = [];
  if (borrador.definicionId === null) {
    problemas.push({ seccion: 'archivo', codigo: 'sin_definicion', texto: t('whatsmkt.archivo.elegirDefinicion') });
  }
  if (borrador.whatsappVisible && borrador.whatsappInvalido) {
    problemas.push({ seccion: 'mensaje', codigo: 'telefono_invalido', texto: t('textoEnriquecido.codigo.telefono_invalido') });
  }
  if (horariosElegidos(borrador).length === 0) {
    problemas.push({ seccion: 'programacion', codigo: 'sin_horario', texto: t('whatsmkt.codigo.sin_horario') });
  }
  if (borrador.tipoEnvio === 'archivo' && borrador.adjuntoId === null) {
    problemas.push({ seccion: 'envio', codigo: 'sin_adjunto', texto: t('whatsmkt.envio.sinAdjunto') });
  }
  if (borrador.tipoEnvio === 'vcard' && borrador.etiquetaVcard.trim() === '') {
    problemas.push({ seccion: 'envio', codigo: 'sin_etiqueta', texto: t('whatsmkt.envio.sinEtiqueta') });
  }
  const desconocidas = variablesDesconocidasDeNombre(borrador.plantilla, variablesValidas);
  if (desconocidas.length > 0) {
    problemas.push({
      seccion: 'nombre',
      codigo: 'variable_inexistente',
      texto: textoDeCodigo({ codigo: 'variable_inexistente', detail: '' }, { variable: `{${desconocidas[0]}}` }),
    });
  } else {
    const largo = Math.max(0, ...nombres.map((nombre) => nombre.length));
    if (largo > LARGO_MAXIMO_NOMBRE) {
      problemas.push({ seccion: 'nombre', codigo: 'nombre_largo', texto: textoDeCodigo({ codigo: 'nombre_largo', detail: '' }, { largo }) });
    }
  }
  return problemas;
}

/**
 * The request that creates what the preview showed (RF-WM-23): the same form plus what only creating needs. Each message goes with the
 * EXACT version the preview answered, not «the latest»: what was shown is what is created, even if another version was saved meanwhile.
 * `nombres` are the ones on screen, one per campaign in the order of the preview. Only what the chosen type of sending uses travels
 * (the file of «Texto + archivo», the label of «Texto + vCard»); the photo is optional for every type.
 */
export function entradaDeCreacion(
  entrada: PeticionPrevisualizacion,
  previa: Pick<PrevisualizacionCampanas, 'campanas'>,
  borrador: BorradorCampana,
  nombres: readonly string[],
): PeticionCreacion {
  const exacta = (mensaje: NonNullable<CampanaPrevista['mensaje']>): MensajeEntrada => ({
    texto_guardado_id: mensaje.texto_guardado_id,
    version: mensaje.version,
  });
  const creacion: PeticionCreacion = {
    ...entrada,
    horarios: horariosElegidos(borrador),
    lo_antes_posible: borrador.antes,
    tipo_envio: borrador.tipoEnvio,
  };
  if (borrador.modo === 'global') {
    const mensaje = previa.campanas[0]?.mensaje;
    if (mensaje) creacion.mensaje = exacta(mensaje);
    if (nombres[0] !== undefined) creacion.nombre = nombres[0];
  } else {
    const mensajes: Record<string, MensajeEntrada> = {};
    const nombresPorSegmento: Record<string, string> = {};
    previa.campanas.forEach((campana, i) => {
      if (campana.segmento === null) return;
      if (campana.mensaje) mensajes[campana.segmento] = exacta(campana.mensaje);
      if (nombres[i] !== undefined) nombresPorSegmento[campana.segmento] = nombres[i];
    });
    // Each segment of a joined campaign keeps the message asked for it (without a version): the API decides again what is joined.
    creacion.mensajes = { ...entrada.mensajes, ...mensajes };
    creacion.nombres = nombresPorSegmento;
  }
  if (borrador.fotoId !== null) creacion.foto_id = borrador.fotoId;
  if (borrador.tipoEnvio === 'archivo' && borrador.adjuntoId !== null) creacion.adjunto_id = borrador.adjuntoId;
  if (borrador.tipoEnvio === 'vcard') creacion.etiqueta_vcard = borrador.etiquetaVcard.trim();
  return creacion;
}

/** The sentence beside «Crear» while there are problems: «Corrige 2 problemas para crear.» */
export function motivoDeCrear(cantidad: number): string {
  return cantidad === 1 ? t('whatsmkt.crear.problemasUno') : t('whatsmkt.crear.problemas', { n: cantidad });
}

/**
 * What the bar of «Crear» says when it is off (§3.3): nothing while the preview is being asked for or the lot created; the problems, as always;
 * the error of the preview when it failed; and, with a preview that has no campaign at all, the sentence of `sin_productos`.
 */
export function motivoDeLaBarra(estado: { ocupado: boolean; problemas: number; errorDePrevia: string; sinCargas: string }): string {
  if (estado.ocupado) return '';
  if (estado.problemas > 0) return motivoDeCrear(estado.problemas);
  return estado.errorDePrevia || estado.sinCargas;
}

// ---- «Antes de crear» (§0.1) --------------------------------------------------------------------------------

/** The messages that enter the lot: the ones of the preview's campaigns when it is up to date, and the ones chosen in the form when it is not (yet). */
export function mensajesQueEntran(
  borrador: Pick<BorradorCampana, 'modo' | 'mensajeGlobal' | 'mensajesPorSegmento'>,
  previa: Pick<PrevisualizacionCampanas, 'campanas'> | null,
): number[] {
  if (previa) return previa.campanas.flatMap((campana) => (campana.mensaje ? [campana.mensaje.texto_guardado_id] : []));
  if (borrador.modo === 'global') return borrador.mensajeGlobal === null ? [] : [borrador.mensajeGlobal];
  return Object.values(borrador.mensajesPorSegmento).filter((id): id is number => id !== null);
}

/** A requirement as «Antes de crear» draws it (`scripts/antes-de-crear.ts`); the text is already translated. */
export interface RequisitoDeCampana {
  clave: string;
  texto: string;
  listo: boolean;
  /** Only a row that is missing shows it; it always brings the analyst back to this screen. */
  enlace?: { href: string; texto: string };
}

export interface DatosDeRequisitos {
  /** A saved selection that can be previewed: with a date and a quantity (the others say why in their own notice). */
  seleccion: { lista: boolean; id: number | null };
  /** How many default supervisors `GET /supervisores` brought. */
  supervisores: number;
  definicion: { id: number | null; hayDefiniciones: boolean };
  /** The message of each segment (or the global one) chosen in the form, and the ids of the texts the list offers. */
  mensajes: Pick<BorradorCampana, 'modo' | 'mensajeGlobal' | 'mensajesPorSegmento'> & { claves: readonly string[]; disponibles: ReadonlySet<number> };
  /** The preview when it is up to date, or `null` (none yet, or one being asked for): then the form says. */
  previa: Pick<PrevisualizacionCampanas, 'problemas'> | null;
  /** A message that enters carries `[whatsapp]`. */
  pideWhatsapp: boolean;
  /** What the block of the campaign holds, and the number every channel shares. */
  whatsapp: { numero: string | null; valido: boolean };
  compartido: string | null;
  /** This screen with its selection: where every link brings the analyst back to. */
  volver: string;
}

/**
 * The requirements to create, in order, with the link that solves each one (docs/whatsmkt-interfaz.md §0.1). Informative only: what stops creating
 * is the problems list. The row of the WhatsApp is there only when a message that enters carries the link.
 */
export function requisitosDeCampana(datos: DatosDeRequisitos): RequisitoDeCampana[] {
  const ir = (href: string, nombreDeLaBarra: string) => ({ href, texto: t('canal.antes.ir', { destino: t(nombreDeLaBarra) }) });
  const faltante = mensajeQueFalta(datos);
  const global = datos.mensajes.modo === 'global';
  const requisitos: RequisitoDeCampana[] = [
    {
      clave: 'seleccion',
      texto: t('canal.antes.seleccion'),
      listo: datos.seleccion.lista,
      enlace: ir(enlaceEditarEnCartera(datos.seleccion.id, '/whatsmkt/campana'), 'nav.cartera'),
    },
    {
      clave: 'supervisores',
      texto: t('canal.antes.supervisores'),
      listo: datos.supervisores > 0,
      enlace: ir(enlaceConVolver('/supervisores', datos.volver), 'nav.supervisores'),
    },
    {
      clave: 'definicion',
      texto: t('canal.antes.definicion'),
      listo: datos.definicion.id !== null,
      enlace: ir(destinoDeColumnas(datos.definicion.id, datos.definicion.hayDefiniciones, datos.volver).href, 'nav.columnas'),
    },
    {
      clave: 'mensaje',
      texto: global ? t('whatsmkt.mensaje.global') : t('canal.antes.mensaje'),
      listo: faltante === null,
      enlace: ir(
        enlaceAConfiguracion(datos.volver, faltante === null || faltante === '' ? { tipo: 'globales' } : { tipo: 'segmento', clave: faltante }),
        'nav.whatsmkt.configuracion',
      ),
    },
  ];
  if (datos.pideWhatsapp) {
    const propio = datos.whatsapp.numero !== null && datos.whatsapp.valido;
    requisitos.push({
      clave: 'whatsapp',
      texto: t('canal.antes.whatsapp'),
      listo: propio || datos.compartido !== null,
      enlace: ir(enlaceConVolver('/contacto', datos.volver), 'nav.contacto'),
    });
  }
  return requisitos;
}

/**
 * Which message is missing: `null` if none is, `''` for the global one, or the key of the first segment that lacks it. With a preview, its own
 * problems say; without one, the form does (a message chosen that the list still offers).
 */
function mensajeQueFalta(datos: DatosDeRequisitos): string | null {
  if (datos.previa) {
    const problema = datos.previa.problemas.find((p) => p.codigo === 'sin_mensaje' || p.codigo === 'mensaje_deshabilitado');
    return problema ? (problema.segmento ?? '') : null;
  }
  const { modo, mensajeGlobal, mensajesPorSegmento, claves, disponibles } = datos.mensajes;
  const elegido = (id: number | null | undefined): boolean => id !== null && id !== undefined && disponibles.has(id);
  if (modo === 'global') return elegido(mensajeGlobal) ? null : '';
  return claves.find((clave) => !elegido(mensajesPorSegmento[clave])) ?? null;
}

// ---- How things read ------------------------------------------------------------------------------------------

/** An attachment in a select: «afiche-octubre.jpg · Imagen JPEG · 240 KB». */
export const etiquetaDeAdjunto = (adjunto: Pick<AdjuntoWhatsmkt, 'nombre' | 'tipo' | 'tamano'>): string =>
  `${adjunto.nombre} · ${nombreDeTipo(adjunto.tipo)} · ${tamanoLegible(adjunto.tamano)}`;

/** A column of a saved definition, as far as the table of the screen needs it. */
export interface ColumnaDeDefinicion {
  nombre: string;
  etiqueta: string | null;
  expresion: Expresion;
  /** Its segment variants: the list of the builder says how many after the content. */
  variantes?: readonly unknown[];
}

export interface FilaDeColumna {
  /** The position the message uses as `[$MACROn$]`; `null` for the first column, the number, which is fixed (RF-WM-11). */
  macro: number | null;
  encabezado: string;
  etiqueta: string | null;
  contenido: string;
}

/**
 * The columns of a definition at a glance: the first is the number (no macro); each of the others is macro 1, 2, 3 by its
 * position. The content reads exactly like the list of the builder (`textoDeContenido`, its own function): a variable by its visible
 * name, or the start of a composed text.
 */

export function filasDeColumnas(
  columnas: readonly ColumnaDeDefinicion[],
  etiquetaDeVariable: (nombre: string) => string = (nombre) => nombre,
): FilaDeColumna[] {
  return columnas.map((columna, indice) => {
    const { texto: contenido } = textoDeContenido({ expresion: columna.expresion, variantes: columna.variantes ?? [] }, etiquetaDeVariable);
    return { macro: indice === 0 ? null : indice, encabezado: columna.nombre, etiqueta: columna.etiqueta, contenido };
  });
}

// ---- Uploading from the campaign (§3.6) -------------------------------------------------------------------

/** The upload found the same file in the library, archived: it is not brought back by itself, the analyst decides. */
export const quedoArchivado = (subido: Pick<AdjuntoSubido, 'ya_existia' | 'archivado_en'>): boolean =>
  subido.ya_existia && subido.archivado_en !== null;

/** What the status says once an upload is chosen: the file is new (images say they lost their metadata) or it was already there. */
export function textoDeSubida(subido: Pick<AdjuntoSubido, 'nombre' | 'tipo' | 'ya_existia'>): string {
  if (subido.ya_existia) return t('whatsmkt.envio.repetido');
  const base = t('whatsmkt.envio.subido', { nombre: subido.nombre });
  return esImagen(subido.tipo) ? `${base} ${t('whatsmkt.biblioteca.sinMetadatos')}` : base;
}

// ---- The card of a campaign created (§3.10) ------------------------------------------------------------------

/** A piece of the WhatsMKT form, ready to copy: what it asks, what to write, and whether it is a block of several lines. */
export interface DatoDeFicha {
  clave: 'nombre' | 'fecha' | 'antes' | 'pais' | 'cantidad' | 'tipo' | 'mensaje';
  etiqueta: string;
  valor: string;
  multilinea: boolean;
  /** A note under the value (the message of a campaign whose file was renumbered, §14.2). */
  aviso?: string;
}

/** `2026-10-29` as the form of WhatsMKT writes it: `29/10/2026`. */
export const fechaDeFormulario = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/**
 * The name of an attachment type as the form of WhatsMKT offers it. The form is in Spanish whatever the screen's language is, and what
 * is written here is what its analyst picks, so these are its own words and are not translated.
 */
const TIPO_EN_FORMULARIO: Readonly<Record<string, string>> = { imagen_jpeg: 'imagen', imagen_png: 'imagen', video: 'video', audio: 'audio', pdf: 'PDF' };

/**
 * The data of the form in its order: name, date and time slots, as soon as possible, country, how many phones the list has (no thousands
 * separator, because that is how it is typed), the type of sending and the text of the message. The values are the form's own (Spanish).
 */
export function datosDeFicha(ficha: FichaCampana, adjuntos: ReadonlyArray<Pick<AdjuntoWhatsmkt, 'id' | 'tipo'>>): DatoDeFicha[] {
  const franjas = ficha.horarios.map((h) => `${nombreDeFranja(h.nombre as Franja)} (${h.inicio} – ${h.fin})`);
  const adjunto = ficha.adjunto_id === null ? undefined : adjuntos.find((a) => a.id === ficha.adjunto_id);
  const tipo =
    ficha.tipo_envio === 'vcard'
      ? `Texto + vCard · ${ficha.etiqueta_vcard ?? ''}`
      : ficha.tipo_envio === 'archivo'
        ? `Texto + ${adjunto ? (TIPO_EN_FORMULARIO[adjunto.tipo] ?? 'archivo') : 'archivo'}`
        : 'Solo texto';
  const dato = (clave: DatoDeFicha['clave'], valor: string, multilinea = false): DatoDeFicha => ({
    clave,
    etiqueta: t(`whatsmkt.subir.dato.${clave}`),
    valor,
    multilinea,
  });
  return [
    dato('nombre', ficha.nombre),
    dato('fecha', [fechaDeFormulario(ficha.fecha_envio), ...franjas].join(' · ')),
    dato('antes', ficha.lo_antes_posible ? 'Sí' : 'No'),
    dato('pais', ficha.pais),
    dato('cantidad', String(ficha.cantidad)),
    dato('tipo', tipo),
    { ...dato('mensaje', ficha.mensaje, true), ...(ficha.macros_renumeradas ? { aviso: t('whatsmkt.macros.renumeradas') } : {}) },
  ];
}

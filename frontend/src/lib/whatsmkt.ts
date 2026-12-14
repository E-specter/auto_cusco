/**
 * The rules of the WhatsMKT configuration screen that do not need a browser: reading what was typed,
 * the MB <-> bytes conversion of the limits, the campaign-name example, and the texts of the
 * module's error codes (`whatsmkt.codigo.*`, docs/whatsmkt-interfaz.md §7).
 *
 * The API stays the judge of every rule (a 422 with its code); what is checked here is what the
 * fields can say on leaving them (RF-WM-43), with the same ranges the API declares.
 */

import { ApiError } from './api';
import type { ErrorWhatsmkt } from './api-whatsmkt';
import { formatNumber } from './format';
import { getLanguage, t, traducirPorPrefijo } from './i18n';

// ---- Limits (RF-WM-26, RF-WM-31) ---------------------------------------------------------------

/** The screen shows megabytes in decimal base (1 MB = 1 000 000 bytes); the API keeps bytes. */
export const BYTES_POR_MB = 1_000_000;

/** What the API accepts for a limit (`le` of its model), in its own unit: characters or bytes. */
const TOPE_MAXIMO_API = 2_000_000_000;

export type CampoTope = 'tope_mensaje' | 'tope_video' | 'tope_audio' | 'tope_pdf';

/** A limit in the unit the field shows: the message in characters, the attachments in MB. */
export const RANGOS_TOPES: Record<CampoTope, { minimo: number; maximo: number; enMb: boolean }> = {
  tope_mensaje: { minimo: 1, maximo: TOPE_MAXIMO_API, enMb: false },
  tope_video: { minimo: 1, maximo: TOPE_MAXIMO_API / BYTES_POR_MB, enMb: true },
  tope_audio: { minimo: 1, maximo: TOPE_MAXIMO_API / BYTES_POR_MB, enMb: true },
  tope_pdf: { minimo: 1, maximo: TOPE_MAXIMO_API / BYTES_POR_MB, enMb: true },
};

export const bytesAMb = (bytes: number): number => bytes / BYTES_POR_MB;
export const mbABytes = (mb: number): number => Math.round(mb * BYTES_POR_MB);

/** What a limit's field shows for the value the API holds. */
export function textoDeTope(campo: CampoTope, valorApi: number): string {
  return String(RANGOS_TOPES[campo].enMb ? bytesAMb(valorApi) : valorApi);
}

/**
 * The value to send for what was typed in a limit's field, in the API's unit, or `null` if it is not
 * a number in range (the characters are whole; the megabytes may carry decimals).
 */
export function leerTope(campo: CampoTope, texto: string): number | null {
  const { minimo, maximo, enMb } = RANGOS_TOPES[campo];
  const limpio = texto.trim();
  if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
  const numero = Number(limpio);
  if (numero < minimo || numero > maximo) return null;
  if (!enMb) return Number.isInteger(numero) ? numero : null;
  return mbABytes(numero);
}

// ---- Time slots (RF-WM-07) -----------------------------------------------------------------------

export type Franja = 'horario_1' | 'horario_2';

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** `HH:MM` both, the start earlier than the end (the API's rule: equal or reversed is refused). */
export const horarioValido = (inicio: string, fin: string): boolean =>
  HORA.test(inicio) && HORA.test(fin) && inicio < fin;

/** «Horario 1» / «Horario 2»: the slot's name, which the code's text puts in its sentence. */
export const nombreDeFranja = (franja: Franja): string =>
  t('whatsmkt.configuracion.horario', { n: franja === 'horario_1' ? 1 : 2 });

export const textoDeHorarioInvalido = (franja: Franja): string =>
  t('whatsmkt.codigo.horario_invalido', { horario: nombreDeFranja(franja) });

// ---- Campaign name (RF-WM-33) ----------------------------------------------------------------------

export const LARGO_MAXIMO_NOMBRE = 75;

/**
 * The cut-off date the examples use, in the `AAAA.MM.DD` the name carries it. A fixed illustration:
 * the real date is the campaign's, and the example is there to show the shape of the name.
 */
export const FECHA_DE_EJEMPLO = '2026.10.29';

/** The name a template gives with these values; a `{name}` it has no value for stays as written. */
export function nombreDeCampana(plantilla: string, valores: Readonly<Record<string, string>>): string {
  return plantilla.replace(/\{(\w+)\}/g, (literal, nombre: string) => valores[nombre] ?? literal);
}

/** One example per segment (the template is the same; the label changes the name). */
export function nombresDeEjemplo(plantilla: string, etiquetas: readonly string[]): string[] {
  return etiquetas.map((segmento) => nombreDeCampana(plantilla, { fecha_corte: FECHA_DE_EJEMPLO, segmento }));
}

// ---- Segment label (T-WM-F11, §13.1) ----------------------------------------------------------------

/** What a segment says about itself: the API's key, its saved label and its limits (all of them may be missing). */
export interface DatosDeSegmento {
  clave: string | null;
  etiqueta: string | null;
  desde: number | null;
  hasta: number | null;
}

/**
 * The name of a segment in the language of the screen: Cartera's text for the six ranges (the limits come from the API, never from the
 * key), and the label saved with a campaign of before the change (`tramo_2`, no limits) as it was written. No segment gives `''`.
 */
export function etiquetaDeSegmento(seg: DatosDeSegmento | null, traducir: typeof t): string {
  if (!seg?.clave) return '';
  if (seg.clave === 'preventiva') return traducir('cartera.segmentos.rango.preventiva');
  if (typeof seg.desde === 'number' && typeof seg.hasta === 'number') return traducir('cartera.segmentos.rango.dias', { desde: seg.desde, hasta: seg.hasta });
  return seg.etiqueta ?? '';
}

/** The names of the segments of a campaign as a list of the language («a, b y c», "a, b, and c"): `Intl` writes the «y» and the comma. */
const enumerar = (partes: string[], idioma: string): string => new Intl.ListFormat(idioma, { type: 'conjunction' }).format(partes);

/** A range without «días», for the ones that come before the last of a list: «31 a 60». Preventiva and a label of before keep what they say. */
function etiquetaCortaDeSegmento(seg: DatosDeSegmento, traducir: typeof t): string {
  if (seg.clave !== 'preventiva' && typeof seg.desde === 'number' && typeof seg.hasta === 'number') {
    return traducir('whatsmkt.segmentos.rangoCorto', { desde: seg.desde, hasta: seg.hasta });
  }
  return etiquetaDeSegmento(seg, traducir);
}

/**
 * The segments of one campaign as the screen names them (§15.1): the labels of §13.1 in the order of the ranges, «días» only after the
 * last one («Preventiva y 31 a 60 días», "31 to 60, 61 to 90, and 91 to 120 days"). Never summarised: three ranges in a row are three.
 */
export function etiquetaDeSegmentos(segmentos: readonly DatosDeSegmento[], traducir: typeof t): string {
  const ultimo = segmentos.length - 1;
  return enumerar(
    segmentos.map((s, i) => (i < ultimo ? etiquetaCortaDeSegmento(s, traducir) : etiquetaDeSegmento(s, traducir))),
    getLanguage(),
  );
}

/**
 * The `{segmento}` of a campaign name: the same list, but always in Spanish like the API's, from the labels it saved («31 a 60 días»).
 *
 * shortcut: the short form drops a trailing «días» from the saved label instead of reading the limits; upgrade if a label can end so
 * and not be a range.
 */
export const nombreDeSegmentos = (segmentos: ReadonlyArray<Pick<DatosDeSegmento, 'etiqueta'>>): string =>
  enumerar(
    segmentos.map((s, i) => (i < segmentos.length - 1 ? (s.etiqueta ?? '').replace(/\s+días$/, '') : (s.etiqueta ?? ''))),
    'es',
  );

/**
 * The option of a saved text in the panels of messages: its name, then the ranges it is the message of (all of them, in the order of
 * `segmentos`, joined by a comma). A text that is the message of one range whose label is already its name goes alone.
 */
export function etiquetaDeTexto(
  texto: { id: number; nombre: string },
  segmentos: ReadonlyArray<DatosDeSegmento & { texto_guardado_id: number | null }>,
  traducir: typeof t,
): string {
  const rangos = segmentos.filter((s) => s.texto_guardado_id === texto.id).map((s) => etiquetaDeSegmento(s, traducir));
  if (rangos.length === 0 || (rangos.length === 1 && rangos[0] === texto.nombre)) return texto.nombre;
  return `${texto.nombre} · ${rangos.join(', ')}`;
}

// ---- Error codes (§7) -------------------------------------------------------------------------------

/** The module's 422 (`{detail, codigo, ...parameters}`), or `null` for any other failure. */
export function errorDeModulo(error: unknown): ErrorWhatsmkt | null {
  if (!(error instanceof ApiError) || error.status !== 422 || typeof error.cuerpo?.codigo !== 'string') return null;
  // The body is the contract's `ErrorWhatsmktRespuesta`; `ApiError` keeps it unread on purpose.
  return error.cuerpo as unknown as ErrorWhatsmkt;
}

/** The text of a code with its parameters, or the server's own sentence if this build lacks the key. */
export function textoDeCodigo(
  error: Pick<ErrorWhatsmkt, 'codigo' | 'detail'>,
  parametros: Readonly<Record<string, string | number | null | undefined>> = {},
): string {
  const presentes = Object.fromEntries(
    Object.entries(parametros).filter((par): par is [string, string | number] => par[1] != null),
  );
  const clave = `whatsmkt.codigo.${error.codigo}`;
  const texto = t(clave, presentes);
  return texto === clave ? error.detail : texto;
}

// ---- Contact WhatsApp (DU-WM-11) --------------------------------------------------------------------

/** 9 digits that start with 9: the number `[whatsapp]` turns into a link with (the same field as MOWA MES, RF-MM-16). */
const WHATSAPP = /^9\d{8}$/;

/** The field holds a valid value if it is empty (the number is optional) or a 9-digit number that starts with 9. */
export const whatsappValido = (texto: string): boolean => texto.trim() === '' || WHATSAPP.test(texto.trim());

/** What to send for what was typed: the number, or `null` to clear it when the field is empty. */
export const whatsappAEnviar = (texto: string): string | null => (texto.trim() === '' ? null : texto.trim());

// ---- Default definition (RF-WM-04, RF-WM-09) --------------------------------------------------------

/** The saved definitions of the WhatsMKT platform, in the order the API gives them (it lists every platform). */
export function definicionesDeWhatsmkt<T extends { plataforma: string | null }>(definiciones: readonly T[]): T[] {
  return definiciones.filter((definicion) => definicion.plataforma === 'whatsmkt');
}

// ---- Attachment library (RF-WM-30 to RF-WM-32) ------------------------------------------------------

/** `240 KB`, `1.5 MB`: decimal base like the limits (1 MB = 1 000 000 bytes), never a figure the user did not type. */
export function tamanoLegible(bytes: number): string {
  if (bytes < 1_000) return `${formatNumber(bytes)} B`;
  // 999 999 bytes rounds to 1 000 KB: that is already «1 MB».
  const kilobytes = Math.round(bytes / 1_000);
  if (kilobytes < 1_000) return `${formatNumber(kilobytes)} KB`;
  return `${formatNumber(Math.round(bytes / (BYTES_POR_MB / 10)) / 10)} MB`;
}

export const esImagen = (tipo: string): boolean => tipo === 'imagen_jpeg' || tipo === 'imagen_png';

/** The text of an attachment type under `prefijo`, or the type as the server wrote it if this build does not know it. */
function textoDeTipo(prefijo: string, tipo: string): string {
  const clave = `${prefijo}.${tipo}`;
  const texto = t(clave);
  return texto === clave ? tipo : texto;
}

/** «Imagen JPEG», «PDF»: the type for a table cell. */
export const nombreDeTipo = (tipo: string): string => textoDeTipo('whatsmkt.biblioteca.tipo', tipo);

/** The type inside a sentence («el máximo para video es …»). */
export const tipoEnFrase = (tipo: string): string => textoDeTipo('whatsmkt.biblioteca.tipoFrase', tipo);

/** The text of an attachment refusal, with the sizes and the type in the user's words and not in bytes. */
export function textoDeErrorAdjunto(error: ErrorWhatsmkt): string {
  const texto = textoDeCodigo(error, {
    peso: error.peso === null ? null : tamanoLegible(error.peso),
    maximo: error.maximo === null ? null : tamanoLegible(error.maximo),
    tipo: error.tipo === null ? null : tipoEnFrase(error.tipo),
    ancho: error.ancho,
    alto: error.alto,
  });
  // A parameter the server did not send stays literal: its own sentence is better than «{ancho}».
  return texto.includes('{') ? error.detail : texto;
}

/**
 * The Detalle column of an exclusion: the sentence of its code (`whatsmkt.exclusiones.<codigo>`), with the server's own as the fallback for a code
 * with no key. `macro_vacia` names the macro and its column's label (`{n}` is the `macro` field); without a label, a sentence that does not invent one.
 */
export function detalleDeExclusion(exclusion: { codigo: string; detalle: string; macro?: number | null; etiqueta?: string | null }): string {
  if (exclusion.codigo === 'macro_vacia') {
    // Its key is a template: without the number of the macro there is nothing to fill it with, and the server's sentence says it.
    if (exclusion.macro == null) return exclusion.detalle;
    return exclusion.etiqueta
      ? t('whatsmkt.exclusiones.macro_vacia', { n: exclusion.macro, etiqueta: exclusion.etiqueta })
      : t('whatsmkt.exclusiones.macro_vacia_sinEtiqueta', { n: exclusion.macro });
  }
  return traducirPorPrefijo('whatsmkt.exclusiones', exclusion.codigo, exclusion.detalle);
}

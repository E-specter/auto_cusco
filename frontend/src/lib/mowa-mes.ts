/**
 * Screen logic of the MOWA MES configuration, kept out of the page so it can
 * be tested without a browser. Nothing here re-implements a backend rule that
 * decides data (RF-02, document numbering, message length): the API answers
 * those, and this module only shapes drafts and reads the answers.
 */

import type {
  EstadoCosto,
  CampoError,
  EstadoCostoEstimado,
  Segmento,
  VersionSpeech,
} from './api-mowa-mes';
import { formatNumber } from './format';
import { t, traducirPorPrefijo } from './i18n';
import { bytesAMb, mbABytes } from './whatsmkt';

/** Segment order of RF-MM-15, the order the speech editor reads in. */
export const ORDEN_SEGMENTOS: readonly Segmento[] = [
  'preventiva',
  '1_a_8',
  '9_a_30',
  '31_a_60',
  '61_a_90',
  '91_a_120',
];

// ---- Speech ------------------------------------------------------------------

/**
 * RF-MM-17: a version that a campaign used, and the original, never change.
 * Saving one of them creates a new version based on it.
 */
export function modoGuardado(version: VersionSpeech): 'editar' | 'nueva' {
  return version.editable && !version.original && !version.usada ? 'editar' : 'nueva';
}

/**
 * Codes are translated by key with the server's sentence as the fallback, the
 * same way ingestion issues are: a code the dictionaries do not know yet
 * degrades to Spanish prose instead of to a raw key.
 */
export function traducirCodigo(codigo: string, respaldo: string): string {
  return traducirPorPrefijo('mowaMes.codigo', codigo, respaldo);
}

// ---- Connector configuration ---------------------------------------------------

/**
 * Accepted ranges, the same the API declares. The per-file limits (RF-MM-11)
 * can only go down from the platform's own 50 000 rows and 2 MB.
 */
export const RANGOS_CONFIGURACION = {
  limite_mensual: { minimo: 1, maximo: 1_000_000_000 },
  registros_por_archivo: { minimo: 1, maximo: 50_000 },
  bytes_por_archivo: { minimo: 100_000, maximo: 2_000_000 },
} as const;

export type CampoConfiguracion = keyof typeof RANGOS_CONFIGURACION;

const CLAVE_DEL_RANGO: Record<CampoConfiguracion, string> = {
  limite_mensual: 'mowaMes.plataforma.limite.rango',
  registros_por_archivo: 'mowaMes.plataforma.registros.rango',
  bytes_por_archivo: 'mowaMes.plataforma.bytes.rango',
};

/**
 * The size per file is written in MB (1 MB = 1 000 000 bytes, MK-5) and the API keeps bytes. What the field shows is the exact
 * value, never rounded: 1 999 999 bytes are `1.999999`, and `bytesDeMb` reads it back to the same 1 999 999.
 */
export const textoDeBytes = (bytes: number): string => String(bytesAMb(bytes));

/**
 * The bytes a typed size means, or `null` when it is not a size in range: a point or a comma and up to six decimals, nothing
 * else (no sign, no exponent), between the API's own minimum and maximum. Six decimals are whole bytes, so nothing is rounded.
 */
export function bytesDeMb(texto: string): number | null {
  const limpio = texto.trim();
  if (!/^\d+([.,]\d{1,6})?$/.test(limpio)) return null;
  const bytes = mbABytes(Number(limpio.replace(',', '.')));
  const { minimo, maximo } = RANGOS_CONFIGURACION.bytes_por_archivo;
  return bytes >= minimo && bytes <= maximo ? bytes : null;
}

/**
 * The sentence that says what range a field accepts, with its bounds read from
 * `RANGOS_CONFIGURACION` — the table `problemasConfiguracion` validates against — and
 * formatted like every other number on the screen, not written into the dictionary
 * (the size, in MB with a point, as the field is written).
 */
export function textoDeRango(campo: CampoConfiguracion): string {
  const { minimo, maximo } = RANGOS_CONFIGURACION[campo];
  if (campo === 'bytes_por_archivo') return t(CLAVE_DEL_RANGO[campo], { min: textoDeBytes(minimo), max: textoDeBytes(maximo) });
  return t(CLAVE_DEL_RANGO[campo], { min: formatNumber(minimo), max: formatNumber(maximo) });
}

/** The fields whose typed value is not a whole number inside its range (the size, a size in MB), in form order. */
export function problemasConfiguracion(valores: Record<CampoConfiguracion, string>): CampoConfiguracion[] {
  return (Object.keys(RANGOS_CONFIGURACION) as CampoConfiguracion[]).filter((campo) => {
    if (campo === 'bytes_por_archivo') return bytesDeMb(valores[campo]) === null;
    const texto = valores[campo].trim();
    if (!/^\d+$/.test(texto)) return true;
    const valor = Number(texto);
    const { minimo, maximo } = RANGOS_CONFIGURACION[campo];
    return valor < minimo || valor > maximo;
  });
}

// ---- Tarifa y nombre de los archivos (RF-MM-23, RF-MM-25) -----------------------

/**
 * The rate as the API takes it, or `null` when it is not a decimal of at least
 * 0 with up to 4 decimals. The comma is accepted as the separator, and the
 * text is never turned into a number: an amount must not travel as a float.
 */
export function tarifaNormalizada(texto: string): string | null {
  const limpio = texto.trim().replace(',', '.');
  return /^\d+(\.\d{1,4})?$/.test(limpio) ? limpio : null;
}

/** Same reading of a `{name}` as the API's: any run of characters without braces. */
const VARIABLE_DE_PLANTILLA = /\{([^{}]*)\}/g;

/**
 * The `{names}` in a template that the API did not list as valid, once each and
 * in the order they appear. The list comes from the configuration response, so
 * nothing is spelled out here; the API's 400 stays the final word (it also
 * catches an unclosed brace, which this does not try to).
 */
export function variablesDesconocidas(plantilla: string, validas: readonly { nombre: string }[]): string[] {
  const conocidas = new Set(validas.map((v) => v.nombre));
  const desconocidas: string[] = [];
  for (const coincidencia of plantilla.matchAll(VARIABLE_DE_PLANTILLA)) {
    const nombre = coincidencia[1];
    if (!conocidas.has(nombre) && !desconocidas.includes(nombre)) desconocidas.push(nombre);
  }
  return desconocidas;
}

/**
 * Put `{nombre}` where the cursor is, replacing whatever is selected. Positions
 * outside the text are clamped; the returned cursor sits right after the
 * inserted variable.
 */
export function insertarVariable(
  texto: string,
  inicio: number,
  fin: number,
  nombre: string,
): { texto: string; cursor: number } {
  const desde = Math.min(Math.max(0, Math.min(inicio, fin)), texto.length);
  const hasta = Math.min(Math.max(0, Math.max(inicio, fin)), texto.length);
  const variable = `{${nombre}}`;
  return { texto: texto.slice(0, desde) + variable + texto.slice(hasta), cursor: desde + variable.length };
}

// ---- Costs (RF-MM-24) -----------------------------------------------------------

export type PresentacionCosto =
  | { tipo: 'monto'; valor: string | null }
  | { tipo: 'pendiente' }
  | { tipo: 'no_disponible' };

/**
 * What a cost cell shows. The state decides, never the amount: a real cost of
 * "0.0000" with state `calculado` is an amount (S/ 0.00), and a `null` amount
 * with any other state is not a zero.
 */
export function presentarCosto(estado: EstadoCosto | EstadoCostoEstimado, monto: string | null): PresentacionCosto {
  if (estado === 'calculado') return { tipo: 'monto', valor: monto };
  return { tipo: estado === 'pendiente' ? 'pendiente' : 'no_disponible' };
}

/**
 * The rate as it is edited: the API stores four decimals ("0.0200"), and the
 * field shows the shortest text that reads the same, two decimals at least.
 * String work only, never a number.
 */
export function tarifaEditable(valor: string): string {
  const [enteros, decimales = ''] = valor.trim().split('.');
  const recortados = decimales.replace(/0+$/, '');
  return `${enteros}.${recortados.padEnd(2, '0')}`;
}

/**
 * Every setting the contract can name in a 400. Typed as a record over the
 * generated `CampoError`, so the compiler (`astro check`) fails on a renamed
 * value, on one the API adds and on one it drops: the screens never go on
 * comparing a `campo` the API stopped sending.
 */
export const CAMPOS_DE_ERROR: Readonly<Record<CampoError, true>> = {
  limite_mensual: true,
  registros_por_archivo: true,
  bytes_por_archivo: true,
  tarifa_sms: true,
  plantilla_nombre_archivo: true,
};

/**
 * The field a 400 of the configuration or of the campaign's template is about,
 * as the API names it in the error body (`campo`). `null` when the body carries
 * none, or one this client does not know: the caller then shows the sentence in
 * the panel's general notice — the field is never guessed from the words.
 */
export function campoDeError(cuerpo: Readonly<Record<string, unknown>> | null): CampoError | null {
  const campo = cuerpo?.campo;
  return typeof campo === 'string' && Object.hasOwn(CAMPOS_DE_ERROR, campo) ? (campo as CampoError) : null;
}

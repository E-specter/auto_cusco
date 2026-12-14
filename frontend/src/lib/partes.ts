/**
 * The parts of an assignment (T-NUC-F8, docs/cargas-interfaz.md §5): which part a typed name already is, the
 * versions of a date grouped by part, the line that says what the day adds up, and the detail of V-13. Pure: no
 * DOM, no fetch. The backend decides what a part is and which versions are current; this only reads and words.
 */

import { ApiError, type PagaresCompartidos, type Version } from './api';
import { formatNumber } from './format';
import { locale, t } from './i18n';

const CONFLICTO = 409;
const MIN_PARTES_DE_LA_ASIGNACION = 2;

/**
 * The key of a part: no marks (accents), lower case, blanks collapsed and trimmed. The same idea as the backend's
 * `normalizar_parte`; here it only decides a hint, and the backend recognises the part on its own.
 * `\p{M}` is any combining mark: «é» in NFKD is «e» + U+0301, and U+0301 goes. `\s+` is a run of blanks: «a  b» splits
 * in «a» and «b», «ab» does not split.
 */
const claveDeParte = (nombre: string): string =>
  nombre.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().split(/\s+/).filter(Boolean).join(' ');

/** The stored name of the part a typed name points to (case, accents and blanks do not tell parts apart), or `null`. */
export function parteExistente(nombre: string, partes: readonly string[]): string | null {
  const clave = claveDeParte(nombre);
  return clave === '' ? null : (partes.find((parte) => claveDeParte(parte) === clave) ?? null);
}

export interface GrupoDeParte {
  parte: string;
  /** From the newest version to the oldest. */
  versiones: Version[];
  vigente: Version | null;
}

/** Alphabetical in the language's collation, so the order of a date does not change with the last part used. */
const alfabetico = (a: string, b: string): number => new Intl.Collator(locale()).compare(a, b);

/** The versions of one date, one group per part: the groups alphabetical, each group's versions newest first. */
export function agruparPorParte(versiones: readonly Version[]): GrupoDeParte[] {
  const porParte = new Map<string, Version[]>();
  versiones.forEach((version) => porParte.set(version.parte, [...(porParte.get(version.parte) ?? []), version]));
  return [...porParte]
    .sort(([a], [b]) => alfabetico(a, b))
    .map(([parte, delGrupo]) => {
      const ordenadas = delGrupo.sort((a, b) => b.version - a.version);
      return { parte, versiones: ordenadas, vigente: ordenadas.find((v) => v.vigente) ?? null };
    });
}

const enumerar = (textos: string[]): string => new Intl.ListFormat(locale(), { type: 'conjunction' }).format(textos);

/**
 * «Preventiva (versión 3) y Vencida (versión 4)»: the current version of each part of the date, as the language
 * lists them. `null` unless two or more parts are current: with one, the state of its group already says it.
 */
export function asignacionDelDia(versiones: readonly Version[]): string | null {
  const vigentes = versiones.filter((v) => v.vigente).sort((a, b) => alfabetico(a.parte, b.parte));
  if (vigentes.length < MIN_PARTES_DE_LA_ASIGNACION) return null;
  return enumerar(vigentes.map((v) => t('console.parte.versionDe', { parte: v.parte, version: v.version })));
}

/** One entry per part, alphabetical, each in singular or plural, as the language lists them (V-13). */
export function detalleDePagares(partes: readonly PagaresCompartidos[]): string {
  return enumerar(
    [...partes]
      .sort((a, b) => alfabetico(a.parte, b.parte))
      .map(({ parte, pagares }) =>
        pagares === 1
          ? t('console.parte.detalleUna', { parte })
          : t('console.parte.detalleVarios', { parte, n: formatNumber(pagares) }),
      ),
  );
}

/**
 * What a 409 `pagare_en_otra_parte` says (V-13): the date and the parts whose current version shares promissory
 * notes with the version, as the API counted them just now. `null` for any other refusal, including the 409 of a
 * version that is not finished, which has no code.
 */
export function pagareEnOtraParteDelError(error: unknown): { fecha_corte: string; partes: PagaresCompartidos[] } | null {
  if (!(error instanceof ApiError) || error.status !== CONFLICTO || error.codigo !== 'pagare_en_otra_parte') return null;
  const { fecha_corte, partes } = (error.cuerpo ?? {}) as { fecha_corte?: unknown; partes?: unknown };
  if (typeof fecha_corte !== 'string' || !Array.isArray(partes) || partes.length === 0) return null;
  return { fecha_corte, partes: partes as PagaresCompartidos[] };
}

/**
 * The "Entradas y salidas" panel of /cargas (T-NUC-F3, docs/cargas-interfaz.md §2): the pure part. When the panel
 * is asked again, which of its states it shows and what its download is called. Nothing here touches the page.
 */

import { ApiError } from './api';
import type { MovimientosCartera } from './api-movimientos';

/** What of a version decides the panel: which date it belongs to and whether it is the current one. */
export interface VersionDeLaFecha {
  id: number;
  fecha_corte: string;
  vigente: boolean;
}

/** `null` while the page has no active date. */
export type ClaveDeMovimientos = string | null;

/**
 * What the panel was last computed from: the active date and the current version of every date up to it. A
 * later date never counts. Picking another version in the list leaves it as it was, and changing a current
 * version (the active date's or an earlier one's) changes it, so comparing keys says when to ask again.
 */
export function claveDeMovimientos(versiones: readonly VersionDeLaFecha[], fechaActiva: string | null): ClaveDeMovimientos {
  if (!fechaActiva) return null;
  const vigentes = versiones
    .filter((version) => version.vigente && version.fecha_corte <= fechaActiva)
    .map((version) => `${version.fecha_corte}:${version.id}`)
    .sort();
  return `${fechaActiva}|${vigentes.join(',')}`;
}

/** What the panel shows: the lists, or one of the three states that have no list. */
export type EstadoDeMovimientos = 'listas' | 'sinAnterior' | 'sinVigente' | 'error';

const NO_ENCONTRADO = 404;

/** The state for what the API answered: a 404 is a date with no current version; any other failure is an error. */
export function estadoDeMovimientos(resultado: unknown): EstadoDeMovimientos {
  if (resultado instanceof ApiError) return resultado.status === NO_ENCONTRADO ? 'sinVigente' : 'error';
  if (resultado instanceof Error) return 'error';
  return (resultado as MovimientosCartera).fecha_anterior === null ? 'sinAnterior' : 'listas';
}

/** True with both lists empty: there is nothing to download. */
export function sinMovimientos(respuesta: Pick<MovimientosCartera, 'entraron' | 'salieron'>): boolean {
  return respuesta.entraron === 0 && respuesta.salieron === 0;
}

/** The name the server gives the file (rule §2.4); the screen only falls back to it if the header is missing. */
export function nombreDeArchivoMovimientos(fecha: string, anterior: string, formato: 'xlsx' | 'csv'): string {
  return `entradas-salidas-${fecha}-frente-${anterior}.${formato}`;
}

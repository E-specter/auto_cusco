/**
 * Calls for the entries and exits between two cut-offs (`/cartera/movimientos`, T-NUC-F3). Shapes come from the
 * generated contract only; the transport and the download are the shared `request` and `descargarArchivo`, so a
 * refusal is an `ApiError` (a 404 is a date with no current version) and an unreachable API is a `NetworkError`.
 */

import type { components } from './contrato-api';
import { request } from './api';
import { descargarArchivo, type ArchivoDescargado } from './descargas';

type Esquemas = components['schemas'];

export type MovimientosCartera = Esquemas['MovimientosCarteraRespuesta'];
export type FilaMovimientoCartera = Esquemas['FilaMovimientoCarteraRespuesta'];
export type ListaDeMovimientos = Esquemas['ListaMovimientos'];
export type FormatoDeMovimientos = 'xlsx' | 'csv';

const RUTA = '/cartera/movimientos';

/** Both counts and one page of one list, ordered by pagaré. */
export function consultarMovimientos(
  fechaCorte: string,
  lista: ListaDeMovimientos,
  pagina: { limite: number; desplazamiento: number },
  signal?: AbortSignal,
): Promise<MovimientosCartera> {
  const query = new URLSearchParams({
    fecha_corte: fechaCorte,
    lista,
    limite: String(pagina.limite),
    desplazamiento: String(pagina.desplazamiento),
  });
  return request<MovimientosCartera>(`${RUTA}?${query}`, { signal });
}

/** The file with both lists, in Spanish whatever the screen's language; its name travels in the response. */
export function descargarMovimientos(fechaCorte: string, formato: FormatoDeMovimientos, signal?: AbortSignal): Promise<ArchivoDescargado> {
  const query = new URLSearchParams({ fecha_corte: fechaCorte, formato });
  return descargarArchivo(`${RUTA}/archivo?${query}`, { signal });
}

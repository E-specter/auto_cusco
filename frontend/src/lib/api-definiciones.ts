/**
 * Calls for the saved column definitions (RF-46, RF-51; `docs/motor-texto-enriquecido.md` §22).
 *
 * Shapes come from the generated contract only (`contrato-api.d.ts`); the transport, errors
 * included, is the shared `request` of `api.ts`. No version is ever modified, so there is no PUT:
 * a new definition is a POST, and every later save is a POST of a new version.
 */

import { ApiError, conJson, request } from './api';
import { aDefinicion, aVersion, type BaseDeGuardado, type Borrador } from './constructor-columnas';
import type { components } from './contrato-api';
import type { ReglasPlataforma } from './plataformas';

type Esquemas = components['schemas'];

export type ResumenDefinicion = Esquemas['ResumenDefinicionRespuesta'];
export type DefinicionGuardadaRespuesta = Esquemas['DefinicionRespuesta'];
export type VersionDefinicionResumen = Esquemas['VersionDefinicionResumenRespuesta'];
export type DefinicionColumnasEntrada = Esquemas['DefinicionColumnasEntrada'];
export type DefinicionVersionEntrada = Esquemas['DefinicionVersionEntrada'];
export type ProblemaDefinicion = Esquemas['ProblemaTextoRespuesta'];

const RUTA = '/definiciones-columnas';

/** Every saved definition with its latest version, newest activity first as the API sorts them. */
export function listarDefiniciones(signal?: AbortSignal): Promise<ResumenDefinicion[]> {
  return request<ResumenDefinicion[]>(RUTA, { signal });
}

/** The platforms a definition can be made for, and what each fixes (RF-72). Empty until a module registers one. */
export function listarPlataformas(signal?: AbortSignal): Promise<ReglasPlataforma[]> {
  return request<ReglasPlataforma[]>(`${RUTA}/plataformas`, { signal });
}

/** A definition with its latest version, or with `version` when it is given. */
export function obtenerDefinicion(
  id: number,
  version?: number,
  signal?: AbortSignal,
): Promise<DefinicionGuardadaRespuesta> {
  const consulta = version === undefined ? '' : `?${new URLSearchParams({ version: String(version) })}`;
  return request<DefinicionGuardadaRespuesta>(`${RUTA}/${id}${consulta}`, { signal });
}

/** A definition that has never been saved: its first version. The name is required here. */
export function crearDefinicion(entrada: DefinicionColumnasEntrada): Promise<DefinicionGuardadaRespuesta> {
  return request<DefinicionGuardadaRespuesta>(RUTA, conJson('POST', entrada));
}

/**
 * A change to a saved definition: the version after the latest. With `version_base` (and each column's `origen`) a
 * latest version that is not that one is a 409 `version_desactualizada` (T-HI-B10).
 */
export function guardarVersion(
  id: number,
  entrada: DefinicionColumnasEntrada | DefinicionVersionEntrada,
): Promise<DefinicionGuardadaRespuesta> {
  return request<DefinicionGuardadaRespuesta>(`${RUTA}/${id}/versiones`, conJson('POST', entrada));
}

/**
 * Renames a saved definition (RF-56). The name is the definition's, not a version's: nothing is
 * versioned, no version is created. Answers the definition with its latest version, whatever version
 * the screen is looking at. 409 `nombre_repetido`, 400 with the problem located in `nombre`, 404.
 */
export function renombrarDefinicionGuardada(
  id: number,
  nombre: string,
  signal?: AbortSignal,
): Promise<DefinicionGuardadaRespuesta> {
  return request<DefinicionGuardadaRespuesta>(`${RUTA}/${id}`, conJson('PATCH', { nombre }, signal));
}

/**
 * Saves a draft. With no saved definition (`id` is `null`) it creates one and sends the name; with
 * one it saves a new version and sends **no name**: it cannot change between versions, and the
 * backend would answer with a problem on `nombre` if it differed. A new version goes with the `base` it was edited
 * from when the screen knows it (T-HI-B10).
 */
export function guardarBorrador(
  borrador: Borrador,
  id: number | null,
  base: BaseDeGuardado | null = null,
): Promise<DefinicionGuardadaRespuesta> {
  if (id === null) return crearDefinicion(aDefinicion(borrador));
  if (base !== null) return guardarVersion(id, aVersion(borrador, base));
  const { nombre: _nombre, ...sinNombre } = aDefinicion(borrador);
  return guardarVersion(id, sinNombre);
}

/**
 * The 409 `version_desactualizada` of saving a version: the `version_base` the screen sent and the latest there is
 * now. `null` for any other error, and for a body without both numbers (the screen then says what the server did).
 */
export function versionDesactualizada(error: unknown): { base: number; vigente: number } | null {
  if (!(error instanceof ApiError) || error.status !== 409 || error.codigo !== 'version_desactualizada') return null;
  const base = error.cuerpo?.version_base;
  const vigente = error.cuerpo?.vigente;
  return Number.isInteger(base) && Number.isInteger(vigente) ? { base: base as number, vigente: vigente as number } : null;
}

function esProblema(valor: unknown): valor is ProblemaDefinicion {
  if (typeof valor !== 'object' || valor === null) return false;
  const candidato = valor as Record<string, unknown>;
  return typeof candidato.codigo === 'string' && typeof candidato.detalle === 'string';
}

/**
 * The located problems of a refused save (400 `definicion_invalida`): each says which column,
 * which segment and which field it is about. Anything that is not such a list reads as none:
 * the screen falls back to `detail`.
 */
export function problemasDeError(error: unknown): ProblemaDefinicion[] {
  if (!(error instanceof ApiError)) return [];
  const problemas = error.cuerpo?.problemas;
  return Array.isArray(problemas) ? problemas.filter(esProblema) : [];
}

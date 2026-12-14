/**
 * The headers that changed (V-9, T-NUC-F4) against an intercepted API: `GET /cargas/{id}/cabeceras`,
 * and the upload that ends in the V-4 question with a new format. Every header is synthetic.
 */
import { expect, type Page } from '@playwright/test';

import type { components } from '../src/lib/contrato-api';
import { ARCHIVO_SINTETICO, apiVacia, montarApi, version, type ApiFalsa, type Manejador, type VersionFalsa } from './api-falsa';
import { conCargaMapeada } from './api-falsa-carga-mapeada';
import { json } from './apoyo';

export type CabecerasFalsas = components['schemas']['CabecerasVersionRespuesta'];
type Comparacion = components['schemas']['ComparacionCabecerasRespuesta'];

export const FECHA_CABECERAS = '2026-09-10';
export const FECHA_ANTERIOR_CABECERAS = '2026-09-09';
export const ID_ANTERIOR = 6;
export const ID_VIGENTE = 7;
export const ID_NUEVA = 8;
const HUELLA_VIGENTE = 'aaaa1111';
const HUELLA_NUEVA = 'bbbb2222';
const VERSION_NUEVA = 2;
const ESTADO_OK = 200;
const ESTADO_ACEPTADO = 202;

/** A comparison with the contract's shape: empty lists and the same order, unless the spec says otherwise. */
export function comparacionFalsa(
  carga_id: number,
  fecha_corte: string,
  cambios: Partial<Pick<Comparacion, 'agregadas' | 'quitadas' | 'renombradas' | 'solo_orden'>> = {},
): Comparacion {
  return { carga_id, fecha_corte, version: 1, agregadas: [], quitadas: [], renombradas: [], solo_orden: false, ...cambios };
}

/** The new version against its day's current one: one header added, one removed, one renamed. */
export const TRES_GRUPOS: CabecerasFalsas = {
  frente_dia: comparacionFalsa(ID_VIGENTE, FECHA_CABECERAS, {
    agregadas: ['Teléfono Alterno'],
    quitadas: ['Observación'],
    renombradas: [{ antes: 'Días Atraso', ahora: 'DIAS DE ATRASO' }],
  }),
  frente_anterior: null,
};

/** The summary of a version that is not current: the day's comparison with a change and the earlier date's with none. */
export const DOS_COMPARACIONES: CabecerasFalsas = {
  frente_dia: comparacionFalsa(ID_VIGENTE, FECHA_CABECERAS, { agregadas: ['Teléfono Alterno'] }),
  frente_anterior: comparacionFalsa(ID_ANTERIOR, FECHA_ANTERIOR_CABECERAS),
};

/** Only the order of the same headers moved: the day's comparison says so, the earlier date's has no change. */
export const SOLO_ORDEN: CabecerasFalsas = {
  frente_dia: comparacionFalsa(ID_VIGENTE, FECHA_CABECERAS, { solo_orden: true }),
  frente_anterior: comparacionFalsa(ID_ANTERIOR, FECHA_ANTERIOR_CABECERAS),
};

/**
 * The handler of `GET /cargas/{id}/cabeceras`: the comparison each version asks for, and a version with
 * no entry answers both comparisons as null. `pedidas` collects the ids asked, to count the requests.
 */
export function manejadorDeCabeceras(porVersion: Partial<Record<number, CabecerasFalsas>>, pedidas: number[] = []): Manejador {
  return async (route, ruta, metodo) => {
    // Accepts "/cargas/8/cabeceras" and rejects "/cargas/8/incidencias" or "/cargas/8": regex101.com/?regex=%5E%5C%2Fcargas%5C%2F%28%5Cd%2B%29%5C%2Fcabeceras%24
    const coincide = ruta.match(/^\/cargas\/(\d+)\/cabeceras$/);
    if (metodo !== 'GET' || !coincide) return false;
    const id = Number(coincide[1]);
    pedidas.push(id);
    await json(route, ESTADO_OK, porVersion[id] ?? { frente_dia: null, frente_anterior: null });
    return true;
  };
}

/** The day's current version and the new one, with another format (another fingerprint). */
export function versionesDeCabeceras(mismoFormato = false): { vigente: VersionFalsa; nueva: VersionFalsa } {
  return {
    vigente: version({ id: ID_VIGENTE, version: 1, vigente: true, huella_formato: HUELLA_VIGENTE }),
    nueva: version({ id: ID_NUEVA, version: VERSION_NUEVA, vigente: false, huella_formato: mismoFormato ? HUELLA_VIGENTE : HUELLA_NUEVA }),
  };
}

/** An API whose upload ends with the new version finished: the V-4 question follows. */
export function apiConSubidaDeCabeceras(
  porVersion: Partial<Record<number, CabecerasFalsas>>,
  pedidas: number[] = [],
  mismoFormato = false,
): { api: ApiFalsa; vigente: VersionFalsa; nueva: VersionFalsa } {
  const { vigente, nueva } = versionesDeCabeceras(mismoFormato);
  const api = apiVacia();
  api.versiones = [vigente];
  api.respuestasSubida = [
    {
      estado: ESTADO_ACEPTADO,
      cuerpo: { id: ID_NUEVA, fecha_corte: FECHA_CABECERAS, version: VERSION_NUEVA, estado: 'en_cola', versiones_identicas: [], aviso: null },
    },
  ];
  api.seguimiento = [nueva];
  api.manejadores = [manejadorDeCabeceras(porVersion, pedidas)];
  conCargaMapeada(api);
  return { api, vigente, nueva };
}

/** The names of the three buttons of the upload, by language: the page is read by name, as the analyst reads it. */
const BOTONES = {
  es: { subir: 'Subir sábana', continuar: 'Continuar', confirmar: 'Confirmar y cargar' },
  en: { subir: 'Upload sheet', continuar: 'Continue', confirmar: 'Confirm and load' },
} as const;

/**
 * Upload the sheet and confirm it: the V-4 dialog opens when the new version finishes. In English the
 * language is chosen beforehand (`app:appearance`), because the buttons are named in it.
 */
export async function subirHastaLaPregunta(
  page: Page,
  api: ApiFalsa,
  vigente: VersionFalsa,
  nueva: VersionFalsa,
  idioma: 'es' | 'en' = 'es',
): Promise<void> {
  const nombres = BOTONES[idioma];
  await montarApi(page, api);
  await page.goto('/cargas');
  await page.getByRole('button', { name: nombres.subir }).click();
  await page.locator('#upload-file').setInputFiles(ARCHIVO_SINTETICO);
  api.versiones = [nueva, vigente];
  await page.getByRole('button', { name: nombres.continuar }).click();
  const confirmar = page.getByRole('button', { name: nombres.confirmar });
  await expect(confirmar).toBeEnabled();
  await confirmar.click();
}

/** The console with the earlier date's current version, the day's current one and the new one, none in flight. */
export function apiConTresVersiones(porVersion: Partial<Record<number, CabecerasFalsas>>, pedidas: number[] = []): ApiFalsa {
  const { vigente, nueva } = versionesDeCabeceras();
  const api = apiVacia();
  api.versiones = [
    version({ id: ID_ANTERIOR, fecha_corte: FECHA_ANTERIOR_CABECERAS, version: 1, vigente: true }),
    vigente,
    nueva,
  ];
  api.manejadores = [manejadorDeCabeceras(porVersion, pedidas)];
  return api;
}

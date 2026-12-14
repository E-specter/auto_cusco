/**
 * Logic of the WhatsMKT tracking screen (T-WM-F3a, docs/whatsmkt-interfaz.md §4), kept out of the page so it can be tested without a browser.
 * The API counts and the screen only orders, filters and reads what arrived. What is generic to any follow-up (the `?campana=` and `?vista=` of
 * the URL, the months of a select, the day a campaign was discarded) is MOWA MES's own and is used from there, not copied.
 *
 * shortcut: the list is asked once per view with the most the API gives (500) and filtered and paged here, because the API has no filter by
 * segment and no list of months; with more than 500 campaigns in a view the oldest do not show. Upgrade with a month list and a segment filter
 * in the API, and ask for each page.
 */

import type { ConciliacionCampana, DetalleCampana, InformeCampana, ResumenCampana } from './api-whatsmkt';
import { formatDate, formatNumber, toApiDate } from './format';
import { t } from './i18n';
import { ordenarMeses } from './mowa-mes-seguimiento';
import { etiquetaDeSegmento, etiquetaDeSegmentos, nombreDeFranja, type Franja } from './whatsmkt';

export { busquedaConVista, campanaDeLaUrl, fechaDeDescarte, opcionesDeMeses, vistaDeLaUrl, type VistaCampanas } from './mowa-mes-seguimiento';

/** The most campaigns the API gives in one answer. */
export const LIMITE_DE_CAMPANAS = 500;
/** Rows of the list per page. */
export const CAMPANAS_POR_PAGINA = 20;
/** The value of the segment filter for the campaigns that have none (the global ones). */
export const SEGMENTO_GLOBAL = 'global';

// ---- The list --------------------------------------------------------------------------------------------

export interface FiltroDeLista {
  /** `YYYY-MM` or `''` for every month. */
  mes: string;
  /** A lot number, or `null` for every lot. */
  lote: number | null;
  /** The key of a segment, `SEGMENTO_GLOBAL` or `''` for every one. */
  segmento: string;
}

export const SIN_FILTRO: FiltroDeLista = { mes: '', lote: null, segmento: '' };

/** The month a campaign is sent in (`YYYY-MM`). */
export const mesDeEnvio = (campana: Pick<ResumenCampana, 'fecha_envio'>): string => campana.fecha_envio.slice(0, 7);

/** Whether the report of a live campaign is still to be imported: a discarded one is never pending. */
export const pendienteDeInforme = (campana: Pick<ResumenCampana, 'con_informe' | 'descartada_en'>): boolean =>
  !campana.con_informe && campana.descartada_en === null;

/** The keys a campaign answers to in the segment filter: each of its segments (RF-WM-54), or `SEGMENTO_GLOBAL` when it has none. */
const clavesDeCampana = (campana: Pick<ResumenCampana, 'segmentos'>): string[] =>
  campana.segmentos.length === 0 ? [SEGMENTO_GLOBAL] : campana.segmentos.map((s) => s.clave);

/** The campaigns that pass the filter, in the order they came (the latest first, a lot together). */
export function filtrarCampanas(campanas: readonly ResumenCampana[], filtro: FiltroDeLista): ResumenCampana[] {
  return campanas.filter(
    (campana) =>
      (filtro.mes === '' || mesDeEnvio(campana) === filtro.mes) &&
      (filtro.lote === null || campana.lote_id === filtro.lote) &&
      (filtro.segmento === '' || clavesDeCampana(campana).includes(filtro.segmento)),
  );
}

/** The months of the campaigns, newest first, each once: the options of «Mes de envío». */
export const mesesDeLista = (campanas: readonly ResumenCampana[]): string[] => ordenarMeses(campanas.map(mesDeEnvio));

/** The lots of the campaigns, the latest first, each once: the options of «Lote». */
export const lotesDeLista = (campanas: readonly ResumenCampana[]): number[] =>
  [...new Set(campanas.map((campana) => campana.lote_id))].sort((a, b) => b - a);

type DatosDeCampana = Pick<ResumenCampana, 'segmentos'>;

/**
 * The segments of a campaign as the screen names them (§13.1, §15.1): each range in the language of the screen, an earlier label as it was
 * saved, all of them in one list, and `''` for a global one.
 */
export const etiquetaDeCampana = (campana: DatosDeCampana): string => etiquetaDeSegmentos(campana.segmentos, t);

/** Whether the detail says that the supervisors only go in the first campaign of a batch (§15.4): a campaign by segment with none. */
export const supervisoresSoloEnLaPrimera = (campana: Pick<ResumenCampana, 'segmento'> & { supervisores: number }): boolean =>
  campana.segmento !== null && campana.supervisores === 0;

/** `rango`: one of the six ranges of the Financial Segment; `anterior`: the label of a campaign made before T-WM-F11. */
export interface OpcionDeSegmento {
  valor: string;
  texto: string;
  tipo: 'global' | 'rango' | 'anterior';
}

/**
 * The options of «Segmento», one per key the campaigns have (§13.2, D4): «Global» first, then the ranges by their upper limit, then the
 * earlier labels alphabetically. A campaign with several segments gives one option for each of them, never their combination (§15.5).
 */
export function segmentosDeLista(campanas: readonly ResumenCampana[]): OpcionDeSegmento[] {
  const vistos = new Map<string, { opcion: OpcionDeSegmento; hasta: number }>();
  const global = { clave: SEGMENTO_GLOBAL, etiqueta: t('whatsmkt.seguimiento.filtro.global'), desde: null, hasta: null };
  for (const campana of campanas) {
    for (const segmento of campana.segmentos.length === 0 ? [global] : campana.segmentos) {
      const valor = segmento.clave;
      if (vistos.has(valor)) continue;
      const tipo = segmento === global ? 'global' : segmento.hasta === null ? 'anterior' : 'rango';
      const texto = tipo === 'global' ? global.etiqueta : etiquetaDeSegmento(segmento, t);
      vistos.set(valor, { opcion: { valor, texto, tipo }, hasta: segmento.hasta ?? 0 });
    }
  }
  const de = (tipo: OpcionDeSegmento['tipo']) => [...vistos.values()].filter((v) => v.opcion.tipo === tipo);
  return [
    ...de('global'),
    ...de('rango').sort((a, b) => a.hasta - b.hasta),
    ...de('anterior').sort((a, b) => a.opcion.texto.localeCompare(b.opcion.texto, 'es')),
  ].map((v) => v.opcion);
}

/** The time slots of a campaign as the settings name them: «Horario 1», or «Horario 1 · Horario 2». */
export const textoDeHorarios = (campana: Pick<ResumenCampana, 'horarios'>): string =>
  campana.horarios.map((horario) => nombreDeFranja(horario.nombre as Franja)).join(' · ');

/** What the row says about the report: discarded, pending, or nothing at all when it is already reconciled. */
export type EstadoDeFila = 'descartada' | 'pendiente' | 'conciliada';

export const estadoDeFila = (campana: Pick<ResumenCampana, 'con_informe' | 'descartada_en'>): EstadoDeFila =>
  campana.descartada_en !== null ? 'descartada' : campana.con_informe ? 'conciliada' : 'pendiente';

/** «2 campañas pendientes del informe» or «1 campaña…»; `null` when there is none. */
export function textoDePendientes(cantidad: number): string | null {
  if (cantidad <= 0) return null;
  return cantidad === 1 ? t('whatsmkt.seguimiento.pendientesUna') : t('whatsmkt.seguimiento.pendientes', { n: cantidad });
}

// ---- The detail --------------------------------------------------------------------------------------------

/** «Campaña 37 · 9 a 30 días · lote 12», or without the segment for a global one. */
export function encabezadoDeDetalle(detalle: DatosDeCampana & Pick<DetalleCampana, 'id' | 'lote'>): string {
  const segmento = etiquetaDeCampana(detalle);
  return segmento === ''
    ? t('whatsmkt.seguimiento.encabezadoGlobal', { id: detalle.id, lote: detalle.lote.id })
    : t('whatsmkt.seguimiento.encabezado', { id: detalle.id, segmento, lote: detalle.lote.id });
}

/** «Corte 13 set. 2026 · envío 15 set. 2026 · Horario 1»: the dates the campaign was made with. */
export const fechasDeDetalle = (detalle: Pick<DetalleCampana, 'fecha_corte' | 'fecha_envio' | 'horarios'>): string =>
  t('whatsmkt.seguimiento.fechas', {
    corte: formatDate(detalle.fecha_corte),
    envio: formatDate(detalle.fecha_envio),
    horarios: textoDeHorarios(detalle),
  });

export interface CifraDeDetalle {
  clave: 'productos' | 'supervision' | 'total' | 'excluidos' | 'enviados' | 'noEnviados';
  valor: number;
}

/**
 * The figures of a campaign: the products loaded, the supervision rows, the total loaded and the ones left out; with a report, also how many of the
 * total were sent and how many were not (the products and the supervision together).
 */
export function cifrasDeDetalle(
  detalle: Pick<DetalleCampana, 'productos' | 'supervisores' | 'archivo' | 'exclusiones'>,
  conciliacion: Pick<ConciliacionCampana, 'total'> | null = null,
): CifraDeDetalle[] {
  const cifras: CifraDeDetalle[] = [
    { clave: 'productos', valor: detalle.productos },
    { clave: 'supervision', valor: detalle.supervisores },
    { clave: 'total', valor: detalle.archivo.filas },
    { clave: 'excluidos', valor: detalle.exclusiones.total },
  ];
  if (conciliacion) {
    cifras.push({ clave: 'enviados', valor: conciliacion.total.enviados }, { clave: 'noEnviados', valor: conciliacion.total.no_enviados });
  }
  return cifras;
}

// ---- The report and its reconciliation (RF-WM-37 to RF-WM-39) -----------------------------------------------

/**
 * «Informe del 30 oct 2026 · total informado 101 · 101 filas». The date and the total are what the report said, and it may not have said them:
 * then a dash stands in (the date falls back to the day it was imported).
 */
export function lineaDeInforme(informe: Pick<InformeCampana, 'fecha_informada' | 'importado_en' | 'total_informado' | 'filas'>): string {
  return t('whatsmkt.informe.linea', {
    // `importado_en` is an instant (a timestamptz, in UTC or not): its day is the one of the browser, not the first ten characters of its text, which
    // at 20:00 in Lima are already the next day in UTC. `formatDate` reads a date alone, so the local day goes through `toApiDate`.
    fecha: formatDate(informe.fecha_informada ?? toApiDate(new Date(informe.importado_en))),
    total: informe.total_informado === null ? '—' : formatNumber(informe.total_informado),
    filas: formatNumber(informe.filas),
  });
}

/**
 * DU-WM-7 (provisional): the total the report says is not its number of rows. It does not reject: the notice says both, and the reconciliation
 * goes by the rows. `null` when they match, or when the report did not say (`coincide_total` is null).
 */
export function avisoDeTotalDistinto(informe: Pick<InformeCampana, 'coincide_total' | 'total_informado' | 'filas'>): string | null {
  if (informe.coincide_total !== false || informe.total_informado === null) return null;
  return t('whatsmkt.informe.totalDistinto', { total: formatNumber(informe.total_informado), filas: formatNumber(informe.filas) });
}

export interface TablaDeConciliacion {
  clave: 'productos' | 'supervision';
  cargados: number;
  enviados: number;
  noEnviados: number;
}

/** The products and the supervision, each its own table (RF-41): the supervision is never added to the products. */
export function tablasDeConciliacion(conciliacion: Pick<ConciliacionCampana, 'productos' | 'supervision'>): TablaDeConciliacion[] {
  return (['productos', 'supervision'] as const).map((clave) => ({
    clave,
    cargados: conciliacion[clave].cargados,
    enviados: conciliacion[clave].enviados,
    noEnviados: conciliacion[clave].no_enviados,
  }));
}

/** «Números del informe que no están en la carga: 2», or `null` when every number of the report is in the load. */
export const textoSinCorrespondencia = (conciliacion: Pick<ConciliacionCampana, 'total_sin_correspondencia'>): string | null =>
  conciliacion.total_sin_correspondencia > 0
    ? t('whatsmkt.conciliacion.sinCorrespondencia', { n: formatNumber(conciliacion.total_sin_correspondencia) })
    : null;

/** «Nombre en el informe: …», only to read (it is not compared); `null` when the report did not carry one. */
export const textoDeNombreInformado = (informe: Pick<InformeCampana, 'campana_informada'>): string | null =>
  informe.campana_informada ? t('whatsmkt.conciliacion.nombreInforme', { nombre: informe.campana_informada }) : null;

/**
 * Whether the products left out of every campaign of the lot are shown: only when there are some, and never in a global lot (there every
 * product has a campaign). They belong to the lot, so any campaign of it shows them.
 */
export const fueraDelLoteVisible = (detalle: Pick<DetalleCampana, 'lote' | 'exclusiones_fuera_del_lote'>): boolean =>
  detalle.lote.modo !== 'global' && detalle.exclusiones_fuera_del_lote.total > 0;

/**
 * El lote de T-WM-F13 (docs/whatsmkt-interfaz.md §15.6) que la API falsa de la aceptacion lee: tres campanas. La 37 une Preventiva y 31 a 60 días
 * (dos textos guardados con el mismo texto); la 38 es de 1 a 8 días; la 39 une 61 a 90 y 91 a 120 días. Sirve la previsualizacion, la creacion
 * y el seguimiento (lista y detalle) de ese lote, y una campana vieja de antes de T-WM-F13 (la 36).
 *
 * Se registra DESPUES de `montarApiWhatsmkt` y `montarCampanaWhatsmkt`, y cae al `route.fallback()` para lo demas. Los datos son inventados y los
 * telefonos sinteticos (900000xxx). Los numeros van en constantes con nombre (el hook de patrones de los specs).
 *
 * Las exclusiones llevan `segmento`: la columna «Segmento» de §15.2 lo necesita. El contrato actual no lo trae todavia (T-WM-F13, criterio 15 en la API):
 * esta API lo manda para que la pantalla se pruebe contra lo que pide §15, y la prueba de la API lo marca hasta que el backend lo mande.
 */
import type { Page, Route } from '@playwright/test';

import type { CampanaCreada, CampanaPrevista, ExclusionCampana, PrevisualizacionCampanas, ResumenCampana } from '../src/lib/api-whatsmkt';
import { json } from './apoyo';
import { campanaGuardada, seguimientoFalso, type SeguimientoFalso } from './api-falsa-whatsmkt-seguimiento';

type Segmento = ResumenCampana['segmentos'][number];
type ExclusionDeLote = ExclusionCampana & { segmento: string | null };

const PREFIJO_API = '/api';
const RUTA_PREVIA = '/whatsmkt/campanas/previsualizacion';
const RUTA_CAMPANAS = '/whatsmkt/campanas';
const OK = 200;
const CREADO = 201;

const CERO = 0;
const UNO = 1;
const DOS = 2;
const TRES = 3;
const OCHO = 8;
const TREINTA_Y_UNO = 31;
const SESENTA = 60;
const SESENTA_Y_UNO = 61;
const NOVENTA = 90;
const NOVENTA_Y_UNO = 91;
const CIENTO_VEINTE = 120;
const PAGARE_BASE = 1000;
const TAMANO_ARCHIVO = 1080;

// Las cifras de cada campana: la unida trae los supervisores en su archivo; las otras, solo sus productos.
const SUPERVISORES = DOS;
const PRODUCTOS_UNIDA = 610;
const CANTIDAD_UNIDA = PRODUCTOS_UNIDA + SUPERVISORES;
const PRODUCTOS_UNO_A_OCHO = 480;
const PRODUCTOS_ULTIMA = 150;
const EXCLUSIONES_UNIDA = TRES;
const EXCLUSIONES_UNO_A_OCHO = DOS;
const EXCLUSIONES_ULTIMA = UNO;

// Los textos guardados: los dos primeros de la unida tienen el mismo texto (dos ids distintos); la ultima une dos rangos con otro.
const TEXTO_PREVENTIVA = 101;
const TEXTO_UNO_A_OCHO = 102;
const TEXTO_ULTIMA = 104;

const LOTE = 12;
const LOTE_VIEJO = 11;
export const ID_UNIDA = 37;
export const ID_UNO_A_OCHO = 38;
export const ID_ULTIMA = 39;
export const ID_VIEJA = 36;

export const SEGMENTO_PREVENTIVA: Segmento = { clave: 'preventiva', etiqueta: 'Preventiva', desde: null, hasta: CERO };
export const SEGMENTO_31_A_60: Segmento = { clave: '31_a_60', etiqueta: '31 a 60 días', desde: TREINTA_Y_UNO, hasta: SESENTA };
export const SEGMENTO_1_A_8: Segmento = { clave: '1_a_8', etiqueta: '1 a 8 días', desde: UNO, hasta: OCHO };
export const SEGMENTO_61_A_90: Segmento = { clave: '61_a_90', etiqueta: '61 a 90 días', desde: SESENTA_Y_UNO, hasta: NOVENTA };
export const SEGMENTO_91_A_120: Segmento = { clave: '91_a_120', etiqueta: '91 a 120 días', desde: NOVENTA_Y_UNO, hasta: CIENTO_VEINTE };
export const SEGMENTO_TRAMO_2: Segmento = { clave: 'tramo_2', etiqueta: 'Tramo 2', desde: null, hasta: null };

// Las etiquetas de §15.1 en espanol, tal como las da la API (la pantalla arma la de en a partir de los segmentos).
export const ETIQUETA_UNIDA = 'Preventiva y 31 a 60 días';
export const ETIQUETA_UNO_A_OCHO = '1 a 8 días';
export const ETIQUETA_ULTIMA = '61 a 90 y 91 a 120 días';
export const ETIQUETA_VIEJA = 'Tramo 2';

const CABECERAS = [
  { nombre: 'número', etiqueta: 'Número con prefijo' },
  { nombre: '[$MARCRO1$]', etiqueta: 'Nombres del titular' },
];

const NUMERO_SUPERVISOR_UNO = '51900000901';
const NUMERO_SUPERVISOR_DOS = '51900000902';
const NUMERO_PRODUCTO = '900000001';

function mensaje(texto: number, nombre: string) {
  return { texto_guardado_id: texto, nombre, version: UNO, deshabilitado: false };
}

function exclusiones(segmento: string, cantidad: number): ExclusionDeLote[] {
  return Array.from({ length: cantidad }, (_, i) => ({
    codigo: 'sin_telefono' as const,
    fila: i + UNO,
    pagare: `00000000000${String(PAGARE_BASE + i)}`,
    detalle: 'El producto no tiene telefono',
    macro: null,
    etiqueta: null,
    segmento,
  }));
}

function previsualizacion(): PrevisualizacionCampanas {
  const campanas: CampanaPrevista[] = [
    {
      segmento: SEGMENTO_PREVENTIVA.clave,
      etiqueta_segmento: ETIQUETA_UNIDA,
      segmento_desde: SEGMENTO_PREVENTIVA.desde,
      segmento_hasta: SEGMENTO_PREVENTIVA.hasta,
      segmentos: [SEGMENTO_PREVENTIVA, SEGMENTO_31_A_60],
      cantidad: CANTIDAD_UNIDA,
      productos: PRODUCTOS_UNIDA,
      supervisores: SUPERVISORES,
      cabeceras: CABECERAS,
      total_exclusiones: EXCLUSIONES_UNIDA,
      exclusiones: exclusiones('preventiva', EXCLUSIONES_UNIDA),
      muestra: [
        { supervision: true, celdas: [NUMERO_SUPERVISOR_UNO, 'Ana'] },
        { supervision: true, celdas: [NUMERO_SUPERVISOR_DOS, 'Ana'] },
        { supervision: false, celdas: [NUMERO_PRODUCTO, 'Maria'] },
      ],
      mensaje: mensaje(TEXTO_PREVENTIVA, 'Preventivo'),
      mensaje_ejemplo: 'Hola Maria',
      macros_renumeradas: false,
    },
    {
      segmento: SEGMENTO_1_A_8.clave,
      etiqueta_segmento: ETIQUETA_UNO_A_OCHO,
      segmento_desde: SEGMENTO_1_A_8.desde,
      segmento_hasta: SEGMENTO_1_A_8.hasta,
      segmentos: [SEGMENTO_1_A_8],
      cantidad: PRODUCTOS_UNO_A_OCHO,
      productos: PRODUCTOS_UNO_A_OCHO,
      supervisores: CERO,
      cabeceras: CABECERAS,
      total_exclusiones: EXCLUSIONES_UNO_A_OCHO,
      exclusiones: exclusiones('1_a_8', EXCLUSIONES_UNO_A_OCHO),
      muestra: [{ supervision: false, celdas: [NUMERO_PRODUCTO, 'Bea'] }],
      mensaje: mensaje(TEXTO_UNO_A_OCHO, 'Tramo 2'),
      mensaje_ejemplo: 'Hola Bea',
      macros_renumeradas: false,
    },
    {
      segmento: SEGMENTO_61_A_90.clave,
      etiqueta_segmento: '61 a 90 días',
      segmento_desde: SEGMENTO_61_A_90.desde,
      segmento_hasta: SEGMENTO_61_A_90.hasta,
      segmentos: [SEGMENTO_61_A_90, SEGMENTO_91_A_120],
      cantidad: PRODUCTOS_ULTIMA,
      productos: PRODUCTOS_ULTIMA,
      supervisores: CERO,
      cabeceras: CABECERAS,
      total_exclusiones: EXCLUSIONES_ULTIMA,
      exclusiones: exclusiones('91_a_120', EXCLUSIONES_ULTIMA),
      muestra: [{ supervision: false, celdas: [NUMERO_PRODUCTO, 'Cora'] }],
      mensaje: mensaje(TEXTO_ULTIMA, 'Oferta de octubre'),
      mensaje_ejemplo: 'Hola Cora',
      macros_renumeradas: false,
    },
  ];
  return {
    campanas,
    problemas: [],
    disponibles: CANTIDAD_UNIDA + PRODUCTOS_UNO_A_OCHO + PRODUCTOS_ULTIMA,
    solicitados: CANTIDAD_UNIDA + PRODUCTOS_UNO_A_OCHO + PRODUCTOS_ULTIMA,
    total_exclusiones: EXCLUSIONES_UNIDA + EXCLUSIONES_UNO_A_OCHO + EXCLUSIONES_ULTIMA,
    total_exclusiones_sin_campana: CERO,
    exclusiones_sin_campana: [],
  };
}

const FECHA_ENVIO = '2026-10-16';
const HORARIO_UNO = { nombre: 'horario_1', inicio: '08:00', fin: '14:00' };

function creada(id: number, nombre: string, segmentos: Segmento[], cantidad: number, texto: number, etiqueta: string): CampanaCreada {
  const primero = segmentos[CERO];
  return {
    id,
    lote_id: LOTE,
    nombre,
    segmento: primero.clave,
    segmento_etiqueta: etiqueta,
    segmento_desde: primero.desde,
    segmento_hasta: primero.hasta,
    segmentos,
    archivo: { nombre: `${nombre}.xlsx`, tamano: TAMANO_ARCHIVO, filas: cantidad },
    ficha: {
      nombre,
      fecha_envio: FECHA_ENVIO,
      horarios: [HORARIO_UNO],
      lo_antes_posible: false,
      pais: 'PE',
      foto_id: null,
      cantidad,
      tipo_envio: 'solo_texto',
      adjunto_id: null,
      etiqueta_vcard: null,
      mensaje: `Hola, mensaje del texto ${texto}. INFO por https://wa.me/+51900000123`,
      macros_renumeradas: false,
      avisos: [],
    },
  };
}

function creadas(): CampanaCreada[] {
  return [
    creada(ID_UNIDA, `CUZCO_Vencida (${ETIQUETA_UNIDA}) whatsapp 2026.10.16`, [SEGMENTO_PREVENTIVA, SEGMENTO_31_A_60], CANTIDAD_UNIDA, TEXTO_PREVENTIVA, ETIQUETA_UNIDA),
    creada(ID_UNO_A_OCHO, `CUZCO_Vencida (${ETIQUETA_UNO_A_OCHO}) whatsapp 2026.10.16`, [SEGMENTO_1_A_8], PRODUCTOS_UNO_A_OCHO, TEXTO_UNO_A_OCHO, ETIQUETA_UNO_A_OCHO),
    creada(ID_ULTIMA, `CUZCO_Vencida (${ETIQUETA_ULTIMA}) whatsapp 2026.10.16`, [SEGMENTO_61_A_90, SEGMENTO_91_A_120], PRODUCTOS_ULTIMA, TEXTO_ULTIMA, ETIQUETA_ULTIMA),
  ];
}

/** El seguimiento del lote: las tres campanas unidas o por segmento, y la vieja de antes de T-WM-F13, con supervision solo en la primera. */
export function seguimientoDelLote(): SeguimientoFalso {
  return {
    ...seguimientoFalso(),
    campanas: [
      campanaGuardada(
        ID_UNIDA,
        {
          nombre: `CUZCO_Vencida (${ETIQUETA_UNIDA}) whatsapp 2026.10.16`,
          lote_id: LOTE,
          fecha_envio: FECHA_ENVIO,
          cantidad: CANTIDAD_UNIDA,
          segmento: SEGMENTO_PREVENTIVA.clave,
          segmento_etiqueta: ETIQUETA_UNIDA,
          segmento_desde: SEGMENTO_PREVENTIVA.desde,
          segmento_hasta: SEGMENTO_PREVENTIVA.hasta,
          segmentos: [SEGMENTO_PREVENTIVA, SEGMENTO_31_A_60],
        },
        { modo: 'por_segmento', exclusiones: EXCLUSIONES_UNIDA, supervisores: SUPERVISORES },
      ),
      campanaGuardada(
        ID_UNO_A_OCHO,
        {
          nombre: `CUZCO_Vencida (${ETIQUETA_UNO_A_OCHO}) whatsapp 2026.10.16`,
          lote_id: LOTE,
          fecha_envio: FECHA_ENVIO,
          cantidad: PRODUCTOS_UNO_A_OCHO,
          segmento: SEGMENTO_1_A_8.clave,
          segmento_etiqueta: ETIQUETA_UNO_A_OCHO,
          segmento_desde: SEGMENTO_1_A_8.desde,
          segmento_hasta: SEGMENTO_1_A_8.hasta,
          segmentos: [SEGMENTO_1_A_8],
        },
        { modo: 'por_segmento', exclusiones: EXCLUSIONES_UNO_A_OCHO, supervisores: CERO },
      ),
      campanaGuardada(
        ID_ULTIMA,
        {
          nombre: `CUZCO_Vencida (${ETIQUETA_ULTIMA}) whatsapp 2026.10.16`,
          lote_id: LOTE,
          fecha_envio: FECHA_ENVIO,
          cantidad: PRODUCTOS_ULTIMA,
          segmento: SEGMENTO_61_A_90.clave,
          segmento_etiqueta: '61 a 90 días',
          segmento_desde: SEGMENTO_61_A_90.desde,
          segmento_hasta: SEGMENTO_61_A_90.hasta,
          segmentos: [SEGMENTO_61_A_90, SEGMENTO_91_A_120],
        },
        { modo: 'por_segmento', exclusiones: EXCLUSIONES_ULTIMA, supervisores: CERO },
      ),
      campanaGuardada(
        ID_VIEJA,
        {
          nombre: 'CUZCO_Vencida (Tramo 2) whatsapp 2026.09.13',
          lote_id: LOTE_VIEJO,
          fecha_envio: '2026-09-13',
          cantidad: PRODUCTOS_UNO_A_OCHO,
          segmento: SEGMENTO_TRAMO_2.clave,
          segmento_etiqueta: ETIQUETA_VIEJA,
          segmento_desde: null,
          segmento_hasta: null,
          segmentos: [SEGMENTO_TRAMO_2],
        },
        { modo: 'por_segmento', exclusiones: CERO, supervisores: SUPERVISORES },
      ),
    ],
  };
}

/** Lo que cambia el problema de la previsualizacion: el de «Preventiva y 31 a 60 días» (la prueba del prefijo). */
export interface LoteFalso {
  problemas?: PrevisualizacionCampanas['problemas'];
  /** Un lote de una sola carga (la de 1 a 8 días): la previsualización y la creación la dan solas (§16.1 y §16.2). */
  unaCarga?: boolean;
}

/**
 * Las rutas del lote: la previsualizacion y la creacion. Registrada despues de las compartidas: contesta primero y cae al `route.fallback()`
 * para lo demas. El seguimiento lo monta el spec con `montarSeguimientoWhatsmkt(page, seguimientoDelLote())`.
 */
export async function montarLote(page: Page, estado: LoteFalso = {}): Promise<void> {
  await page.route(`**${PREFIJO_API}/**`, async (route: Route) => {
    const pedido = route.request();
    const ruta = new URL(pedido.url()).pathname.slice(PREFIJO_API.length);
    if (ruta === RUTA_PREVIA && pedido.method() === 'POST') {
      const previa = previsualizacion();
      const campanas = estado.unaCarga ? previa.campanas.slice(UNO, DOS) : previa.campanas;
      return json(route, OK, { ...previa, campanas, problemas: estado.problemas ?? [] });
    }
    if (ruta === RUTA_CAMPANAS && pedido.method() === 'POST') {
      return json(route, CREADO, estado.unaCarga ? creadas().slice(UNO, DOS) : creadas());
    }
    return route.fallback();
  });
}

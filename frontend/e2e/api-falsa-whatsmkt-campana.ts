/**
 * What the WhatsMKT campaign screen reads besides the configuration (T-WM-F2a1): the preview of the lot, the saved texts
 * of the context `whatsmkt.mensaje`, and the columns of a definition. It is registered AFTER `montarApiWhatsmkt` and falls
 * back to it (`route.fallback()`) for everything else, like `apoyo-seleccion.ts`.
 *
 * Typed against the generated contract. Every value is invented; the phones are synthetic (900000xxx).
 */
import type { Page } from '@playwright/test';

import type { ResumenTexto } from '../src/lib/api-textos-guardados';
import type {
  CampanaCreada,
  CampanaPrevista,
  CodigoWhatsmkt,
  ExclusionCampana,
  PeticionCreacion,
  PeticionPrevisualizacion,
  PrevisualizacionCampanas,
  ProblemaCampana,
} from '../src/lib/api-whatsmkt';
import { catalogoSintetico } from './api-falsa-texto-enriquecido';
import { RANGOS } from './api-falsa-whatsmkt';
import { json, siguiente } from './apoyo';

type Guion = { estado: number; cuerpo?: unknown };

export interface CampanaFalsa {
  /** The saved texts of `whatsmkt.mensaje`, enabled and disabled (`deshabilitado_en`). */
  textos: ResumenTexto[];
  /** Problems the API adds to the ones the fake works out (no message, a disabled one): `sin_supervisores`, `sin_whatsapp`… */
  problemasExtra: ProblemaCampana[];
  /** How many products fall outside every campaign (by segment), and how many of them the API lists (the first 100). */
  fuera: { total: number; listadas: number };
  /** How many exclusions the first campaign has. */
  exclusiones: number;
  /** The label of each range as the preview names it, in Spanish (a long one makes a long campaign name). */
  etiquetas: Record<string, string>;
  /** Groups of saved texts that say exactly the same: the segments whose messages are in one group come out as one campaign (RF-WM-54). Nothing is joined by default. */
  mismoTexto: number[][];
  /** The ranges the selection has products in, in the order of the ranges: the others make no campaign. By default the first two; all six make a lot of six. */
  conProductos: string[];
  /** Scripted answers to the preview, taken in order (the last repeats); empty means the fake builds it. */
  respuestasPrevia: Guion[];
  /** The requests of the preview, in order. */
  previas: PeticionPrevisualizacion[];
  /** What `GET /whatsmkt/programacion` says: the suggested working day and the earliest date. */
  programacion: { sugerida: string; minima: string; proximas: string[] };
  /** The send dates the preview answers `fecha_no_gestionable` to; the suggestion that comes with it is the next working day after (Monday to Saturday). */
  fechasNoGestionables: string[];
  /** The requests that create the lot, in order. */
  creaciones: PeticionCreacion[];
  /** Scripted answers to creating, taken in order (the last repeats); empty means the fake creates the lot from the preview. */
  respuestasCrear: Guion[];
  /** What the card of each campaign warns about (`sin_whatsapp`). */
  avisosFicha: CodigoWhatsmkt[];
  /** The ids of the campaigns whose file was downloaded. */
  descargas: number[];
  /** How many macros the definition has (the number column is not one): 2 by default; T-WM-F12 uses 4 (titular, vencimiento, cuota, saldo). */
  definicion: number;
  /** The macros of the definition each message uses, by id of the saved text. Without an entry a message uses 1 and 2. */
  usadas: Record<number, number[]>;
  /** The default supervisors `GET /supervisores` answers (W-1). None makes the preview say `sin_supervisores`. */
  supervisores: { numero: string; procedencia: string }[];
  /** The ids of the saved texts that do not carry `[whatsapp]` (W-1): the text, the preview and the card respect it. */
  sinEnlace: number[];
}

/** The link the customer reads: the number that is worth (the request's or the shared one), in the form WhatsMKT takes. */
const enlaceDe = (numero: string): string => `https://wa.me/+51${numero}`;

/**
 * The text of a version of a message. The block under the select, «Así lo verá el cliente» and the card of the campaign created all come from
 * it, so each says what the message chosen says; a version after the first carries its number, which tells it from the latest.
 */
export function textoDeMensaje(resumen: Pick<ResumenTexto, 'nombre' | 'version_vigente'>, version = resumen.version_vigente, usadas?: number[], sinEnlace = false): string {
  const info = sinEnlace ? '' : ' INFO por [whatsapp]';
  if (usadas) return `Hola${usadas.map((n) => ` [$MACRO${n}$]`).join('')}, ${resumen.nombre}.${info}${version > 1 ? ` (v${version})` : ''}`;
  return `Hola [$MACRO1$], ${resumen.nombre}: tu saldo es [$MACRO2$].${info}${version > 1 ? ` (v${version})` : ''}`;
}

/** The text of a saved text of the fake, as the screen reads it and as the preview and the card say it. */
const textoDe = (resumen: ResumenTexto, estado: CampanaFalsa, version = resumen.version_vigente, usadas = estado.usadas[resumen.id]): string =>
  textoDeMensaje(resumen, version, usadas, estado.sinEnlace.includes(resumen.id));

export function texto(id: number, nombre: string, parcial: Partial<ResumenTexto> = {}): ResumenTexto {
  return {
    id,
    contexto: 'whatsmkt.mensaje',
    nombre,
    version_vigente: 1,
    cantidad_versiones: 1,
    actualizado_en: '2026-10-09T10:00:00-05:00',
    vigente_usada: false,
    deshabilitado_en: null,
    eliminable: true,
    ...parcial,
  };
}

export function campanaFalsa(parcial: Partial<CampanaFalsa> = {}): CampanaFalsa {
  return {
    textos: [texto(101, 'Preventivo'), texto(102, 'Tramo 2'), texto(103, 'Oferta de octubre')],
    problemasExtra: [],
    fuera: { total: 3, listadas: 3 },
    exclusiones: 12,
    etiquetas: ETIQUETAS,
    mismoTexto: [],
    conProductos: ['preventiva', '1_a_8'],
    respuestasPrevia: [],
    previas: [],
    // The clock of `montarApiWhatsmkt` is Thursday 15 Oct 2026: tomorrow is the first working day.
    programacion: { sugerida: '2026-10-16', minima: '2026-10-16', proximas: ['2026-10-16', '2026-10-17', '2026-10-19'] },
    fechasNoGestionables: ['2026-10-18'],
    creaciones: [],
    respuestasCrear: [],
    avisosFicha: [],
    descargas: [],
    definicion: 2,
    usadas: {},
    supervisores: [
      { numero: '900000501', procedencia: 'Cobranza' },
      { numero: '900000502', procedencia: 'Cobranza' },
      { numero: '900000503', procedencia: 'Calidad' },
    ],
    sinEnlace: [],
    ...parcial,
  };
}

const ETIQUETAS: Record<string, string> = Object.fromEntries(RANGOS.map((rango) => [rango.clave, rango.etiqueta]));

/** How many rows each range of the fake has when the selection reaches it (the first two are the ones of the default lot). */
const FILAS_POR_RANGO = [520, 480, 205, 150, 90, 60];

/** The gap between the first row of a campaign and the next one's, so the products of two campaigns never share a pagaré. */
const FILAS_ENTRE_CAMPANAS = 100;

const exclusion = (fila: number, codigo: ExclusionCampana['codigo'], detalle: string, segmento: string | null = null): ExclusionCampana & { segmento: string | null } => ({
  codigo,
  fila,
  pagare: `00000000000${String(1000 + fila)}`,
  detalle,
  macro: null,
  etiqueta: null,
  // The segment of the product (§15.2): the API sends it so a campaign with several can say it in a column.
  segmento,
});

/** The rows of the sample: the two of supervision, then the products; the example takes the first product (the third). */
const FILAS_MUESTRA = [
  { supervision: true, celdas: ['51900000501', 'Supervisor Uno', '1500.50'] },
  { supervision: true, celdas: ['51900000502', 'Supervisor Dos', '1500.50'] },
  { supervision: false, celdas: ['51900000001', 'Maria', '230.00'] },
  { supervision: false, celdas: ['51900000002', 'Jose', '410.75'] },
];

/**
 * What the customer would read: the message with the file's values and the contact link. As in the backend (`previa.py`), it is renumbered with the
 * macros the message uses, and each marker takes the cell of its column in the first product row, so none is left unreplaced.
 */
function ejemploDe(mensaje: CampanaPrevista['mensaje'], estado: CampanaFalsa, numero: string | null): string | null {
  const resumen = mensaje === null ? undefined : estado.textos.find((t) => t.id === mensaje.texto_guardado_id);
  if (!mensaje || !resumen) return null;
  const usadas = estado.usadas[resumen.id] ?? [1, 2];
  const renumerado = textoDe(resumen, estado, mensaje.version).replace(/\[\$MACRO(\d+)\$\]/g, (_, n) => `[$MACRO${usadas.indexOf(Number(n)) + 1}$]`);
  const celdas = usadas.map((n) => valorDe(estado.definicion, n, FILAS_MUESTRA[2].celdas.slice(1)));
  return renumerado.replace('[whatsapp]', numero === null ? '[whatsapp]' : enlaceDe(numero)).replace(/\[\$MACRO(\d+)\$\]/g, (_, n) => celdas[Number(n) - 1]);
}

/** The `{segmento}` of a name, as the backend writes it: Spanish, «31 a 60, 61 a 90 y 91 a 120 días» (a copy of `nombreDeSegmentos`: `e2e/` cannot load `src/lib`, which reads the JSON texts). */
const nombreDeSegmentos = (segmentos: Array<{ etiqueta: string }>): string =>
  new Intl.ListFormat('es', { type: 'conjunction' }).format(segmentos.map((s, i) => (i < segmentos.length - 1 ? s.etiqueta.replace(/\s+días$/, '') : s.etiqueta)));

/** The most macros a message may use (RF-WM-47, B10). */
const MAXIMO_MACROS_FALSO = 5;

/** The label of each macro of a definition of `n`: the two-macro one keeps its old labels (the second has none). */
const etiquetasDe = (n: number): Array<string | null> =>
  n === 2 ? ['Nombres del titular', null] : Array.from({ length: n }, (_, i) => ['Nombres del titular', 'Vencimiento', 'Cuota', 'Saldo'][i] ?? `Variable ${i + 1}`);

/** The row values of a macro: the two-macro definition keeps its old amount; the others have a name, a date, then amounts. */
const valorDe = (n: number, macro: number, fila: string[]): string => (n === 2 ? fila[macro === 1 ? 0 : 1] : macro === 1 ? fila[0] : macro === 2 ? '2026-10-20' : macro === 3 ? '150.00' : '1500.50');

/**
 * One campaign of the preview. `claves` are the segments it holds, in the order of the ranges (several when their messages say the same); the
 * supervisors go in the first campaign of the lot only, so the others have `supervisores` 0 and their file has no supervision rows (§15.2).
 */
function campanaPrevista(claves: Array<string | null>, cantidad: number, supervisores: number, estado: CampanaFalsa, mensaje: CampanaPrevista['mensaje'], numero: string | null, n = 0): CampanaPrevista {
  // Each campaign has its own products: its rows start where the one before leaves a hundred apart, so no pagaré repeats across campaigns.
  const exclusiones = Array.from({ length: estado.exclusiones }, (_, i) =>
    exclusion(n * FILAS_ENTRE_CAMPANAS + i + 1, i % 2 === 0 ? 'sin_telefono' : 'telefono_invalido', i % 2 === 0 ? 'No tiene teléfono' : 'El teléfono no es válido', claves[i % claves.length]),
  );
  const usadas = (mensaje && estado.usadas[mensaje.texto_guardado_id]) || [1, 2];
  const etiquetas = etiquetasDe(estado.definicion);
  const filas = FILAS_MUESTRA.filter((f) => supervisores > 0 || !f.supervision);
  const primero = claves[0];
  const rango = RANGOS.find((r) => r.clave === primero);
  return {
    macros_renumeradas: usadas.length < estado.definicion,
    segmento: primero,
    etiqueta_segmento: primero === null ? null : estado.etiquetas[primero],
    segmento_desde: rango?.desde ?? null,
    segmento_hasta: rango?.hasta ?? null,
    segmentos: claves.flatMap((clave) => {
      const r = RANGOS.find((x) => x.clave === clave);
      return clave === null || !r ? [] : [{ clave, etiqueta: estado.etiquetas[clave], desde: r.desde, hasta: r.hasta }];
    }),
    cantidad,
    productos: cantidad - supervisores,
    supervisores,
    // The file has the number and only the macros the message uses, numbered from 1 (the label is the one of the definition).
    cabeceras: [{ nombre: 'número', etiqueta: 'Número con prefijo' }, ...usadas.map((n, i) => ({ nombre: `[$MARCRO${i + 1}$]`, etiqueta: etiquetas[n - 1] }))],
    total_exclusiones: exclusiones.length,
    exclusiones,
    muestra: filas.map((f) => ({ supervision: f.supervision, celdas: [f.celdas[0], ...usadas.map((n) => valorDe(estado.definicion, n, f.celdas.slice(1)))] })),
    mensaje,
    mensaje_ejemplo: ejemploDe(mensaje, estado, numero),
  };
}

/** The preview the fake builds: by segment, the ranges of `conProductos` have products and the rest make no campaign; global is one campaign. */
function previsualizacion(entrada: PeticionPrevisualizacion, estado: CampanaFalsa, contacto: string | null): PrevisualizacionCampanas {
  // The number that is worth: the one of this campaign, or the shared one (W-1).
  const numero = entrada.whatsapp ?? contacto;
  const mensajeDe = (pedido: { texto_guardado_id: number } | null | undefined): CampanaPrevista['mensaje'] => {
    const encontrado = pedido ? estado.textos.find((t) => t.id === pedido.texto_guardado_id) : undefined;
    return encontrado
      ? { texto_guardado_id: encontrado.id, nombre: encontrado.nombre, version: encontrado.version_vigente, deshabilitado: encontrado.deshabilitado_en !== null }
      : null;
  };
  const claves = entrada.modo === 'global' ? [null] : RANGOS.map((r) => r.clave).filter((clave) => estado.conProductos.includes(clave));
  const problemas: ProblemaCampana[] = [];
  const mensajes = claves.map((clave) => mensajeDe(clave === null ? entrada.mensaje : entrada.mensajes?.[clave]));
  mensajes.forEach((mensaje, i) => {
    if (mensaje === null) problemas.push({ codigo: 'sin_mensaje', detalle: 'La campaña no tiene mensaje', segmento: claves[i], parametros: {} });
    else if (mensaje.deshabilitado) problemas.push({ codigo: 'mensaje_deshabilitado', detalle: 'El mensaje está deshabilitado', segmento: claves[i], parametros: {} });
  });
  // The segments whose messages say the same (a group of `mismoTexto`) are one campaign, with the message of the first; the rest keep their own.
  const mismo = (mensaje: CampanaPrevista['mensaje']) => (mensaje === null ? null : (estado.mismoTexto.find((g) => g.includes(mensaje.texto_guardado_id))?.[0] ?? null));
  const grupos: number[][] = [];
  claves.forEach((clave, i) => {
    const grupo = clave === null || mismo(mensajes[i]) === null ? undefined : grupos.find((g) => mismo(mensajes[g[0]]) === mismo(mensajes[i]));
    if (grupo) grupo.push(i);
    else grupos.push([i]);
  });
  const campanas = grupos.map((grupo, n) =>
    campanaPrevista(
      grupo.map((i) => claves[i]),
      claves[0] === null ? 1000 : grupo.reduce((suma, i) => suma + FILAS_POR_RANGO[i], 0),
      // shortcut: the lot always carries two supervisors in its first campaign (the sample has two rows), whatever `supervisores` lists; none lists none.
      n === 0 && estado.supervisores.length > 0 ? 2 : 0,
      estado,
      mensajes[grupo[0]],
      numero,
      n,
    ),
  );
  // RF-WM-47: a message that uses more macros than WhatsMKT takes is an error of its campaign (the segment of its first range), with how many it uses.
  grupos.forEach((grupo) => {
    const mensaje = mensajes[grupo[0]];
    const macros = (mensaje && estado.usadas[mensaje.texto_guardado_id]?.length) || 0;
    if (macros > MAXIMO_MACROS_FALSO) {
      problemas.push({ codigo: 'demasiadas_macros', detalle: 'El mensaje usa demasiadas macros', segmento: claves[grupo[0]], parametros: { n: macros, maximo: MAXIMO_MACROS_FALSO } });
    }
  });
  if (estado.supervisores.length === 0) problemas.push({ codigo: 'sin_supervisores', detalle: 'No hay supervisores por defecto', segmento: null, parametros: {} });
  // A message that carries the link and no number to put in it: the first campaign that has one says so.
  const conEnlace = mensajes.findIndex((m) => m !== null && !estado.sinEnlace.includes(m.texto_guardado_id));
  if (numero === null && conEnlace >= 0) problemas.push({ codigo: 'sin_whatsapp', detalle: 'No hay un WhatsApp de contacto', segmento: claves[conEnlace], parametros: {} });
  if (entrada.fecha_envio && estado.fechasNoGestionables.includes(entrada.fecha_envio)) {
    problemas.push({
      codigo: 'fecha_no_gestionable',
      detalle: 'La fecha de envío no es un día gestionable',
      segmento: null,
      parametros: { fecha: entrada.fecha_envio, sugerida: siguienteDiaGestionable(entrada.fecha_envio) },
    });
  }
  const fuera = entrada.modo === 'global' ? { total: 0, listadas: 0 } : estado.fuera;
  return {
    campanas,
    problemas: [...problemas, ...estado.problemasExtra],
    disponibles: 1205,
    solicitados: entrada.cantidad,
    total_exclusiones: campanas.reduce((suma, c) => suma + c.total_exclusiones, 0) + fuera.total,
    total_exclusiones_sin_campana: fuera.total,
    exclusiones_sin_campana: Array.from({ length: fuera.listadas }, (_, i) =>
      exclusion(900 + i, 'sin_dias_atraso', 'No cae en ningún rango del Segmento Financiero: no tiene días de atraso, o a la fecha de envío pasa de 120.'),
    ),
  };
}

/** The text of the card: the version of the message the request names (the one the preview showed), with the macros as they are and `[whatsapp]` as the link. */
function mensajeDeLaFicha(entrada: PeticionCreacion, segmento: string | null, estado: CampanaFalsa, numero: string | null): string {
  const pedido = segmento === null ? entrada.mensaje : entrada.mensajes?.[segmento];
  const resumen = estado.textos.find((t) => t.id === pedido?.texto_guardado_id);
  if (!pedido || !resumen) return '';
  const usadas = estado.usadas[resumen.id]?.map((_, i) => i + 1); // the file renumbers: the card says the macros as the file has them
  return textoDe(resumen, estado, pedido.version ?? resumen.version_vigente, usadas).replace('[whatsapp]', numero === null ? '[whatsapp]' : enlaceDe(numero));
}

/** The lot the backend answers (201): one campaign per campaign of the preview, with the card of its form written as the request says. */
function loteCreado(entrada: PeticionCreacion, estado: CampanaFalsa, contacto: string | null): CampanaCreada[] {
  const previa = previsualizacion(entrada, estado, contacto);
  const numero = entrada.whatsapp ?? contacto;
  return previa.campanas.map((campana, i) => {
    const nombre =
      campana.segmento === null
        ? (entrada.nombre ?? 'CUZCO_Vencida whatsapp')
        : (entrada.nombres?.[campana.segmento] ?? `CUZCO_Vencida (${nombreDeSegmentos(campana.segmentos)}) whatsapp`);
    const franja = (h: string) => (h === 'horario_1' ? { inicio: '08:00', fin: '14:00' } : { inicio: '14:00', fin: '20:00' });
    return {
      id: 37 + i,
      lote_id: 12,
      nombre,
      segmento: campana.segmento,
      segmento_etiqueta: campana.etiqueta_segmento,
      segmento_desde: campana.segmento_desde,
      segmento_hasta: campana.segmento_hasta,
      segmentos: campana.segmentos,
      archivo: { nombre: `${nombre}.xlsx`, tamano: 18_000, filas: campana.cantidad },
      ficha: {
        nombre,
        fecha_envio: entrada.fecha_envio ?? estado.programacion.sugerida,
        horarios: entrada.horarios.map((h) => ({ nombre: h, ...franja(h) })),
        lo_antes_posible: entrada.lo_antes_posible ?? false,
        pais: 'Perú',
        foto_id: entrada.foto_id ?? null,
        cantidad: campana.cantidad,
        tipo_envio: entrada.tipo_envio ?? 'solo_texto',
        adjunto_id: entrada.adjunto_id ?? null,
        etiqueta_vcard: entrada.etiqueta_vcard ?? null,
        macros_renumeradas: campana.macros_renumeradas,
        mensaje: mensajeDeLaFicha(entrada, campana.segmento, estado, numero),
        avisos: estado.avisosFicha,
      },
    };
  });
}

/** The next working day after `fecha` (AAAA-MM-DD): the next one that is not a Sunday. The fake has no holidays. */
export function siguienteDiaGestionable(fecha: string): string {
  const dia = new Date(`${fecha}T12:00:00Z`);
  do dia.setUTCDate(dia.getUTCDate() + 1);
  while (dia.getUTCDay() === 0);
  return dia.toISOString().slice(0, 10);
}

/** The columns of a definition: the number, then the macros (the first with a label, the second without). */
export function definicionConColumnas(id: number, macros = 2) {
  const variable = (nombre: string) => ({ nodos: [{ tipo: 'variable' as const, nombre, funciones: [], obligatoria: false }] });
  const columna = (orden: number, nombre: string, etiqueta: string | null, expresion: { nodos: unknown[] }) => ({
    nombre,
    orden,
    expresion,
    tipo: 'texto' as const,
    formato_fecha: null,
    formato_financiero: null,
    valor_por_defecto: null,
    variantes: [],
    celda_texto: false,
    etiqueta,
  });
  return {
    id,
    nombre: `Definición ${id}`,
    creado_en: '2026-10-09T10:00:00-05:00',
    actualizado_en: '2026-10-09T10:00:00-05:00',
    version_vigente: 3,
    versiones: [],
    plataforma: 'whatsmkt',
    problemas: [],
    version: {
      numero: 3,
      creado_en: '2026-10-09T10:00:00-05:00',
      usada_en: null,
      usada: false,
      contenido: {
        proteger_formulas: true,
        segmentacion: null,
        columnas: [
          columna(0, 'número', 'Número con prefijo', { nodos: [{ tipo: 'texto', valor: '51' }, ...variable('telefono').nodos] }),
          ...etiquetasDe(macros).map((etiqueta, i) => columna(i + 1, `[$MARCRO${i + 1}$]`, etiqueta, variable(['titular', 'saldo_capital_pendiente'][i] ?? `campo${i + 1}`))),
        ],
      },
    },
  };
}

export async function montarCampanaWhatsmkt(page: Page, estado: CampanaFalsa): Promise<void> {
  // The shared WhatsApp is the other fake's (`GET /contacto`); the preview needs it, so what the screen read is kept.
  let contacto: string | null = null;
  page.on('response', async (respuesta) => {
    if (new URL(respuesta.url()).pathname.replace(/^\/api/, '') !== '/contacto' || respuesta.request().method() !== 'GET') return;
    contacto = ((await respuesta.json().catch(() => ({}))) as { whatsapp?: string | null }).whatsapp ?? null;
  });
  await page.route('**/api/**', async (route) => {
    const peticion = route.request();
    const url = new URL(peticion.url());
    const ruta = url.pathname.replace(/^\/api/, '');
    const metodo = peticion.method();

    if (ruta === '/whatsmkt/campanas/previsualizacion' && metodo === 'POST') {
      const entrada = JSON.parse(peticion.postData() ?? '{}') as PeticionPrevisualizacion;
      estado.previas.push(entrada);
      const guion = siguiente(estado.respuestasPrevia);
      return guion ? json(route, guion.estado, guion.cuerpo ?? {}) : json(route, 200, previsualizacion(entrada, estado, contacto));
    }
    if (ruta === '/whatsmkt/campanas' && metodo === 'POST') {
      const entrada = JSON.parse(peticion.postData() ?? '{}') as PeticionCreacion;
      estado.creaciones.push(entrada);
      const guion = siguiente(estado.respuestasCrear);
      return guion ? json(route, guion.estado, guion.cuerpo ?? {}) : json(route, 201, loteCreado(entrada, estado, contacto));
    }
    const archivo = /^\/whatsmkt\/campanas\/(\d+)\/archivo$/.exec(ruta);
    if (archivo && metodo === 'GET') {
      estado.descargas.push(Number(archivo[1]));
      return route.fulfill({
        status: 200,
        headers: {
          'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'content-disposition': `attachment; filename="campana-${archivo[1]}.xlsx"`,
        },
        body: 'contenido sintetico de la campana',
      });
    }
    if (ruta === '/whatsmkt/programacion' && metodo === 'GET') return json(route, 200, estado.programacion);
    if (ruta === '/supervisores' && metodo === 'GET') {
      return json(route, 200, {
        procedencias: [...new Set(estado.supervisores.map((s) => s.procedencia))],
        supervisores: estado.supervisores.map((s) => ({ ...s, documento: `0000${s.numero.slice(-4)}` })),
      });
    }
    if (ruta === '/texto-enriquecido/catalogo' && metodo === 'GET' && url.searchParams.get('contexto') === 'cartera') {
      return json(route, 200, catalogoSintetico('cartera'));
    }
    if (ruta === '/textos-guardados' && metodo === 'GET') {
      const deshabilitados = url.searchParams.get('deshabilitados') === 'true';
      return json(route, 200, estado.textos.filter((t) => (t.deshabilitado_en !== null) === deshabilitados));
    }
    const delTexto = /^\/textos-guardados\/(\d+)$/.exec(ruta);
    if (delTexto && metodo === 'GET') {
      const resumen = estado.textos.find((t) => t.id === Number(delTexto[1]));
      if (!resumen) return json(route, 404, { detail: 'No existe el texto', codigo: 'texto_guardado_no_encontrado' });
      const version = {
        numero: resumen.version_vigente,
        creado_en: resumen.actualizado_en,
        usada_en: null,
        usada: false,
        contenido: { texto: textoDe(resumen, estado) },
      };
      return json(route, 200, {
        id: resumen.id,
        contexto: resumen.contexto,
        nombre: resumen.nombre,
        creado_en: resumen.actualizado_en,
        actualizado_en: resumen.actualizado_en,
        deshabilitado_en: resumen.deshabilitado_en,
        version_vigente: resumen.version_vigente,
        versiones: [{ numero: version.numero, creado_en: version.creado_en, usada_en: null, usada: false }],
        version,
      });
    }
    const definicion = /^\/definiciones-columnas\/(\d+)$/.exec(ruta);
    if (definicion && metodo === 'GET') return json(route, 200, definicionConColumnas(Number(definicion[1]), estado.definicion));

    return route.fallback();
  });
}

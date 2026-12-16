/**
 * A stand-in for the WhatsMKT API, driven entirely from the test.
 *
 * Typed against the generated contract, so a fake the backend could never send fails to compile. Every
 * value is invented. It keeps the rules the screen's behaviour depends on (the partial PUT, the time slots,
 * the template variables, the six ranges whose messages are chosen) and a scripted answer (`respuestas`) overrides them to test
 * the paths that are hard to reach otherwise.
 */
import type { Page } from '@playwright/test';

import type { ResumenDefinicion } from '../src/lib/api-definiciones';
import type {
  AdjuntoWhatsmkt,
  CodigoWhatsmkt,
  ConfiguracionWhatsmkt,
  ErrorWhatsmkt,
  SegmentoWhatsmkt,
  SegmentoWhatsmktEntrada,
  TipoAdjunto,
} from '../src/lib/api-whatsmkt';
import { json, siguiente } from './apoyo';

/**
 * The clock every WhatsMKT spec runs on: mid-month at noon, so Lima (UTC-5) and UTC fall on the same day. The
 * browser reads it through `page.clock`; a spec never reads Node's own clock, which on a runner in UTC says
 * another day in the first hours after Lima's midnight (the lesson of the MOWA MES CI of 1 November).
 */
export const AHORA_WHATSMKT = '2026-10-15T12:00:00-05:00';

type Guion = { estado: number; cuerpo?: unknown };

export interface ApiFalsaWhatsmkt {
  configuracion: ConfiguracionWhatsmkt;
  segmentos: SegmentoWhatsmkt[];
  /** The library, active and archived together (`archivado_en` tells them apart). */
  adjuntos: AdjuntoWhatsmkt[];
  /** Every saved definition of any platform, as `/definiciones-columnas` lists them. */
  definiciones: ResumenDefinicion[];
  /** Scripted answers, taken in order (the last repeats); an empty queue means the fake decides. */
  respuestas: { guardarConfiguracion: Guion[]; guardarSegmentos: Guion[]; subirAdjunto: Guion[] };
  sinRed: boolean;
  /** Every call the screen made, with its JSON body. */
  pedidos: Array<{ metodo: string; ruta: string; cuerpo: unknown }>;
}

/** The 422 body of a module rule: every parameter travels, the ones the code does not use are null. */
export function errorWhatsmkt(codigo: CodigoWhatsmkt, parcial: Partial<ErrorWhatsmkt> = {}): ErrorWhatsmkt {
  return {
    detail: `Regla ${codigo}`,
    codigo,
    horarios: null,
    variable: null,
    peso: null,
    maximo: null,
    tipo: null,
    ancho: null,
    alto: null,
    ...parcial,
  };
}

export function apiWhatsmkt(): ApiFalsaWhatsmkt {
  return {
    configuracion: {
      horario_1: { inicio: '08:00', fin: '14:00' },
      horario_2: { inicio: '14:00', fin: '20:00' },
      plantilla_nombre: 'CUZCO_Vencida ({segmento}) whatsapp {fecha_corte}',
      definicion_defecto_id: null,
      whatsapp_contacto: null,
      tope_mensaje: 4096,
      tope_video: 16_000_000,
      tope_audio: 16_000_000,
      tope_pdf: 16_000_000,
      actualizado_en: '2026-10-14T10:00:00-05:00',
      variables_plantilla: ['fecha_corte', 'segmento'],
    },
    segmentos: RANGOS.map((rango) => ({ ...rango, texto_guardado_id: null })),
    adjuntos: [
      adjuntoSintetico(1, 'imagen_jpeg', 'afiche-octubre.jpg', 240_000),
      adjuntoSintetico(2, 'pdf', 'tarifario.pdf', 1_500_000),
      { ...adjuntoSintetico(3, 'video', 'spot-anterior.mp4', 8_000_000), archivado_en: '2026-10-12T15:00:00-05:00' },
    ],
    definiciones: [
      definicionSintetica(11, 'Contactos WhatsMKT', 'whatsmkt'),
      definicionSintetica(12, 'Contactos WhatsMKT con apellido', 'whatsmkt'),
      definicionSintetica(13, 'Carga SMS de MES', 'mowa_mes'),
    ],
    respuestas: { guardarConfiguracion: [], guardarSegmentos: [], subirAdjunto: [] },
    sinRed: false,
    pedidos: [],
  };
}

/**
 * The six ranges of the Financial Segment as `GET /whatsmkt/segmentos` lists them (T-WM-F11): in their order, the label in Spanish and the
 * limits Cartera's table has (Preventiva has no floor). No message is chosen: each fake gives the ones its screen needs.
 */
export const RANGOS: ReadonlyArray<Omit<SegmentoWhatsmkt, 'texto_guardado_id'>> = [
  { clave: 'preventiva', etiqueta: 'Preventiva', desde: null, hasta: 0 },
  { clave: '1_a_8', etiqueta: '1 a 8 días', desde: 1, hasta: 8 },
  { clave: '9_a_30', etiqueta: '9 a 30 días', desde: 9, hasta: 30 },
  { clave: '31_a_60', etiqueta: '31 a 60 días', desde: 31, hasta: 60 },
  { clave: '61_a_90', etiqueta: '61 a 90 días', desde: 61, hasta: 90 },
  { clave: '91_a_120', etiqueta: '91 a 120 días', desde: 91, hasta: 120 },
];

/** An attachment of the library; the fingerprint is the file name (the fake treats the same name as the same file). */
export function adjuntoSintetico(id: number, tipo: TipoAdjunto, nombre: string, tamano: number): AdjuntoWhatsmkt {
  return { id, tipo, nombre, tamano, huella: nombre.toLowerCase(), creado_en: '2026-10-10T09:30:00-05:00', archivado_en: null };
}

export function definicionSintetica(id: number, nombre: string, plataforma: string | null): ResumenDefinicion {
  return {
    id,
    nombre,
    version_vigente: 1,
    cantidad_versiones: 1,
    actualizado_en: '2026-10-09T10:00:00-05:00',
    vigente_usada: false,
    plataforma,
  };
}

/** The type a file name has by its extension, or `null` for one WhatsMKT does not accept. */
function tipoDe(nombre: string): TipoAdjunto | null {
  const extension = nombre.split('.').pop()?.toLowerCase() ?? '';
  if (extension === 'jpg' || extension === 'jpeg') return 'imagen_jpeg';
  if (extension === 'png') return 'imagen_png';
  if (extension === 'mp4' || extension === 'mov') return 'video';
  if (extension === 'mp3' || extension === 'ogg') return 'audio';
  if (extension === 'pdf') return 'pdf';
  return null;
}

const horarioValido = (inicio: string, fin: string) => inicio < fin;

/** FastAPI's validation answer: `detail` is a list of objects, not a sentence, and carries no code. */
const invalido = (campo: string) => ({ detail: [{ loc: ['body', campo], msg: 'Input should be greater than 0', type: 'value_error' }] });

/** Route every `/api` call to `estado`. Anything not handled answers 404, so a missing fake fails loudly. */
export async function montarApiWhatsmkt(page: Page, estado: ApiFalsaWhatsmkt): Promise<void> {
  // `setFixedTime`, not `install`: the timers keep running, so the waits and the debounces are the real ones.
  await page.clock.setFixedTime(new Date(AHORA_WHATSMKT));
  await page.route('**/api/**', async (route) => {
    const pedido = route.request();
    const url = new URL(pedido.url());
    const ruta = url.pathname.replace(/^\/api/, '');
    const metodo = pedido.method();
    const texto = pedido.postData();
    let cuerpo: unknown = null;
    if (texto) {
      try {
        cuerpo = JSON.parse(texto);
      } catch {
        cuerpo = texto;
      }
    }
    estado.pedidos.push({ metodo, ruta: `${ruta}${url.search}`, cuerpo });

    if (estado.sinRed) return route.abort('connectionrefused');
    if (ruta === '/health') return json(route, 200, { api: true, database: true, ok: true });

    if (ruta === '/whatsmkt/configuracion' && metodo === 'GET') return json(route, 200, estado.configuracion);
    if (ruta === '/whatsmkt/configuracion' && metodo === 'PUT') {
      const guion = siguiente(estado.respuestas.guardarConfiguracion);
      if (guion) return json(route, guion.estado, guion.cuerpo ?? estado.configuracion);

      // The partial PUT: a field left out keeps what is saved.
      const entrada = (cuerpo && typeof cuerpo === 'object' ? cuerpo : {}) as Record<string, unknown>;
      for (const campo of ['tope_mensaje', 'tope_video', 'tope_audio', 'tope_pdf'] as const) {
        if (campo in entrada && !(typeof entrada[campo] === 'number' && entrada[campo] > 0)) {
          return json(route, 422, invalido(campo));
        }
      }
      if ('whatsapp_contacto' in entrada) {
        // 9 digits that start with 9; empty or null clears it.
        const recibido = entrada.whatsapp_contacto === null ? '' : String(entrada.whatsapp_contacto).trim();
        if (recibido !== '' && !/^9\d{8}$/.test(recibido)) return json(route, 422, errorWhatsmkt('whatsapp_invalido'));
        entrada.whatsapp_contacto = recibido === '' ? null : recibido;
      }
      if ('definicion_defecto_id' in entrada && entrada.definicion_defecto_id !== null) {
        const definicion = estado.definiciones.find((d) => d.id === entrada.definicion_defecto_id);
        if (!definicion) return json(route, 404, { detail: 'No existe la definicion de columnas' });
        if (definicion.plataforma !== 'whatsmkt') return json(route, 422, errorWhatsmkt('definicion_no_whatsmkt'));
      }
      const siguienteConfiguracion = { ...estado.configuracion, ...entrada } as ConfiguracionWhatsmkt;
      const malos = (['horario_1', 'horario_2'] as const).filter(
        (franja) => !horarioValido(siguienteConfiguracion[franja].inicio, siguienteConfiguracion[franja].fin),
      );
      if (malos.length > 0) return json(route, 422, errorWhatsmkt('horario_invalido', { horarios: malos }));
      const desconocida = String(siguienteConfiguracion.plantilla_nombre).match(/\{(\w+)\}/g)?.find(
        (variable) => !estado.configuracion.variables_plantilla.includes(variable.slice(1, -1)),
      );
      if (desconocida) return json(route, 422, errorWhatsmkt('variable_inexistente', { variable: desconocida }));

      estado.configuracion = { ...siguienteConfiguracion, actualizado_en: '2026-10-15T12:00:00-05:00' };
      return json(route, 200, estado.configuracion);
    }

    if (ruta === '/whatsmkt/segmentos' && metodo === 'GET') return json(route, 200, estado.segmentos);
    if (ruta === '/whatsmkt/segmentos' && metodo === 'PUT') {
      const guion = siguiente(estado.respuestas.guardarSegmentos);
      if (guion) return json(route, guion.estado, guion.cuerpo ?? estado.segmentos);

      // Only the message is chosen: a key that is not one of the six, a repeated one or an empty list is the validation 422, and nothing changes.
      const entrada = (Array.isArray(cuerpo) ? cuerpo : []) as SegmentoWhatsmktEntrada[];
      const claves = entrada.map((e) => e.clave);
      if (entrada.length === 0 || new Set(claves).size !== claves.length || claves.some((c) => !estado.segmentos.some((s) => s.clave === c))) {
        return json(route, 422, invalido('clave'));
      }
      // A key that leaves `texto_guardado_id` out keeps its message; `null` clears it.
      estado.segmentos = estado.segmentos.map((segmento) => {
        const nuevo = entrada.find((e) => e.clave === segmento.clave);
        return nuevo && 'texto_guardado_id' in nuevo ? { ...segmento, texto_guardado_id: nuevo.texto_guardado_id ?? null } : segmento;
      });
      return json(route, 200, estado.segmentos);
    }

    if (ruta === '/definiciones-columnas' && metodo === 'GET') return json(route, 200, estado.definiciones);
    // The use of each macro (T-WM-F6): this fake has no messages, so none uses any; the fake of the messages answers it from its own.
    if (ruta === '/whatsmkt/mensajes/uso-macros' && metodo === 'GET') return json(route, 200, { macros: [] });

    if (ruta === '/whatsmkt/adjuntos' && metodo === 'GET') {
      const archivados = url.searchParams.get('archivados') === 'true';
      return json(route, 200, estado.adjuntos.filter((a) => (a.archivado_en !== null) === archivados));
    }
    if (ruta === '/whatsmkt/adjuntos' && metodo === 'POST') {
      const guion = siguiente(estado.respuestas.subirAdjunto);
      if (guion) return json(route, guion.estado, guion.cuerpo ?? {});

      // The file's name is read from the multipart body; the same name is the same file (same fingerprint).
      const nombre = /filename="([^"]*)"/.exec(texto ?? '')?.[1] ?? 'archivo';
      const tipo = tipoDe(nombre);
      if (tipo === null) return json(route, 422, errorWhatsmkt('adjunto_tipo'));
      const existente = estado.adjuntos.find((a) => a.huella === nombre.toLowerCase());
      if (existente) return json(route, 201, { ...existente, ya_existia: true });
      const nuevo = adjuntoSintetico(Math.max(0, ...estado.adjuntos.map((a) => a.id)) + 1, tipo, nombre, Math.max(1, (texto ?? '').length));
      nuevo.creado_en = AHORA_WHATSMKT;
      estado.adjuntos.push(nuevo);
      return json(route, 201, { ...nuevo, ya_existia: false });
    }
    const deAdjunto = /^\/whatsmkt\/adjuntos\/(\d+)\/(contenido|archivar|desarchivar)$/.exec(ruta);
    if (deAdjunto) {
      const adjunto = estado.adjuntos.find((a) => a.id === Number(deAdjunto[1]));
      if (!adjunto) return json(route, 404, { detail: 'No existe el adjunto' });
      if (deAdjunto[2] === 'contenido' && metodo === 'GET') {
        return route.fulfill({
          status: 200,
          headers: {
            'content-type': 'application/octet-stream',
            'content-disposition': `attachment; filename="${adjunto.nombre}"`,
          },
          body: `contenido sintetico de ${adjunto.nombre}`,
        });
      }
      if (deAdjunto[2] === 'archivar' && metodo === 'POST') {
        adjunto.archivado_en ??= AHORA_WHATSMKT;
        return json(route, 200, adjunto);
      }
      if (deAdjunto[2] === 'desarchivar' && metodo === 'POST') {
        adjunto.archivado_en = null;
        return json(route, 200, adjunto);
      }
    }

    return json(route, 404, { detail: `Sin fake para ${metodo} ${ruta}` });
  });
}

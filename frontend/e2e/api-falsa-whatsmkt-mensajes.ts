/**
 * What the messages of the WhatsMKT settings read besides the configuration (T-WM-F1b2): the saved texts of the context
 * `whatsmkt.mensaje`, the default definition and the example rows of the text preview. It is registered AFTER `montarApiWhatsmkt`
 * and falls back to it (`route.fallback()`) for everything else, like `api-falsa-whatsmkt-campana.ts`.
 *
 * The editor of the message is the common one (T-WM-F4): its catalogue, its validation and its preview of the context `whatsmkt.mensaje` are the
 * engine's routes, answered here as the backend answers them. The catalogue has the SHAPE the real backend gives (`datos/catalogo-whatsmkt-mensaje.json`
 * is the answer of `GET /texto-enriquecido/catalogo?contexto=whatsmkt.mensaje`, captured from the API, not written by hand); only its macros and its
 * limit follow the configuration, as the backend builds them per request from the default definition and the limit.
 *
 * The saved texts are the generic fake of `api-falsa-textos-guardados.ts` (names unique per context, a save makes a version…), with the
 * context of WhatsMKT registered. The module's own rules (no emojis, the limit) are the backend's: a spec scripts its 400 with
 * `respuestaDeRegla`. Typed against the generated contract. Every value is invented; the phones are synthetic (900000xxx).
 *
 * The save with columns (T-WM-B11, T-WM-F5): `POST /whatsmkt/mensajes/resumen-guardado` and `…/guardar-con-columnas` answer with the rule of the backend
 * (`macros-falsas.ts`: a variable reuses the column that holds only it, or adds one at the end) over `estado.definicion`, the columns and the version
 * of the default definition the fake keeps (start: the 2 macros `titular` and `saldo_capital_pendiente`, version 3, definition 11). A save with new
 * columns writes them and the version, and the message (a new text, or a new version of the saved one), so the next summary sees them as reused.
 *
 * How a case is forced from a spec (every call is kept in `estado.llamadas`, in order, with its body):
 * - 409 with a definition (`definicion_desactualizada`): after the summary is on screen, the spec leaves the definition in another state, then confirms:
 *   `estado.definicion.version += 1`, and if it wants, `estado.definicion.nombre = 'Otro nombre'` and `estado.definicion.columnas = [...]`. The save
 *   compares the `version_base` it carries with the fake's version, and the next summary (and the 409 itself) brings that version, name and columns.
 * - 409 without a definition: `api.configuracion.definicion_defecto_id = null` after the summary (the fake is the `ApiFalsaWhatsmkt` passed in).
 * - `definicion_guardada` (only the definition was saved): `estado.guiones.guardar.push({ estado: 409, cuerpo: error409MensajeFallido() })`.
 *   As the backend does (B11, concurrency rule, step 6), the fake WRITES the definition when it answers a body with `definicion_guardada`: the
 *   columns the request resolves to (`resolverMacrosFalso`) and the version that body says. The message is not written, so the next summary of the same
 *   text shows those columns as `reusadas`. Other errors the same way, with the body of the contract. `estado.guiones.resumen` does it for the
 *   summary (`errorDefinicionInvalida()`).
 * - `definicion_invalida` in the summary or in the save: a script with `errorDefinicionInvalida()`.
 * - network error: a script `{ red: true }`.
 * - the message refused (`demasiadas_macros`, 6 macros): it is not scripted, the fake counts them (a text with 6 different macros is a 400).
 * - the use of each macro (`GET /whatsmkt/mensajes/uso-macros`, T-WM-F6): the fake reads the current version of every message of the context, so a save, a
 *   disable or a new column shows up in the next call; `estado.guiones.uso` forces a failure (`{ estado: 500 }` or `{ red: true }`).
 * A script is used once, in order, for the next call of its kind; with none left the fake behaves as the backend would.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Page, Route } from '@playwright/test';

import type { PeticionPrevisualizacion } from '../src/lib/api-texto-enriquecido';
import type { components } from '../src/lib/contrato-api';
import type { ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';
import { definicionConColumnas } from './api-falsa-whatsmkt-campana';
import { MAXIMO_MACROS } from './macros-falsas';
import {
  apiTextosGuardados,
  manejadorTextosGuardados,
  textoFalso,
  type ApiFalsaTextosGuardados,
  type Respuesta,
  type TextoFalso,
} from './api-falsa-textos-guardados';
import { json } from './apoyo';
import { resolverMacrosFalso, pasaDelTope, type ColumnaFalsa, type NodoPedido } from './macros-falsas';

export const CONTEXTO_MENSAJE = 'whatsmkt.mensaje';

type Catalogo = components['schemas']['CatalogoRespuesta'];

/** The answer of the real backend for the context of the message (two macros, one with its label, and the 4096 limit). */
const CATALOGO_REAL: Catalogo = JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'datos', 'catalogo-whatsmkt-mensaje.json'), 'utf8')) as Catalogo;

/**
 * The catalogue of the message for a default definition and a limit, as the backend builds it per request: a variable `macroN` for each column
 * after the number (labelled «MACRO1 · Nombres del titular», or only «MACRO2» without a label), the variables of the portfolio (with their
 * functions: the context admits them, T-WM-B11), the link of WhatsApp and the limit of the configuration. Every other field is the real answer's.
 * With no default definition (`etiquetas` null) the context lets only the link through, as the backend's does (`guardado.py`: no columns to read).
 */
export function catalogoDelMensaje(etiquetas: ReadonlyArray<string | null> | null, tope: number): Catalogo {
  const real = CATALOGO_REAL.contexto.variables;
  const macro = real.find((v) => v.nombre === 'macro1')!;
  const whatsapp = real.find((v) => v.nombre === 'whatsapp')!;
  const sinDefinicion = etiquetas === null;
  const macros = (etiquetas ?? []).map((etiqueta, i) => ({ ...macro, nombre: `macro${i + 1}`, etiqueta: etiqueta ? `MACRO${i + 1} · ${etiqueta}` : `MACRO${i + 1}` }));
  const cartera = sinDefinicion ? [] : real.filter((v) => v.origen === 'cartera');
  const { macro1: _macro1, macro2: _macro2, whatsapp: _whatsapp, ...ejemploDeCartera } = CATALOGO_REAL.contexto.ejemplo as Record<string, unknown>;
  return {
    ...CATALOGO_REAL,
    contexto: {
      ...CATALOGO_REAL.contexto,
      variables: [...macros, ...cartera, whatsapp],
      limite_largo: tope,
      ejemplo: {
        ...Object.fromEntries((etiquetas ?? []).map((_, i) => [`macro${i + 1}`, `[$MACRO${i + 1}$]`])),
        ...(sinDefinicion ? {} : ejemploDeCartera),
        whatsapp: CATALOGO_REAL.contexto.ejemplo.whatsapp,
      } as Catalogo['contexto']['ejemplo'],
    },
  };
}

/** What a validation of the message answers: a variable the context does not have is unknown, at its node (RF-WM-25 for a macro the definition lacks). */
function validarMensaje(cuerpo: components['schemas']['PeticionValidacion'], catalogo: Catalogo): components['schemas']['ValidacionRespuesta'] {
  const nombres = new Set(catalogo.contexto.variables.map((v) => v.nombre));
  const problemas = (cuerpo.expresion?.nodos ?? []).flatMap((nodo, indice) => {
    const nombre = nodo.tipo === 'variable' ? (nodo.nombre ?? '') : '';
    if (nodo.tipo !== 'variable' || nombres.has(nombre)) return [];
    return [{ codigo: 'variable_desconocida' as const, detalle: `La variable ${nombre} no existe`, ubicacion: { nodo: indice, funcion: null, parametro: null }, nombre, columna: null, segmento: null, campo: null }];
  });
  return { problemas, tipo: 'texto', cota: null, sin_cota: null, variables: [] };
}

export interface MensajesFalsos {
  /** The saved texts and their contexts: the generic fake, with `whatsmkt.mensaje` among them. */
  textos: ApiFalsaTextosGuardados;
  /**
   * The values of the example rows the text preview answers: one array per row and, inside, the value of every column of the
   * definition (the first is the number). `null` makes the preview fail with a 400.
   */
  filas: string[][] | null;
  /** The requests the preview of the page's rows received, in order. */
  previas: PeticionPrevisualizacion[];
  /** What the editor asked of the engine for its context: `catalogo`, `validacion` and `previsualizacion`, with the parsed body. */
  editor: Array<{ metodo: string; ruta: string; cuerpo: unknown }>;
  /** The default definition the save with columns reads and writes: its version and its columns after the number. */
  definicion: { version: number; columnas: ColumnaFalsa[]; /** Its name; without it, «Definición <id>». */ nombre?: string };
  /** Scripted answers of the summary and of the save, one per call, in order; a call with none left behaves as the backend would. */
  guiones: { resumen: GuionDelGuardado[]; guardar: GuionDelGuardado[]; uso: GuionDelGuardado[] };
  /** What the page asked of the save with columns, in order: the body of each summary, and the route and body of each save. */
  llamadas: { resumen: unknown[]; guardar: Array<{ ruta: string; cuerpo: unknown }> };
}

/** An answer a spec forces: the status and body of the contract, or `red` for a network error. */
export type GuionDelGuardado = { estado: number; cuerpo?: unknown } | { red: true };

const DEFINICION_DEFECTO = 11;
const VERSION_INICIAL = 3;

/** A text of the context with the content of each of its versions written out (the generic fake writes «Hola {nombre}, vN»). */
export function mensajeFalso(id: number, nombre: string, versiones: string[], parcial: Partial<Omit<TextoFalso, 'versiones'>> = {}): TextoFalso {
  const base = textoFalso({ id, nombre, contexto: CONTEXTO_MENSAJE, versiones: versiones.length, ...parcial });
  return { ...base, versiones: base.versiones.map((version, i) => ({ ...version, contenido: { texto: versiones[i] } })) };
}

export function mensajesFalsos(): MensajesFalsos {
  const textos = apiTextosGuardados();
  textos.contextos.push({ clave: CONTEXTO_MENSAJE, etiqueta: 'Mensaje de WhatsMKT', tipo: 'texto_plano' });
  textos.textos.push(
    // The two of the segments, as the seed leaves them, and two the analyst wrote: those are global.
    mensajeFalso(101, 'Preventivo inicial', ['Hola [$MACRO1$], tu cuota vence el [$MACRO2$]. INFO por [whatsapp]']),
    mensajeFalso(102, 'Tramo 2 inicial', ['Hola [$MACRO1$], tu cuota venció el [$MACRO2$]. INFO por [whatsapp]', 'Hola [$MACRO1$], ponte al día. INFO por [whatsapp]']),
    mensajeFalso(103, 'Oferta de octubre', ['Hola [$MACRO1$], tienes una oferta de octubre.']),
    mensajeFalso(104, 'Aviso de pago', ['Hola [$MACRO1$], recuerda pagar tu cuota.']),
  );
  return {
    textos,
    filas: [
      // The second column is the capital balance of the default definition: an amount, never a date.
      ['51900000001', 'Maria Perez', '480.00'],
      ['51900000002', 'Jose Rojas', '135.50'],
      ['51900000003', 'Ana Torres', '620.00'],
    ],
    previas: [],
    editor: [],
    definicion: {
      version: VERSION_INICIAL,
      columnas: [
        { etiqueta: 'Nombres del titular', pieza: { nombre: 'titular', funciones: [] } },
        { etiqueta: null, pieza: { nombre: 'saldo_capital_pendiente', funciones: [] } },
      ],
    },
    guiones: { resumen: [], guardar: [], uso: [] },
    llamadas: { resumen: [], guardar: [] },
  };
}

/** The 400 the backend answers when a saved message breaks a rule of the module: the problem carries the module's own code (`codigo_contexto`). */
export function respuestaDeRegla(codigoContexto: 'mensaje_con_emoji' | 'mensaje_largo' | 'demasiadas_macros', parametros: Record<string, string | number>, detalle: string): Respuesta {
  return {
    estado: 400,
    cuerpo: {
      detail: `El texto no se puede guardar. ${detalle}`,
      codigo: 'texto_guardado_invalido',
      problemas: [
        {
          codigo: 'regla_del_contexto',
          detalle,
          ubicacion: null,
          nombre: null,
          columna: null,
          segmento: null,
          campo: 'contenido',
          codigo_contexto: codigoContexto,
          parametros,
        },
      ],
    },
  };
}

const columnaDeFila = (texto: string, i: number) => ({
  nombre: i === 0 ? 'número' : `[$MARCRO${i}$]`,
  tipo: 'texto' as const,
  texto,
  largo: texto.length,
  cota: null,
  sin_cota: null,
  usa_variante: false,
  nodos: [],
  problemas: [],
});

/**
 * The values of an example row with one for every column of the definition: the rows a spec gives may carry fewer, and a column without a value
 * would read as its own marker (`[$MACRO3$]`) in «Así lo verá el cliente». The columns a row already covers stay as it has them; the ones it lacks
 * (a compound one, or one a save just added) get the example the catalogue gives their variable, as the backend's preview would.
 */
function filaCompleta(valores: string[], columnas: ColumnaFalsa[]): string[] {
  const ejemplo = CATALOGO_REAL.contexto.ejemplo as Record<string, unknown>;
  const faltan = columnas.slice(Math.max(0, valores.length - 1));
  return [...valores, ...faltan.map((c) => (c.pieza ? String(ejemplo[c.pieza.nombre] ?? c.etiqueta ?? c.pieza.nombre) : `${c.etiqueta ?? 'Texto compuesto'} de ejemplo`))];
}

/** The default definition as the fake keeps it: the number, then the columns of the state (a variable alone, or a compound text), in its version. */
function definicionDeEstado(id: number, estado: MensajesFalsos) {
  const base = definicionConColumnas(id, 0);
  const columnas = estado.definicion.columnas.map((columna, i) => ({
    ...base.version.contenido.columnas[0],
    nombre: `[$MARCRO${i + 1}$]`,
    orden: i + 1,
    etiqueta: columna.etiqueta,
    expresion: columna.pieza
      ? { nodos: [{ tipo: 'variable', nombre: columna.pieza.nombre, funciones: columna.pieza.funciones, obligatoria: Boolean(columna.pieza.obligatoria) }] }
      : { nodos: [{ tipo: 'texto', valor: 'Texto compuesto' }] },
  })) as typeof base.version.contenido.columnas;
  return {
    ...base,
    ...(estado.definicion.nombre ? { nombre: estado.definicion.nombre } : {}),
    version_vigente: estado.definicion.version,
    version: { ...base.version, numero: estado.definicion.version, contenido: { ...base.version.contenido, columnas: [...base.version.contenido.columnas, ...columnas] } },
  };
}

type UsoMacros = components['schemas']['UsoMacrosWhatsmktRespuesta'];

/** The `n` of every `[$MACROn$]` of a text, once each. */
function numerosDeMacro(texto: string): number[] {
  const numeros = texto.split('[$MACRO').slice(1).map((resto) => Number(resto.split('$]')[0]));
  return [...new Set(numeros.filter((n) => Number.isInteger(n) && n > 0))];
}

/** What `GET /whatsmkt/mensajes/uso-macros` answers: per `n`, the messages of the context whose current version carries it, enabled or not, lowest `n` first. */
function usoDeMacros(estado: MensajesFalsos): UsoMacros {
  const porN = new Map<number, UsoMacros['macros'][number]['mensajes']>();
  estado.textos.textos
    .filter((texto) => texto.contexto === CONTEXTO_MENSAJE)
    .forEach((texto) => {
      const vigente = texto.versiones[texto.versiones.length - 1];
      numerosDeMacro(String((vigente.contenido as { texto?: string }).texto ?? '')).forEach((n) => {
        porN.set(n, [...(porN.get(n) ?? []), { id: texto.id, nombre: texto.nombre, deshabilitado: texto.deshabilitado_en !== null }]);
      });
    });
  return { macros: [...porN.entries()].sort(([a], [b]) => a - b).map(([n, mensajes]) => ({ n, mensajes })) };
}

type CuerpoDelGuardado = {
  texto_id?: number | null;
  nombre?: string | null;
  expresion?: { nodos?: NodoPedido[] };
  etiquetas?: Record<string, string>;
  definicion_id?: number | null;
  version_base?: number | null;
};

/**
 * `api` is the fake of the configuration: the catalogue of the message is built from its default definition and its limit at each request, as the
 * backend does (without it, the first definition's two macros and the 4096 limit).
 */
export async function montarMensajesWhatsmkt(page: Page, estado: MensajesFalsos, api?: ApiFalsaWhatsmkt): Promise<void> {
  const manejarTextos = manejadorTextosGuardados(estado.textos);
  const motor = apiTextoEnriquecidoVacia();
  const manejarMotor = manejarTextoEnriquecido(motor);
  const catalogoActual = (): Catalogo => {
    const id = api ? api.configuracion.definicion_defecto_id : DEFINICION_DEFECTO;
    const etiquetas = id === null ? null : estado.definicion.columnas.map((c) => c.etiqueta);
    return catalogoDelMensaje(etiquetas, api ? api.configuracion.tope_mensaje : 4096);
  };
  const defecto = (): number | null => (api ? api.configuracion.definicion_defecto_id : DEFINICION_DEFECTO);
  const error = (route: Route, codigo: number, detail: string, extra: Record<string, unknown> = {}) => json(route, codigo, { detail, codigo: extra.codigo ?? 'texto_guardado_invalido', ...extra });

  /** The summary of saving `cuerpo`: what the backend says it would write, or the 400 of the message. */
  function resumenDe(cuerpo: CuerpoDelGuardado) {
    const existente = cuerpo.texto_id == null ? null : estado.textos.textos.find((t) => t.id === cuerpo.texto_id) ?? null;
    const id = defecto();
    const columnas = id === null ? [] : estado.definicion.columnas;
    const resuelto = resolverMacrosFalso(columnas, cuerpo.expresion?.nodos ?? [], cuerpo.etiquetas ?? {});
    const actual = existente ? existente.versiones[existente.versiones.length - 1].numero : null;
    const resumen = {
      texto: resuelto.texto,
      mensaje: { id: existente?.id ?? null, nombre: existente?.nombre ?? String(cuerpo.nombre ?? ''), version_actual: actual, version_nueva: (actual ?? 0) + 1 },
      definicion:
        id === null
          ? null
          : { id, nombre: estado.definicion.nombre ?? `Definición ${id}`, version_actual: estado.definicion.version, version_nueva: resuelto.nuevas.length > 0 ? estado.definicion.version + 1 : null },
      nuevas: resuelto.nuevas,
      reusadas: resuelto.reusadas,
    };
    return { resuelto, existente, resumen };
  }

  /** The next script of a call, if the spec left one, answered; true when it was. */
  async function guionado(route: Route, cola: GuionDelGuardado[], alResponder?: (cuerpo: unknown) => void): Promise<boolean> {
    const guion = cola.shift();
    if (!guion) return false;
    if ('red' in guion) await route.abort('failed');
    else {
      alResponder?.(guion.cuerpo);
      await json(route, guion.estado, guion.cuerpo);
    }
    return true;
  }

  /** An error that says `definicion_guardada` means the backend wrote the definition before the message failed: the columns of the request and that version. */
  function escribirDefinicionGuardada(respuesta: unknown, cuerpo: CuerpoDelGuardado): void {
    const guardada = (respuesta as { definicion_guardada?: { version: number } | null } | undefined)?.definicion_guardada;
    if (!guardada) return;
    estado.definicion.columnas = resolverMacrosFalso(estado.definicion.columnas, cuerpo.expresion?.nodos ?? [], cuerpo.etiquetas ?? {}).columnas;
    estado.definicion.version = guardada.version;
  }

  async function resumenGuardado(route: Route, cuerpo: CuerpoDelGuardado): Promise<void> {
    estado.llamadas.resumen.push(cuerpo);
    if (await guionado(route, estado.guiones.resumen)) return;
    const { resuelto, resumen } = resumenDe(cuerpo);
    if (pasaDelTope(resuelto)) return refusarPorMacros(route, resuelto.macros);
    return json(route, 200, resumen);
  }

  function refusarPorMacros(route: Route, n: number) {
    const detalle = `El mensaje usa ${n} macros: WhatsMKT admite hasta ${MAXIMO_MACROS}.`;
    const regla = respuestaDeRegla('demasiadas_macros', { n, maximo: MAXIMO_MACROS }, detalle);
    return json(route, regla.estado, regla.cuerpo);
  }

  async function guardarConColumnas(route: Route, ruta: string, cuerpo: CuerpoDelGuardado): Promise<void> {
    estado.llamadas.guardar.push({ ruta, cuerpo });
    if (await guionado(route, estado.guiones.guardar, (respuesta) => escribirDefinicionGuardada(respuesta, cuerpo))) return;
    // The definition the summary was made on must still be the default one, in the same version (RF-WM-48).
    const id = defecto();
    if (cuerpo.definicion_id != null && (id !== cuerpo.definicion_id || estado.definicion.version !== cuerpo.version_base)) {
      const vigente = id !== null;
      return error(route, 409, 'La definición por defecto cambió desde el resumen.', {
        codigo: 'definicion_desactualizada',
        definicion_id: id,
        nombre: vigente ? (estado.definicion.nombre ?? `Definición ${id}`) : null,
        version: vigente ? estado.definicion.version : null,
        definicion_guardada: null,
      });
    }
    const { resuelto, existente, resumen } = resumenDe(cuerpo);
    if (pasaDelTope(resuelto)) return refusarPorMacros(route, resuelto.macros);
    const nombre = String(cuerpo.nombre ?? '').trim();
    if (!existente && estado.textos.textos.some((t) => t.contexto === CONTEXTO_MENSAJE && t.nombre.trim().toLowerCase() === nombre.toLowerCase())) {
      return error(route, 409, 'Ya existe un texto con ese nombre', { codigo: 'nombre_repetido' });
    }
    if (existente?.deshabilitado_en) return error(route, 409, 'El texto esta deshabilitado y no admite versiones nuevas', { codigo: 'texto_guardado_deshabilitado' });
    if (resuelto.nuevas.length > 0) {
      estado.definicion.columnas = resuelto.columnas;
      estado.definicion.version += 1;
    }
    const ahora = new Date().toISOString();
    const version = { numero: resumen.mensaje.version_nueva, creado_en: ahora, usada_en: null, contenido: { texto: resuelto.texto } };
    let guardado = existente;
    if (guardado) guardado.versiones.push(version);
    else {
      guardado = { id: Math.max(0, ...estado.textos.textos.map((t) => t.id)) + 1, contexto: CONTEXTO_MENSAJE, nombre, creado_en: ahora, deshabilitado_en: null, versiones: [version] };
      estado.textos.textos.push(guardado);
    }
    return json(route, 200, { ...resumen, mensaje: { ...resumen.mensaje, id: guardado.id }, definicion: resumen.definicion && { ...resumen.definicion } });
  }
  await page.route('**/api/**', async (route) => {
    const peticion = route.request();
    const url = new URL(peticion.url());
    const ruta = url.pathname.replace(/^\/api/, '');
    const metodo = peticion.method();

    // «/whatsmkt/mensajes/101/guardar-con-columnas» (a saved message) or «/whatsmkt/mensajes/guardar-con-columnas» (a new one)
    const guardar = /^\/whatsmkt\/mensajes(\/\d+)?\/guardar-con-columnas$/;
    if (metodo === 'GET' && ruta === '/whatsmkt/mensajes/uso-macros') {
      if (await guionado(route, estado.guiones.uso)) return;
      return json(route, 200, usoDeMacros(estado));
    }
    if (metodo === 'POST' && ruta === '/whatsmkt/mensajes/resumen-guardado') return resumenGuardado(route, JSON.parse(peticion.postData() ?? '{}') as CuerpoDelGuardado);
    if (metodo === 'POST' && guardar.test(ruta)) return guardarConColumnas(route, ruta, JSON.parse(peticion.postData() ?? '{}') as CuerpoDelGuardado);
    if (await manejarTextos(route, ruta, metodo, url)) return;
    if (ruta.startsWith('/texto-enriquecido/')) {
      const cuerpo = peticion.postData() ? (JSON.parse(peticion.postData()!) as { contexto?: string }) : null;
      if (url.searchParams.get('contexto') === CONTEXTO_MENSAJE || cuerpo?.contexto === CONTEXTO_MENSAJE) {
        estado.editor.push({ metodo, ruta: `${ruta}${url.search}`, cuerpo });
        motor.catalogos[CONTEXTO_MENSAJE] = catalogoActual();
        motor.validacion = (peticionValidacion) => validarMensaje(peticionValidacion, catalogoActual());
        if (await manejarMotor(route, ruta, metodo, url)) return;
      }
    }
    const definicion = /^\/definiciones-columnas\/(\d+)$/.exec(ruta);
    if (definicion && metodo === 'GET') return json(route, 200, definicionDeEstado(Number(definicion[1]), estado));
    if (ruta === '/texto-enriquecido/previsualizacion' && metodo === 'POST') {
      estado.previas.push(JSON.parse(peticion.postData() ?? '{}') as PeticionPrevisualizacion);
      if (estado.filas === null) return json(route, 400, { detail: 'No se pudo armar la muestra', codigo: 'definicion_invalida' });
      return json(route, 200, {
        problemas: [],
        limite_largo: null,
        umbral_advertencia: null,
        disponibles: null,
        fecha_envio: null,
        filas: estado.filas.map((valores, i) => ({
          numero: i + 1,
          etiqueta: null,
          segmento: null,
          pagare: null,
          fecha_corte: null,
          excluida: null,
          columnas: filaCompleta(valores, estado.definicion.columnas).map(columnaDeFila),
        })),
      });
    }
    return route.fallback();
  });
}

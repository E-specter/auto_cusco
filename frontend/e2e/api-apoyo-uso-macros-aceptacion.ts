/**
 * Apoyo de la aceptación de T-WM-F6 (docs/modulos/whatsmkt/cortes/T-WM-F6.md, criterios 1 a 14), en un archivo propio.
 * Encima de la API falsa del dev (`api-falsa-whatsmkt.ts` y `api-falsa-whatsmkt-mensajes.ts`) añade lo que ellas no dan:
 *
 * - `GET /whatsmkt/mensajes/uso-macros`, que se responde desde los mensajes de la falsa de mensajes: por cada texto del contexto
 *   `whatsmkt.mensaje`, su última versión y los `[$MACROn$]` que escribe. Así el `GET` sigue a los guardados y a las deshabilitaciones
 *   sin que la prueba escriba nada a mano. Además pueden sumarse filas (un `n` sin columna, criterio 5) y forzarse un fallo (500 o red);
 * - `GET /definiciones-columnas/{id}` para un id distinto del de la definición por defecto: la falsa de mensajes responde la misma
 *   definición para cualquier id, y el criterio 10 necesita que la nueva tenga sus propias etiquetas.
 *
 * Esta ruta se registra DESPUÉS de las falsas del dev: Playwright atiende primero la última registrada, así que la prueba la llama
 * después de `montarMensajesWhatsmkt`. Todo es de prueba: los valores son inventados y los teléfonos, 900000xxx.
 */
import type { Page, Route } from '@playwright/test';

import type { components } from '../src/lib/contrato-api';
import { definicionConColumnas } from './api-falsa-whatsmkt-campana';
import { CONTEXTO_MENSAJE, type MensajesFalsos } from './api-falsa-whatsmkt-mensajes';
import { json } from './apoyo';

export type UsoMacrosRespuesta = components['schemas']['UsoMacrosWhatsmktRespuesta'];
export type UsoMacro = components['schemas']['UsoMacroWhatsmktRespuesta'];
export type MensajeDeUso = components['schemas']['MensajeUsoMacroWhatsmktRespuesta'];

export const RUTA_USO_MACROS = '/api/whatsmkt/mensajes/uso-macros';
const RUTA_DEFINICION = (id: number) => `/api/definiciones-columnas/${id}`;
/** Un `[$MACROn$]` escrito en un texto guardado: el mismo patrón que lee el backend para calcular el uso. */
const MACRO_ESCRITA = /\[\$MACRO(\d+)\$\]/g;
const RESPUESTA_CORRECTA = 200;

/** Cómo responde el `GET` en la prueba: lo que dicen los mensajes (`ok`), un código de error, o una red caída. */
export type RespuestaDelUso = 'ok' | { estado: number } | 'red';

export interface UsoMacrosFalso {
  /** Cuántas veces la página pidió el `GET`. Se cuenta antes de responder, así que un fallo también suma. */
  lecturas: number;
  /** La respuesta del siguiente pedido, y de los que vengan después, hasta que la prueba la cambie. */
  respuesta: RespuestaDelUso;
  /** Filas que se suman a las que dan los mensajes (por ejemplo un `n` que no tiene columna, criterio 5). */
  sumar: UsoMacro[];
}

/** Las filas que da el uso a partir de los mensajes: por cada `n` que escribe la última versión de un texto, los textos por nombre. */
export function usoDeLosMensajes(mensajes: MensajesFalsos): UsoMacro[] {
  const porN = new Map<number, MensajeDeUso[]>();
  for (const texto of mensajes.textos.textos) {
    if (texto.contexto !== CONTEXTO_MENSAJE) continue;
    const ultima = texto.versiones[texto.versiones.length - 1];
    const cuerpo = (ultima.contenido as { texto: string }).texto;
    const numeros = new Set(Array.from(cuerpo.matchAll(MACRO_ESCRITA), (coincidencia) => Number(coincidencia[1])));
    for (const n of numeros) {
      const lista = porN.get(n) ?? [];
      lista.push({ id: texto.id, nombre: texto.nombre, deshabilitado: texto.deshabilitado_en !== null });
      porN.set(n, lista);
    }
  }
  return [...porN.entries()].sort(([a], [b]) => a - b).map(([n, mensajesDeLaMacro]) => ({ n, mensajes: mensajesDeLaMacro }));
}

/**
 * Registra el `GET /whatsmkt/mensajes/uso-macros` sobre `mensajes`, que es el estado de la falsa de mensajes: cualquier guardado o
 * deshabilitación que la falsa haga después se refleja en la siguiente lectura. Devuelve el control de la prueba.
 */
export async function montarUsoMacros(page: Page, mensajes: MensajesFalsos, inicial: Partial<UsoMacrosFalso> = {}): Promise<UsoMacrosFalso> {
  const uso: UsoMacrosFalso = { lecturas: 0, respuesta: 'ok', sumar: [], ...inicial };
  await page.route(
    (url) => url.pathname === RUTA_USO_MACROS,
    async (route: Route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      uso.lecturas += 1;
      if (uso.respuesta === 'red') return route.abort('failed');
      if (uso.respuesta !== 'ok') return json(route, uso.respuesta.estado, { detail: 'Error interno' });
      const macros = [...usoDeLosMensajes(mensajes), ...uso.sumar].sort((a, b) => a.n - b.n);
      const cuerpo: UsoMacrosRespuesta = { macros };
      return json(route, RESPUESTA_CORRECTA, cuerpo);
    },
  );
  return uso;
}

/** Una columna de una definición de prueba: su etiqueta y la variable que guarda (`null`: una compuesta, que ninguna variable reusa). */
export interface ColumnaDePrueba {
  etiqueta: string | null;
  variable: string | null;
}

/**
 * Responde `GET /definiciones-columnas/{id}` con una definición de columnas propia: su nombre y sus columnas después del número.
 * Se registra después de la falsa de mensajes, que responde la de la definición por defecto para cualquier id.
 */
export async function montarDefinicion(page: Page, id: number, nombre: string, columnas: ColumnaDePrueba[]): Promise<void> {
  await page.route(
    (url) => url.pathname === RUTA_DEFINICION(id),
    async (route: Route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const base = definicionConColumnas(id, 0);
      const plantilla = base.version.contenido.columnas[0];
      const cuerpo = {
        ...base,
        nombre,
        version: {
          ...base.version,
          contenido: {
            ...base.version.contenido,
            columnas: [
              plantilla,
              ...columnas.map((columna, i) => ({
                ...plantilla,
                nombre: `[$MARCRO${i + 1}$]`,
                orden: i + 1,
                etiqueta: columna.etiqueta,
                expresion: columna.variable
                  ? { nodos: [{ tipo: 'variable', nombre: columna.variable, funciones: [], obligatoria: false }] }
                  : { nodos: [{ tipo: 'texto', valor: 'Texto compuesto' }] },
              })),
            ],
          },
        },
      };
      return json(route, RESPUESTA_CORRECTA, cuerpo);
    },
  );
}

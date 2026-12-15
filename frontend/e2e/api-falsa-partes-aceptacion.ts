/**
 * La API falsa de las partes de la asignación (T-NUC-F8), del audit. Atiende las rutas de `/cargas` que
 * cambian con las partes: `GET /cargas/partes`, el listado por fecha y parte, la versión con su `bloqueo`,
 * `POST /cargas/{id}/vigente` (con el 409 de V-13) y las cabeceras por versión. Lo demás cae a la API falsa
 * común con `route.fallback()`. Todo es sintético: partes, nombres de archivo y cifras.
 *
 * Los textos se leen de `es.json` y `en.json` por clave: la prueba de textos (Vitest) compara esos valores
 * con la tabla de la regla, así que aquí no se copia ninguno a mano.
 */
import type { Page, Route } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { components } from '../src/lib/contrato-api';
import { type ApiFalsa, type VersionFalsa, montarApi, movimientosSinteticos } from './api-falsa';
import { json, siguiente } from './apoyo';

type Esquemas = components['schemas'];
export type VersionPartes = Esquemas['VersionRespuesta'];
export type Cabeceras = Esquemas['CabecerasVersionRespuesta'];
export type Comparacion = Esquemas['ComparacionCabecerasRespuesta'];
export type Bloqueo = Esquemas['PagaresCompartidosRespuesta'];
export type Rechazo409 = Esquemas['PagareEnOtraParteRespuesta'];

export type Idioma = 'es' | 'en';

export const OK = 200;
export const NO_ENCONTRADA = 404;
export const CONFLICTO = 409;

const RAIZ_API = '/api';
const TAMANO_SINTETICO = 1024;
const FILAS_SINTETICAS = 100;

// Partes sintéticas. «Vencida» es la usada más recientemente cuando la prueba lo dice.
export const PREVENTIVA = 'Preventiva';
export const VENCIDA = 'Vencida';
export const COMPLETA = 'Completa';

/** Archivo sintético con la fecha de corte en el nombre, para que la consola la sugiera. */
export const ARCHIVO = {
  name: 'SABANA_10.09.2026.xlsx',
  mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  buffer: Buffer.from('contenido sintetico de prueba'),
};

const leerCatalogo = (idioma: Idioma): Record<string, string> =>
  JSON.parse(readFileSync(join(process.cwd(), 'src', 'i18n', `${idioma}.json`), 'utf8')) as Record<string, string>;
const CATALOGOS: Record<Idioma, Record<string, string>> = { es: leerCatalogo('es'), en: leerCatalogo('en') };

/** Sustituye `{nombre}` por su valor; lo que no se pasa se queda como está. */
function sustituir(plantilla: string, valores: Record<string, string | number>): string {
  return Object.entries(valores).reduce((acumulado, [nombre, valor]) => acumulado.split(`{${nombre}}`).join(String(valor)), plantilla);
}

/** El texto de una clave en el idioma pedido. Una clave que no existe falla aquí, no en una coincidencia vacía. */
export function texto(idioma: Idioma, clave: string, valores: Record<string, string | number> = {}): string {
  const plantilla = CATALOGOS[idioma][clave];
  if (plantilla === undefined) throw new Error(`Falta la clave ${clave} en ${idioma}`);
  return sustituir(plantilla, valores);
}

/**
 * Comprueba una plantilla con `{fecha}`: la fecha la formatea la aplicación en cada idioma, así que se busca
 * el texto antes y el texto después de ella, en ese orden, sin fijar el formato de la fecha.
 */
export function contienePlantilla(visible: string, plantilla: string, valores: Record<string, string | number> = {}): boolean {
  const [antes, despues = ''] = sustituir(plantilla, valores).split('{fecha}');
  const inicio = visible.indexOf(antes);
  return inicio >= 0 && visible.indexOf(despues, inicio + antes.length) >= 0;
}

/**
 * Lo que la aplicación pone en el hueco {fecha} de una plantilla, o «» si la plantilla no está. `contienePlantilla`
 * no mira ese hueco: con la fecha vacía o sin rellenar, el texto de antes y el de después siguen ahí.
 */
export function enHuecoDeFecha(visible: string, plantilla: string, valores: Record<string, string | number> = {}): string {
  const [antes, despues = ''] = sustituir(plantilla, valores).split('{fecha}');
  const inicio = visible.indexOf(antes);
  if (inicio < 0) return '';
  // El hueco llega hasta el final de la línea: en español la fecha trae un punto («10 set. 2026»), que no cierra la frase.
  const finDeLinea = visible.indexOf('\n', inicio + antes.length);
  const hasta = finDeLinea < 0 ? visible.length : finDeLinea;
  const fin = visible.lastIndexOf(despues, hasta);
  return fin < inicio + antes.length ? '' : visible.slice(inicio + antes.length, fin);
}

/** Una lista con la conjunción del idioma («A y B», «A and B»), como la arma la aplicación. */
export function lista(idioma: Idioma, elementos: string[]): string {
  return new Intl.ListFormat(idioma, { type: 'conjunction' }).format(elementos);
}

/** Entrada del aviso de V-13 para una parte: «1 pagaré con…» o «{n} pagarés con…». */
export function detalleDe(idioma: Idioma, bloqueo: Bloqueo): string {
  const clave = bloqueo.pagares === 1 ? 'console.parte.detalleUna' : 'console.parte.detalleVarios';
  return texto(idioma, clave, { n: bloqueo.pagares, parte: bloqueo.parte });
}

/** La versión de una fecha con sus campos; los que no se pasan toman valores sintéticos de una carga terminada. */
export function versionDe(parcial: Partial<VersionPartes> = {}): VersionPartes {
  return {
    id: 1,
    fecha_corte: '2026-09-10',
    version: 1,
    estado: 'terminada',
    vigente: false,
    nombre_archivo: 'SABANA_10.09.2026.xlsx',
    tamano_bytes: TAMANO_SINTETICO,
    hoja: 'VENCIDA',
    creado_en: '2026-09-10T08:15:00-05:00',
    procesado_en: '2026-09-10T08:15:04-05:00',
    huella_formato: 'aaaa1111',
    filas_total: FILAS_SINTETICAS,
    filas_ingestadas: FILAS_SINTETICAS,
    incidencias_error: 0,
    incidencias_advertencia: 0,
    incidencias_info: 0,
    motivo_fallo: null,
    parte: 'Completa',
    bloqueo: null,
    ...parcial,
  };
}

/** Cabeceras frente a una versión vigente; sin cambios salvo los que se pasen. */
export function comparacionDe(parcial: Partial<Comparacion> = {}): Comparacion {
  return {
    carga_id: 1,
    fecha_corte: '2026-09-10',
    version: 1,
    agregadas: [],
    quitadas: [],
    renombradas: [],
    solo_orden: false,
    ...parcial,
  };
}

/** El 409 de elegir una versión como vigente (V-13): `partes` es lo que cuenta, no el `bloqueo` de la versión. */
export function rechazoPagareEnOtraParte(partes: Bloqueo[], fecha_corte = '2026-09-10'): Rechazo409 {
  return {
    detail: 'La versión comparte pagarés con la vigente de otra parte de su fecha.',
    codigo: 'pagare_en_otra_parte',
    fecha_corte,
    partes,
  };
}

/** Lo que la API de partes necesita para responder una prueba. Todo lo que el test cambia vive aquí. */
export interface EstadoPartes {
  /** `GET /cargas/partes`: de la usada más recientemente a la más antigua. */
  partes: Array<{ parte: string; versiones: number }>;
  /** Todas las versiones; `GET /cargas` las filtra por fecha y parte, como la API. */
  versiones: VersionPartes[];
  /** Pasos que `GET /cargas/{id}` recorre antes de responder la versión (el seguimiento de una subida). */
  seguimiento: VersionPartes[];
  /** Respuestas de `POST /cargas/{id}/vigente`, en orden; la última se repite. Vacío: el cambio se aplica. */
  respuestasVigente: Array<{ estado: number; cuerpo?: unknown }>;
  /** Cabeceras por id de versión. Un id sin entrada responde las dos comparaciones en `null`. */
  cabeceras: Partial<Record<number, Cabeceras>>;
  /** Los ids de las versiones a las que se pidió `vigente`, para afirmar la llamada misma. */
  vigentesPedidas: number[];
}

/**
 * Monta la API de partes sobre la API común. El manejador de esta función se registra después de
 * `montarApi`, así que corre primero; lo que no es suyo sigue hasta la API común.
 */
export async function montarApiPartes(page: Page, api: ApiFalsa, inicial: Partial<EstadoPartes> = {}): Promise<EstadoPartes> {
  const estado: EstadoPartes = {
    partes: [],
    versiones: [],
    seguimiento: [],
    respuestasVigente: [],
    cabeceras: {},
    vigentesPedidas: [],
    ...inicial,
  };

  /** Responde si la ruta es de las partes; `false` deja pasar la petición a la API común. */
  const atender = async (route: Route): Promise<boolean> => {
    const pedido = route.request();
    const url = new URL(pedido.url());
    // `/api/cargas/3/vigente` → ['', 'cargas', '3', 'vigente'].
    const [, , id, accion] = url.pathname.slice(RAIZ_API.length).split('/');
    const metodo = pedido.method();
    const fecha = url.searchParams.get('fecha_corte');
    const parte = url.searchParams.get('parte');

    if (metodo === 'GET' && id === 'partes' && accion === undefined) {
      await json(route, OK, estado.partes);
      return true;
    }

    if (metodo === 'GET' && id === undefined) {
      const lista = estado.versiones.filter(
        (version) => (fecha === null || version.fecha_corte === fecha) && (parte === null || version.parte === parte),
      );
      await json(route, OK, lista);
      return true;
    }

    if (metodo === 'POST' && accion === 'vigente') {
      const elegida = Number(id);
      estado.vigentesPedidas.push(elegida);
      const propia = siguiente(estado.respuestasVigente);
      if (propia) {
        await json(route, propia.estado, propia.cuerpo);
        return true;
      }
      const version = estado.versiones.find((v) => v.id === elegida);
      if (!version) {
        await json(route, NO_ENCONTRADA, { detail: `No existe la carga ${elegida}` });
        return true;
      }
      // V-11: el cambio toca solo la vigente de su parte y de su fecha.
      estado.versiones = estado.versiones.map((v) =>
        v.fecha_corte === version.fecha_corte && v.parte === version.parte ? { ...v, vigente: v.id === elegida } : v,
      );
      await json(route, OK, estado.versiones.find((v) => v.id === elegida));
      return true;
    }

    if (metodo === 'GET' && accion === 'cabeceras') {
      await json(route, OK, estado.cabeceras[Number(id)] ?? { frente_dia: null, frente_anterior: null });
      return true;
    }

    if (metodo === 'GET' && accion === undefined) {
      const version = siguiente(estado.seguimiento) ?? estado.versiones.find((v) => v.id === Number(id));
      if (!version) {
        await json(route, NO_ENCONTRADA, { detail: `No existe la carga ${id}` });
        return true;
      }
      await json(route, OK, version);
      return true;
    }

    return false;
  };

  await montarApi(page, api);
  await page.route(
    (url) => url.pathname.startsWith(`${RAIZ_API}/cargas`),
    async (route) => {
      if (!(await atender(route))) await route.fallback();
    },
  );
  // `GET /cartera/movimientos` como F7: 200 si la fecha tiene una parte vigente y 404 solo si ninguna lo tiene. Cuentan
  // las versiones de este estado, no las de la API común (que aquí va vacía). Sin fecha anterior: `fecha_anterior` nulo.
  await page.route(
    (url) => url.pathname === `${RAIZ_API}/cartera/movimientos`,
    async (route) => {
      const pedido = new URL(route.request().url());
      const comoVersiones = estado.versiones.map((v) => ({ fecha_corte: v.fecha_corte, vigente: v.vigente }) as VersionFalsa);
      const respuesta = movimientosSinteticos(pedido, comoVersiones);
      await json(route, respuesta.estado, respuesta.cuerpo);
    },
  );
  return estado;
}

/** Fija el idioma y el tema como lo guarda la aplicación, antes de que cargue. */
export async function fijarAjuste(page: Page, idioma: Idioma, tema: 'light' | 'dark' = 'light'): Promise<void> {
  await page.addInitScript(
    (ajuste) => localStorage.setItem('app:appearance', JSON.stringify({ theme: ajuste.tema, language: ajuste.idioma })),
    { idioma, tema },
  );
}

/** El diálogo de subida, con el mismo marcado que usan las demás pruebas de la consola. */
export const dialogoSubida = (page: Page) => page.locator('dialog[data-dialog="upload"]');

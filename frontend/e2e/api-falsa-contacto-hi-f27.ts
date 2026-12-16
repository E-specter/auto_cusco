/**
 * La API falsa de `/contacto` (T-HI-F27): un solo número, un PUT que valida como la API real (RF-02)
 * y los errores que la pantalla tiene que mostrar. Es propia de estas pruebas: no toca `api-falsa.ts`.
 *
 * Todo es sintético: los números son 900000xxx. Los tipos salen de `contrato-api.d.ts`.
 */
import type { Page, Route } from '@playwright/test';

import { json } from './apoyo';
import type { components } from '../src/lib/contrato-api';

type Esquemas = components['schemas'];
type ContactoEntrada = Esquemas['ContactoEntrada'];
type DetalleErrorConCodigo = Esquemas['DetalleErrorConCodigo'];

const ESTADO_OK = 200;
const ESTADO_NO_VALIDO = 400;
const ESTADO_NO_ENCONTRADO = 404;
const ESTADO_NO_PROCESABLE = 422;
const ESTADO_NO_PERMITIDO = 405;
const LARGO_NUMERO = 9;
const PREFIJO_API = '/api';
const INICIO_NUMERO = '9';
const TELEFONO_INVALIDO = 'telefono_invalido';
const MENSAJE_TELEFONO_INVALIDO = 'El teléfono no es válido: debe tener 9 dígitos y empezar con 9.';

export interface PedidoContacto {
  metodo: string;
  ruta: string;
  cuerpo: unknown;
}

export interface ApiFalsaContacto {
  /** El número guardado; null, sin número. */
  whatsapp: Esquemas['ContactoRespuesta']['whatsapp'];
  /** Si es true, cada llamada a la API falla a nivel de red (sin conexión). */
  sinRed: boolean;
  /** Si está, el GET espera a esta promesa antes de responder: así se ve el estado de carga. */
  retenerGet?: Promise<void>;
  /** Respuesta fija del PUT, en vez de validar: el 400 que llega del servidor. */
  respuestaPut?: { estado: number; cuerpo: DetalleErrorConCodigo };
  /** Si es true, las rutas que no son de `/contacto` pasan a la siguiente ruta registrada. */
  conRespaldo?: boolean;
  /** Pedidos que hizo la página, con su cuerpo JSON, para afirmar sobre la llamada. */
  pedidos: PedidoContacto[];
}

export function apiContacto(parcial: Partial<ApiFalsaContacto> = {}): ApiFalsaContacto {
  return { whatsapp: null, sinRed: false, pedidos: [], ...parcial };
}

/** Lo que la API acepta: nueve caracteres, todos dígitos, y el primero es 9. */
function numeroValido(numero: string): boolean {
  return numero.length === LARGO_NUMERO && numero.startsWith(INICIO_NUMERO) && [...numero].every((c) => c >= '0' && c <= '9');
}

/** El cuerpo tal como llega: sin la clave `whatsapp`, la API responde 422. */
type CuerpoPut = Partial<ContactoEntrada>;

function responderPut(route: Route, estado: ApiFalsaContacto, cuerpo: CuerpoPut | null) {
  if (estado.respuestaPut) return json(route, estado.respuestaPut.estado, estado.respuestaPut.cuerpo);
  if (!cuerpo || !('whatsapp' in cuerpo)) {
    return json(route, ESTADO_NO_PROCESABLE, { detail: [{ type: 'missing', loc: ['body', 'whatsapp'] }] });
  }

  const recibido = cuerpo.whatsapp;
  const limpio = typeof recibido === 'string' ? recibido.trim() : null;
  if (limpio === null || limpio === '') {
    estado.whatsapp = null;
    return json(route, ESTADO_OK, { whatsapp: null });
  }
  if (!numeroValido(limpio)) {
    return json(route, ESTADO_NO_VALIDO, { detail: MENSAJE_TELEFONO_INVALIDO, codigo: TELEFONO_INVALIDO });
  }
  estado.whatsapp = limpio;
  return json(route, ESTADO_OK, { whatsapp: limpio });
}

/**
 * Registra la API falsa en la página. Si la spec registra otra API antes, `conRespaldo` deja que
 * sus rutas respondan a lo que no es de `/contacto` (la barra de navegación, la página de supervisores).
 */
export async function montarApiContacto(page: Page, estado: ApiFalsaContacto): Promise<void> {
  await page.route('**/api/**', async (route) => {
    const pedido = route.request();
    const url = new URL(pedido.url());
    const ruta = url.pathname.startsWith(PREFIJO_API) ? url.pathname.slice(PREFIJO_API.length) : url.pathname;
    const metodo = pedido.method();
    const texto = pedido.postData();
    estado.pedidos.push({ metodo, ruta, cuerpo: texto ? JSON.parse(texto) : null });

    if (estado.sinRed) return route.abort('connectionrefused');
    if (ruta === '/health') return json(route, ESTADO_OK, { api: true, database: true, ok: true });
    if (ruta !== '/contacto') {
      if (estado.conRespaldo) return route.fallback();
      return json(route, ESTADO_NO_ENCONTRADO, { detail: `sin ruta falsa para ${metodo} ${ruta}` });
    }
    if (metodo === 'GET') {
      if (estado.retenerGet) await estado.retenerGet;
      return json(route, ESTADO_OK, { whatsapp: estado.whatsapp });
    }
    if (metodo === 'PUT') return responderPut(route, estado, texto ? (JSON.parse(texto) as CuerpoPut) : null);
    return json(route, ESTADO_NO_PERMITIDO, { detail: 'método no admitido' });
  });
}

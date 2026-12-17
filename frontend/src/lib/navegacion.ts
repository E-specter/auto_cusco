/**
 * The top navigation, as data. The header renders this and nothing else, so
 * adding a module or a route is an edit here, never in the markup.
 *
 * Shape: sections separated by a divider (`|`); inside a section, entries
 * separated by a middle dot (`·`). An entry is either a plain link (a step of
 * the daily flow) or a module whose routes open in a dropdown.
 *
 *     Cargas · Cartera · Generar carga  |  MOWA MES ▾ · WhatsMKT ▾  |  Herramientas ▾
 *
 * Every visible text carries its i18n key and a Spanish fallback, the same
 * contract as the rest of the markup (`data-i18n`).
 */

export interface EnlaceNav {
  ruta: string;
  /** Key and fallback for the visible text. */
  i18n: string;
  texto: string;
  /**
   * Accessible name when the visible text needs its context to make sense
   * out of the menu ("Campaña" alone vs "MOWA MES: campaña").
   */
  aria?: { i18n: string; texto: string };
}

export interface ModuloNav {
  id: string;
  i18n: string;
  texto: string;
  /**
   * Every route under this prefix belongs to the module. Without one (Tools, whose routes share
   * no prefix) the module is active when any of its links is.
   */
  prefijo?: string;
  enlaces: EnlaceNav[];
}

export type EntradaNav = { tipo: 'enlace'; enlace: EnlaceNav } | { tipo: 'modulo'; modulo: ModuloNav };

export interface SeccionNav {
  id: string;
  /** Accessible name of the group; sections have no visible title. */
  i18n: string;
  texto: string;
  entradas: EntradaNav[];
}

export const NAVEGACION: SeccionNav[] = [
  {
    id: 'flujo',
    i18n: 'nav.seccion.flujo',
    texto: 'Flujo diario',
    entradas: [
      { tipo: 'enlace', enlace: { ruta: '/cargas', i18n: 'nav.cargas', texto: 'Sábanas' } },
      { tipo: 'enlace', enlace: { ruta: '/cartera', i18n: 'nav.cartera', texto: 'Cartera' } },
      // The file that goes out to a platform: the daily step after the selection.
      { tipo: 'enlace', enlace: { ruta: '/generar-carga', i18n: 'nav.generarCarga', texto: 'Generar carga' } },
    ],
  },
  {
    id: 'canales',
    i18n: 'nav.seccion.canales',
    texto: 'Canales',
    entradas: [
      {
        tipo: 'modulo',
        modulo: {
          id: 'mowa-mes',
          i18n: 'nav.mowaMes',
          texto: 'MOWA MES',
          prefijo: '/mowa-mes',
          enlaces: [
            {
              ruta: '/mowa-mes/campana',
              i18n: 'nav.mowaMes.campana',
              texto: 'Campaña',
              aria: { i18n: 'nav.mowaMes.campanaLargo', texto: 'MOWA MES: campaña' },
            },
            {
              ruta: '/mowa-mes/seguimiento',
              i18n: 'nav.mowaMes.seguimiento',
              texto: 'Seguimiento',
              aria: { i18n: 'nav.mowaMes.seguimientoLargo', texto: 'MOWA MES: seguimiento' },
            },
            {
              ruta: '/mowa-mes/configuracion',
              i18n: 'nav.mowaMes.configuracion',
              texto: 'Configuración',
              aria: { i18n: 'nav.mowaMes.configuracionLargo', texto: 'MOWA MES: configuración' },
            },
          ],
        },
      },
      {
        tipo: 'modulo',
        modulo: {
          id: 'whatsmkt',
          i18n: 'nav.whatsmkt',
          texto: 'WhatsMKT',
          prefijo: '/whatsmkt',
          enlaces: [
            {
              ruta: '/whatsmkt/campana',
              i18n: 'nav.whatsmkt.campana',
              texto: 'Campaña',
              aria: { i18n: 'nav.whatsmkt.campanaLargo', texto: 'WhatsMKT: campaña' },
            },
            {
              ruta: '/whatsmkt/seguimiento',
              i18n: 'nav.whatsmkt.seguimiento',
              texto: 'Seguimiento',
              aria: { i18n: 'nav.whatsmkt.seguimientoLargo', texto: 'WhatsMKT: seguimiento' },
            },
            {
              ruta: '/whatsmkt/configuracion',
              i18n: 'nav.whatsmkt.configuracion',
              texto: 'Configuración',
              aria: { i18n: 'nav.whatsmkt.configuracionLargo', texto: 'WhatsMKT: configuración' },
            },
          ],
        },
      },
    ],
  },
  {
    // Lookups: no route yet, so the bar draws neither the section nor its divider.
    id: 'consultas',
    i18n: 'nav.seccion.consultas',
    texto: 'Consultas',
    entradas: [],
  },
  {
    // What is set up once and every load uses, not a step of the daily flow
    // (interface rules of the text engine, §9.7).
    id: 'herramientas',
    i18n: 'nav.seccion.herramientas',
    texto: 'Herramientas',
    entradas: [
      {
        tipo: 'modulo',
        modulo: {
          id: 'herramientas',
          i18n: 'nav.herramientas',
          texto: 'Herramientas',
          enlaces: [
            { ruta: '/columnas', i18n: 'nav.columnas', texto: 'Columnas de carga' },
            { ruta: '/supervisores', i18n: 'nav.supervisores', texto: 'Supervisores' },
            { ruta: '/calendario', i18n: 'nav.calendario', texto: 'Calendario laboral' },
            { ruta: '/contacto', i18n: 'nav.contacto', texto: 'Datos de contacto' },
          ],
        },
      },
    ],
  },
];

/** A path without its trailing slash, so `/cargas/` and `/cargas` match. */
export function normalizarRuta(ruta: string): string {
  return ruta.replace(/\/+$/, '') || '/';
}

export function enlaceActivo(enlace: EnlaceNav, actual: string): boolean {
  return normalizarRuta(enlace.ruta) === normalizarRuta(actual);
}

/** True for the module's own prefix and anything below it, never a lookalike. */
export function moduloActivo(modulo: ModuloNav, actual: string): boolean {
  if (modulo.prefijo === undefined) return modulo.enlaces.some((enlace) => enlaceActivo(enlace, actual));
  const ruta = normalizarRuta(actual);
  const prefijo = normalizarRuta(modulo.prefijo);
  return ruta === prefijo || ruta.startsWith(`${prefijo}/`);
}

/** Every route the navigation points to, for tests and sitemaps. */
export function rutasDeNavegacion(secciones: SeccionNav[] = NAVEGACION): string[] {
  return secciones.flatMap((seccion) =>
    seccion.entradas.flatMap((entrada) =>
      entrada.tipo === 'enlace' ? [entrada.enlace.ruta] : entrada.modulo.enlaces.map((e) => e.ruta),
    ),
  );
}

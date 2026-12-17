/**
 * Criterio 8 de P-2 (Piezas de canal): la línea de resumen de una selección guardada, en es y en en, para los casos de la
 * tabla de `docs/interfaz-comun.md` §3.7. Cubre sin filtros, uno y dos; sin cantidad, con 1 y con 1500; y el orden
 * descendente, el ascendente y el ausente. El campo sale con su etiqueta del catálogo y los números con `formatNumber`.
 * Datos sintéticos.
 */
import { afterEach, describe, expect, it } from 'vitest';

import type { Campos } from '../../src/lib/api';
import { formatNumber } from '../../src/lib/format';
// Este es el único import de la función. Si pasa a `lib/resumen-seleccion.ts`, se cambia esta línea y nada más.
import { resumenDeSeleccion, type SeleccionBorrador } from '../../src/lib/seleccion';
import { setLanguageForTests } from './idioma';

const CAMPO = 'saldo_capital_pendiente';
/** Una etiqueta que no está en el diccionario: solo sale si la línea la toma del catálogo. */
const ETIQUETA_DEL_CATALOGO = 'Antigüedad del catálogo';
const CANTIDAD_UNO = 1;
const CANTIDAD_GRANDE = 1500;
/** `formatNumber` en en: el separador de miles es la coma. */
const MIL_EN = '1,500';
/** El marcador de la cantidad grande en las plantillas: se rellena con `formatNumber` del idioma del caso. */
const MARCADOR_MIL = '{mil}';

const UN_FILTRO = { campo: 'segmento_financiero', operador: 'igual', valores: ['1. Preventiva'] };
const OTRO_FILTRO = { campo: 'dias_atraso', operador: 'mayor', valores: ['30'] };
const ORDEN_DESC = { campo: CAMPO, descendente: true };
const ORDEN_ASC = { campo: CAMPO, descendente: false };

interface Caso {
  nombre: string;
  entrada: Partial<SeleccionBorrador>;
  es: string;
  en: string;
}

const CASOS: Caso[] = [
  { nombre: 'sin filtros, sin cantidad ni orden', entrada: {}, es: 'Sin filtros · todos los productos', en: 'No filters · all products' },
  {
    nombre: 'un filtro, sin cantidad',
    entrada: { filtros: [UN_FILTRO] },
    es: '1 filtro · todos los que cumplen',
    en: '1 filter · all that match',
  },
  {
    nombre: 'dos filtros, sin cantidad, con orden ascendente',
    entrada: { filtros: [UN_FILTRO, OTRO_FILTRO], orden: ORDEN_ASC },
    es: '2 filtros · todos los que cumplen',
    en: '2 filters · all that match',
  },
  {
    nombre: 'sin filtros ni cantidad, con orden descendente',
    entrada: { orden: ORDEN_DESC },
    es: 'Sin filtros · todos los productos',
    en: 'No filters · all products',
  },
  {
    nombre: 'dos filtros, el primero, con orden descendente',
    entrada: { filtros: [UN_FILTRO, OTRO_FILTRO], cantidad: CANTIDAD_UNO, orden: ORDEN_DESC },
    es: `2 filtros · el primero por ${ETIQUETA_DEL_CATALOGO}, de mayor a menor`,
    en: `2 filters · the first one by ${ETIQUETA_DEL_CATALOGO}, largest first`,
  },
  {
    nombre: 'un filtro, 1500, con orden ascendente',
    entrada: { filtros: [UN_FILTRO], cantidad: CANTIDAD_GRANDE, orden: ORDEN_ASC },
    es: `1 filtro · primeros ${MARCADOR_MIL} por ${ETIQUETA_DEL_CATALOGO}, de menor a mayor`,
    en: `1 filter · first ${MARCADOR_MIL} by ${ETIQUETA_DEL_CATALOGO}, smallest first`,
  },
  {
    nombre: 'dos filtros, 1500, con orden descendente',
    entrada: { filtros: [UN_FILTRO, OTRO_FILTRO], cantidad: CANTIDAD_GRANDE, orden: ORDEN_DESC },
    es: `2 filtros · primeros ${MARCADOR_MIL} por ${ETIQUETA_DEL_CATALOGO}, de mayor a menor`,
    en: `2 filters · first ${MARCADOR_MIL} by ${ETIQUETA_DEL_CATALOGO}, largest first`,
  },
  {
    nombre: 'sin filtros, 1500, sin orden',
    entrada: { cantidad: CANTIDAD_GRANDE },
    es: `Sin filtros · primeros ${MARCADOR_MIL} por pagaré`,
    en: `No filters · first ${MARCADOR_MIL} by promissory note`,
  },
  {
    nombre: 'sin filtros, el primero, sin orden',
    entrada: { cantidad: CANTIDAD_UNO },
    es: 'Sin filtros · el primero por pagaré',
    en: 'No filters · the first one by promissory note',
  },
];

/** Solo se lee la etiqueta de cada campo, así que basta con ella. */
function catalogo(): Campos {
  return { [CAMPO]: { etiqueta: ETIQUETA_DEL_CATALOGO } } as unknown as Campos;
}

function borrador(parcial: Partial<SeleccionBorrador>): SeleccionBorrador {
  return { filtros: [], orden: null, cantidad: null, indicadores: [], ...parcial };
}

const rellenar = (plantilla: string, mil: string): string => plantilla.replace(MARCADOR_MIL, mil);

afterEach(() => setLanguageForTests('es'));

describe('criterio 8: la línea de resumen de una selección guardada', () => {
  it('en en, la cantidad de 1500 sale con la coma de miles', () => {
    setLanguageForTests('en');
    expect(formatNumber(CANTIDAD_GRANDE)).toBe(MIL_EN);
  });

  CASOS.forEach((caso) => {
    it(`${caso.nombre}: en es`, () => {
      setLanguageForTests('es');
      const mil = formatNumber(CANTIDAD_GRANDE);
      expect(resumenDeSeleccion(borrador(caso.entrada), catalogo())).toBe(rellenar(caso.es, mil));
    });

    it(`${caso.nombre}: en en`, () => {
      setLanguageForTests('en');
      expect(resumenDeSeleccion(borrador(caso.entrada), catalogo())).toBe(rellenar(caso.en, MIL_EN));
    });
  });

  it('nunca muestra el nombre técnico del campo, sino su etiqueta del catálogo', () => {
    setLanguageForTests('es');
    const linea = resumenDeSeleccion(borrador({ cantidad: CANTIDAD_UNO, orden: ORDEN_DESC }), catalogo());

    expect(linea).toContain(ETIQUETA_DEL_CATALOGO);
    expect(linea).not.toContain(CAMPO);
  });
});

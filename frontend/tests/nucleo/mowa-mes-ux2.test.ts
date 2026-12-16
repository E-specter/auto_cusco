/**
 * T-MM-F17, criterio 13 (docs/modulos/mowa_mes/cortes/T-MM-F17.md): es.json y en.json tienen las mismas claves; las
 * claves nuevas y las que cambian dicen lo que pide el corte; y ningún texto nuevo trae números con forma de teléfono.
 * Los textos de sinFecha y noAplica (criterio 4) se fijan aquí para que no cambien sin que se note.
 */
import { describe, expect, it } from 'vitest';

import en from '../../src/i18n/en.json';
import es from '../../src/i18n/es.json';

const diccionarioEs = es as Record<string, string>;
const diccionarioEn = en as Record<string, string>;

// Ejemplo que acepta: "Opciones de MES"; ejemplo que rechaza: "900000123". Probador: https://regex101.com
const NUMERO_CON_FORMA_DE_TELEFONO = /(?<![0-9])(?:\+?51)?(9[0-9]{8})(?![0-9])/;

const TEXTOS_ESPERADOS = [
  ['mowaMes.campana.opciones', 'Opciones de MES', 'MES options'],
  ['mowaMes.seguimiento.formulario.title', 'Datos del formulario de MES', 'MES form data'],
  [
    'mowaMes.campana.guardia.sinCantidad',
    'Elige una selección guardada que tenga cantidad. Los filtros y la cantidad se cambian en Cartera.',
    'Choose a saved selection with a quantity. Filters and quantity are changed in Portfolio.',
  ],
  ['mowaMes.campana.herramientas', 'Herramientas', 'Tools'],
  [
    'mowaMes.campana.guardia.sinFecha',
    'Elige una fecha de corte con versión vigente en el selector para empezar.',
    'Choose a cut-off date with a current version in the selector to start.',
  ],
  [
    'mowaMes.campana.guardia.noAplica',
    'La selección elegida tiene partes que ya no aplican. Corrígela en la pantalla de Cartera o elige otra.',
    'The chosen selection has parts that no longer apply. Fix it on the Portfolio screen or choose another.',
  ],
] as const;

const CLAVES_NUEVAS_O_CAMBIADAS = [
  'mowaMes.campana.opciones',
  'mowaMes.seguimiento.formulario.title',
  'mowaMes.campana.guardia.sinCantidad',
] as const;

describe('es.json y en.json (criterio 13 de T-MM-F17)', () => {
  it('tienen las mismas claves', () => {
    expect(Object.keys(diccionarioEn).sort()).toEqual(Object.keys(diccionarioEs).sort());
  });

  it.each(TEXTOS_ESPERADOS)('%s dice lo que pide el corte, en español y en inglés', (clave, textoEs, textoEn) => {
    expect(diccionarioEs[clave]).toBe(textoEs);
    expect(diccionarioEn[clave]).toBe(textoEn);
  });

  it.each(CLAVES_NUEVAS_O_CAMBIADAS)('la clave %s existe en los dos diccionarios y no está vacía', (clave) => {
    expect(diccionarioEs[clave]?.trim()).toBeTruthy();
    expect(diccionarioEn[clave]?.trim()).toBeTruthy();
  });

  it.each(CLAVES_NUEVAS_O_CAMBIADAS)('el texto nuevo %s no trae números con forma de teléfono', (clave) => {
    expect(NUMERO_CON_FORMA_DE_TELEFONO.test(diccionarioEs[clave])).toBe(false);
    expect(NUMERO_CON_FORMA_DE_TELEFONO.test(diccionarioEn[clave])).toBe(false);
  });

  it('la guardia sin cantidad no nombra el selector compacto, en ningún idioma', () => {
    expect(diccionarioEs['mowaMes.campana.guardia.sinCantidad']).not.toContain('selector compacto');
    expect(diccionarioEn['mowaMes.campana.guardia.sinCantidad']).not.toContain('compact selector');
  });
});

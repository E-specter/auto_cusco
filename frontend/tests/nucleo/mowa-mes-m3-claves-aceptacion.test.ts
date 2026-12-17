/**
 * M-3, criterio 29: las claves de texto de la configuración de MOWA MES. Las nuevas y las que cambian de texto están
 * en los dos diccionarios con su valor; las que el corte quita ya no están en ningún diccionario ni en src, e2e ni
 * tests; y las que siguen, siguen. No prueba nombres internos de componentes: eso lo mira la pantalla.
 *
 * Las claves quitadas se arman con partes, así este archivo no las escribe literales y el barrido no se encuentra a sí
 * mismo; el archivo se excluye también por ruta.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import en from '../../src/i18n/en.json';
import es from '../../src/i18n/es.json';

const FRONTEND = fileURLToPath(new URL('../../', import.meta.url));
const ES = es as Record<string, string>;
const EN = en as Record<string, string>;

type Par = [clave: string, es: string, en: string];

/** Las claves que el corte agrega, con su texto. */
const NUEVAS: Par[] = [
  ['mowaMes.config.limites.title', 'Límites y costo', 'Limits and cost'],
  [
    'mowaMes.configuracion.herramientas',
    'Supervisores, Calendario laboral y Datos de contacto tienen su propia pantalla:',
    'Supervisors, Working calendar and Contact details have their own screens:',
  ],
];

/** Las que cambian de texto: el tamaño máximo va en MB. */
const CAMBIADAS: Par[] = [
  ['mowaMes.plataforma.bytes', 'Tamaño máximo por archivo (MB)', 'Maximum size per file (MB)'],
  ['mowaMes.plataforma.bytes.hint', 'Entre {min} y {max} MB. Ahora: {actual}.', 'Between {min} and {max} MB. Now: {actual}.'],
  [
    'mowaMes.plataforma.bytes.rango',
    'El tamaño por archivo va de {min} a {max} MB.',
    'Size per file ranges from {min} to {max} MB.',
  ],
];

/** Las que el corte quita: el panel Plataforma y sus textos de guardado. Se arman con partes. */
const QUITADAS = [
  ['mowaMes', 'plataforma', 'title'],
  ['mowaMes', 'plataforma', 'guardar'],
  ['mowaMes', 'speech', 'guardada'],
].map((partes) => partes.join('.'));

/** Las que siguen: el corte no las toca, y los paneles las usan. */
const QUE_SIGUEN = ['mowaMes.guardado', 'mowaMes.descartar', 'mowaMes.confirmar.cancelar'];

const EXTENSIONES = ['.ts', '.tsx', '.astro', '.js', '.mjs', '.json', '.css', '.html', '.md'];

const PROPIOS = [fileURLToPath(import.meta.url)].map((ruta) => resolve(ruta));

// Si el barrido encuentra menos, algo cambió de sitio y el resultado en verde no vale nada.
const ARCHIVOS_MINIMOS = 100;

function archivosDe(carpeta: string): string[] {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap((entrada) => {
    const ruta = join(carpeta, entrada.name);
    if (entrada.isDirectory()) return archivosDe(ruta);
    return EXTENSIONES.includes(extname(entrada.name)) ? [ruta] : [];
  });
}

const archivos = ['src', 'e2e', 'tests']
  .flatMap((carpeta) => archivosDe(join(FRONTEND, carpeta)))
  .filter((ruta) => !PROPIOS.includes(resolve(ruta)));

/** Una clave aparece como clave completa: a su derecha no sigue una letra, un número, `_` ni un punto. */
function nombraClave(texto: string, clave: string): boolean {
  let desde = 0;
  while (desde <= texto.length) {
    const posicion = texto.indexOf(clave, desde);
    if (posicion < 0) return false;
    if (!/[\w.]/.test(texto.charAt(posicion + clave.length))) return true;
    desde = posicion + clave.length;
  }
  return false;
}

describe('criterio 29: las claves de la configuración de MOWA MES', () => {
  it.each(NUEVAS)('la clave nueva %s tiene su texto en es y en en', (clave, es_, en_) => {
    expect(ES[clave]).toBe(es_);
    expect(EN[clave]).toBe(en_);
  });

  it.each(CAMBIADAS)('la clave que cambia %s tiene su texto nuevo en es y en en', (clave, es_, en_) => {
    expect(ES[clave]).toBe(es_);
    expect(EN[clave]).toBe(en_);
  });

  it.each(QUITADAS)('la clave quitada %s no está en es.json ni en en.json', (clave) => {
    expect(Object.keys(ES)).not.toContain(clave);
    expect(Object.keys(EN)).not.toContain(clave);
  });

  it.each(QUITADAS)('ningún archivo de src, e2e ni tests usa la clave quitada %s', (clave) => {
    const culpables = archivos
      .filter((ruta) => nombraClave(readFileSync(ruta, 'utf8'), clave))
      .map((ruta) => relative(FRONTEND, ruta));
    expect(culpables).toEqual([]);
  });

  it.each(QUE_SIGUEN)('la clave %s sigue en los dos diccionarios', (clave) => {
    expect(Object.keys(ES)).toContain(clave);
    expect(Object.keys(EN)).toContain(clave);
  });

  it('es.json y en.json siguen teniendo las mismas claves', () => {
    expect(Object.keys(EN).sort()).toEqual(Object.keys(ES).sort());
  });

  it('el barrido recorre archivos suficientes para que su resultado valga', () => {
    expect(archivos.length).toBeGreaterThan(ARCHIVOS_MINIMOS);
  });
});

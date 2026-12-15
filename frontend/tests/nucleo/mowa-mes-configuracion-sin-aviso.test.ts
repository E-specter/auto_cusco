/**
 * T-MM-F14 y T-MM-F16, criterios 4, 5 y 6: las claves del aviso de las pantallas
 * que se mudaron, y su regla de estilo, ya no existen en ningún lado.
 *
 * Lee los dos diccionarios y la hoja de estilos, y recorre src, e2e y tests
 * buscando los nombres retirados. Los nombres se arman con partes, así este
 * archivo no los escribe literales y el barrido no se encuentra a sí mismo; sus
 * dos archivos hermanos se excluyen también por ruta.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import en from '../../src/i18n/en.json';
import es from '../../src/i18n/es.json';

const FRONTEND = fileURLToPath(new URL('../../', import.meta.url));

const CLAVES_RETIRADAS = [
  ['mowaMes', 'config', 'pantallasNuevas'],
  ['mowaMes', 'campana', 'previsualizacion', 'pendiente'],
  ['mowaMes', 'plataforma', 'whatsapp', 'invalido'],
].map((partes) => partes.join('.'));

const MARCADOR_RETIRADO = ['data', 'pantallas', 'nuevas'].join('-');

// El menú usa estas dos; retirar el aviso no debe llevarse sus claves.
const CLAVES_QUE_SIGUEN = ['nav.supervisores', 'nav.calendario'];

const EXTENSIONES = ['.ts', '.tsx', '.astro', '.js', '.mjs', '.json', '.css', '.html', '.md'];

const PROPIOS = [
  fileURLToPath(import.meta.url),
  join(FRONTEND, 'e2e', 'mowa-mes-configuracion-sin-aviso.spec.ts'),
].map((ruta) => resolve(ruta));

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

const contiene = (ruta: string, aguja: string) => readFileSync(ruta, 'utf8').includes(aguja);

describe('el aviso de las pantallas que se mudaron ya no existe', () => {
  it.each(CLAVES_RETIRADAS)('la clave %s no está en es.json ni en en.json (criterio 4)', (clave) => {
    expect(Object.keys(es)).not.toContain(clave);
    expect(Object.keys(en)).not.toContain(clave);
  });

  it('es.json y en.json siguen teniendo las mismas claves (criterio 4)', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
  });

  it.each(CLAVES_QUE_SIGUEN)('la clave %s sigue en los dos diccionarios, porque el menú la usa', (clave) => {
    expect(Object.keys(es)).toContain(clave);
    expect(Object.keys(en)).toContain(clave);
  });

  it('el barrido recorre archivos suficientes para que su resultado valga', () => {
    expect(archivos.length).toBeGreaterThan(ARCHIVOS_MINIMOS);
  });

  it.each([...CLAVES_RETIRADAS, MARCADOR_RETIRADO])(
    'ningún archivo de src, e2e ni tests nombra %s (criterio 5)',
    (aguja) => {
      const culpables = archivos.filter((ruta) => contiene(ruta, aguja)).map((ruta) => relative(FRONTEND, ruta));
      expect(culpables).toEqual([]);
    },
  );

  it('mowa-mes.css no tiene la regla del aviso (criterio 6)', () => {
    const css = readFileSync(join(FRONTEND, 'src', 'styles', 'mowa-mes.css'), 'utf8');
    // La hoja tiene reglas: el archivo se leyó de verdad y el «no contiene» no pasa en vacío.
    expect(css).toContain('{');
    expect(css).not.toContain(MARCADOR_RETIRADO);
  });
});

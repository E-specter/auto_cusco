/**
 * Criterio de aceptación 24 de T-UX-2: las claves nuevas están en es.json y en.json junto a las de su módulo, ninguna
 * quedó al final del archivo, y la clave retirada no sigue usada en el código (ni en plantillas `t(\`…\`)`). Son
 * comprobaciones de archivos: no abren el navegador.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { expect, test } from '@playwright/test';

const DIR_I18N = fileURLToPath(new URL('../src/i18n/', import.meta.url));
const DIR_SRC = fileURLToPath(new URL('../src/', import.meta.url));
const EXTENSIONES_DE_CODIGO = ['.ts', '.tsx', '.astro', '.js', '.mjs'];

/** The keys T-UX-2 adds (the tables of the rules and the corte). `selector.editarEnCartera` is in the list on purpose. */
const CLAVES_NUEVAS = [
  'cargas.title',
  'selector.guardada.todaLaCartera',
  'generar.linea.origen.seleccion',
  'generar.linea.origen.todaLaCartera',
  'generar.confirmarToda.titulo',
  'generar.confirmarToda.cuerpo.uno',
  'generar.confirmarToda.cuerpoHasta.uno',
  'generar.confirmarToda.confirmar',
  'selector.editarEnCartera',
  'cartera.usarEn',
  'cartera.usarEn.guardar',
  'cargas.fecha.versiones.uno',
  'cargas.fecha.versiones.otros',
  'console.summary.discarded.uno',
  'console.summary.discarded.otros',
];

/** The key CG-10 splits in `.uno` and `.otros`: after the split, no code may name it bare. */
const CLAVE_RETIRADA = 'console.summary.discarded';
const SUFIJOS_DE_LA_CLAVE_PARTIDA = ['.uno', '.otros'];

/** The keys of a locale file, in the order they are written. es.json and en.json are flat, one key per dotted name. */
function clavesDe(idioma: 'es' | 'en'): string[] {
  const contenido = JSON.parse(readFileSync(join(DIR_I18N, `${idioma}.json`), 'utf8')) as Record<string, unknown>;
  return Object.keys(contenido);
}

/** The module a key belongs to: its first segment (`generar` for `generar.linea.exacta`). */
const moduloDe = (clave: string | undefined) => clave?.split('.')[0];

test.describe('criterio 24: claves nuevas junto a las de su módulo', () => {
  (['es', 'en'] as const).forEach((idioma) => {
    test(`${idioma}.json tiene todas las claves nuevas`, () => {
      const existentes = clavesDe(idioma);

      expect(CLAVES_NUEVAS.filter((clave) => !existentes.includes(clave))).toEqual([]);
    });

    test(`${idioma}.json no termina con una clave nueva`, () => {
      const existentes = clavesDe(idioma);

      expect(CLAVES_NUEVAS).not.toContain(existentes[existentes.length - 1]);
    });

    test(`${idioma}.json pone cada clave nueva junto a una clave de su módulo`, () => {
      const existentes = clavesDe(idioma);
      const sueltas = CLAVES_NUEVAS.filter((clave) => {
        const posicion = existentes.indexOf(clave);
        const vecinas = [existentes[posicion - 1], existentes[posicion + 1]];
        return !vecinas.some((vecina) => moduloDe(vecina) === moduloDe(clave));
      });

      expect(sueltas).toEqual([]);
    });
  });
});

test.describe('criterio 24: la clave retirada ya no se usa', () => {
  test(`«${CLAVE_RETIRADA}» no está en es.json ni en en.json`, () => {
    expect(clavesDe('es')).not.toContain(CLAVE_RETIRADA);
    expect(clavesDe('en')).not.toContain(CLAVE_RETIRADA);
  });

  test(`ningún archivo de src usa «${CLAVE_RETIRADA}» sin su sufijo, ni en una plantilla`, () => {
    const archivos = readdirSync(DIR_SRC, { recursive: true, encoding: 'utf8' }).filter((nombre) =>
      EXTENSIONES_DE_CODIGO.some((extension) => nombre.endsWith(extension)),
    );

    const usos = archivos.flatMap((nombre) => {
      // Lo que sigue a cada aparición: si no empieza por un sufijo de la clave partida, es un uso de la clave vieja.
      const despues = readFileSync(join(DIR_SRC, nombre), 'utf8').split(CLAVE_RETIRADA).slice(1);
      return despues.filter((resto) => !SUFIJOS_DE_LA_CLAVE_PARTIDA.some((sufijo) => resto.startsWith(sufijo))).map(() => nombre);
    });

    expect(usos).toEqual([]);
  });
});

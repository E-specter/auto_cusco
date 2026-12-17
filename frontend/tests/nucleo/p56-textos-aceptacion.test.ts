/**
 * Criterios 18 y 21 de P-5-6 (Cartera y Generar carga). El 18: en `es.json` ninguna clave `generar.*`, `selector.*` ni
 * `cartera.*` lleva comillas curvas, y el éxito dice el nombre sin comillas propias (las pone `citar`). El 21: las claves
 * de la tabla están en es y en en con su texto; las tres viejas que pasan a la común no quedan en los catálogos ni en
 * `src/`. Datos sintéticos.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

type Textos = Record<string, string>;

const leer = (archivo: string): Textos =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../src/i18n/${archivo}`, import.meta.url)), 'utf8')) as Textos;

const ES = leer('es.json');
const EN = leer('en.json');

const COMILLA_ABIERTA = '“';
const COMILLA_CERRADA = '”';
const PREFIJOS_CON_COMILLAS_PROHIBIDAS = ['generar.', 'selector.', 'cartera.'];

const LLEVA_COMILLAS = (texto: string): boolean => texto.includes(COMILLA_ABIERTA) || texto.includes(COMILLA_CERRADA);
const ES_DE_LAS_PREFIJADAS = (clave: string): boolean => PREFIJOS_CON_COMILLAS_PROHIBIDAS.some((prefijo) => clave.startsWith(prefijo));

describe('criterio 18: el éxito de la versión usada, sin comillas propias en es', () => {
  it('en es.json ninguna clave generar.*, selector.* ni cartera.* tiene comillas curvas', () => {
    const conComillas = Object.entries(ES)
      .filter(([clave, texto]) => ES_DE_LAS_PREFIJADAS(clave) && LLEVA_COMILLAS(texto))
      .map(([clave]) => clave);

    expect(conComillas).toEqual([]);
  });

  it('el éxito, en es, lleva {nombreCitado} y no comillas propias', () => {
    expect(ES['generar.exito.usada']).toBe('La versión {version} de {nombreCitado} queda marcada como usada.');
  });

  it('el éxito, en en, lleva {nombreCitado} y no comillas propias', () => {
    expect(EN['generar.exito.usada']).toBe('Version {version} of {nombreCitado} is now marked as used.');
  });
});

/**
 * Las claves de la tabla de P-5-6 con su texto en es y en en, tal como la tabla de `cartera-interfaz.md` y
 * `generar-carga-interfaz.md` las fija. Las de `common.*` ya existen con este texto y pasan a usarse en su lugar.
 */
const CLAVES_DE_LA_TABLA: ReadonlyArray<readonly [clave: string, textoEs: string, textoEn: string]> = [
  ['cartera.title', 'Cartera', 'Portfolio'],
  ['cartera.resultado.barra', '{n} cumplen · {m} van', '{n} match · {m} go'],
  ['generar.exito.usada', 'La versión {version} de {nombreCitado} queda marcada como usada.', 'Version {version} of {nombreCitado} is now marked as used.'],
  ['common.cancel', 'Cancelar', 'Cancel'],
  ['common.descartar', 'Descartar cambios', 'Discard changes'],
  ['common.guardar', 'Guardar', 'Save'],
];

/** Las claves viejas que la tabla manda borrar: nadie más las usa, así que no deben quedar en los catálogos ni en `src/`. */
const CLAVES_QUE_SE_VAN = ['generar.cancelar', 'selector.descartar', 'selector.guardarComo.confirmar'];

describe('criterio 21: las claves de la tabla están en es y en en con su texto', () => {
  it.each(CLAVES_DE_LA_TABLA)('%s en es', (clave, textoEs) => {
    expect(ES[clave]).toBe(textoEs);
  });

  it.each(CLAVES_DE_LA_TABLA)('%s en en', (clave, _textoEs, textoEn) => {
    expect(EN[clave]).toBe(textoEn);
  });
});

const RAIZ_SRC = fileURLToPath(new URL('../../src', import.meta.url));

/** Cada archivo de `src/`, a cualquier profundidad. */
function archivosDe(carpeta: string): string[] {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap((entrada) =>
    entrada.isDirectory() ? archivosDe(join(carpeta, entrada.name)) : [join(carpeta, entrada.name)],
  );
}

const CONTENIDO_DE_SRC = archivosDe(RAIZ_SRC).map((ruta) => ({ ruta, texto: readFileSync(ruta, 'utf8') }));

/** La clave entre comillas, como la escribe una página o un script: no casa con `selector.descartar.titulo`. */
const formasDeClave = (clave: string): string[] => [`"${clave}"`, `'${clave}'`, `\`${clave}\``];

const archivosQueLaContienen = (clave: string): string[] =>
  CONTENIDO_DE_SRC.filter((archivo) => formasDeClave(clave).some((forma) => archivo.texto.includes(forma))).map((archivo) => archivo.ruta);

describe('criterio 21: las claves viejas no quedan en los catálogos ni en src/', () => {
  it.each(CLAVES_QUE_SE_VAN)('%s no está en es.json ni en en.json', (clave) => {
    expect(ES).not.toHaveProperty(clave);
    expect(EN).not.toHaveProperty(clave);
  });

  it.each(CLAVES_QUE_SE_VAN)('%s no aparece en ningún archivo de src/', (clave) => {
    expect(archivosQueLaContienen(clave)).toEqual([]);
  });
});

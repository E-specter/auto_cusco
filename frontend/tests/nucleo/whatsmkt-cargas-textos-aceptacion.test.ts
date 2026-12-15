/**
 * Barrido de los textos de T-WM-F13 r3, «la campaña es el lote y cada archivo es una carga» (docs/whatsmkt-interfaz.md §16.4, RF-WM-55).
 *
 * La fuente de verdad es la tabla de §16.4: cada fila dice la clave, el texto en es y el texto en en. Esta prueba la lee del documento y la compara
 * con los diccionarios, así que un texto que no sea el de la tabla cae aquí, y no en una pantalla. Las filas que dicen «(sin cambio)» se comparan sin
 * esa coletilla; las que dicen «se retira» exigen que la clave no exista. Además, en en.json ninguna clave `whatsmkt.*` dice «batch».
 *
 * T-WM-F5 (2026-12-15): §17.9 es posterior y manda donde dice otra cosa. Su «Cambia» reemplaza el texto de §16.4 y su «Se retiran» da por
 * retirada una clave que §16.4 todavía lista (p. ej. `whatsmkt.previa.cincoMacros`). La tabla que se compara es esa suma, la que `filasEfectivas`
 * arma; §16.4 no se reescribe aquí.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import en from '../../src/i18n/en.json';
import es from '../../src/i18n/es.json';

// fileURLToPath, no URL.pathname: la ruta del repo tiene un espacio.
const INTERFAZ = fileURLToPath(new URL('../../../docs/whatsmkt-interfaz.md', import.meta.url));
const PREFIJO = 'whatsmkt.';
const CERO = 0;
const SIN_CAMBIO = ' (sin cambio)';
const SE_RETIRA = 'se retira';
// Toma la sección 16.4 entera. Acepta "### 16.4 Los textos" y, más abajo, "Los que **no cambian"; rechaza "### 16.5 Pruebas y capturas".
// Probar: https://regex101.com/?regex=%23%23%23%2016%5C.4%20Los%20textos&flags=g
const SECCION_16_4 = /### 16\.4 Los textos([\s\S]*?)Los que \*\*no cambian/;
// El documento puede venir con CRLF en el worktree: parte en cada fin de línea, con o sin \r. Acepta "a\r\nb" y "a\nb"; rechaza "ab".
// Probar: https://regex101.com/?regex=%5Cr%3F%5Cn&flags=g&testString=a%0D%0Ab%0Ac
const SALTO_DE_LINEA = /\r?\n/;
// Una fila de la tabla: clave entre comillas invertidas, y luego el texto en es y en en. Acepta "| `whatsmkt.crear.una` | Crear campaña | Create campaign |"
// y rechaza "| Clave | es | en |". Probar: https://regex101.com/?regex=%5C%7C%20%60(whatsmkt%5C.%5B%5E%60%5D%2B)%60%20%5C%7C%20(.%2B%3F)%20%5C%7C%20(.%2B%3F)%20%5C%7C%24&flags=gm&testString=%7C%20%60whatsmkt.crear.una%60%20%7C%20Crear%20campa%C3%B1a%20%7C%20Create%20campaign%20%7C%0A%7C%20Clave%20%7C%20es%20%7C%20en%20%7C
const FILA = /^\| `(whatsmkt\.[^`]+)` \| (.+?) \| (.+?) \|$/;
// Toma la sección 17.9 entera, desde su título hasta «### 17.10». Acepta "### 17.9 Textos\n…\n### 17.10 Pruebas mínimas"; rechaza
// "### 17.8 En la configuración" (no es el título). Probar: https://regex101.com/?regex=%23%23%23%2017%5C.9%20Textos(%5B%5Cs%5CS%5D*%3F)%23%23%23%2017%5C.10&flags=g
const SECCION_17_9 = /### 17\.9 Textos([\s\S]*?)### 17\.10/;
// «**Cambia:**» hasta «**Se retiran:**». Acepta "**Cambia:**\n| `whatsmkt.x` | a | b |\n\n**Se retiran:**"; rechaza "**Notas:**" (no es el bloque).
// Probar: https://regex101.com/?regex=%5C*%5C*Cambia%3A%5C*%5C*(%5B%5Cs%5CS%5D*%3F)%5C*%5C*Se%20retiran%3A%5C*%5C*&flags=g
const CAMBIA_17_9 = /\*\*Cambia:\*\*([\s\S]*?)\*\*Se retiran:\*\*/;
// «**Se retiran:**» hasta «**Notas». Acepta "**Se retiran:**\n- `whatsmkt.x`: …\n\n**Notas:**"; rechaza "**Cambia:**" (es otro bloque).
// Probar: https://regex101.com/?regex=%5C*%5C*Se%20retiran%3A%5C*%5C*(%5B%5Cs%5CS%5D*%3F)%5C*%5C*Notas&flags=g
const SE_RETIRAN_17_9 = /\*\*Se retiran:\*\*([\s\S]*?)\*\*Notas/;
// Una viñeta «- `whatsmkt.clave`: …» de la lista de retiradas. Acepta "- `whatsmkt.previa.cincoMacros`: el tope"; rechaza "  - `whatsmkt.x`" (sangrada).
// Probar: https://regex101.com/?regex=%5E-%20%60(whatsmkt%5C.%5B%5E%60%5D%2B)%60&flags=gm
const VINETA_RETIRADA = /^- `(whatsmkt\.[^`]+)`/gm;

interface FilaDelContrato {
  clave: string;
  es: string;
  en: string;
}

const diccionarioEs: Record<string, string> = es;
const diccionarioEn: Record<string, string> = en;

/** Las filas de una tabla de la interfaz (`| clave | es | en |`), en orden. */
function filasDeTabla(bloque: string): FilaDelContrato[] {
  return bloque
    .split(SALTO_DE_LINEA)
    .map((linea) => FILA.exec(linea))
    .filter((coincidencia): coincidencia is RegExpExecArray => coincidencia !== null)
    .map(([, clave, textoEs, textoEn]) => ({ clave, es: textoEs, en: textoEn }));
}

function filasDeLaTabla(): FilaDelContrato[] {
  const fuente = readFileSync(INTERFAZ, 'utf8');
  const seccion = SECCION_16_4.exec(fuente);

  if (!seccion) {
    throw new Error(
      `No se encontró la sección 16.4 en ${INTERFAZ}. Si el documento la movió o la renombró, esta prueba debe seguirla: ` +
        'dejarla pasar en verde sería peor que fallar.',
    );
  }

  const filas = filasDeTabla(seccion[CERO + 1]!);
  expect(filas.length, 'la tabla de §16.4 tiene filas').toBeGreaterThan(CERO);
  return filas;
}

/**
 * La tabla que el módulo debe cumplir: §16.4, con encima lo que §17.9 cambia y lo que retira (como fila «se retira»). §16.4 no se
 * reescribe aquí: sigue siendo la fuente de sus filas, y §17.9 la supera donde dice otra cosa.
 */
function filasEfectivas(): FilaDelContrato[] {
  const fuente = readFileSync(INTERFAZ, 'utf8');
  const porClave = new Map(filasDeLaTabla().map((fila) => [fila.clave, fila]));
  const seccion17_9 = SECCION_17_9.exec(fuente);
  if (!seccion17_9) throw new Error('No se encontró la sección 17.9 en la interfaz: esta prueba debe seguirla, no pasar en verde.');
  const cambia = CAMBIA_17_9.exec(seccion17_9[1]!);
  if (!cambia) throw new Error('No se encontró «Cambia» en §17.9: esta prueba debe seguirla, no pasar en verde.');
  filasDeTabla(cambia[1]!).forEach((fila) => porClave.set(fila.clave, fila));
  const retiradas = SE_RETIRAN_17_9.exec(seccion17_9[1]!);
  if (!retiradas) throw new Error('No se encontró «Se retiran» en §17.9: esta prueba debe seguirla, no pasar en verde.');
  [...retiradas[1]!.matchAll(VINETA_RETIRADA)].forEach(([, clave]) => porClave.set(clave!, { clave: clave!, es: SE_RETIRA, en: SE_RETIRA }));
  return [...porClave.values()];
}

/** El texto que la tabla fija para la clave: sin la coletilla «(sin cambio)». */
const textoDeLaTabla = (celda: string): string => celda.replace(SIN_CAMBIO, '');

const retirada = (fila: FilaDelContrato): boolean => fila.es === SE_RETIRA;

describe('los textos de §16.4 (T-WM-F13 r3), con lo que §17.9 cambia o retira', () => {
  const filas = filasEfectivas();
  const conTexto = filas.filter((fila) => !retirada(fila));

  it('en es.json, cada clave de la tabla tiene el texto que la tabla fija', () => {
    const desvios = conTexto
      .filter((fila) => diccionarioEs[fila.clave] !== textoDeLaTabla(fila.es))
      .map((fila) => `${fila.clave}: «${diccionarioEs[fila.clave] ?? '(falta)'}» en vez de «${textoDeLaTabla(fila.es)}»`);

    expect(desvios, 'textos de es.json que no son los de §16.4 (con §17.9)').toEqual([]);
  });

  it('en en.json, cada clave de la tabla tiene el texto que la tabla fija', () => {
    const desvios = conTexto
      .filter((fila) => diccionarioEn[fila.clave] !== textoDeLaTabla(fila.en))
      .map((fila) => `${fila.clave}: "${diccionarioEn[fila.clave] ?? '(missing)'}" instead of "${textoDeLaTabla(fila.en)}"`);

    expect(desvios, 'textos de en.json que no son los de §16.4 (con §17.9)').toEqual([]);
  });

  it('una clave que §16.4 o §17.9 retira no queda en ninguno de los dos diccionarios', () => {
    const retiradas = filas.filter(retirada).map((fila) => fila.clave);

    expect(retiradas.filter((clave) => clave in diccionarioEs), 'retiradas que siguen en es.json').toEqual([]);
    expect(retiradas.filter((clave) => clave in diccionarioEn), 'retiradas que siguen en en.json').toEqual([]);
  });

  it('ninguna clave de §16.4 que la tabla escribe con «carga» conserva «campaña»', () => {
    const conCarga = conTexto.filter((fila) => fila.es.includes('carga') && !fila.es.includes('campaña'));

    expect(conCarga.length, 'filas con «carga» y sin «campaña», para comparar').toBeGreaterThan(CERO);
    const conCampana = conCarga
      .filter((fila) => diccionarioEs[fila.clave]!.includes('campaña'))
      .map((fila) => `${fila.clave}: «${diccionarioEs[fila.clave]}»`);

    expect(conCampana, 'claves que siguen diciendo «campaña» donde la tabla dice «carga»').toEqual([]);
  });
});

describe('en en.json, ninguna clave whatsmkt.* dice "batch"', () => {
  it('ni una sola de las claves del módulo', () => {
    const conBatch = Object.entries(diccionarioEn)
      .filter(([clave]) => clave.startsWith(PREFIJO))
      // Acepta "Batch load" y rechaza "Load". Probar: https://regex101.com/?regex=batch&flags=gi&testString=Batch%20load%0ALoad
      .filter(([, texto]) => /batch/i.test(texto))
      .map(([clave, texto]) => `${clave}: "${texto}"`);

    expect(conBatch, 'textos en inglés con "batch"').toEqual([]);
  });
});

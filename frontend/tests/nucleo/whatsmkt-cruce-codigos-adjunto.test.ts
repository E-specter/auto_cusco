/**
 * Cross check of the photo and attachment refusals (T-WM-F7): every `whatsmkt.codigo.*` key that `textoDeErrorAdjunto`
 * paints has each of its {parameters} filled by the helper, in es and in en. The dictionaries are read from disk, never
 * copied here: a missing file or key fails with a message, so an empty comparison never passes.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

import type { CodigoWhatsmkt, ErrorWhatsmkt } from '../../src/lib/api-whatsmkt';
import { textoDeErrorAdjunto } from '../../src/lib/whatsmkt';
import { setLanguageForTests } from './idioma';

type Idioma = 'es' | 'en';

// fileURLToPath, not URL.pathname: the repo path contains a space.
const DICCIONARIOS: Record<Idioma, string> = {
  es: fileURLToPath(new URL('../../src/i18n/es.json', import.meta.url)),
  en: fileURLToPath(new URL('../../src/i18n/en.json', import.meta.url)),
};

const PREFIJO = 'whatsmkt.codigo.';
const LLAVE_ABIERTA = '{';
const LLAVE_CERRADA = '}';
const PREFIJOS_DE_ADJUNTO = ['foto_', 'adjunto_'];

/** Two values per parameter: a helper that drops one of them gives the same text twice. */
const ANCHO_A = 640;
const ALTO_A = 480;
const PESO_A = 2_500_000;
const MAXIMO_A = 16_000_000;
const ANCHO_B = 300;
const ALTO_B = 100;
const PESO_B = 300_000;
const MAXIMO_B = 240_000;
const PRIMEROS: Partial<Record<string, string | number>> = { ancho: ANCHO_A, alto: ALTO_A, peso: PESO_A, maximo: MAXIMO_A, tipo: 'imagen_jpeg' };
const SEGUNDOS: Record<string, string | number> = { ancho: ANCHO_B, alto: ALTO_B, peso: PESO_B, maximo: MAXIMO_B, tipo: 'pdf' };

function leerDiccionario(idioma: Idioma): Record<string, string> {
  const ruta = DICCIONARIOS[idioma];
  let fuente: string;
  try {
    fuente = readFileSync(ruta, 'utf8');
  } catch {
    throw new Error(`No se encontró el diccionario ${idioma} en ${ruta}. Sin él esta prueba no compara nada: si se movió, debe seguirlo.`);
  }
  return JSON.parse(fuente) as Record<string, string>;
}

function textoDe(diccionario: Record<string, string>, idioma: Idioma, clave: string): string {
  const texto = diccionario[clave];
  if (typeof texto !== 'string' || texto.trim() === '') {
    throw new Error(`Falta la clave ${clave} en el diccionario ${idioma}: sin su texto no hay cruce que comprobar.`);
  }
  return texto;
}

function codigosDeAdjunto(diccionario: Record<string, string>): string[] {
  return Object.keys(diccionario)
    .filter((clave) => clave.startsWith(PREFIJO))
    .map((clave) => clave.slice(PREFIJO.length))
    .filter((codigo) => PREFIJOS_DE_ADJUNTO.some((prefijo) => codigo.startsWith(prefijo)))
    .sort();
}

// Matches the name of each {parameter}: in "La foto mide {ancho} × {alto}" it gives ancho and alto.
// Rejects a text without braces, such as "La foto tiene que ser JPEG.". Tester: https://regex101.com/?regex=%5C%7B(%5Cw%2B)%5C%7D&flags=g&testString=La%20foto%20mide%20%7Bancho%7D%20%C3%97%20%7Balto%7D
const MARCADOR = /\{(\w+)\}/g;
const marcadores = (texto: string): string[] => [...texto.matchAll(MARCADOR)].map(([, nombre]) => nombre);

function errorCon(codigo: string, parametros: Partial<Record<string, string | number>>): ErrorWhatsmkt {
  return {
    detail: 'motivo del servidor',
    codigo: codigo as CodigoWhatsmkt,
    horarios: null,
    variable: null,
    segmento: null,
    fila: null,
    desde: null,
    hasta: null,
    peso: null,
    maximo: null,
    tipo: null,
    ancho: null,
    alto: null,
    ...parametros,
  } as ErrorWhatsmkt;
}

const es = leerDiccionario('es');
const en = leerDiccionario('en');
const codigos = codigosDeAdjunto(es);

describe('los códigos de adjunto y de foto en los diccionarios', () => {
  it('se leen de los diccionarios reales, con los seis que pinta el helper', () => {
    expect(codigos, 'códigos foto_* y adjunto_* en es.json').toEqual(
      expect.arrayContaining(['adjunto_danado', 'adjunto_peso', 'adjunto_tipo', 'foto_formato', 'foto_medidas', 'foto_peso']),
    );
  });

  it('tienen los mismos códigos en español y en inglés', () => {
    expect(codigosDeAdjunto(en)).toEqual(codigos);
  });
});

describe.each<Idioma>(['es', 'en'])('en %s', (idioma) => {
  const diccionario = idioma === 'es' ? es : en;
  beforeAll(() => setLanguageForTests(idioma));

  it.each(codigos)('%s: cada {parámetro} de su texto lo llena el helper', (codigo) => {
    setLanguageForTests(idioma);
    const texto = textoDe(diccionario, idioma, `${PREFIJO}${codigo}`);
    const pintado = textoDeErrorAdjunto(errorCon(codigo, PRIMEROS));
    const marcas = marcadores(texto);

    const sinValorDePrueba = marcas.filter((marca) => !(marca in SEGUNDOS));
    expect(sinValorDePrueba, `parámetros de ${codigo} en ${idioma} sin valor de prueba: añádelos a SEGUNDOS`).toEqual([]);

    const sinEfecto = marcas.filter(
      (marca) => textoDeErrorAdjunto(errorCon(codigo, { ...PRIMEROS, [marca]: SEGUNDOS[marca] })) === pintado,
    );
    expect(sinEfecto, `{${sinEfecto.join('}, {')}} de ${codigo} en ${idioma} no llega al texto que pinta el helper`).toEqual([]);

    // A size leaves as text («2,5 MB»), never as the bytes the server sent: the byte count must not appear in the sentence.
    expect(pintado.includes(String(PESO_A)), `${codigo} en ${idioma} pinta los bytes crudos: «${pintado}»`).toBe(false);
  });

  it.each(codigos)('%s: sin parámetros, el texto no deja llaves ni nulos', (codigo) => {
    setLanguageForTests(idioma);
    const pintado = textoDeErrorAdjunto(errorCon(codigo, {}));

    expect(pintado.trim(), `${codigo} en ${idioma} pinta vacío`).not.toBe('');
    const llaves = [...pintado].filter((caracter) => caracter === LLAVE_ABIERTA || caracter === LLAVE_CERRADA);
    expect(llaves, `${codigo} en ${idioma} deja llaves: «${pintado}»`).toEqual([]);
  });
});

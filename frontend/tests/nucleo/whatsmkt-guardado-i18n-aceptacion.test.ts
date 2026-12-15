/**
 * Aceptación de T-WM-F5, criterio 22: `es.json` y `en.json` tienen las claves nuevas y cambiadas del corte, y no tienen las retiradas.
 * Los textos cambiados son los de docs/whatsmkt-interfaz.md §17.9, tal cual. Las claves de `whatsmkt.codigo.*` que no están en el enum del
 * backend no las rechaza ningún espejo (`tests/ayudas/espejo_i18n.py` solo mira que cada código del enum tenga su clave), así que aquí se piden.
 * Los espejos del backend (`test_codigos_whatsmkt`, `test_i18n_*`) corren aparte, en la suite del backend.
 */
import { describe, expect, it } from 'vitest';

import en from '../../src/i18n/en.json';
import es from '../../src/i18n/es.json';

type Diccionario = Record<string, string>;
const DICCIONARIOS: ReadonlyArray<[string, Diccionario]> = [
  ['es', es as Diccionario],
  ['en', en as Diccionario],
];

/** Las claves nuevas de §17.9 (y las de diseño), las que se suman en los dos idiomas. */
const NUEVAS = [
  'whatsmkt.macro.insignia',
  'whatsmkt.macro.archivo',
  'whatsmkt.macro.definicion',
  'whatsmkt.macro.definicionNueva',
  'whatsmkt.macro.nombreAccesible',
  'whatsmkt.macro.compuesta',
  'whatsmkt.aviso.reusa',
  'whatsmkt.aviso.nueva',
  'whatsmkt.aviso.repetida',
  'whatsmkt.aviso.anterior',
  'whatsmkt.aviso.quitada',
  'whatsmkt.aviso.sexta',
  'whatsmkt.mensaje.macros',
  'whatsmkt.codigo.demasiadas_macros',
  'whatsmkt.guardado.titulo',
  'whatsmkt.guardado.mensaje',
  'whatsmkt.guardado.mensajePrimera',
  'whatsmkt.guardado.definicion',
  'whatsmkt.guardado.definicionUna',
  'whatsmkt.guardado.columna',
  'whatsmkt.guardado.reusadas',
  'whatsmkt.guardado.reusadaUna',
  'whatsmkt.guardado.nota',
  'whatsmkt.guardado.confirmar',
  'whatsmkt.guardado.seguir',
  'whatsmkt.guardado.listo',
  'whatsmkt.guardado.soloDefinicion',
  'whatsmkt.uso.titulo',
  'whatsmkt.uso.mensajes',
  'whatsmkt.uso.deshabilitado',
  'whatsmkt.uso.ninguno',
  'whatsmkt.codigo.macro_en_uso_borrar',
  'whatsmkt.codigo.macro_en_uso_mover',
  'whatsmkt.codigo.definicion_desactualizada_sinDefinicion',
  'whatsmkt.guardado.definicionInvalida',
] as const;

/** Las que cambian de texto (§17.9, «Cambia»), con el texto nuevo en cada idioma. */
const CAMBIADAS: ReadonlyArray<[string, string, string]> = [
  [
    'whatsmkt.mensaje.sinMacros',
    'No hay una definición por defecto. Elige una más abajo, en Definición por defecto, para insertar variables. El enlace de WhatsApp sí se puede insertar.',
    'There is no default definition. Choose one below, in Default definition, to insert variables. The WhatsApp link can still be inserted.',
  ],
  [
    'whatsmkt.macros.renumeradas',
    'Este archivo lleva solo las macros que usa su mensaje, numeradas desde 1 en el orden en que aparecen. Por eso los números pueden no coincidir con los de la definición.',
    'This file only has the macros its message uses, numbered from 1 in the order they appear. That is why the numbers may not match the ones in the definition.',
  ],
];

/** Las que se retiran (§17.9, «Se retiran»): no pueden quedar en ningún idioma. */
const RETIRADAS = [
  'whatsmkt.mensaje.sinFunciones',
  'whatsmkt.previa.cincoMacros',
  'textoEnriquecido.alcance.whatsmkt.mensaje',
] as const;

/** Las que son iguales en los dos idiomas por diseño: un número, una fórmula o una marca. No cuentan como texto sin traducir. */
const IGUALES_POR_DISENO = new Set(['whatsmkt.macro.insignia', 'whatsmkt.macro.nombreAccesible', 'whatsmkt.mensaje.macros']);

/**
 * Los marcadores `{nombre}` de un texto, en orden. Acepta `{n}` y `{nombreCitado}`; no toma `{}` ni `{ n }`.
 * Probar el patrón: https://regex101.com/?regex=%5C%7B(%5Cw%2B)%5C%7D&flavor=javascript&flags=g&testString=Hola%20%7Bn%7D%20y%20%7BnombreCitado%7D%20%7B%7D%20%7B%20n%20%7D
 */
const marcadoresDe = (texto: string): string[] => [...texto.matchAll(/\{(\w+)\}/g)].map((coincidencia) => coincidencia[1]!);

describe('criterio 22: las claves nuevas están en los dos idiomas', () => {
  NUEVAS.forEach((clave) => {
    it(`${clave} existe, con texto, en es y en en`, () => {
      DICCIONARIOS.forEach(([idioma, diccionario]) => {
        expect(diccionario[clave], `falta ${clave} en ${idioma}.json`).toBeTruthy();
      });
    });
  });

  NUEVAS.filter((clave) => !IGUALES_POR_DISENO.has(clave)).forEach((clave) => {
    it(`${clave} tiene el texto en inglés, no el español copiado`, () => {
      expect(en[clave as keyof typeof en]).not.toBe(es[clave as keyof typeof es]);
    });
  });

  NUEVAS.forEach((clave) => {
    it(`${clave} tiene los mismos marcadores {…} en los dos idiomas`, () => {
      expect(marcadoresDe(en[clave as keyof typeof en])).toEqual(marcadoresDe(es[clave as keyof typeof es]));
    });
  });
});

describe('criterio 22: las claves cambiadas tienen su texto nuevo', () => {
  CAMBIADAS.forEach(([clave, textoEs, textoEn]) => {
    it(`${clave} dice el texto de §17.9 en es y en en`, () => {
      expect(es[clave as keyof typeof es]).toBe(textoEs);
      expect(en[clave as keyof typeof en]).toBe(textoEn);
    });
  });
});

describe('criterio 18: el diálogo de definicion_invalida dice su texto de §17.7 con la clave nueva', () => {
  it('whatsmkt.guardado.definicionInvalida dice el texto de §17.9 en es y en en', () => {
    expect(es['whatsmkt.guardado.definicionInvalida']).toBe(
      'La definición no admite las columnas nuevas: no pasa las reglas de Columnas de carga. Revísala allí y vuelve a guardar.',
    );
    expect(en['whatsmkt.guardado.definicionInvalida']).toBe(
      'The definition does not accept the new columns: it does not pass the rules of Load columns. Check it there and save again.',
    );
  });
});

describe('criterio 22: las claves retiradas no quedan en ningún idioma', () => {
  RETIRADAS.forEach((clave) => {
    it(`${clave} no está en es.json ni en en.json`, () => {
      DICCIONARIOS.forEach(([idioma, diccionario]) => {
        expect(diccionario, `${clave} sigue en ${idioma}.json`).not.toHaveProperty(clave);
      });
    });
  });
});

describe('criterio 22: la clave de la definición no se toca', () => {
  it('textoEnriquecido.codigo.definicion_invalida sigue con su texto del constructor, en los dos idiomas', () => {
    expect(es['textoEnriquecido.codigo.definicion_invalida']).toBeTruthy();
    expect(en['textoEnriquecido.codigo.definicion_invalida']).toBeTruthy();
  });
});

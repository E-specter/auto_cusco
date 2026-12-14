/**
 * Las partes de la asignación (T-NUC-F8, docs/cargas-interfaz.md §5): cuándo un nombre escrito es una parte que ya
 * existe, cómo se agrupan las versiones de una fecha, la lista de la asignación del día y el detalle de V-13.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { ApiError, type Version } from '../../src/lib/api';
import {
  agruparPorParte,
  asignacionDelDia,
  detalleDePagares,
  pagareEnOtraParteDelError,
  parteExistente,
} from '../../src/lib/partes';
import { setLanguageForTests } from './idioma';

beforeEach(() => setLanguageForTests('es'));

const version = (parcial: Partial<Version>): Version => ({ id: 1, version: 1, parte: 'Completa', vigente: false, ...parcial }) as Version;

describe('el nombre escrito frente a las partes que ya existen', () => {
  const partes = ['Completa', 'Preventiva', 'Vencida'];

  it('no distingue mayúsculas, tildes ni espacios', () => {
    expect(parteExistente(' preventiva ', partes)).toBe('Preventiva');
    expect(parteExistente('PREVENTIVA', partes)).toBe('Preventiva');
    expect(parteExistente('Prevéntiva', partes)).toBe('Preventiva');
    expect(parteExistente('pre   ventiva', ['Pre ventiva'])).toBe('Pre ventiva');
  });

  it('devuelve el nombre guardado, no el escrito', () => {
    expect(parteExistente('vencida', partes)).toBe('Vencida');
  });

  it('un nombre nuevo, o vacío, no coincide con ninguna', () => {
    expect(parteExistente('Mora', partes)).toBeNull();
    expect(parteExistente('   ', partes)).toBeNull();
  });

  it('un blanco dentro del nombre sí cuenta: son partes distintas', () => {
    expect(parteExistente('Prevent iva', partes)).toBeNull();
  });
});

describe('las versiones de una fecha, por parte', () => {
  const versiones = [
    version({ id: 1, version: 1, parte: 'Vencida' }),
    version({ id: 2, version: 2, parte: 'Preventiva', vigente: true }),
    version({ id: 3, version: 3, parte: 'Vencida', vigente: true }),
    version({ id: 4, version: 4, parte: 'Preventiva' }),
    version({ id: 5, version: 5, parte: 'Árbol' }),
  ];

  it('ordena los grupos alfabéticamente con la intercalación del idioma, sin que la tilde los mande al final', () => {
    expect(agruparPorParte(versiones).map((g) => g.parte)).toEqual(['Árbol', 'Preventiva', 'Vencida']);
  });

  it('dentro de cada grupo van de la versión más nueva a la más vieja', () => {
    const grupos = agruparPorParte(versiones);
    expect(grupos[1].versiones.map((v) => v.version)).toEqual([4, 2]);
    expect(grupos[2].versiones.map((v) => v.version)).toEqual([3, 1]);
  });

  it('cada grupo dice cuál es su vigente, o ninguna', () => {
    const grupos = agruparPorParte(versiones);
    expect(grupos.map((g) => g.vigente?.version ?? null)).toEqual([null, 2, 3]);
  });

  it('una fecha sin versiones no tiene grupos', () => {
    expect(agruparPorParte([])).toEqual([]);
  });
});

describe('la asignación del día', () => {
  const preventiva = version({ version: 3, parte: 'Preventiva', vigente: true });
  const vencida = version({ version: 4, parte: 'Vencida', vigente: true });

  it('con dos partes vigentes las lista en orden alfabético con «y»', () => {
    expect(asignacionDelDia([vencida, preventiva])).toBe('Preventiva (versión 3) y Vencida (versión 4)');
  });

  it('con tres, la lista del idioma: comas y una «y» al final', () => {
    const completa = version({ version: 7, parte: 'Completa', vigente: true });
    expect(asignacionDelDia([vencida, preventiva, completa])).toBe('Completa (versión 7), Preventiva (versión 3) y Vencida (versión 4)');
  });

  it('en inglés usa la lista del inglés', () => {
    setLanguageForTests('en');
    expect(asignacionDelDia([vencida, preventiva])).toBe('Preventiva (version 3) and Vencida (version 4)');
  });

  it('solo cuentan las vigentes: una parte sin vigente no entra', () => {
    const sin = version({ version: 9, parte: 'Mora', vigente: false });
    expect(asignacionDelDia([vencida, preventiva, sin])).toBe('Preventiva (versión 3) y Vencida (versión 4)');
  });

  it('con una sola vigente, o ninguna, no hay línea', () => {
    expect(asignacionDelDia([preventiva, version({ parte: 'Mora' })])).toBeNull();
    expect(asignacionDelDia([])).toBeNull();
  });
});

describe('el detalle de V-13', () => {
  it('un pagaré va en singular y varios en plural con su número', () => {
    expect(detalleDePagares([{ parte: 'Preventiva', pagares: 1 }])).toBe('1 pagaré con la vigente de la parte Preventiva');
    expect(detalleDePagares([{ parte: 'Preventiva', pagares: 12 }])).toBe('12 pagarés con la vigente de la parte Preventiva');
  });

  it('con varias partes, una entrada por parte en orden alfabético, unidas con «y», sea cual sea el orden de la API', () => {
    expect(
      detalleDePagares([
        { parte: 'Vencida', pagares: 3 },
        { parte: 'Preventiva', pagares: 12 },
      ]),
    ).toBe('12 pagarés con la vigente de la parte Preventiva y 3 pagarés con la vigente de la parte Vencida');
  });

  it('en inglés', () => {
    setLanguageForTests('en');
    expect(detalleDePagares([{ parte: 'A', pagares: 1 }, { parte: 'B', pagares: 2 }])).toBe(
      '1 promissory note with the current version of the A part and 2 promissory notes with the current version of the B part',
    );
  });
});

describe('el 409 pagare_en_otra_parte', () => {
  const cuerpo = { detail: 'x', codigo: 'pagare_en_otra_parte', fecha_corte: '2026-09-10', partes: [{ parte: 'Preventiva', pagares: 12 }] };

  it('lo reconoce por su código y entrega la fecha y las partes tal como vienen', () => {
    expect(pagareEnOtraParteDelError(new ApiError(409, 'x', 'pagare_en_otra_parte', cuerpo))).toEqual({
      fecha_corte: '2026-09-10',
      partes: [{ parte: 'Preventiva', pagares: 12 }],
    });
  });

  it('el 409 de una versión no terminada, sin código, no lo es', () => {
    expect(pagareEnOtraParteDelError(new ApiError(409, 'No terminada', undefined, { detail: 'No terminada' }))).toBeNull();
  });

  it('otro código, otro estado o un cuerpo sin partes tampoco', () => {
    expect(pagareEnOtraParteDelError(new ApiError(409, 'x', 'archivo_identico', { ...cuerpo, codigo: 'archivo_identico' }))).toBeNull();
    expect(pagareEnOtraParteDelError(new ApiError(500, 'x', 'pagare_en_otra_parte', cuerpo))).toBeNull();
    expect(pagareEnOtraParteDelError(new ApiError(409, 'x', 'pagare_en_otra_parte', { ...cuerpo, partes: [] }))).toBeNull();
    expect(pagareEnOtraParteDelError(new Error('red'))).toBeNull();
  });
});

/**
 * T-HI-B10, el lado de la pantalla: la versión base y el origen de cada columna al guardar, el 409
 * `version_desactualizada` y el texto del veto de una plataforma (docs/motor-texto-enriquecido-interfaz.md §5.1 y §17).
 * Lógica pura, sin DOM. El idioma es el de por defecto (español).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../src/lib/api';
import { guardarBorrador, versionDesactualizada } from '../../src/lib/api-definiciones';
import {
  aDefinicion,
  aVersion,
  agregarColumna,
  desdeDefinicion,
  duplicarColumna,
  moverColumna,
  quitarColumna,
  type Borrador,
  type DefinicionGuardada,
  type DefinicionRespuesta,
} from '../../src/lib/constructor-columnas';
import { baseDelGuardado } from '../../src/lib/constructor-version';
import { textoDeProblema } from '../../src/lib/plataformas-texto';

const columna = (orden: number, nombre: string) => ({
  orden,
  nombre,
  tipo: 'texto' as const,
  formato_fecha: null,
  formato_financiero: { separador_miles: ',', separador_decimal: '.', decimales: 2 },
  expresion: { nodos: [{ tipo: 'texto' as const, valor: nombre }] },
  valor_por_defecto: null,
  variantes: [],
});

const GUARDADA: DefinicionGuardada = {
  nombre: 'SMS B10',
  proteger_formulas: true,
  segmentacion: null,
  columnas: [columna(0, 'a'), columna(1, 'b'), columna(2, 'c')],
};

const origenes = (borrador: Borrador) => borrador.columnas.map((c) => c.origen);
const enVersion = (borrador: Borrador, base = { versionBase: 4, conOrigenes: true }) => aVersion(borrador, base);

describe('el origen de cada columna', () => {
  it('al abrir la vigente, cada columna lleva su índice; sin importar el orden con que llegó', () => {
    const desordenada = { ...GUARDADA, columnas: [columna(2, 'c'), columna(0, 'a'), columna(1, 'b')] };

    const borrador = desdeDefinicion(desordenada);

    expect(borrador.columnas.map((c) => [c.nombre, c.origen])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
    ]);
  });

  it('una columna agregada no tiene origen', () => {
    const { borrador } = agregarColumna(desdeDefinicion(GUARDADA));

    expect(origenes(borrador)).toEqual([0, 1, 2, null]);
  });

  it('la copia de una columna no tiene origen y la original conserva el suyo', () => {
    const inicial = desdeDefinicion(GUARDADA);

    const { borrador } = duplicarColumna(inicial, inicial.columnas[1].id);

    expect(borrador.columnas.map((c) => [c.nombre, c.origen])).toEqual([
      ['a', 0],
      ['b', 1],
      ['b (copia)', null],
      ['c', 2],
    ]);
  });

  it('mover conserva el origen y quitar saca la columna', () => {
    const inicial = desdeDefinicion(GUARDADA);

    const movida = moverColumna(inicial, inicial.columnas[1].id, -1);
    const sinLaB = quitarColumna(inicial, inicial.columnas[1].id).borrador;

    expect(movida.columnas.map((c) => [c.nombre, c.origen])).toEqual([
      ['b', 1],
      ['a', 0],
      ['c', 2],
    ]);
    expect(sinLaB.columnas.map((c) => [c.nombre, c.origen])).toEqual([
      ['a', 0],
      ['c', 2],
    ]);
  });

  it('el origen no viaja en lo que se crea ni en lo que se compara: solo al guardar una versión', () => {
    const borrador = desdeDefinicion(GUARDADA);

    expect(aDefinicion(borrador).columnas.every((c) => !('origen' in c))).toBe(true);
    expect(enVersion(borrador).columnas.every((c) => 'origen' in c)).toBe(true);
  });
});

describe('el cuerpo de una versión nueva', () => {
  it('lleva la versión base, los orígenes y ningún nombre', () => {
    const cuerpo = enVersion(desdeDefinicion(GUARDADA));

    expect(cuerpo).not.toHaveProperty('nombre');
    expect(cuerpo.version_base).toBe(4);
    expect(cuerpo.columnas.map((c) => c.origen)).toEqual([0, 1, 2]);
    expect(cuerpo.columnas.map((c) => c.orden)).toEqual([0, 1, 2]);
  });

  it('agregar, duplicar y mover se ven en los orígenes que viajan', () => {
    let borrador = desdeDefinicion(GUARDADA);
    borrador = moverColumna(borrador, borrador.columnas[2].id, -1);
    borrador = duplicarColumna(borrador, borrador.columnas[0].id).borrador;
    borrador = agregarColumna(borrador).borrador;

    expect(enVersion(borrador).columnas.map((c) => c.origen)).toEqual([0, null, 2, 1, null]);
  });

  it('sin orígenes (usar como base, guardar los míos), todas van en null', () => {
    const cuerpo = enVersion(desdeDefinicion(GUARDADA), { versionBase: 7, conOrigenes: false });

    expect(cuerpo.version_base).toBe(7);
    expect(cuerpo.columnas.map((c) => c.origen)).toEqual([null, null, null]);
  });
});

describe('qué base manda cada guardado', () => {
  const respuesta = { version_vigente: 5, version: { numero: 5 } } as DefinicionRespuesta;
  const vista = { version_vigente: 5, version: { numero: 2 } } as DefinicionRespuesta;

  it('una definición que no se guardó no manda base', () => {
    expect(baseDelGuardado('nueva', null)).toBeNull();
  });

  it('la vigente abierta va con su número y con orígenes', () => {
    expect(baseDelGuardado('editable', respuesta)).toEqual({ versionBase: 5, conOrigenes: true });
  });

  it('«Usar como base» de una versión vieja va con la vigente y sin orígenes', () => {
    expect(baseDelGuardado('base', vista)).toEqual({ versionBase: 5, conOrigenes: false });
  });

  it('tras un 409 va con la vigente que dijo y sin orígenes, también desde la vigente abierta', () => {
    expect(baseDelGuardado('editable', respuesta, 6)).toEqual({ versionBase: 6, conOrigenes: false });
    expect(baseDelGuardado('base', vista, 6)).toEqual({ versionBase: 6, conOrigenes: false });
  });
});

describe('guardarBorrador manda la base', () => {
  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.unstubAllGlobals());

  const cuerpoEnviado = async (id: number | null, base: Parameters<typeof guardarBorrador>[2]) => {
    const falso = vi.fn(async (_url: string, _opciones: RequestInit) => new Response('{}', { status: 201, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', falso);
    await guardarBorrador(desdeDefinicion(GUARDADA), id, base);
    return JSON.parse(String(falso.mock.calls[0][1].body));
  };

  it('una versión nueva lleva version_base y origen por columna', async () => {
    const cuerpo = await cuerpoEnviado(3, { versionBase: 5, conOrigenes: true });

    expect(cuerpo.version_base).toBe(5);
    expect(cuerpo.columnas.map((c: { origen: number | null }) => c.origen)).toEqual([0, 1, 2]);
    expect(cuerpo).not.toHaveProperty('nombre');
  });

  it('crear una definición no manda version_base ni origen', async () => {
    const cuerpo = await cuerpoEnviado(null, { versionBase: 5, conOrigenes: true });

    expect(cuerpo).not.toHaveProperty('version_base');
    expect(cuerpo.columnas.every((c: object) => !('origen' in c))).toBe(true);
  });
});

describe('el 409 version_desactualizada', () => {
  const conflicto = (cuerpo: Record<string, unknown>, codigo: string | null = 'version_desactualizada', estado = 409) =>
    new ApiError(estado, 'La versión cambió', codigo, cuerpo);

  it('da los dos números del cuerpo', () => {
    expect(versionDesactualizada(conflicto({ version_base: 2, vigente: 3 }))).toEqual({ base: 2, vigente: 3 });
  });

  it('no lo es un 409 de otro código, otro estado o un error cualquiera', () => {
    expect(versionDesactualizada(conflicto({ version_base: 2, vigente: 3 }, 'nombre_repetido'))).toBeNull();
    expect(versionDesactualizada(conflicto({ version_base: 2, vigente: 3 }, null))).toBeNull();
    expect(versionDesactualizada(conflicto({ version_base: 2, vigente: 3 }, 'version_desactualizada', 400))).toBeNull();
    expect(versionDesactualizada(new Error('x'))).toBeNull();
  });

  it('sin los dos números enteros no se puede mostrar: se trata como cualquier otro error', () => {
    expect(versionDesactualizada(conflicto({ vigente: 3 }))).toBeNull();
    expect(versionDesactualizada(conflicto({ version_base: '2', vigente: 3 }))).toBeNull();
    expect(versionDesactualizada(conflicto({ version_base: 2, vigente: 3.5 }))).toBeNull();
  });
});

describe('el texto de un veto de la plataforma (§17.2)', () => {
  const veto = (parcial: Record<string, unknown> = {}) =>
    ({
      codigo: 'regla_de_la_plataforma',
      detalle: 'Detalle del servidor',
      nombre: null,
      codigo_contexto: 'sin_whatsapp',
      parametros: null,
      ...parcial,
    }) as Parameters<typeof textoDeProblema>[0];

  it('primero, el texto de la plataforma de la definición, con sus parámetros', () => {
    const texto = textoDeProblema(veto({ codigo_contexto: 'mensaje_largo', parametros: { largo: 20, maximo: 10 } }), 'whatsmkt');

    expect(texto).toBe('El mensaje tiene 20 caracteres: el máximo es 10.');
  });

  it('la plataforma se lee en minúsculas', () => {
    expect(textoDeProblema(veto(), 'WhatsMKT')).toBe(textoDeProblema(veto(), 'whatsmkt'));
    expect(textoDeProblema(veto(), 'whatsmkt')).not.toBe('Detalle del servidor');
  });

  it('sin texto de esa plataforma, la frase del servidor', () => {
    expect(textoDeProblema(veto({ codigo_contexto: 'no_existe' }), 'whatsmkt')).toBe('Detalle del servidor');
    expect(textoDeProblema(veto(), 'otra')).toBe('Detalle del servidor');
    expect(textoDeProblema(veto(), null)).toBe('Detalle del servidor');
  });

  it('sin frase del servidor, el texto de respaldo del código', () => {
    const respaldo = 'La plataforma de esta definición no permite este cambio.';

    expect(textoDeProblema(veto({ codigo_contexto: 'no_existe', detalle: '' }), 'whatsmkt')).toBe(respaldo);
    expect(textoDeProblema(veto({ detalle: '  ' }), null)).toBe(respaldo);
  });

  it('codigo_contexto y parametros ausentes o null se tratan igual', () => {
    const sinContexto = { codigo: 'regla_de_la_plataforma', detalle: 'Detalle del servidor', nombre: null } as Parameters<
      typeof textoDeProblema
    >[0];

    expect(textoDeProblema(sinContexto, 'whatsmkt')).toBe('Detalle del servidor');
    expect(textoDeProblema(veto({ codigo_contexto: null }), 'whatsmkt')).toBe('Detalle del servidor');
    expect(textoDeProblema(veto({ codigo_contexto: undefined, parametros: undefined }), 'whatsmkt')).toBe('Detalle del servidor');
  });
});

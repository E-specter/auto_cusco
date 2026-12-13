/**
 * The entries-and-exits panel of /cargas: when it is asked again (the active date and the current versions
 * decide, the version the analyst looks at does not), the state it shows and the name of its download.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../../src/lib/api';
import { consultarMovimientos, descargarMovimientos } from '../../src/lib/api-movimientos';
import {
  claveDeMovimientos,
  estadoDeMovimientos,
  nombreDeArchivoMovimientos,
  sinMovimientos,
  type VersionDeLaFecha,
} from '../../src/lib/movimientos';

const v = (id: number, fecha_corte: string, vigente: boolean): VersionDeLaFecha => ({ id, fecha_corte, vigente });

const respuesta = (parcial: Record<string, unknown> = {}) => ({
  fecha_corte: '2026-01-12',
  fecha_anterior: '2026-01-09',
  entraron: 2,
  salieron: 1,
  lista: 'entraron' as const,
  limite: 50,
  desplazamiento: 0,
  filas: [],
  ...parcial,
});

describe('claveDeMovimientos', () => {
  const versiones = [v(1, '2026-01-09', true), v(2, '2026-01-09', false), v(3, '2026-01-12', true), v(4, '2026-01-12', false)];

  it('no cambia al elegir otra versión: solo depende de la fecha activa y de las vigentes', () => {
    expect(claveDeMovimientos(versiones, '2026-01-12')).toBe(claveDeMovimientos([...versiones], '2026-01-12'));
  });

  it('cambia al cambiar la vigente de la fecha activa', () => {
    const otra = [v(1, '2026-01-09', true), v(2, '2026-01-09', false), v(3, '2026-01-12', false), v(4, '2026-01-12', true)];
    expect(claveDeMovimientos(otra, '2026-01-12')).not.toBe(claveDeMovimientos(versiones, '2026-01-12'));
  });

  it('cambia al cambiar la vigente de una fecha anterior', () => {
    const otra = [v(1, '2026-01-09', false), v(2, '2026-01-09', true), v(3, '2026-01-12', true), v(4, '2026-01-12', false)];
    expect(claveDeMovimientos(otra, '2026-01-12')).not.toBe(claveDeMovimientos(versiones, '2026-01-12'));
  });

  it('cambia con la fecha activa', () => {
    expect(claveDeMovimientos(versiones, '2026-01-09')).not.toBe(claveDeMovimientos(versiones, '2026-01-12'));
  });

  it('una fecha posterior a la activa no la mueve', () => {
    const conPosterior = [...versiones, v(5, '2026-01-13', true)];
    expect(claveDeMovimientos(conPosterior, '2026-01-12')).toBe(claveDeMovimientos(versiones, '2026-01-12'));
  });

  it('una fecha anterior sin vigente tampoco cuenta contra la clave de otra', () => {
    expect(claveDeMovimientos([v(1, '2026-01-09', false)], '2026-01-09')).not.toBe(
      claveDeMovimientos([v(1, '2026-01-09', true)], '2026-01-09'),
    );
  });

  it('sin fecha activa no hay clave', () => {
    expect(claveDeMovimientos(versiones, null)).toBeNull();
  });
});

describe('estadoDeMovimientos', () => {
  it('un 404 es una fecha sin vigente', () => {
    expect(estadoDeMovimientos(new ApiError(404, 'sin vigente', null))).toBe('sinVigente');
  });

  it('otro fallo es un error', () => {
    expect(estadoDeMovimientos(new ApiError(500, 'x', null))).toBe('error');
    expect(estadoDeMovimientos(new Error('red'))).toBe('error');
  });

  it('una respuesta sin fecha anterior es la primera: no hay con qué comparar', () => {
    expect(estadoDeMovimientos(respuesta({ fecha_anterior: null, entraron: 0, salieron: 0 }))).toBe('sinAnterior');
  });

  it('una respuesta con fecha anterior trae las listas, aunque las dos estén vacías', () => {
    expect(estadoDeMovimientos(respuesta())).toBe('listas');
    expect(estadoDeMovimientos(respuesta({ entraron: 0, salieron: 0 }))).toBe('listas');
  });
});

describe('sinMovimientos', () => {
  it('es cierto solo con las dos listas vacías', () => {
    expect(sinMovimientos(respuesta({ entraron: 0, salieron: 0 }))).toBe(true);
    expect(sinMovimientos(respuesta({ entraron: 0, salieron: 1 }))).toBe(false);
    expect(sinMovimientos(respuesta({ entraron: 3, salieron: 0 }))).toBe(false);
  });
});

describe('nombreDeArchivoMovimientos', () => {
  it('lleva las dos fechas y la extensión del formato', () => {
    expect(nombreDeArchivoMovimientos('2026-01-12', '2026-01-09', 'xlsx')).toBe('entradas-salidas-2026-01-12-frente-2026-01-09.xlsx');
    expect(nombreDeArchivoMovimientos('2026-01-12', '2026-01-09', 'csv')).toBe('entradas-salidas-2026-01-12-frente-2026-01-09.csv');
  });
});

describe('las llamadas', () => {
  const json = (estado: number, cuerpo: unknown) =>
    new Response(JSON.stringify(cuerpo), { status: estado, headers: { 'content-type': 'application/json' } });

  beforeEach(() => vi.unstubAllGlobals());
  afterEach(() => vi.unstubAllGlobals());

  it('consultarMovimientos pide la lista y la página por GET', async () => {
    const falso = vi.fn(async (_url: string) => json(200, respuesta()));
    vi.stubGlobal('fetch', falso);

    await consultarMovimientos('2026-01-12', 'salieron', { limite: 50, desplazamiento: 100 });

    const url = new URL(String(falso.mock.calls[0][0]), 'http://x');
    expect(url.pathname).toBe('/api/cartera/movimientos');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      fecha_corte: '2026-01-12',
      lista: 'salieron',
      limite: '50',
      desplazamiento: '100',
    });
  });

  it('un 404 llega como ApiError con su estado', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(404, { detail: 'La fecha no tiene versión vigente' })));

    await expect(consultarMovimientos('2026-01-12', 'entraron', { limite: 50, desplazamiento: 0 })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('descargarMovimientos pide el archivo del formato y devuelve el nombre del servidor', async () => {
    const falso = vi.fn(
      async (_url: string) =>
        new Response('x', {
          status: 200,
          headers: { 'content-disposition': 'attachment; filename="entradas-salidas-2026-01-12-frente-2026-01-09.csv"' },
        }),
    );
    vi.stubGlobal('fetch', falso);

    const archivo = await descargarMovimientos('2026-01-12', 'csv');

    const url = new URL(String(falso.mock.calls[0][0]), 'http://x');
    expect(url.pathname).toBe('/api/cartera/movimientos/archivo');
    expect(Object.fromEntries(url.searchParams)).toEqual({ fecha_corte: '2026-01-12', formato: 'csv' });
    expect(archivo.nombre).toBe('entradas-salidas-2026-01-12-frente-2026-01-09.csv');
  });
});

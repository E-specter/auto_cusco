/**
 * La comparación de cabeceras de una versión (V-9): los grupos que se pintan, en qué orden y con qué
 * forma. Lo que cuenta como agregada, quitada o renombrada lo decide el backend; aquí solo se lee.
 */
import { afterEach, describe, expect, it } from 'vitest';

import type { components } from '../../src/lib/contrato-api';
import { partesDeRenombrada, pintarComparacion, pintarDetalle } from '../../src/lib/cabeceras';

type Comparacion = components['schemas']['ComparacionCabecerasRespuesta'];

const NBSP = '\u00A0';
const ID_VIGENTE = 7;

function comparacion(cambios: Partial<Comparacion> = {}): Comparacion {
  return {
    carga_id: ID_VIGENTE,
    fecha_corte: '2026-09-10',
    version: 1,
    agregadas: [],
    quitadas: [],
    renombradas: [],
    solo_orden: false,
    ...cambios,
  };
}

const CON_TODO = comparacion({
  agregadas: ['Teléfono Alterno', 'Correo Alterno'],
  quitadas: ['Observación'],
  renombradas: [{ antes: 'Días Atraso', ahora: 'DIAS DE ATRASO' }],
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('partesDeRenombrada', () => {
  it('parte la plantilla en texto y nombres, sin perder los espacios', () => {
    expect(partesDeRenombrada('{antes} pasó a {ahora}', 'A b', 'C')).toEqual([
      { texto: 'A b', nombre: true },
      { texto: ' pasó a ', nombre: false },
      { texto: 'C', nombre: true },
    ]);
  });

  it('respeta el orden de la plantilla de otro idioma', () => {
    expect(partesDeRenombrada('Now {ahora}, was {antes}', 'x', 'y').map((p) => p.texto)).toEqual([
      'Now ',
      'y',
      ', was ',
      'x',
    ]);
  });
});

describe('pintarDetalle', () => {
  it('pinta los tres grupos en orden, cada uno con su etiqueta y su conteo', () => {
    const detalle = pintarDetalle(CON_TODO)!;

    const etiquetas = [...detalle.querySelectorAll('.cabeceras__etiqueta')].map((n) => n.textContent);
    expect(etiquetas).toEqual(['Agregadas (2)', 'Quitadas (1)', 'Renombradas (1)']);
  });

  it('no pinta un grupo vacío', () => {
    const detalle = pintarDetalle(comparacion({ agregadas: ['Teléfono Alterno'] }))!;

    expect(detalle.textContent).toContain('Agregadas (1)');
    expect(detalle.textContent).not.toContain('Quitadas');
    expect(detalle.textContent).not.toContain('Renombradas');
  });

  it('separa agregadas y quitadas con « · » pegado al nombre de antes, para que no abra renglón', () => {
    const detalle = pintarDetalle(CON_TODO)!;

    const lista = detalle.querySelector('[data-cabeceras-grupo="agregadas"] .cabeceras__lista')!;
    expect(lista.textContent).toBe(`Teléfono Alterno${NBSP}· Correo Alterno`);
    expect([...lista.querySelectorAll('.mono')].map((n) => n.textContent)).toEqual([
      'Teléfono Alterno',
      'Correo Alterno',
    ]);
  });

  it('pinta cada renombrada en su línea, con los dos nombres en mono y «pasó a» en texto normal', () => {
    const detalle = pintarDetalle(
      comparacion({
        renombradas: [
          { antes: 'Días Atraso', ahora: 'DIAS DE ATRASO' },
          { antes: 'Saldo', ahora: 'SALDO TOTAL' },
        ],
      }),
    )!;

    const lineas = [...detalle.querySelectorAll('li')];
    expect(lineas.map((li) => li.textContent)).toEqual([
      'Días Atraso pasó a DIAS DE ATRASO',
      'Saldo pasó a SALDO TOTAL',
    ]);
    expect([...lineas[0].querySelectorAll('.mono')].map((n) => n.textContent)).toEqual([
      'Días Atraso',
      'DIAS DE ATRASO',
    ]);
    expect(detalle.textContent).not.toContain('→');
    expect(detalle.textContent).not.toContain('>');
  });

  it('pone los nombres como texto, nunca como marcado', () => {
    const detalle = pintarDetalle(comparacion({ agregadas: ['<b>x</b>'] }))!;

    expect(detalle.querySelector('b')).toBeNull();
    expect(detalle.textContent).toContain('<b>x</b>');
  });

  it('con solo el orden cambiado, una línea muda sin grupos', () => {
    const detalle = pintarDetalle(comparacion({ solo_orden: true }))!;

    expect(detalle.textContent).toBe('Las mismas cabeceras, en otro orden.');
    expect(detalle.classList.contains('muted')).toBe(true);
    expect(detalle.querySelector('.cabeceras__etiqueta')).toBeNull();
  });

  it('con grupos y el orden también cambiado, solo los grupos', () => {
    const detalle = pintarDetalle({ ...CON_TODO, solo_orden: false })!;

    expect(detalle.textContent).not.toContain('orden');
  });

  it('sin ningún cambio, nada', () => {
    expect(pintarDetalle(comparacion())).toBeNull();
  });
});

describe('pintarComparacion', () => {
  it('lleva el título y los grupos', () => {
    const bloque = pintarComparacion(CON_TODO, 'Frente a la vigente de este día (versión 1)');

    expect(bloque.querySelector('.cabeceras__frente-titulo')!.textContent).toBe(
      'Frente a la vigente de este día (versión 1)',
    );
    expect(bloque.textContent).toContain('Agregadas (2)');
  });

  it('sin cambios, una línea muda «Las mismas cabeceras.»', () => {
    const bloque = pintarComparacion(comparacion(), 'Frente a la vigente del 09 set. 2026 (versión 1)');

    const igual = bloque.querySelector('.muted')!;
    expect(igual.textContent).toBe('Las mismas cabeceras.');
    expect(bloque.querySelector('.cabeceras__etiqueta')).toBeNull();
  });

  it('con solo el orden cambiado, «en otro orden» y no «Las mismas cabeceras.»', () => {
    const bloque = pintarComparacion(comparacion({ solo_orden: true }), 'Título');

    expect(bloque.querySelector('.muted')!.textContent).toBe('Las mismas cabeceras, en otro orden.');
    expect(bloque.textContent).not.toContain('Las mismas cabeceras.');
  });
});

/**
 * Criterio 23 de P-1 (Marco), en su parte de claves: cada clave nueva del corte está en es.json y en en.json, con el
 * texto exacto de la tabla del corte, y el inglés no repite el español. Que cambiar de idioma repinte el índice, los
 * pies y el aviso se prueba en el navegador (`e2e/p1-marco-aceptacion.spec.ts` y `e2e/p1-contacto-volver-aceptacion.spec.ts`).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

type Textos = Record<string, string>;

const leer = (archivo: string): Textos =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../src/i18n/${archivo}`, import.meta.url)), 'utf8')) as Textos;

const es = leer('es.json');
const en = leer('en.json');

/** Las claves nuevas de P-1 con sus textos exactos, copiados de la tabla de `docs/modulos/herramientas/cortes/P-1.md`. */
const CLAVES_NUEVAS: ReadonlyArray<readonly [clave: string, textoEs: string, textoEn: string]> = [
  ['nav.seccion.consultas', 'Consultas', 'Lookups'],
  ['common.enEstaPagina', 'En esta página', 'On this page'],
  ['common.pie.otroPanel', 'Hay otro panel con cambios sin guardar', 'Another panel has unsaved changes'],
  ['common.indice.cambios', '(cambios sin guardar)', '(unsaved changes)'],
  [
    'cartera.volver.avisoGenerar',
    'Estás editando la selección de Generar carga. Al guardarla, vuelves a Generar carga.',
    'You are editing the Generate load selection. When you save it, you go back to Generate load.',
  ],
];

describe('P-1 criterio 23: las claves nuevas', () => {
  it.each(CLAVES_NUEVAS)('%s tiene su texto en es y en en, tal como está en la tabla del corte', (clave, textoEs, textoEn) => {
    expect(es[clave], `falta ${clave} en es.json`).toBe(textoEs);
    expect(en[clave], `falta ${clave} en en.json`).toBe(textoEn);
  });

  it.each(CLAVES_NUEVAS)('%s no repite el español en inglés', (clave) => {
    expect(en[clave]).not.toBe(es[clave]);
  });
});

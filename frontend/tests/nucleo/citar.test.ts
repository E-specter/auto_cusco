/**
 * The marks around a quoted name (docs/interfaz-comun.md 3.10): the language's own, from `format.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { citar } from '../../src/lib/format';
import { setLanguageForTests } from './idioma';

afterEach(() => setLanguageForTests('es'));

describe('citar', () => {
  it('en español usa las comillas angulares', () => {
    expect(citar('X')).toBe('«X»');
  });

  it('en inglés usa las comillas curvas', () => {
    setLanguageForTests('en');

    expect(citar('X')).toBe('“X”');
  });

  it('deja el nombre como viene, también con llaves', () => {
    expect(citar('Mi {texto}')).toBe('«Mi {texto}»');
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { textoBarraResultado } from '../../src/lib/cartera-barra';
import { setLanguageForTests } from './idioma';

beforeEach(() => setLanguageForTests('es'));

describe('textoBarraResultado', () => {
  it('con cantidad menor que los que cumplen dice los dos números', () => {
    expect(textoBarraResultado({ disponibles: 5, solicitados: 2 })).toBe('5 cumplen · 2 van');
  });

  it('sin cantidad, los dos son los que cumplen', () => {
    expect(textoBarraResultado({ disponibles: 5, solicitados: null })).toBe('5 cumplen · 5 van');
  });

  it('con una cantidad mayor que los que cumplen, los dos números son iguales', () => {
    expect(textoBarraResultado({ disponibles: 5, solicitados: 9 })).toBe('5 cumplen · 5 van');
  });

  it('con miles usa el formato de la aplicación y, en inglés, su texto', () => {
    expect(textoBarraResultado({ disponibles: 1500, solicitados: 1000 })).toMatch(/^1\D?500 cumplen · 1\D?000 van$/);
    setLanguageForTests('en');
    expect(textoBarraResultado({ disponibles: 5, solicitados: 2 })).toBe('5 match · 2 go');
  });
});

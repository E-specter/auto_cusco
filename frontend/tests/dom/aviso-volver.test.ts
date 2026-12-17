/**
 * The notice of a tool that something sent the analyst to (T-HI-F3, T-HI-F28): from a channel it says the channel; from
 * Datos de contacto, which is not a channel, it says its own texts and never a `{canal}` left over.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { setLanguage } from '../../src/lib/i18n';
import { canalDeVolver, montarAvisoVolver } from '../../src/scripts/aviso-volver';

function pintarMarcado(): HTMLElement {
  document.body.innerHTML = `<div data-volver hidden>
    <span data-volver-linea></span>
    <a href="/" data-volver-enlace><span data-volver-enlace-texto></span></a>
  </div>`;
  return document.querySelector<HTMLElement>('[data-volver]')!;
}

const montar = (volver: string | null) =>
  montarAvisoVolver(document, {
    volver,
    destino: volver ?? '/',
    linea: () => ({ clave: 'herramientas.volver.supervisores' }),
    enlace: 'volver',
  });

const texto = (selector: string) => document.querySelector(selector)!.textContent;

beforeEach(() => setLanguage('es'));

describe('canalDeVolver', () => {
  it('Datos de contacto no es un canal', () => {
    expect(canalDeVolver('/contacto')).toBeNull();
    expect(canalDeVolver('/contacto?x=1')).toBeNull();
    expect(canalDeVolver('/whatsmkt/campana')).toBe('WhatsMKT');
  });
});

describe('el aviso con origen Generar carga', () => {
  it('nombra Generar carga con la clave de la barra, en es y en en, sin dejar un {canal}', () => {
    expect(canalDeVolver('/generar-carga')).toBe('Generar carga');
    pintarMarcado();
    const montado = montar('/generar-carga');

    expect(texto('[data-volver-linea]')).toContain('Llegaste desde Generar carga');
    expect(texto('[data-volver-enlace-texto]')).toBe('Volver a Generar carga');

    setLanguage('en');
    montado.pintar();

    expect(texto('[data-volver-enlace-texto]')).toBe('Back to Generate load');
    expect(document.body.textContent).not.toContain('{canal}');
  });
});

describe('el aviso con origen contacto', () => {
  it('dice los textos de Datos de contacto en lugar de los que le pasa la página, en es y en en', () => {
    const aviso = pintarMarcado();
    const montado = montar('/contacto');

    expect(aviso.hidden).toBe(false);
    expect(texto('[data-volver-linea]')).toBe(
      'Llegaste desde Datos de contacto. Guarda lo que cambies antes de volver: lo que no guardes se pierde.',
    );
    expect(texto('[data-volver-enlace-texto]')).toBe('Volver a Datos de contacto');
    expect(document.querySelector<HTMLAnchorElement>('[data-volver-enlace]')!.getAttribute('href')).toBe('/contacto');

    setLanguage('en');
    montado.pintar();

    expect(texto('[data-volver-linea]')).toBe(
      "You came from Contact details. Save what you change before going back: anything you don't save is lost.",
    );
    expect(texto('[data-volver-enlace-texto]')).toBe('Back to Contact details');
    expect(document.body.textContent).not.toContain('{canal}');
  });

  it('desde un canal sigue diciendo el canal', () => {
    pintarMarcado();
    montar('/whatsmkt/campana');

    expect(texto('[data-volver-linea]')).toContain('WhatsMKT');
    expect(texto('[data-volver-enlace-texto]')).toBe('Volver a WhatsMKT');
  });

  it('sin volver no muestra nada', () => {
    const aviso = pintarMarcado();
    montar(null);

    expect(aviso.hidden).toBe(true);
  });
});

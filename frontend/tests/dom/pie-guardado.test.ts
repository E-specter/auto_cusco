/**
 * The status of the save footers (docs/interfaz-comun.md 3.2): which footer sticks, what each says, and that painting the
 * same thing twice leaves the DOM alone.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { setLanguage } from '../../src/lib/i18n';
import { pintarPies, type PieDePanel } from '../../src/scripts/pie-guardado';

function pie(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'pie-guardado';
  el.innerHTML = '<button>Guardar</button><p role="status"></p>';
  document.body.append(el);
  return el;
}

const estado = (p: HTMLElement) => p.querySelector<HTMLElement>('[role="status"]')!;

function panel(parcial: Partial<PieDePanel>, titulo: string): PieDePanel {
  return { pie: pie(), titulo, cambios: false, hora: null, ...parcial };
}

beforeEach(() => {
  document.body.innerHTML = '';
  setLanguage('es');
});

describe('pintarPies', () => {
  it('dice sin cambios, cambios o la hora del guardado, y solo con cambios queda pegado', () => {
    const [a, b, c] = [panel({}, 'a'), panel({ hora: '10:30' }, 'b'), panel({ cambios: true, hora: '10:30' }, 'c')];

    pintarPies([a, b, c]);

    expect(estado(a.pie).textContent).toBe('Sin cambios');
    expect(estado(b.pie).textContent).toBe('Guardado 10:30');
    expect(estado(c.pie).textContent).toBe('Cambios sin guardar');
    expect([a, b, c].map((p) => p.pie.hasAttribute('data-cambios'))).toEqual([false, false, true]);
  });

  it('con cambios en dos paneles solo se pega el primero, y su estado enlaza al título del segundo', () => {
    const [uno, dos, tres] = [panel({ cambios: true }, 'pr-uno'), panel({}, 'pr-dos'), panel({ cambios: true }, 'pr-tres')];

    pintarPies([uno, dos, tres]);

    expect([uno, dos, tres].map((p) => p.pie.hasAttribute('data-cambios'))).toEqual([true, false, false]);
    const enlace = estado(uno.pie).querySelector('a')!;
    expect(enlace.getAttribute('href')).toBe('#pr-tres');
    expect(enlace.textContent).toBe('Hay otro panel con cambios sin guardar');
    expect(estado(tres.pie).textContent).toBe('Cambios sin guardar');
  });

  it('al quedar un solo panel con cambios, el enlace se va y el pie pasa a ese panel', () => {
    const [uno, tres] = [panel({ cambios: true }, 'pr-uno'), panel({ cambios: true }, 'pr-tres')];
    pintarPies([uno, tres]);

    uno.cambios = false;
    pintarPies([uno, tres]);

    expect(uno.pie.hasAttribute('data-cambios')).toBe(false);
    expect(tres.pie.hasAttribute('data-cambios')).toBe(true);
    expect(estado(uno.pie).querySelector('a')).toBeNull();
    expect(estado(tres.pie).textContent).toBe('Cambios sin guardar');
  });

  it('con cargado en falso deja el estado vacío y sin pegar', () => {
    const p = panel({ cambios: true, cargado: false }, 'a');

    pintarPies([p]);

    expect(estado(p.pie).textContent).toBe('');
    expect(p.pie.hasAttribute('data-cambios')).toBe(false);
  });

  it('repintar con lo mismo no cambia el DOM: el enlace es el mismo nodo', () => {
    const paneles = [panel({ cambios: true }, 'pr-uno'), panel({ cambios: true }, 'pr-tres')];
    pintarPies(paneles);
    const enlace = estado(paneles[0].pie).querySelector('a');
    const texto = estado(paneles[1].pie).firstChild;

    pintarPies(paneles);

    expect(estado(paneles[0].pie).querySelector('a')).toBe(enlace);
    expect(estado(paneles[1].pie).firstChild).toBe(texto);
  });

  it('al cambiar de idioma reescribe el texto', () => {
    const p = panel({ cambios: true }, 'a');
    pintarPies([p]);

    setLanguage('en');
    pintarPies([p]);

    expect(estado(p.pie).textContent).toBe('Unsaved changes');
  });
});

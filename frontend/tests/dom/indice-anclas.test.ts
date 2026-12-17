/**
 * The marks of the index of anchors (docs/interfaz-comun.md 3.6): the dot and the hidden text of a panel with changes.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { marcarEnIndice } from '../../src/scripts/indice-anclas';

beforeEach(() => {
  document.body.innerHTML = `<nav data-indice><ul>
    <li><a href="#pr-uno"><span>Uno</span><span data-indice-punto hidden></span> <span data-indice-cambios hidden></span></a></li>
    <li><a href="#pr-dos"><span>Dos</span><span data-indice-punto hidden></span> <span data-indice-cambios hidden></span></a></li>
  </ul></nav>`;
});

const enlace = (id: string) => document.querySelector<HTMLElement>(`a[href="#${id}"]`)!;
const punto = (id: string) => enlace(id).querySelector<HTMLElement>('[data-indice-punto]')!;
const texto = (id: string) => enlace(id).querySelector<HTMLElement>('[data-indice-cambios]')!;

describe('marcarEnIndice', () => {
  it('muestra el punto y el texto oculto solo en el enlace de ese panel', () => {
    marcarEnIndice('pr-uno', true);

    expect(punto('pr-uno').hidden).toBe(false);
    expect(texto('pr-uno').hidden).toBe(false);
    expect(texto('pr-uno').textContent).not.toBe('');
    expect(punto('pr-dos').hidden).toBe(true);
    expect(texto('pr-dos').hidden).toBe(true);
  });

  it('el texto oculto lleva su clave mientras se muestra, para que el cambio de idioma lo reescriba', () => {
    marcarEnIndice('pr-uno', true);

    expect(texto('pr-uno').dataset.i18n).toBe('common.indice.cambios');
  });

  it('quitar la marca lo oculta y no deja texto ni clave', () => {
    marcarEnIndice('pr-uno', true);

    marcarEnIndice('pr-uno', false);

    expect(punto('pr-uno').hidden).toBe(true);
    expect(texto('pr-uno').hidden).toBe(true);
    expect(texto('pr-uno').textContent).toBe('');
    expect(texto('pr-uno').dataset.i18n).toBeUndefined();
  });

  it('un panel que no está en el índice no hace nada', () => {
    expect(() => marcarEnIndice('no-existe', true)).not.toThrow();
  });
});

/**
 * `pintarConEnlace` (T-HI-F28): the sentence is split at `{enlace}` and a real `<a>` goes in its place, with text only.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { t } from '../../src/lib/i18n';
import { pintarConEnlace } from '../../src/lib/texto-con-enlace';

const ENLACE = { texto: 'Datos de contacto', href: '/contacto?volver=%2Fwhatsmkt%2Fconfiguracion' };
let elemento: HTMLElement;

beforeEach(() => {
  document.body.innerHTML = '<p id="p"></p>';
  elemento = document.getElementById('p')!;
});

describe('con el marcador', () => {
  it.each([
    ['al medio', 'Sin número. Agrégalo en {enlace}, y listo.', 'Sin número. Agrégalo en Datos de contacto, y listo.'],
    ['al final', 'Sin número. Agrégalo en {enlace}', 'Sin número. Agrégalo en Datos de contacto'],
    ['al principio', '{enlace} guarda el número.', 'Datos de contacto guarda el número.'],
  ])('%s: un solo <a> con su texto y su href, y el texto se lee en orden', (_nombre, texto, leido) => {
    pintarConEnlace(elemento, texto, ENLACE);

    const enlaces = elemento.querySelectorAll('a');
    expect(enlaces).toHaveLength(1);
    expect(enlaces[0].textContent).toBe(ENLACE.texto);
    expect(enlaces[0].getAttribute('href')).toBe(ENLACE.href);
    expect(elemento.textContent).toBe(leido);
  });
});

describe('sin el marcador', () => {
  it('deja el texto y ningún <a>, también al repintar sobre un enlace', () => {
    pintarConEnlace(elemento, 'Hay {enlace} aquí', ENLACE);
    pintarConEnlace(elemento, 'Sin enlace', ENLACE);

    expect(elemento.querySelector('a')).toBeNull();
    expect(elemento.textContent).toBe('Sin enlace');
  });

  it('t() deja {enlace} y {canal} tal cual cuando no reciben ese valor', () => {
    expect(t('herramientas.volver.contacto', { otro: 1 })).toContain('{canal}');
    expect(t('herramientas.volver.contacto')).toContain('{canal}');
  });
});

describe('repintar', () => {
  it('con otro idioma no duplica el enlace y conserva su foco', () => {
    pintarConEnlace(elemento, 'Agrégalo en {enlace} ahora.', ENLACE);
    const primero = elemento.querySelector('a')!;
    primero.focus();
    expect(document.activeElement).toBe(primero);

    pintarConEnlace(elemento, 'Add it in {enlace} now.', { ...ENLACE, texto: 'Contact details' });

    expect(elemento.querySelectorAll('a')).toHaveLength(1);
    expect(elemento.querySelector('a')).toBe(primero);
    expect(document.activeElement).toBe(primero);
    expect(elemento.textContent).toBe('Add it in Contact details now.');
  });

  it('repintar muchas veces deja un solo <a> y el texto sin restos', () => {
    for (let i = 0; i < 3; i += 1) pintarConEnlace(elemento, 'A {enlace} B', ENLACE);

    expect(elemento.querySelectorAll('a')).toHaveLength(1);
    expect(elemento.textContent).toBe('A Datos de contacto B');
  });
});

describe('todo va como texto', () => {
  it('un texto o una etiqueta con <b> se ven literales', () => {
    pintarConEnlace(elemento, 'Mira <b>esto</b> en {enlace} <i>ya</i>', { texto: '<b>Datos</b>', href: '/contacto' });

    expect(elemento.querySelector('b, i')).toBeNull();
    expect(elemento.querySelector('a')!.textContent).toBe('<b>Datos</b>');
    expect(elemento.textContent).toBe('Mira <b>esto</b> en <b>Datos</b> <i>ya</i>');
  });
});

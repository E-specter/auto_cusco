/**
 * Criterios 7 a 9 de T-HI-F28 (docs/herramientas-interfaz.md §3.3, «El enlace {enlace}»; motor §12): `pintarConEnlace`
 * pone el texto con un único `<a>` en el lugar del marcador, todo como texto. Se prueba sobre el DOM real de jsdom.
 * No lee la implementación.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { pintarConEnlace } from '../../src/lib/texto-con-enlace';

const ENLACE = { texto: 'Datos de contacto', href: '/contacto?volver=%2Fwhatsmkt%2Fconfiguracion' };

function nuevoElemento(): HTMLElement {
  const elemento = document.createElement('p');
  document.body.appendChild(elemento);
  return elemento;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('criterio 7: el marcador {enlace} al medio, al final y al principio', () => {
  it.each([
    {
      donde: 'al medio',
      texto: 'Agrega el WhatsApp en {enlace} antes de guardar.',
      antes: 'Agrega el WhatsApp en ',
      despues: ' antes de guardar.',
    },
    { donde: 'al final', texto: 'Agrégalo en {enlace}', antes: 'Agrégalo en ', despues: '' },
    { donde: 'al principio', texto: '{enlace} es el primer paso.', antes: '', despues: ' es el primer paso.' },
  ])('$donde: un solo <a>, con su texto y su href, y el texto completo en orden', ({ texto, antes, despues }) => {
    const elemento = nuevoElemento();

    pintarConEnlace(elemento, texto, ENLACE);

    const enlaces = elemento.querySelectorAll('a');
    expect(enlaces).toHaveLength(1);
    expect(enlaces[0].textContent).toBe(ENLACE.texto);
    expect(enlaces[0].getAttribute('href')).toBe(ENLACE.href);
    expect(elemento.textContent).toBe(`${antes}${ENLACE.texto}${despues}`);
  });
});

describe('criterio 8: sin marcador queda el texto y ningún <a>', () => {
  it('deja el texto tal como llega', () => {
    const elemento = nuevoElemento();

    pintarConEnlace(elemento, 'Sin enlace aquí.', ENLACE);

    expect(elemento.querySelector('a')).toBeNull();
    expect(elemento.textContent).toBe('Sin enlace aquí.');
  });
});

describe('criterio 9: repintar no duplica el enlace y el texto con etiquetas se ve literal', () => {
  it('repintar con otro idioma deja un solo enlace y conserva el foco', () => {
    const elemento = nuevoElemento();
    pintarConEnlace(elemento, 'Agrégalo en {enlace}.', ENLACE);
    const enlace = elemento.querySelector<HTMLAnchorElement>('a');
    enlace?.focus();
    expect(document.activeElement).toBe(enlace);

    pintarConEnlace(elemento, 'Add it in {enlace}.', ENLACE);

    expect(elemento.querySelectorAll('a')).toHaveLength(1);
    expect(elemento.textContent).toBe('Add it in Datos de contacto.');
    expect(elemento.contains(document.activeElement)).toBe(true);
    expect(document.activeElement?.getAttribute('href')).toBe(ENLACE.href);
  });

  it('un texto o un enlace con <b> se ven literales, no como HTML', () => {
    const elemento = nuevoElemento();

    pintarConEnlace(elemento, '<b>Negrita</b> antes de {enlace}', ENLACE);
    expect(elemento.querySelector('b')).toBeNull();
    expect(elemento.textContent).toBe('<b>Negrita</b> antes de Datos de contacto');

    pintarConEnlace(elemento, 'Ve a {enlace}', { texto: '<b>Datos</b>', href: ENLACE.href });
    expect(elemento.querySelector('b')).toBeNull();
    expect(elemento.querySelector('a')?.textContent).toBe('<b>Datos</b>');
  });
});

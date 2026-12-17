/**
 * «Antes de crear» (docs/interfaz-comun.md 3.5): the rows, the fold to «Todo listo para crear», what is announced and what is
 * left alone when the same thing is painted again. The markup is the component's own.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { applyTranslations, setLanguage, t } from '../../src/lib/i18n';
import { pintarAntesDeCrear, type Requisito } from '../../src/scripts/antes-de-crear';
import { marcadoDe } from './marcado-astro';

const requisitos = (supervisoresListo: boolean, mensajeListo = false): Requisito[] => [
  { clave: 'seleccion', texto: t('canal.antes.seleccion'), listo: true },
  {
    clave: 'supervisores',
    texto: t('canal.antes.supervisores'),
    listo: supervisoresListo,
    enlace: { href: '/supervisores?volver=%2Fmowa-mes%2Fcampana', texto: t('canal.antes.ir', { destino: t('nav.supervisores') }) },
  },
  {
    clave: 'mensaje',
    texto: t('canal.antes.mensaje'),
    listo: mensajeListo,
    enlace: { href: '/mowa-mes/configuracion?volver=%2Fmowa-mes%2Fcampana', texto: t('canal.antes.ir', { destino: t('nav.mowaMes.configuracion') }) },
  },
];

const raiz = () => document.querySelector<HTMLElement>('[data-antes-de-crear]')!;
const fila = (clave: string) => raiz().querySelector<HTMLElement>(`[data-requisito="${clave}"]`)!;
const anuncio = () => raiz().querySelector<HTMLElement>('[role="status"]')!.textContent;
const plegado = () => raiz().querySelector<HTMLDetailsElement>('details')!;

beforeEach(() => {
  setLanguage('es');
  document.body.innerHTML = marcadoDe('../../src/components/AntesDeCrear.astro', 'antes-de-crear');
});

describe('pintarAntesDeCrear', () => {
  it('sale oculto hasta el primer pintado y entonces muestra el título y una ul con una fila por requisito', () => {
    expect(raiz().hidden).toBe(true);

    pintarAntesDeCrear(raiz(), requisitos(false));

    expect(raiz().hidden).toBe(false);
    expect(raiz().querySelector('h3.canal-subtitulo')!.textContent).toBe('Antes de crear');
    expect(raiz().querySelectorAll('ul > li')).toHaveLength(3);
  });

  it('cada fila dice su estado en texto, con un icono oculto, y solo la que falta lleva su enlace', () => {
    pintarAntesDeCrear(raiz(), requisitos(false));

    expect(fila('seleccion').textContent).toContain('Listo');
    expect(fila('supervisores').textContent).toContain('Falta');
    expect(fila('supervisores').querySelector('[aria-hidden="true"] svg')).not.toBeNull();
    expect(fila('seleccion').querySelector('a')).toBeNull();
    const enlace = fila('supervisores').querySelector('a')!;
    expect(enlace.getAttribute('href')).toBe('/supervisores?volver=%2Fmowa-mes%2Fcampana');
    expect(enlace.textContent).toBe('Ir a Supervisores');
  });

  it('con todo listo la lista queda en un details cerrado cuyo summary dice «Todo listo para crear»', () => {
    pintarAntesDeCrear(raiz(), requisitos(true, true));

    expect(plegado().hidden).toBe(false);
    expect(plegado().open).toBe(false);
    expect(plegado().querySelector('summary')!.textContent).toBe('Todo listo para crear');
    expect(plegado().contains(raiz().querySelector('ul'))).toBe(true);
  });

  it('si vuelve a faltar algo, la lista sale del details y queda a la vista', () => {
    pintarAntesDeCrear(raiz(), requisitos(true, true));
    plegado().open = true;

    pintarAntesDeCrear(raiz(), requisitos(false, true));

    expect(plegado().hidden).toBe(true);
    expect(plegado().contains(raiz().querySelector('ul'))).toBe(false);
    expect(fila('supervisores').querySelector('a')).not.toBeNull();
  });

  it('el primer pintado no anuncia nada', () => {
    pintarAntesDeCrear(raiz(), requisitos(false));

    expect(anuncio()).toBe('');
  });

  it('un cambio de estado se anuncia con «{requisito}: {estado}», y solo ese', () => {
    pintarAntesDeCrear(raiz(), requisitos(false));

    pintarAntesDeCrear(raiz(), requisitos(true));

    expect(anuncio()).toBe('Supervisores: Listo');
  });

  it('el cambio que deja todo listo anuncia «Todo listo para crear»', () => {
    pintarAntesDeCrear(raiz(), requisitos(true, false));

    pintarAntesDeCrear(raiz(), requisitos(true, true));

    expect(anuncio()).toBe('Todo listo para crear');
  });

  it('una fila nueva despues del primer pintado se anuncia con su estado', () => {
    pintarAntesDeCrear(raiz(), requisitos(false));

    pintarAntesDeCrear(raiz(), [...requisitos(false), { clave: 'extra', texto: 'Extra', listo: false }]);

    expect(anuncio()).toBe('Extra: Falta');
  });

  it('quitar una fila que deja todo listo anuncia «Todo listo para crear»', () => {
    pintarAntesDeCrear(raiz(), requisitos(true, true).concat({ clave: 'extra', texto: 'Extra', listo: false }));

    pintarAntesDeCrear(raiz(), requisitos(true, true));

    expect(anuncio()).toBe('Todo listo para crear');
  });

  it('repintar en otro idioma sin cambios de estado deja la region viva vacia', () => {
    pintarAntesDeCrear(raiz(), requisitos(false));
    pintarAntesDeCrear(raiz(), requisitos(true));
    expect(anuncio()).toBe('Supervisores: Listo');

    setLanguage('en');
    applyTranslations();
    pintarAntesDeCrear(raiz(), requisitos(true));

    expect(anuncio()).toBe('');
  });

  it('repintar con lo mismo no cambia el DOM, ni el foco, ni anuncia, ni cierra la lista abierta', () => {
    pintarAntesDeCrear(raiz(), requisitos(false));
    const enlace = fila('supervisores').querySelector<HTMLAnchorElement>('a')!;
    enlace.focus();
    const filas = [...raiz().querySelectorAll('li')];
    const antes = raiz().innerHTML;

    pintarAntesDeCrear(raiz(), requisitos(false));

    expect(raiz().innerHTML).toBe(antes);
    expect([...raiz().querySelectorAll('li')].every((li, i) => li === filas[i])).toBe(true);
    expect(document.activeElement).toBe(enlace);
    expect(anuncio()).toBe('');

    pintarAntesDeCrear(raiz(), requisitos(true, true));
    plegado().open = true;
    pintarAntesDeCrear(raiz(), requisitos(true, true));
    expect(plegado().open).toBe(true);
  });

  it('al cambiar de idioma y pintar de nuevo, todo queda en inglés y no anuncia', () => {
    pintarAntesDeCrear(raiz(), requisitos(false));

    setLanguage('en');
    applyTranslations();
    pintarAntesDeCrear(raiz(), requisitos(false));

    expect(raiz().querySelector('h3')!.textContent).toBe('Before creating');
    expect(fila('seleccion').textContent).toContain('Ready');
    expect(fila('supervisores').textContent).toContain('Missing');
    expect(fila('supervisores').querySelector('a')!.textContent).toBe('Go to Supervisors');
    expect(anuncio()).toBe('');

    pintarAntesDeCrear(raiz(), requisitos(true, true));
    expect(plegado().querySelector('summary')!.textContent).toBe('Ready to create');
  });
});

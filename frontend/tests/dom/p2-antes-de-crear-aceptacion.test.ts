/**
 * Criterios 1 a 6 de P-2 (Piezas de canal), en la lógica de `pintarAntesDeCrear`: las filas con su estado en texto y su
 * enlace, el título y la lista, la lista plegada con todo listo, los anuncios (uno por cambio; ni el primer pintado, ni
 * repintar, ni el idioma), el foco y la lista abierta al repintar, y el inglés. Monta el marcado real del componente con
 * `marcadoDe`. Lo que hace el navegador por su cuenta (abrir el `details` con el teclado y el icono oculto) va en el e2e.
 * Datos sintéticos.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { setLanguage } from '../../src/lib/i18n';
import { pintarAntesDeCrear, type Requisito } from '../../src/scripts/antes-de-crear';
import { marcadoDe } from './marcado-astro';

const ID = 'antes-de-crear';
const RUTA_COMPONENTE = '../../src/components/AntesDeCrear.astro';
const DESTINO_SUPERVISORES = '/supervisores?volver=%2Fmowa-mes%2Fcampana';
const DESTINO_CONFIGURACION = '/mowa-mes/configuracion?volver=%2Fmowa-mes%2Fcampana';

const SELECCION_LISTA: Requisito = { clave: 'seleccion', texto: 'Selección guardada', listo: true };
const SUPERVISORES_FALTA: Requisito = {
  clave: 'supervisores',
  texto: 'Supervisores',
  listo: false,
  enlace: { href: DESTINO_SUPERVISORES, texto: 'Ir a Supervisores' },
};
const SUPERVISORES_LISTO: Requisito = { clave: 'supervisores', texto: 'Supervisores', listo: true };
const MENSAJE_FALTA: Requisito = {
  clave: 'mensaje',
  texto: 'Mensaje de cada segmento',
  listo: false,
  enlace: { href: DESTINO_CONFIGURACION, texto: 'Ir a Configuración' },
};
const MENSAJE_LISTO: Requisito = { clave: 'mensaje', texto: 'Mensaje de cada segmento', listo: true };
const WHATSAPP_FALTA: Requisito = {
  clave: 'whatsapp',
  texto: 'WhatsApp de contacto',
  listo: false,
  enlace: { href: '/datos-de-contacto?volver=%2Fmowa-mes%2Fcampana', texto: 'Ir a Datos de contacto' },
};

const FALTAN_DOS = [SELECCION_LISTA, SUPERVISORES_FALTA, MENSAJE_FALTA];
const TODO_LISTO = [SELECCION_LISTA, SUPERVISORES_LISTO, MENSAJE_LISTO];
const ANUNCIO_SUPERVISORES = 'Supervisores: Listo';
const ANUNCIO_TODO_LISTO = 'Todo listo para crear';

/** Deja correr los avisos de MutationObserver, que jsdom entrega en una tarea posterior. */
const tick = (): Promise<void> => new Promise((resolver) => setTimeout(resolver, 0));

function montar(): HTMLElement {
  document.body.innerHTML = marcadoDe(RUTA_COMPONENTE, ID);
  const raiz = document.querySelector<HTMLElement>('[data-antes-de-crear]')!;
  setLanguage('es', raiz);
  return raiz;
}

const filas = (raiz: HTMLElement): HTMLElement[] => Array.from(raiz.querySelectorAll<HTMLElement>('li'));
const region = (raiz: HTMLElement): HTMLElement => raiz.querySelector<HTMLElement>('[role="status"]')!;
const enlaceA = (raiz: HTMLElement, destino: string): HTMLAnchorElement =>
  raiz.querySelector<HTMLAnchorElement>(`a[href="${destino}"]`)!;

/** Registra cada texto nuevo y no vacío de la región viva. Un repintado con lo mismo no lo cambia, y no cuenta. */
function vigilar(raiz: HTMLElement): { anuncios: string[]; parar: () => void } {
  const anuncios: string[] = [];
  let ultimo = '';
  const observador = new MutationObserver(() => {
    const texto = (region(raiz).textContent ?? '').trim();
    if (texto === ultimo) return;
    ultimo = texto;
    if (texto !== '') anuncios.push(texto);
  });
  observador.observe(raiz, { childList: true, characterData: true, subtree: true });
  return { anuncios, parar: () => observador.disconnect() };
}

beforeEach(() => {
  document.body.innerHTML = '';
  setLanguage('es');
});

describe('criterio 1: cada fila dice su requisito y su estado', () => {
  it('sale oculto hasta el primer pintado', () => {
    const raiz = montar();
    expect(raiz.hasAttribute('hidden')).toBe(true);

    pintarAntesDeCrear(raiz, FALTAN_DOS);

    expect(raiz.hasAttribute('hidden')).toBe(false);
  });

  it('cada fila dice su requisito y «Listo» o «Falta», en texto', () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, FALTAN_DOS);

    const [seleccion, supervisores, mensaje] = filas(raiz);
    expect(filas(raiz)).toHaveLength(3);
    expect(seleccion.textContent).toContain('Selección guardada');
    expect(seleccion.textContent).toContain('Listo');
    expect(supervisores.textContent).toContain('Supervisores');
    expect(supervisores.textContent).toContain('Falta');
    expect(mensaje.textContent).toContain('Mensaje de cada segmento');
    expect(mensaje.textContent).toContain('Falta');
  });

  it('la fila que falta tiene su enlace, y la que ya está no tiene ninguno', () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, FALTAN_DOS);

    const [seleccion] = filas(raiz);
    expect(enlaceA(raiz, DESTINO_SUPERVISORES).textContent?.trim()).toBe('Ir a Supervisores');
    expect(seleccion.querySelector('a')).toBeNull();
  });
});

describe('criterio 2: es una lista con su título', () => {
  it('un h3 «Antes de crear» y, debajo, una ul con sus filas', () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, FALTAN_DOS);

    const titulo = raiz.querySelector('h3');
    expect(titulo?.textContent?.trim()).toBe('Antes de crear');
    expect(titulo?.classList.contains('canal-subtitulo')).toBe(true);
    expect(raiz.querySelector('ul')?.querySelectorAll('li').length).toBe(3);
  });
});

describe('criterio 3: con todo listo, la lista se pliega', () => {
  it('con todo listo, la lista va plegada bajo «Todo listo para crear»', () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, TODO_LISTO);

    const plegada = raiz.querySelector('details');
    expect(plegada).not.toBeNull();
    expect(plegada!.open).toBe(false);
    expect(plegada!.querySelector('summary')?.textContent?.trim()).toBe('Todo listo para crear');
    expect(plegada!.querySelectorAll('li').length).toBe(3);
  });

  it('si algo vuelve a faltar, la lista queda a la vista', () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, TODO_LISTO);

    pintarAntesDeCrear(raiz, FALTAN_DOS);

    // La lista sale del `details` plegado (que queda oculto), así que no está dentro de nada cerrado.
    expect(raiz.querySelector('ul')!.closest('details')).toBeNull();
    expect(raiz.querySelector('details')!.hidden).toBe(true);
  });
});

describe('criterio 4: un cambio de estado se anuncia una vez', () => {
  it('el primer pintado no anuncia nada', async () => {
    const raiz = montar();
    const vigia = vigilar(raiz);

    pintarAntesDeCrear(raiz, FALTAN_DOS);
    await tick();

    expect(vigia.anuncios).toEqual([]);
    vigia.parar();
  });

  it('un cambio de estado se anuncia una vez: «Supervisores: Listo»', async () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, FALTAN_DOS);
    const vigia = vigilar(raiz);

    pintarAntesDeCrear(raiz, [SELECCION_LISTA, SUPERVISORES_LISTO, MENSAJE_FALTA]);
    await tick();

    expect(vigia.anuncios).toEqual([ANUNCIO_SUPERVISORES]);
    vigia.parar();
  });

  it('repintar con lo mismo no anuncia', async () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, FALTAN_DOS);
    pintarAntesDeCrear(raiz, [SELECCION_LISTA, SUPERVISORES_LISTO, MENSAJE_FALTA]);
    const vigia = vigilar(raiz);

    pintarAntesDeCrear(raiz, [SELECCION_LISTA, SUPERVISORES_LISTO, MENSAJE_FALTA]);
    await tick();

    expect(vigia.anuncios).toEqual([]);
    vigia.parar();
  });

  it('cambiar de idioma y repintar no anuncia', async () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, FALTAN_DOS);
    const vigia = vigilar(raiz);

    setLanguage('en', raiz);
    pintarAntesDeCrear(raiz, [
      { ...SELECCION_LISTA, texto: 'Saved selection' },
      { ...SUPERVISORES_FALTA, texto: 'Supervisors', enlace: { href: DESTINO_SUPERVISORES, texto: 'Go to Supervisors' } },
      { ...MENSAJE_FALTA, texto: 'Message for each segment', enlace: { href: DESTINO_CONFIGURACION, texto: 'Go to Settings' } },
    ]);
    await tick();

    expect(vigia.anuncios).toEqual([]);
    vigia.parar();
  });

  // Lo decidió el dueño: al quedar todo listo se anuncia solo «Todo listo para crear», y una sola vez.
  it('lo último que falta en quedar listo se anuncia solo como «Todo listo para crear», una vez', async () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, FALTAN_DOS);
    pintarAntesDeCrear(raiz, [SELECCION_LISTA, SUPERVISORES_LISTO, MENSAJE_FALTA]);
    const vigia = vigilar(raiz);

    pintarAntesDeCrear(raiz, TODO_LISTO);
    await tick();

    expect(vigia.anuncios).toEqual([ANUNCIO_TODO_LISTO]);
    vigia.parar();
  });

  it('una fila que aparece después del primer pintado se anuncia con su estado', async () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, FALTAN_DOS);
    const vigia = vigilar(raiz);

    pintarAntesDeCrear(raiz, [...FALTAN_DOS, WHATSAPP_FALTA]);
    await tick();

    expect(vigia.anuncios).toEqual(['WhatsApp de contacto: Falta']);
    vigia.parar();
  });

  it('una fila que se va y deja todo listo se anuncia «Todo listo para crear», una vez', async () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, [SELECCION_LISTA, SUPERVISORES_LISTO, MENSAJE_FALTA]);
    const vigia = vigilar(raiz);

    pintarAntesDeCrear(raiz, [SELECCION_LISTA, SUPERVISORES_LISTO]);
    await tick();

    expect(vigia.anuncios).toEqual([ANUNCIO_TODO_LISTO]);
    vigia.parar();
  });
});

describe('criterio 5: repintar con lo mismo conserva el foco y la lista abierta', () => {
  it('no cambia el DOM ni el foco', () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, FALTAN_DOS);
    const enlace = enlaceA(raiz, DESTINO_SUPERVISORES);
    enlace.focus();
    const antes = raiz.innerHTML;

    pintarAntesDeCrear(raiz, FALTAN_DOS);

    expect(document.activeElement).toBe(enlace);
    expect(raiz.innerHTML).toBe(antes);
  });

  it('si la lista estaba abierta, sigue abierta', () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, TODO_LISTO);
    const plegada = raiz.querySelector('details')!;
    plegada.open = true;

    pintarAntesDeCrear(raiz, TODO_LISTO);

    expect(raiz.querySelector('details')).toBe(plegada);
    expect(plegada.open).toBe(true);
  });
});

describe('criterio 6: cambiar de idioma y volver a pintar deja todo en inglés', () => {
  it('el título, los estados, el resumen y los enlaces quedan en inglés', () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, FALTAN_DOS);

    setLanguage('en', raiz);
    pintarAntesDeCrear(raiz, [
      { ...SELECCION_LISTA, texto: 'Saved selection' },
      { ...SUPERVISORES_FALTA, texto: 'Supervisors', enlace: { href: DESTINO_SUPERVISORES, texto: 'Go to Supervisors' } },
      { ...MENSAJE_FALTA, texto: 'Message for each segment', enlace: { href: DESTINO_CONFIGURACION, texto: 'Go to Settings' } },
    ]);

    expect(raiz.querySelector('h3')?.textContent?.trim()).toBe('Before creating');
    expect(raiz.textContent).toContain('Ready');
    expect(raiz.textContent).toContain('Missing');
    expect(enlaceA(raiz, DESTINO_CONFIGURACION).textContent?.trim()).toBe('Go to Settings');
    expect(raiz.textContent).not.toContain('Antes de crear');
    expect(raiz.textContent).not.toContain('Listo');
    expect(raiz.textContent).not.toContain('Falta');
  });

  it('con todo listo, el resumen de la lista también sale en inglés', () => {
    const raiz = montar();
    setLanguage('en', raiz);

    pintarAntesDeCrear(raiz, [
      { ...SELECCION_LISTA, texto: 'Saved selection' },
      { ...SUPERVISORES_LISTO, texto: 'Supervisors' },
      { ...MENSAJE_LISTO, texto: 'Message for each segment' },
    ]);

    expect(raiz.querySelector('summary')?.textContent?.trim()).toBe('Ready to create');
  });

  it('un anuncio en español no queda en la región viva al pasar a inglés y repintar', () => {
    const raiz = montar();
    pintarAntesDeCrear(raiz, FALTAN_DOS);
    pintarAntesDeCrear(raiz, [SELECCION_LISTA, SUPERVISORES_LISTO, MENSAJE_FALTA]);
    expect(region(raiz).textContent).toBe(ANUNCIO_SUPERVISORES);

    setLanguage('en', raiz);
    pintarAntesDeCrear(raiz, [
      { ...SELECCION_LISTA, texto: 'Saved selection' },
      { ...SUPERVISORES_LISTO, texto: 'Supervisors' },
      { ...MENSAJE_FALTA, texto: 'Message for each segment', enlace: { href: DESTINO_CONFIGURACION, texto: 'Go to Settings' } },
    ]);

    expect(region(raiz).textContent ?? '').not.toMatch(/Listo|Falta|Supervisores/);
  });
});

/**
 * The hooks of the common editor (interface rules §14.1, T-HI-F22): `decorarPieza`, `fijarAviso`, `fijarContadorExtra`,
 * `irAPieza` and `repintarPiezas`. The real markup of `EditorTexto.astro` is mounted; only the API is replaced.
 */
import { readFileSync } from 'node:fs';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { t } from '../../src/lib/i18n';
import {
  EVENTO_EXPRESION,
  montarEditor,
  type ControladorEditor,
  type DecoracionPieza,
  type OpcionesEditor,
  type PiezaDecorable,
} from '../../src/scripts/editor-texto';
import { marcadoDe } from './marcado-astro';

const api = vi.hoisted(() => {
  const variable = (nombre: string, etiqueta: string, tipo: string) => ({
    nombre,
    tipo,
    clave_nombre: null,
    origen: 'cartera',
    etiqueta,
    adicional: false,
    archivado: false,
    tema: 'persona',
  });
  const parametro = {
    nombre: 'n',
    clave_nombre: '',
    tipo: 'numero',
    obligatorio: true,
    por_defecto: null,
    acepta_variable: false,
    entero: true,
    minimo: 1,
    maximo: null,
    largo_minimo: null,
    largo_maximo: null,
    opciones: [],
    opciones_cerradas: false,
  };
  const funcion = (nombre: string, parametros: unknown[]) => ({
    nombre,
    familia: 'texto',
    clave_familia: '',
    clave_nombre: '',
    clave_descripcion: '',
    recibe: ['texto'],
    devuelve: 'texto',
    acepta_nulo: false,
    parametros,
  });
  return {
    catalogo: {
      contexto: {
        nombre: 'prueba.texto',
        clave_nombre: '',
        variables: [variable('titular', 'Titular', 'texto'), variable('documento', 'Documento', 'texto'), variable('deuda', 'Deuda', 'numero')],
        ejemplo: {},
        limite_largo: null,
        umbral_advertencia: null,
        variable_dias: '',
        segmentos: [],
        clave_alcance: null,
        admite_funciones: true,
      },
      contextos: [],
      funciones: [funcion('mayusculas', []), funcion('primeros', [parametro])],
      familias: ['texto'],
      patrones_fecha: [],
      marcas_fecha: [],
      limites: {},
    } as unknown,
    problemas: [] as unknown[],
    cota: null as number | null,
    sinCota: null as unknown,
    /** The nodes the preview brings back (a variable that came empty has `vacio: true`). */
    nodosVista: [] as unknown[],
    /** The requests the editor made to the server (validation and preview). */
    peticiones: 0,
  };
});

vi.mock('../../src/lib/api-texto-enriquecido', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/lib/api-texto-enriquecido')>()),
  obtenerCatalogo: async () => api.catalogo,
  validarTexto: async () => {
    api.peticiones += 1;
    return { problemas: api.problemas, cota: api.cota, sin_cota: api.sinCota };
  },
  previsualizarTexto: async () => {
    api.peticiones += 1;
    return { filas: [{ columnas: [{ largo: 10, nodos: api.nodosVista, problemas: [] }], excluida: null }] };
  },
}));

type Expr = { nodos: Array<Record<string, unknown>> };

const texto = (valor: string) => ({ tipo: 'texto', valor });
const variable = (nombre: string, funciones: unknown[] = []) => ({ tipo: 'variable', nombre, funciones });

/** «Hola [Titular], debes [Deuda]»: two pills at nodes 1 and 3. */
const BASE = (): Expr => ({ nodos: [texto('Hola '), variable('titular'), texto(', debes '), variable('deuda')] });

let raiz: HTMLElement;
let editor: ControladorEditor | null = null;

/** The test page's hook: numbers the pills in the order of the expression, from 1. */
function numerar(llamadas: PiezaDecorable[], inicial: Expr): (pieza: PiezaDecorable) => DecoracionPieza | null {
  return (pieza) => {
    llamadas.push(pieza);
    // The hook is first asked while the editor mounts, before there is a controller: until then the expression is the initial one.
    const k = ((editor?.expresion() as Expr | undefined) ?? inicial).nodos.slice(0, pieza.nodo + 1).filter((nodo) => nodo.tipo === 'variable').length;
    return {
      insignia: { texto: String(k), error: k > 2 },
      accesible: `Pieza ${k}: ${pieza.nombre}`,
      notasPanel: ['Nota de prueba uno', 'Nota de prueba dos'],
    };
  };
}

async function montar(
  expresion: Expr,
  decorarPieza?: (pieza: PiezaDecorable) => DecoracionPieza | null,
  medirLargo?: OpcionesEditor['medirLargo'],
  otras: Partial<OpcionesEditor> = {},
): Promise<ControladorEditor> {
  editor?.destruir();
  document.body.innerHTML = `<div id="host">${marcadoDe('../../src/components/EditorTexto.astro', 'editor-prueba')}</div>`;
  raiz = document.getElementById('editor-prueba')!;
  editor = await montarEditor(raiz, { contexto: 'prueba.texto', expresion: expresion as never, decorarPieza, medirLargo, ...otras });
  return editor;
}

/** The context's limit and warning threshold (the counter's level is measured against them). */
function limites(limite: number | null, umbral: number | null): void {
  const contexto = (api.catalogo as { contexto: { limite_largo: number | null; umbral_advertencia: number | null } }).contexto;
  contexto.limite_largo = limite;
  contexto.umbral_advertencia = umbral;
}

const pildoras = () => [...raiz.querySelectorAll<HTMLButtonElement>('[data-pieza]')];
const insignias = () => pildoras().map((p) => p.querySelector('[data-insignia]')?.textContent ?? null);
const abrirPanel = (indice: number) => pildoras()[indice].click();

/** Inserts «Documento» at the start of the first run, the way a person does it from the button. */
function insertarAlInicio(): void {
  const primero = raiz.querySelector<HTMLTextAreaElement>('[data-tramo="0"]')!;
  primero.setSelectionRange(0, 0);
  primero.focus();
  raiz.querySelector<HTMLButtonElement>('[data-agregar-variable]')!.click();
  const opcion = [...raiz.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.includes('Documento'))!;
  opcion.click();
}

beforeEach(() => {
  vi.stubGlobal('CSS', { supports: () => true, escape: (valor: string) => valor });
  Element.prototype.scrollIntoView = vi.fn();
  api.problemas = [];
  api.cota = null;
  api.sinCota = null;
  api.nodosVista = [];
  limites(null, null);
});

afterEach(() => {
  editor?.destruir();
  editor = null;
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('sin ganchos: el editor queda como hoy', () => {
  it('la píldora no lleva insignia ni nota, y su nombre es el de siempre', async () => {
    await montar(BASE());

    expect(raiz.querySelector('[data-insignia]')).toBeNull();
    expect(pildoras()[0].textContent).toBe('Titular');
    expect(pildoras()[0].getAttribute('aria-label')).toBe(
      `${t('editorTexto.pieza.variable', { variable: 'Titular' })}. ${t('editorTexto.pieza.abre')}`,
    );
    abrirPanel(0);
    expect(raiz.querySelector('[data-nota-panel]')).toBeNull();
    expect(raiz.querySelector('[data-agregar-funcion], #editor-prueba-agregar-funcion')).not.toBeNull();
  });

  it('el aviso existe desde el montaje, vacío y en una región viva cortés, sin role alert', async () => {
    await montar(BASE());

    const aviso = raiz.querySelector('[data-aviso]')!;
    expect(aviso.getAttribute('aria-live')).toBe('polite');
    expect(aviso.hasAttribute('role')).toBe(false);
    expect(aviso.childElementCount).toBe(0);
    expect(aviso.parentElement).toBe(raiz);
  });

  it('el aviso va entre la línea de piezas y la vista previa', async () => {
    await montar(BASE());

    const orden = [...raiz.children];
    const aviso = raiz.querySelector('[data-aviso]')!;
    expect(orden.indexOf(aviso)).toBeGreaterThan(orden.indexOf(raiz.querySelector('[data-linea]')!));
    expect(orden.indexOf(aviso)).toBeLessThan(orden.indexOf(raiz.querySelector('.editor-texto__vista')!));
  });

  it('sin contador extra no hay ni su marca ni el separador', async () => {
    await montar(BASE());

    expect(raiz.querySelector('[data-contador-extra]')).toBeNull();
    expect(raiz.querySelector('[data-contador-separador]')).toBeNull();
  });
});

describe('decorarPieza', () => {
  it('se llama una vez por cada píldora al montar, con su nodo, su nombre y sus funciones', async () => {
    const llamadas: PiezaDecorable[] = [];
    const expresion = { nodos: [texto('Hola '), variable('titular', [{ nombre: 'mayusculas', args: [] }]), texto(' '), variable('deuda')] };

    await montar(expresion, numerar(llamadas, expresion));

    expect(llamadas.map((l) => [l.nodo, l.nombre, l.funciones.length])).toEqual([
      [1, 'titular', 1],
      [3, 'deuda', 0],
    ]);
  });

  it('insertar una pieza delante vuelve a pedirlas todas, una vez cada una, y renumera las insignias en vivo', async () => {
    const llamadas: PiezaDecorable[] = [];
    await montar(BASE(), numerar(llamadas, BASE()));
    expect(insignias()).toEqual(['1', '2']);
    llamadas.length = 0;

    insertarAlInicio();

    expect(llamadas.map((l) => l.nombre).sort()).toEqual(['deuda', 'documento', 'titular']);
    expect(llamadas.map((l) => l.nodo).sort()).toEqual([0, 2, 4]);
    expect(insignias()).toEqual(['1', '2', '3']);
  });

  it('quitar una pieza la vuelve a pedir para las que quedan', async () => {
    const llamadas: PiezaDecorable[] = [];
    await montar(BASE(), numerar(llamadas, BASE()));
    llamadas.length = 0;

    pildoras()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));

    expect(llamadas.map((l) => [l.nombre, l.nodo])).toEqual([['deuda', 1]]);
    expect(insignias()).toEqual(['1']);
  });

  it('quitar o mover una función, y cambiar un parámetro, la piden de nuevo para todas', async () => {
    const llamadas: PiezaDecorable[] = [];
    const expresion = {
      nodos: [variable('titular', [{ nombre: 'mayusculas', args: [] }, { nombre: 'primeros', args: [3] }]), texto(' '), variable('deuda')],
    };
    await montar(expresion, numerar(llamadas, expresion));
    abrirPanel(0);

    llamadas.length = 0;
    raiz.querySelector<HTMLElement>('[data-foco="bajar-0"]')!.click();
    expect(llamadas.map((l) => l.nombre).sort()).toEqual(['deuda', 'titular']);
    expect(llamadas.find((l) => l.nombre === 'titular')!.funciones.map((f) => f.nombre)).toEqual(['primeros', 'mayusculas']);

    llamadas.length = 0;
    const entrada = raiz.querySelector<HTMLInputElement>('[data-control-parametro="0:n"]')!;
    entrada.value = '5';
    entrada.dispatchEvent(new Event('input', { bubbles: true }));
    expect(llamadas.map((l) => l.nombre).sort()).toEqual(['deuda', 'titular']);

    llamadas.length = 0;
    raiz.querySelector<HTMLElement>('[data-foco="quitar-0"]')!.click();
    expect(llamadas.map((l) => l.nombre).sort()).toEqual(['deuda', 'titular']);
    expect(llamadas.find((l) => l.nombre === 'titular')!.funciones).toHaveLength(1);
  });

  it('escribir en un tramo también las pide de nuevo: el índice del nodo cambia cuando un tramo vacío se llena', async () => {
    const llamadas: PiezaDecorable[] = [];
    const expresion = { nodos: [variable('titular'), variable('deuda')] };
    await montar(expresion, numerar(llamadas, expresion));
    llamadas.length = 0;

    const tramo = raiz.querySelector<HTMLTextAreaElement>('[data-tramo="2"]')!;
    tramo.value = ' y ';
    tramo.dispatchEvent(new Event('input', { bubbles: true }));

    expect(llamadas.map((l) => [l.nombre, l.nodo])).toEqual([
      ['titular', 0],
      ['deuda', 2],
    ]);
  });

  it('con null, o con una decoración que no trae un campo, esa parte queda como sin gancho', async () => {
    await montar(BASE(), () => null);
    expect(raiz.querySelector('[data-insignia]')).toBeNull();
    expect(pildoras()[0].textContent).toBe('Titular');
    expect(pildoras()[0].getAttribute('aria-label')).toContain(t('editorTexto.pieza.variable', { variable: 'Titular' }));
    abrirPanel(0);
    expect(raiz.querySelector('[data-nota-panel]')).toBeNull();
    editor!.destruir();

    await montar(BASE(), () => ({ insignia: { texto: 'x' } }));
    expect(insignias()).toEqual(['x', 'x']);
    expect(pildoras()[0].getAttribute('aria-label')).toContain(t('editorTexto.pieza.variable', { variable: 'Titular' }));
    abrirPanel(0);
    expect(raiz.querySelector('[data-nota-panel]')).toBeNull();
  });

  it('nunca cambia la expresión ni los problemas: con y sin gancho, la misma edición deja lo mismo', async () => {
    api.problemas = [{ codigo: 'variable_desconocida', detalle: 'd', ubicacion: { nodo: 1 } }];
    const sin = await montar(BASE());
    insertarAlInicio();
    await vi.waitFor(() => expect(sin.estado().problemas.length).toBeGreaterThan(0), { timeout: 2000 });
    const esperado = { expresion: sin.expresion(), problemas: sin.estado().problemas };
    sin.destruir();

    const llamadas: PiezaDecorable[] = [];
    const con = await montar(BASE(), numerar(llamadas, BASE()));
    insertarAlInicio();
    await vi.waitFor(() => expect(con.estado().problemas.length).toBeGreaterThan(0), { timeout: 2000 });

    expect({ expresion: con.expresion(), problemas: con.estado().problemas }).toEqual(esperado);
  });

  it('la insignia va dentro de la píldora, después del nombre y fuera del elemento que lo recorta, aria-hidden y mono', async () => {
    await montar(BASE(), () => ({ nombre: 'Nombre de prueba demasiado largo para caber', insignia: { texto: '7' } }));

    const pieza = pildoras()[0];
    const insignia = pieza.querySelector<HTMLElement>('[data-insignia]')!;
    const recorte = pieza.querySelector('.editor-texto__piezaTexto')!;
    expect(recorte.textContent).toBe('Nombre de prueba demasiado largo para caber');
    expect(recorte.contains(insignia)).toBe(false);
    expect(recorte.nextElementSibling).toBe(insignia);
    expect(insignia.textContent).toBe('7');
    expect(insignia.getAttribute('aria-hidden')).toBe('true');
    expect(insignia.classList.contains('mono')).toBe(true);
    expect(insignia.classList.contains('editor-texto__insignia--error')).toBe(false);
  });

  it('con error la insignia toma la clase del color de error', async () => {
    await montar(BASE(), () => ({ insignia: { texto: '1', error: true } }));

    expect(raiz.querySelector('[data-insignia]')!.classList.contains('editor-texto__insignia--error')).toBe(true);
  });

  it('accesible reemplaza el nombre que arma el editor y conserva el problema y «Abre sus funciones»', async () => {
    api.problemas = [{ codigo: 'variable_desconocida', detalle: 'd', ubicacion: { nodo: 1 } }];
    await montar(BASE(), (pieza) => ({ accesible: `Pieza: ${pieza.nombre}` }));
    expect(pildoras()[0].getAttribute('aria-label')).toBe(`Pieza: titular. ${t('editorTexto.pieza.abre')}`);

    await vi.waitFor(() => expect(pildoras()[0].getAttribute('aria-label')).toContain(t('editorTexto.pieza.conProblema')), { timeout: 2000 });
    expect(pildoras()[0].getAttribute('aria-label')).toBe(
      `Pieza: titular${t('editorTexto.pieza.conProblema')}. ${t('editorTexto.pieza.abre')}`,
    );
  });

  it('notasPanel: una línea .field__hint por nota, en orden, bajo el encabezado y antes de las funciones', async () => {
    const expresion = { nodos: [variable('titular', [{ nombre: 'mayusculas', args: [] }])] };
    await montar(expresion, numerar([], expresion));

    abrirPanel(0);

    const notas = [...raiz.querySelectorAll<HTMLElement>('[data-nota-panel]')];
    expect(notas.map((n) => n.textContent)).toEqual(['Nota de prueba uno', 'Nota de prueba dos']);
    expect(notas.every((n) => n.classList.contains('field__hint'))).toBe(true);
    const cuerpo = raiz.querySelector('.editor-texto__panelCuerpo')!;
    const cadena = raiz.querySelector('.editor-texto__cadena')!;
    expect(notas[0].compareDocumentPosition(cadena) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(raiz.querySelector('.editor-texto__panelCabeza')!.compareDocumentPosition(notas[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(cuerpo.contains(notas[0])).toBe(true);
  });

  it('sinFunciones: el panel de esa pieza no ofrece funciones y trae el texto con su enlace; las demás siguen normales', async () => {
    const expresion = {
      nodos: [variable('titular', [{ nombre: 'mayusculas', args: [] }]), texto(' '), variable('documento')],
    };
    await montar(expresion, (pieza) =>
      pieza.nombre === 'titular'
        ? { sinFunciones: { texto: 'Esta pieza no lleva funciones.', enlace: { texto: 'Ir a la prueba', href: '/pruebas/editor-texto' } } }
        : null,
    );

    abrirPanel(0);
    expect(raiz.querySelector('#editor-prueba-agregar-funcion')).toBeNull();
    expect(raiz.querySelector('.editor-texto__cadena')).toBeNull();
    expect(raiz.querySelector('[data-sin-funciones]')!.textContent).toBe('Esta pieza no lleva funciones.');
    const enlace = raiz.querySelector<HTMLAnchorElement>('.editor-texto__panel a')!;
    expect(enlace.getAttribute('href')).toBe('/pruebas/editor-texto');
    expect(enlace.classList.contains('btn--sm')).toBe(true);
    expect(enlace.textContent).toBe('Ir a la prueba');
    expect(enlace.querySelector('[data-icono-prueba="square-pen"]')).not.toBeNull();

    abrirPanel(0);
    abrirPanel(1);
    expect(raiz.querySelector('#editor-prueba-agregar-funcion')).not.toBeNull();
    expect(raiz.querySelector('[data-sin-funciones]')).toBeNull();
  });
});

describe('repintarPiezas', () => {
  it('vuelve a pedir todas las píldoras sin cambiar la expresión y sin emitir el evento', async () => {
    let etapa = 'a';
    const llamadas: PiezaDecorable[] = [];
    const ctl = await montar(BASE(), (pieza) => {
      llamadas.push(pieza);
      return { insignia: { texto: `${etapa}${pieza.nodo}` } };
    });
    const antes = ctl.expresion();
    const eventos = vi.fn();
    raiz.addEventListener(EVENTO_EXPRESION, eventos);
    llamadas.length = 0;
    etapa = 'b';

    ctl.repintarPiezas();

    expect(llamadas.map((l) => l.nombre)).toEqual(['titular', 'deuda']);
    expect(insignias()).toEqual(['b1', 'b3']);
    expect(ctl.expresion()).toEqual(antes);
    expect(eventos).not.toHaveBeenCalled();
  });

  it('rehace el panel abierto: sus notas siguen lo que la página dice ahora', async () => {
    let nota = 'antes';
    const ctl = await montar(BASE(), () => ({ notasPanel: [nota] }));
    abrirPanel(0);
    nota = 'después';

    ctl.repintarPiezas();

    expect([...raiz.querySelectorAll('[data-nota-panel]')].map((n) => n.textContent)).toEqual(['después']);
  });
});

describe('fijarAviso', () => {
  it('hint: un p.field__hint con el texto', async () => {
    const ctl = await montar(BASE());

    ctl.fijarAviso({ texto: 'Una pista', nivel: 'hint' });

    const aviso = raiz.querySelector('[data-aviso]')!;
    expect(aviso.querySelector('p.field__hint')!.textContent).toBe('Una pista');
    expect(aviso.hasAttribute('role')).toBe(false);
  });

  it('warning: un .notice--warning con el icono triangle-alert y el texto, sin role alert', async () => {
    const ctl = await montar(BASE());

    ctl.fijarAviso({ texto: 'Un aviso', nivel: 'warning' });

    const aviso = raiz.querySelector('[data-aviso]')!;
    const nota = aviso.querySelector('.notice--warning')!;
    expect(nota.querySelector('svg[data-icono-prueba="triangle-alert"]')).not.toBeNull();
    expect(nota.textContent).toBe('Un aviso');
    expect(aviso.hasAttribute('role')).toBe(false);
    expect(nota.hasAttribute('role')).toBe(false);
  });

  it('null lo vacía, y el editor nunca lo vacía solo: sigue al editar, al repintar y al cambiar de idioma', async () => {
    const ctl = await montar(BASE(), () => null);
    ctl.fijarAviso({ texto: 'Un aviso', nivel: 'warning' });

    insertarAlInicio();
    ctl.repintarPiezas();
    document.dispatchEvent(new Event('languagechange'));
    expect(raiz.querySelector('[data-aviso]')!.textContent).toBe('Un aviso');

    ctl.fijarAviso(null);
    expect(raiz.querySelector('[data-aviso]')!.childElementCount).toBe(0);
  });
});

describe('fijarContadorExtra', () => {
  const largo = () => raiz.querySelector('[data-largo-texto]')!.parentElement!;

  it('va en la línea del contador, después de él y con un · entre los dos; null lo quita con su ·', async () => {
    const ctl = await montar(BASE());

    ctl.fijarContadorExtra({ texto: '3 / 5 macros', error: false });

    const hijos = [...largo().children];
    const extra = largo().querySelector('[data-contador-extra]')!;
    expect(extra.textContent).toBe('3 / 5 macros');
    expect(hijos.indexOf(extra)).toBeGreaterThan(hijos.indexOf(raiz.querySelector('[data-largo-texto]')!));
    expect(extra.previousElementSibling!.textContent).toBe('·');
    expect(extra.querySelector('.tag--error')).toBeNull();
    expect(extra.classList.contains('editor-texto__largo--error')).toBe(false);

    ctl.fijarContadorExtra(null);
    expect(largo().querySelector('[data-contador-extra]')).toBeNull();
    expect(largo().textContent).not.toContain('·');
  });

  it('en error: color de error sin caja y el tag «Pasa el tope»', async () => {
    const ctl = await montar(BASE());

    ctl.fijarContadorExtra({ texto: '6 / 5 macros', error: true });

    const extra = largo().querySelector('[data-contador-extra]')!;
    expect(extra.classList.contains('editor-texto__largo--error')).toBe(true);
    expect(extra.querySelector('.tag.tag--error')!.textContent).toBe(t('editorTexto.largo.pasa'));
  });

  it('se anuncia una sola vez al pasar a error: no en cada llamada mientras sigue en error, ni al volver a false', async () => {
    const ctl = await montar(BASE());
    const anuncio = raiz.querySelector('[data-largo-anuncio]')!;

    ctl.fijarContadorExtra({ texto: '5 / 5 macros', error: false });
    expect(anuncio.textContent).toBe('');

    ctl.fijarContadorExtra({ texto: '6 / 5 macros', error: true });
    expect(anuncio.textContent).toContain('6 / 5 macros');
    expect(anuncio.textContent).toContain(t('editorTexto.largo.pasa'));

    anuncio.textContent = '';
    ctl.fijarContadorExtra({ texto: '7 / 5 macros', error: true });
    expect(anuncio.textContent).toBe('');

    ctl.fijarContadorExtra({ texto: '5 / 5 macros', error: false });
    expect(anuncio.textContent).toBe('');

    ctl.fijarContadorExtra({ texto: '6 / 5 macros', error: true });
    expect(anuncio.textContent).toContain('6 / 5 macros');
  });

  it('un contador que nace en error también se anuncia', async () => {
    const ctl = await montar(BASE());

    ctl.fijarContadorExtra({ texto: '6 / 5 macros', error: true });

    expect(raiz.querySelector('[data-largo-anuncio]')!.textContent).toContain('6 / 5 macros');
  });
});

describe('irAPieza', () => {
  it('deja el foco en la píldora del nodo sin abrir su panel; Enter, después, lo abre', async () => {
    const ctl = await montar(BASE());

    ctl.irAPieza(3);

    expect(document.activeElement).toBe(pildoras()[1]);
    expect(pildoras()[1].getAttribute('aria-expanded')).toBe('false');
    expect(raiz.querySelector('.editor-texto__panel')).toBeNull();
    // A key press on a button is a click (the browser does it; jsdom does not).
    (document.activeElement as HTMLElement).click();
    expect(raiz.querySelector('.editor-texto__panel')).not.toBeNull();
  });

  it('un tramo de texto o un índice fuera de rango no hacen nada ni lanzan error', async () => {
    const ctl = await montar(BASE());
    pildoras()[0].focus();

    expect(() => ctl.irAPieza(0)).not.toThrow();
    expect(() => ctl.irAPieza(99)).not.toThrow();
    expect(() => ctl.irAPieza(-1)).not.toThrow();

    expect(document.activeElement).toBe(pildoras()[0]);
  });
});

describe('medirLargo', () => {
  const contador = () => raiz.querySelector('[data-largo-texto]')!;
  const nivel = () => raiz.querySelector<HTMLElement>('[data-largo-nivel]')!;
  const anuncio = () => raiz.querySelector('[data-largo-anuncio]')!.textContent;

  let pintados = 0;
  /** The page's hook: counts each time the editor paints the counter and answers `valor()`. */
  const medidor = (valor: () => number | null): OpcionesEditor['medirLargo'] => () => {
    pintados += 1;
    return valor();
  };
  /** Mounts and waits for the first paint of the counter, which comes with the first preview. */
  async function montarMedido(medirLargo: OpcionesEditor['medirLargo']): Promise<ControladorEditor> {
    pintados = 0;
    const ctl = await montar(BASE(), undefined, medirLargo);
    await vi.waitFor(() => expect(contador().textContent).not.toBe(''), { timeout: 2000 });
    return ctl;
  }
  /** Types in the first run: the preview comes back and the counter is painted again. */
  async function pintarDeNuevo(): Promise<void> {
    const antes = pintados;
    const tramo = raiz.querySelector<HTMLTextAreaElement>('[data-tramo="0"]')!;
    tramo.value += 'x';
    tramo.dispatchEvent(new Event('input', { bubbles: true }));
    await vi.waitFor(() => expect(pintados).toBeGreaterThan(antes), { timeout: 2000 });
  }

  it('sin la opción, o con null, el contador es el de la vista previa: con «· hasta» y con la nota de sin_cota', async () => {
    limites(100, 80);
    api.cota = 40;
    await montarMedido(undefined);
    const textoSin = contador().textContent;
    expect(textoSin).toBe(`${t('editorTexto.largo.deTope', { n: 10, tope: 100 })} ${t('editorTexto.largo.hasta', { maximo: 40 })}`);

    await montarMedido(medidor(() => null));
    expect(contador().textContent).toBe(textoSin);

    api.cota = null;
    api.sinCota = { codigo: 'funcion_desconocida', detalle: {} };
    await montarMedido(medidor(() => null));
    expect(contador().textContent).toContain(t('editorTexto.largo.sinCota', { motivo: '@' }).split('@')[0]);
  });

  it('con un número, el texto es «{n} / {tope} caracteres» sin «· hasta» ni la nota de sin_cota, aunque la vista previa los traiga', async () => {
    limites(100, 80);
    api.cota = 150;
    await montarMedido(medidor(() => 26));
    expect(contador().textContent).toBe(t('editorTexto.largo.deTope', { n: 26, tope: 100 }));
    expect(nivel().hidden).toBe(true);

    api.cota = null;
    api.sinCota = { codigo: 'funcion_desconocida', detalle: {} };
    await montarMedido(medidor(() => 26));
    expect(contador().textContent).toBe(t('editorTexto.largo.deTope', { n: 26, tope: 100 }));
  });

  it('el nivel sale de ese número contra el límite y el umbral, no del máximo de la vista previa: cerca y excedido, con su color y su tag', async () => {
    limites(100, 80);
    api.cota = 150;
    let medido = 50;
    await montarMedido(medidor(() => medido));
    expect(nivel().hidden).toBe(true);
    expect(contador().classList.contains('editor-texto__largo--error')).toBe(false);

    medido = 90;
    await pintarDeNuevo();
    expect(nivel().textContent).toBe(t('editorTexto.largo.cerca'));
    expect(nivel().classList.contains('tag--advertencia')).toBe(true);

    medido = 101;
    await pintarDeNuevo();
    expect(nivel().textContent).toBe(t('editorTexto.largo.pasa'));
    expect(nivel().classList.contains('tag--error')).toBe(true);
    expect(contador().classList.contains('editor-texto__largo--error')).toBe(true);
    expect(contador().textContent).toBe(t('editorTexto.largo.deTope', { n: 101, tope: 100 }));
  });

  it('anuncia una vez al cruzar el umbral y una vez al cruzar el tope, y no en cada pintado', async () => {
    limites(100, 80);
    let medido = 50;
    await montarMedido(medidor(() => medido));
    expect(anuncio()).toBe('');

    medido = 90;
    await pintarDeNuevo();
    expect(anuncio()).toBe(t('editorTexto.largo.cerca'));

    raiz.querySelector('[data-largo-anuncio]')!.textContent = '';
    medido = 95;
    await pintarDeNuevo();
    expect(anuncio()).toBe('');

    medido = 120;
    await pintarDeNuevo();
    expect(anuncio()).toBe(t('editorTexto.largo.pasa'));
  });

  it('se pide en cada pintado del contador con la expresión, y la vista previa y estado().largo no cambian', async () => {
    limites(100, 80);
    const pedidas: unknown[] = [];
    const ctl = await montarMedido((expresion) => {
      pintados += 1;
      pedidas.push(expresion);
      return 7;
    });
    const hasta = pedidas.length;
    expect(hasta).toBeGreaterThan(0);
    expect((pedidas[0] as Expr).nodos).toHaveLength(4);

    await pintarDeNuevo();

    expect(pedidas.length).toBeGreaterThan(hasta);
    expect(ctl.estado().largo.actual).toBe(10);
  });
});

describe('medirLargo repinta al escribir', () => {
  const contador = () => raiz.querySelector('[data-largo-texto]')!;
  const nivel = () => raiz.querySelector<HTMLElement>('[data-largo-nivel]')!;
  const anuncio = () => raiz.querySelector('[data-largo-anuncio]')!;
  let medido: number | null = 50;
  let llamadas = 0;
  const medir: OpcionesEditor['medirLargo'] = () => {
    llamadas += 1;
    return medido;
  };
  /** Mounts and waits for the first preview, so what follows is a change of the analyst and not the first paint. */
  async function montarYEsperar(medirLargo: OpcionesEditor['medirLargo']): Promise<ControladorEditor> {
    limites(100, 80);
    medido = 50;
    llamadas = 0;
    const ctl = await montar(BASE(), undefined, medirLargo);
    await vi.waitFor(() => expect(contador().textContent).not.toBe(''), { timeout: 2000 });
    return ctl;
  }
  /** One key in the first run, and nothing else: the check that follows is in the same tick, before any preview. */
  function teclear(): void {
    const tramo = raiz.querySelector<HTMLTextAreaElement>('[data-tramo="0"]')!;
    tramo.value += 'x';
    tramo.dispatchEvent(new Event('input', { bubbles: true }));
  }

  it('el contador cambia en la misma tecla, sin esperar la vista previa: texto, nivel y tag', async () => {
    await montarYEsperar(medir);
    expect(contador().textContent).toBe(t('editorTexto.largo.deTope', { n: 50, tope: 100 }));

    medido = 90;
    teclear();

    expect(contador().textContent).toBe(t('editorTexto.largo.deTope', { n: 90, tope: 100 }));
    expect(nivel().hidden).toBe(false);
    expect(nivel().textContent).toBe(t('editorTexto.largo.cerca'));
  });

  it('los anuncios son solo al cruzar el umbral o el tope, no en cada tecla', async () => {
    await montarYEsperar(medir);

    medido = 90;
    teclear();
    expect(anuncio().textContent).toBe(t('editorTexto.largo.cerca'));

    anuncio().textContent = '';
    medido = 91;
    teclear();
    medido = 95;
    teclear();
    expect(anuncio().textContent, 'otra tecla en el mismo nivel no anuncia').toBe('');

    medido = 101;
    teclear();
    expect(anuncio().textContent).toBe(t('editorTexto.largo.pasa'));
  });

  it('se llama en cada cambio de la expresión: escribir, quitar una pieza, mover una función y fijar la expresión', async () => {
    const ctl = await montarYEsperar(medir);

    let antes = llamadas;
    teclear();
    expect(llamadas, 'escribir').toBeGreaterThan(antes);

    antes = llamadas;
    pildoras()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
    expect(llamadas, 'quitar una pieza').toBeGreaterThan(antes);

    ctl.fijarExpresion({ nodos: [variable('titular', [{ nombre: 'mayusculas', args: [] }, { nombre: 'primeros', args: [3] }])] } as never);
    abrirPanel(0);
    antes = llamadas;
    raiz.querySelector<HTMLElement>('[data-foco="bajar-0"]')!.click();
    expect(llamadas, 'mover una función').toBeGreaterThan(antes);

    antes = llamadas;
    ctl.fijarExpresion(BASE() as never);
    expect(llamadas, 'fijar la expresión').toBeGreaterThan(antes);
  });

  it('con null, o sin la opción, la tecla no cambia el contador: sigue siendo el de la vista previa', async () => {
    await montarYEsperar(undefined);
    const antes = contador().textContent;
    teclear();
    expect(contador().textContent).toBe(antes);

    await montarYEsperar(() => null);
    const antesNulo = contador().textContent;
    teclear();
    expect(contador().textContent).toBe(antesNulo);
  });
});

describe('los contadores a 360 px', () => {
  const css = readFileSync('src/styles/editor-texto.css', 'utf8').replace(/\r\n/g, '\n');
  /** The body of the `@media (max-width: 47.99rem)` block that mentions the extra counter. */
  const bloque = () => {
    const m = /@media \(max-width: 47\.99rem\) \{([\s\S]*?)\n\}/.exec(css.slice(css.indexOf('.editor-texto__largo')));
    return m?.[1] ?? '';
  };

  it('bajo 48rem, el separador no se ve y el contador extra va en su propia línea', () => {
    const regla = bloque();

    expect(regla).toMatch(/\[data-contador-separador\][^{]*\{[^}]*display:\s*none/);
    expect(regla).toMatch(/\[data-contador-extra\][^{]*\{[^}]*flex-basis:\s*100%/);
  });

  it('el separador es aria-hidden y el contador extra no lleva clase de apilado fuera del bloque', async () => {
    await montar(BASE()).then((ctl) => ctl.fijarContadorExtra({ texto: 'Extra 3', error: false }));

    expect(raiz.querySelector('[data-contador-separador]')!.getAttribute('aria-hidden')).toBe('true');
    // Outside the block nothing changes (1280): the extra counter has no basis of its own.
    expect(css.replace(bloque(), '')).not.toMatch(/\[data-contador-extra\][^{]*\{[^}]*flex-basis/);
  });
});

// ---- Ronda 3 (§14.1, T-HI-F22): lo que salió de usar los ganchos en WhatsMKT --------------------------------------------

const NOMBRE_LARGO = 'Nombre de prueba demasiado largo para caber';
const MAYUSCULAS = { nombre: 'mayusculas', args: [] };
const unaFuncion = { nodos: [variable('titular', [MAYUSCULAS])] };

const tituloDelPanel = () => raiz.querySelector('#editor-prueba-panel-titulo')!.textContent;
const cerrarDelPanel = () => raiz.querySelector<HTMLElement>('[data-foco="cerrar"]')!;
const cadenaDelPanel = () => raiz.querySelector('.editor-texto__cadena')!;
const sleep = (ms: number) => new Promise((resolver) => setTimeout(resolver, ms));

describe('decoracion.nombre en el panel, entero (criterios 45 y 46)', () => {
  it('el título, «Cerrar» (nombre accesible y title) y la lista de funciones dicen el nombre entero, sin el recorte de la píldora', async () => {
    await montar(unaFuncion, () => ({ nombre: NOMBRE_LARGO }));

    abrirPanel(0);

    expect(tituloDelPanel()).toBe(NOMBRE_LARGO);
    const cerrar = t('editorTexto.panel.cerrar', { variable: NOMBRE_LARGO });
    expect(cerrarDelPanel().getAttribute('aria-label')).toBe(cerrar);
    expect(cerrarDelPanel().title).toBe(cerrar);
    expect(cadenaDelPanel().getAttribute('aria-label')).toBe(t('editorTexto.panel.cadena', { variable: NOMBRE_LARGO }));
  });

  it('la misma variable más de una vez: el nombre de la página con su «(2.ª vez)»', async () => {
    await montar({ nodos: [variable('titular'), texto(' '), variable('titular')] }, () => ({ nombre: NOMBRE_LARGO }));

    abrirPanel(1);

    expect(tituloDelPanel()).toBe(t('editorTexto.panel.vez', { variable: NOMBRE_LARGO, n: 2 }));
  });

  it('sin nombre, o con null, el título, «Cerrar» y la lista usan la etiqueta del catálogo, como hoy', async () => {
    for (const decorar of [undefined, () => null, () => ({ insignia: { texto: '1' } })]) {
      await montar(unaFuncion, decorar);
      abrirPanel(0);

      expect(tituloDelPanel()).toBe('Titular');
      expect(cerrarDelPanel().getAttribute('aria-label')).toBe(t('editorTexto.panel.cerrar', { variable: 'Titular' }));
      expect(cadenaDelPanel().getAttribute('aria-label')).toBe(t('editorTexto.panel.cadena', { variable: 'Titular' }));
    }
  });

  it('la píldora y su panel nunca se llaman distinto: si la página cambia el nombre al editar, el panel abierto lo sigue', async () => {
    let etapa = 'uno';
    await montar({ nodos: [variable('titular', [MAYUSCULAS]), texto(' fin')] }, () => ({ nombre: `Nombre ${etapa}` }));
    abrirPanel(0);
    expect(tituloDelPanel()).toBe('Nombre uno');

    etapa = 'dos';
    const tramo = raiz.querySelector<HTMLTextAreaElement>('[data-tramo="2"]')!;
    tramo.value += 'x';
    tramo.dispatchEvent(new Event('input', { bubbles: true }));

    expect(pildoras()[0].textContent).toContain('Nombre dos');
    expect(tituloDelPanel()).toBe('Nombre dos');
    expect(cerrarDelPanel().getAttribute('aria-label')).toBe(t('editorTexto.panel.cerrar', { variable: 'Nombre dos' }));
    expect(cadenaDelPanel().getAttribute('aria-label')).toBe(t('editorTexto.panel.cadena', { variable: 'Nombre dos' }));
  });
});

describe('admiteObligatoria (criterios 47 y 48)', () => {
  const marcada = () => ({
    nodos: [{ ...variable('titular', [MAYUSCULAS, { nombre: 'primeros', args: [3] }]), obligatoria: true }, texto(' '), variable('documento')],
  });
  const marcas = () => raiz.querySelectorAll('[data-foco="obligatoria"], #editor-prueba-obligatoria-hint').length;

  it('con false, ningún panel tiene la casilla ni su hint, y el resto del panel sigue igual', async () => {
    await montar(marcada(), undefined, undefined, { admiteObligatoria: false });

    for (const indice of [0, 1]) {
      abrirPanel(indice);
      expect(marcas(), `panel ${indice}`).toBe(0);
      expect(raiz.querySelector('#editor-prueba-agregar-funcion'), `panel ${indice}`).not.toBeNull();
      expect(raiz.querySelector('[data-resultado-pieza]'), `panel ${indice}`).not.toBeNull();
      expect(raiz.querySelector('[data-foco="quitar-variable"]'), `panel ${indice}`).not.toBeNull();
    }
  });

  it('sin la opción, o con true, la casilla y su hint siguen como hoy', async () => {
    for (const otras of [{}, { admiteObligatoria: true }]) {
      await montar(marcada(), undefined, undefined, otras);
      abrirPanel(0);

      expect(raiz.querySelector<HTMLInputElement>('[data-foco="obligatoria"]')!.checked).toBe(true);
      expect(raiz.querySelector('#editor-prueba-obligatoria-hint')).not.toBeNull();
    }
  });

  it('con false, la pieza que venía marcada conserva obligatoria al montar y tras mover, quitar o agregar una función; la nueva entra sin marcar', async () => {
    const ctl = await montar(marcada(), undefined, undefined, { admiteObligatoria: false });
    const primera = () => (ctl.expresion() as Expr).nodos[0];
    expect(primera().obligatoria, 'al montar').toBe(true);

    abrirPanel(0);
    raiz.querySelector<HTMLElement>('[data-foco="bajar-0"]')!.click();
    expect(primera().obligatoria, 'tras mover').toBe(true);

    raiz.querySelector<HTMLElement>('[data-foco="quitar-0"]')!.click();
    expect(primera().obligatoria, 'tras quitar').toBe(true);

    raiz.querySelector<HTMLElement>('#editor-prueba-agregar-funcion')!.click();
    raiz.querySelector<HTMLElement>('[role="option"]')!.click();
    expect(primera().obligatoria, 'tras agregar').toBe(true);
    expect(primera().funciones).toHaveLength(2);

    insertarAlInicio();
    const nueva = (ctl.expresion() as Expr).nodos[0];
    expect(nueva.nombre).toBe('documento');
    expect(nueva.obligatoria).toBeUndefined();
  });
});

describe('piezaAlInsertar (criterios 49 a 52)', () => {
  const NODO = { tipo: 'variable', nombre: 'titular', funciones: [MAYUSCULAS], obligatoria: true };
  const SIN_TITULAR = (): Expr => ({ nodos: [texto('Hola '), variable('deuda')] });
  let elegidas: string[] = [];
  const gancho: OpcionesEditor['piezaAlInsertar'] = (nombre) => {
    elegidas.push(nombre);
    return nombre === 'documento' ? (NODO as never) : null;
  };
  /** The events of the expression: how many and the expression each one carried. */
  function escuchar(): Expr[] {
    const eventos: Expr[] = [];
    raiz.addEventListener(EVENTO_EXPRESION, (evento) => eventos.push((evento as CustomEvent).detail.expresion));
    return eventos;
  }
  /** Types `[@` and then what filters the search, in the first run; leaves the caret at the end of the run. */
  function teclearDisparador(consulta: string): HTMLTextAreaElement {
    const area = raiz.querySelector<HTMLTextAreaElement>('[data-tramo="0"]')!;
    area.focus();
    for (const valor of ['[@', `[@${consulta}`]) {
      area.value = valor;
      area.setSelectionRange(valor.length, valor.length);
      area.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return area;
  }
  const enter = (area: HTMLElement) => area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));

  beforeEach(() => {
    elegidas = [];
  });

  it('con el botón: se llama una vez con el nombre elegido y entra el nodo entero, con un solo evento que ya lo trae', async () => {
    const ctl = await montar(SIN_TITULAR(), undefined, undefined, { piezaAlInsertar: gancho });
    const eventos = escuchar();

    insertarAlInicio();

    expect(elegidas).toEqual(['documento']);
    expect(eventos).toHaveLength(1);
    expect(eventos[0].nodos[0]).toEqual(NODO);
    expect((ctl.expresion() as Expr).nodos[0]).toEqual(NODO);
  });

  it('la píldora, el panel y el anuncio hablan de la variable que entró, no de la elegida', async () => {
    await montar(SIN_TITULAR(), undefined, undefined, { piezaAlInsertar: gancho });

    insertarAlInicio();

    expect(pildoras()[0].textContent).toContain('Titular');
    expect(pildoras()[0].textContent).not.toContain('Documento');
    expect(tituloDelPanel()).toBe('Titular');
    expect(raiz.querySelector('[data-disparador-anuncio]')!.textContent).toBe(t('editorTexto.disparador.insertada', { variable: 'Titular' }));
  });

  it('con [@: lo tecleado para buscar desaparece, entra el nodo entero con un solo evento y el cursor queda después de la pieza', async () => {
    const ctl = await montar(SIN_TITULAR(), undefined, undefined, { piezaAlInsertar: gancho });
    const area = teclearDisparador('docu');
    const eventos = escuchar();

    enter(area);

    expect(elegidas).toEqual(['documento']);
    expect(eventos).toHaveLength(1);
    expect(eventos[0].nodos[0]).toEqual(NODO);
    expect((ctl.expresion() as Expr).nodos).toEqual([NODO, variable('deuda')]);
    expect(raiz.querySelector<HTMLTextAreaElement>('[data-tramo="0"]')!.value).toBe('');
    expect(document.activeElement).toBe(raiz.querySelector('[data-tramo="2"]'));
    expect(raiz.querySelector('.editor-texto__panel')).toBeNull();
  });

  it('con null, o sin la opción, entra la variable elegida, sin funciones y sin marcar, como hoy', async () => {
    for (const otras of [{ piezaAlInsertar: () => null }, {}]) {
      const ctl = await montar(SIN_TITULAR(), undefined, undefined, otras);
      const eventos = escuchar();

      insertarAlInicio();

      expect(eventos).toHaveLength(1);
      expect((ctl.expresion() as Expr).nodos[0]).toEqual({ tipo: 'variable', nombre: 'documento', funciones: [] });
      expect(pildoras()[0].textContent).toContain('Documento');
    }
  });
});

describe('sinFunciones por pieza (criterios 53 a 55)', () => {
  const PALABRAS = { texto: 'Esta pieza no lleva funciones.', enlace: { texto: 'Ir a la prueba', href: '/pruebas/editor-texto' } };
  const soloDocumento =
    (decoracion: DecoracionPieza) =>
    (pieza: PiezaDecorable): DecoracionPieza | null =>
      pieza.nombre === 'documento' ? decoracion : null;

  it('el panel solo trae su encabezado, las notas, el texto, el enlace y «Quitar variable»; las demás píldoras siguen con su panel', async () => {
    await montar(
      { nodos: [variable('documento'), texto(' '), variable('titular')] },
      soloDocumento({ notasPanel: ['Una nota'], sinFunciones: PALABRAS }),
    );

    abrirPanel(0);
    const panel = raiz.querySelector('.editor-texto__panel')!;

    for (const ausente of [
      '#editor-prueba-agregar-funcion',
      '.editor-texto__cadena',
      '[data-foco="obligatoria"]',
      '#editor-prueba-obligatoria-hint',
      '.editor-texto__resultadoPieza',
      '[data-resultado-pieza]',
    ]) {
      expect(panel.querySelector(ausente), ausente).toBeNull();
    }
    expect(panel.textContent).not.toContain(t('editorTexto.panel.resultado'));
    expect(panel.textContent).not.toContain(t('editorTexto.panel.obligatoria'));
    expect(panel.querySelector('[data-nota-panel]')!.textContent).toBe('Una nota');
    expect(panel.querySelector('[data-sin-funciones]')!.textContent).toBe(PALABRAS.texto);
    expect(panel.querySelector('a.btn--sm')!.textContent).toBe(PALABRAS.enlace.texto);
    expect(panel.querySelector('[data-foco="quitar-variable"]')).not.toBeNull();
    expect(panel.querySelector('[data-foco="cerrar"]')).not.toBeNull();

    abrirPanel(1);
    expect(raiz.querySelector('#editor-prueba-agregar-funcion')).not.toBeNull();
    expect(raiz.querySelector('[data-foco="obligatoria"]')).not.toBeNull();
    expect(raiz.querySelector('[data-resultado-pieza]')).not.toBeNull();
  });

  it('el enlace va a su ancho natural: la regla del CSS lo saca del estiramiento del panel', () => {
    const css = readFileSync('src/styles/editor-texto.css', 'utf8').replace(/\r\n/g, '\n');

    expect(css).toMatch(/\.editor-texto__agregarFuncion\s*>\s*a\.btn\s*\{[^}]*align-self:\s*flex-start/);
  });

  it('al insertarla desde el botón, el foco va al enlace; sin enlace, a «Cerrar»; nunca a body', async () => {
    await montar(BASE(), soloDocumento({ sinFunciones: PALABRAS }));
    insertarAlInicio();
    expect(document.activeElement).toBe(raiz.querySelector('.editor-texto__panel a'));

    await montar(BASE(), soloDocumento({ sinFunciones: { texto: PALABRAS.texto } }));
    insertarAlInicio();
    expect(document.activeElement).toBe(cerrarDelPanel());
    expect(document.activeElement).not.toBe(document.body);
  });

  it('una píldora normal sigue llevando el foco a «Agregar función», y con [@ el foco sigue en el texto', async () => {
    await montar(BASE(), soloDocumento({ sinFunciones: PALABRAS }));
    insertarAlInicio();
    expect(document.activeElement).not.toBe(raiz.querySelector('#editor-prueba-agregar-funcion'));

    await montar(BASE(), () => null);
    insertarAlInicio();
    expect(document.activeElement).toBe(raiz.querySelector('#editor-prueba-agregar-funcion'));

    await montar(BASE(), soloDocumento({ sinFunciones: PALABRAS }));
    const area = raiz.querySelector<HTMLTextAreaElement>('[data-tramo="0"]')!;
    area.focus();
    for (const valor of ['[@', '[@docu']) {
      area.value = valor;
      area.setSelectionRange(valor.length, valor.length);
      area.dispatchEvent(new Event('input', { bubbles: true }));
    }
    area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(raiz.querySelector('[data-tramo="2"]'));
  });
});

describe('repintarPiezas repinta el contador de medirLargo (criterio 56)', () => {
  const contador = () => raiz.querySelector('[data-largo-texto]')!;
  const nivel = () => raiz.querySelector<HTMLElement>('[data-largo-nivel]')!;
  const anuncio = () => raiz.querySelector('[data-largo-anuncio]')!;
  let medido: number | null = 50;
  const montarYEsperar = async (medirLargo?: OpcionesEditor['medirLargo']): Promise<ControladorEditor> => {
    limites(100, 80);
    medido = 50;
    const ctl = await montar(BASE(), undefined, medirLargo);
    await vi.waitFor(() => expect(contador().textContent).not.toBe(''), { timeout: 2000 });
    return ctl;
  };

  it('vuelve a medir y repinta al momento, con su nivel y su tag, sin evento y sin servidor; anuncia solo al cruzar', async () => {
    const ctl = await montarYEsperar(() => medido);
    const eventos = vi.fn();
    raiz.addEventListener(EVENTO_EXPRESION, eventos);
    const peticiones = api.peticiones;

    medido = 90;
    ctl.repintarPiezas();
    expect(contador().textContent).toBe(t('editorTexto.largo.deTope', { n: 90, tope: 100 }));
    expect(nivel().textContent).toBe(t('editorTexto.largo.cerca'));
    expect(anuncio().textContent).toBe(t('editorTexto.largo.cerca'));

    anuncio().textContent = '';
    medido = 95;
    ctl.repintarPiezas();
    expect(contador().textContent).toBe(t('editorTexto.largo.deTope', { n: 95, tope: 100 }));
    expect(anuncio().textContent, 'otro repintado en el mismo nivel no anuncia').toBe('');

    medido = 120;
    ctl.repintarPiezas();
    expect(nivel().textContent).toBe(t('editorTexto.largo.pasa'));
    expect(anuncio().textContent).toBe(t('editorTexto.largo.pasa'));

    expect(eventos).not.toHaveBeenCalled();
    await sleep(700);
    expect(api.peticiones, 'ni una petición por repintar').toBe(peticiones);
  });

  it('sin medirLargo, o con null, repintar las piezas no cambia el contador', async () => {
    const ctl = await montarYEsperar(undefined);
    const antes = contador().textContent;
    ctl.repintarPiezas();
    expect(contador().textContent).toBe(antes);

    const conNulo = await montarYEsperar(() => null);
    const antesNulo = contador().textContent;
    conNulo.repintarPiezas();
    expect(contador().textContent).toBe(antesNulo);
  });
});

describe('decoracion.nombre en todo lugar donde el editor nombra una pieza ya puesta (criterios 59 a 64)', () => {
  let prefijo = 'Pieza';
  /** `nombrePorPieza` of the test page: «<prefijo> k con f funciones, nombre de prueba», k from 1 in the order of the expression. */
  const porPieza =
    (inicial: Expr) =>
    (pieza: PiezaDecorable): DecoracionPieza => {
      const k = ((editor?.expresion() as Expr | undefined) ?? inicial).nodos.slice(0, pieza.nodo + 1).filter((nodo) => nodo.tipo === 'variable').length;
      return { nombre: `${prefijo} ${k} con ${pieza.funciones.length} funciones, nombre de prueba`, insignia: { texto: String(k) } };
    };
  const nombre = (k: number, funciones = 0) => `${prefijo} ${k} con ${funciones} funciones, nombre de prueba`;
  const tramo = (indice: number) => raiz.querySelector<HTMLTextAreaElement>(`[data-tramo="${indice}"]`)!;
  const etiquetaTramo = (indice: number) => tramo(indice).getAttribute('aria-label');
  const anuncio = () => raiz.querySelector('[data-disparador-anuncio]')!.textContent;
  const DOS_VECES = (): Expr => ({
    nodos: [variable('titular', [MAYUSCULAS]), texto(' y '), variable('titular'), texto(' y '), variable('deuda'), texto(' fin')],
  });

  beforeEach(() => {
    prefijo = 'Pieza';
  });

  it('59: el anuncio al insertar dice el nombre de la pieza que entró, con el botón y con [@', async () => {
    await montar(BASE(), porPieza(BASE()));
    insertarAlInicio();
    expect(anuncio()).toBe(t('editorTexto.disparador.insertada', { variable: nombre(1) }));

    await montar(BASE(), porPieza(BASE()));
    const area = tramo(0);
    area.focus();
    for (const valor of ['[@', '[@docu']) {
      area.value = valor;
      area.setSelectionRange(valor.length, valor.length);
      area.dispatchEvent(new Event('input', { bubbles: true }));
    }
    area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(anuncio()).toBe(t('editorTexto.disparador.insertada', { variable: nombre(1) }));
  });

  it('59: con piezaAlInsertar, el anuncio dice el nombre de la pieza que entró, no el de la elegida', async () => {
    const entra = { tipo: 'variable', nombre: 'titular', funciones: [MAYUSCULAS], obligatoria: true };
    await montar(BASE(), porPieza(BASE()), undefined, { piezaAlInsertar: () => entra as never });

    insertarAlInicio();

    expect(anuncio()).toBe(t('editorTexto.disparador.insertada', { variable: nombre(1, 1) }));
  });

  it('59: sin nombre, o con null, el anuncio dice la etiqueta del catálogo, como hoy', async () => {
    for (const decorar of [undefined, () => null, () => ({ insignia: { texto: '1' } })]) {
      await montar(BASE(), decorar);
      insertarAlInicio();
      expect(anuncio()).toBe(t('editorTexto.disparador.insertada', { variable: 'Documento' }));
    }
  });

  it('60: el tramo que sigue a una pieza dice su nombre; con la misma variable dos veces, cada tramo el de su pieza', async () => {
    await montar(DOS_VECES(), porPieza(DOS_VECES()));

    expect(etiquetaTramo(2)).toBe(t('editorTexto.tramo.despues', { variable: nombre(1, 1) }));
    expect(etiquetaTramo(4)).toBe(t('editorTexto.tramo.despues', { variable: nombre(2) }));
    expect(etiquetaTramo(6)).toBe(t('editorTexto.tramo.final'));
    expect(etiquetaTramo(0)).toBe(t('editorTexto.tramo.inicio'));
  });

  it('60: sin nombre, o con null, el tramo dice la etiqueta del catálogo, como hoy', async () => {
    for (const decorar of [undefined, () => null, () => ({ insignia: { texto: '1' } })]) {
      await montar(BASE(), decorar);
      expect(etiquetaTramo(2)).toBe(t('editorTexto.tramo.despues', { variable: 'Titular' }));
    }
  });

  it('60: el nombre cambia al editar las funciones y el tramo lo sigue, sin rehacer la línea', async () => {
    await montar(DOS_VECES(), porPieza(DOS_VECES()));
    const tramos = [...raiz.querySelectorAll('[data-tramo]')];
    abrirPanel(0);

    raiz.querySelector<HTMLElement>('[data-foco="quitar-0"]')!.click();

    expect(etiquetaTramo(2)).toBe(t('editorTexto.tramo.despues', { variable: nombre(1, 0) }));
    expect([...raiz.querySelectorAll('[data-tramo]')]).toEqual(tramos);
  });

  it('60: el nombre cambia al insertar una pieza delante y los tramos se renombran', async () => {
    await montar(BASE(), porPieza(BASE()));
    expect(etiquetaTramo(2)).toBe(t('editorTexto.tramo.despues', { variable: nombre(1) }));

    insertarAlInicio();

    // «Documento» is now piece 1 and «Titular» piece 2: the run after each says its own.
    expect(etiquetaTramo(2)).toBe(t('editorTexto.tramo.despues', { variable: nombre(1) }));
    expect(etiquetaTramo(4)).toBe(t('editorTexto.tramo.despues', { variable: nombre(2) }));
  });

  it('61: el lugar de un problema dice el nombre de su pieza, y el de un tramo que la sigue dice el nombre del tramo', async () => {
    api.problemas = [
      { codigo: 'variable_desconocida', detalle: 'd', ubicacion: { nodo: 1 } },
      { codigo: 'variable_desconocida', detalle: 'd', ubicacion: { nodo: 2 } },
    ];
    await montar(BASE(), porPieza(BASE()));
    const lugar = (i: number) => raiz.querySelector(`#editor-prueba-problema-${i}`)!.textContent!;

    await vi.waitFor(() => expect(raiz.querySelector('#editor-prueba-problema-1')).not.toBeNull(), { timeout: 2000 });

    expect(lugar(0).startsWith(`${nombre(1)}: `)).toBe(true);
    expect(lugar(1).startsWith(`${t('editorTexto.tramo.despues', { variable: nombre(1) })}: `)).toBe(true);
  });

  it('61: sin nombre, el lugar de un problema sigue con la etiqueta del catálogo, como hoy', async () => {
    api.problemas = [{ codigo: 'variable_desconocida', detalle: 'd', ubicacion: { nodo: 1 } }];
    await montar(BASE());

    await vi.waitFor(() => expect(raiz.querySelector('#editor-prueba-problema-0')).not.toBeNull(), { timeout: 2000 });

    expect(raiz.querySelector('#editor-prueba-problema-0')!.textContent!.startsWith('Titular: ')).toBe(true);
  });

  it('62: la nota «falta el dato de» dice el nombre de la pieza; sin nombre, la etiqueta del catálogo', async () => {
    api.nodosVista = [{ indice: 1, tipo: 'variable', texto: '', vacio: true }];
    const datos = () => raiz.querySelector('[data-problemas-fila]')!.textContent;
    await montar(BASE(), porPieza(BASE()));
    await vi.waitFor(() => expect(datos()).toContain(t('editorTexto.muestra.vacia', { variable: nombre(1) })), { timeout: 2000 });

    await montar(BASE());
    await vi.waitFor(() => expect(datos()).toContain(t('editorTexto.muestra.vacia', { variable: 'Titular' })), { timeout: 2000 });
  });

  it('63: repintarPiezas renombra los tramos, el resumen y la nota sin rehacer la línea ni mover foco, cursor ni texto', async () => {
    api.problemas = [{ codigo: 'variable_desconocida', detalle: 'd', ubicacion: { nodo: 2 } }];
    api.nodosVista = [{ indice: 1, tipo: 'variable', texto: '', vacio: true }];
    const ctl = await montar(BASE(), porPieza(BASE()));
    await vi.waitFor(() => expect(raiz.querySelector('#editor-prueba-problema-0')).not.toBeNull(), { timeout: 2000 });
    await vi.waitFor(() => expect(raiz.querySelector('[data-problemas-fila]')!.textContent).toContain(nombre(1)), { timeout: 2000 });
    const tramos = [...raiz.querySelectorAll('[data-tramo]')];
    const escribiendo = tramo(2);
    escribiendo.focus();
    escribiendo.setSelectionRange(3, 5);
    const observador = new MutationObserver(() => undefined);
    observador.observe(raiz.querySelector('[data-disparador-anuncio]')!, { childList: true, characterData: true, subtree: true });
    anuncio();

    prefijo = 'Otro';
    ctl.repintarPiezas();

    expect(etiquetaTramo(2)).toBe(t('editorTexto.tramo.despues', { variable: nombre(1) }));
    expect([...raiz.querySelectorAll('[data-tramo]')]).toEqual(tramos);
    expect(document.activeElement).toBe(escribiendo);
    expect([escribiendo.selectionStart, escribiendo.selectionEnd, escribiendo.value]).toEqual([3, 5, ', debes ']);
    expect(raiz.querySelector('#editor-prueba-problema-0')!.textContent!.startsWith(t('editorTexto.tramo.despues', { variable: nombre(1) }))).toBe(true);
    // What the run is described by (`aria-describedby`) says the new name too.
    expect(raiz.querySelector('[data-error-tramo]')!.textContent).toContain(t('editorTexto.tramo.despues', { variable: nombre(1) }));
    expect(raiz.querySelector('[data-problemas-fila]')!.textContent).toContain(t('editorTexto.muestra.vacia', { variable: nombre(1) }));
    expect(observador.takeRecords(), 'repintar no repite un anuncio ya dicho').toHaveLength(0);
    observador.disconnect();
  });

  it('63: un tramo que se está escribiendo conserva lo escrito y el cursor al cambiar el nombre', async () => {
    const ctl = await montar(BASE(), porPieza(BASE()));
    const area = tramo(2);
    area.focus();
    area.value = ', debes mucho';
    area.setSelectionRange(5, 5);

    prefijo = 'Otro';
    ctl.repintarPiezas();

    expect(document.activeElement).toBe(area);
    expect([area.value, area.selectionStart]).toEqual([', debes mucho', 5]);
    expect(area.getAttribute('aria-label')).toBe(t('editorTexto.tramo.despues', { variable: nombre(1) }));
  });

  it('64: el buscador y una variable usada como parámetro siguen con la etiqueta del catálogo', async () => {
    prefijo = 'Zzz';
    const expresion: Expr = { nodos: [variable('titular', [{ nombre: 'mayusculas', args: [{ variable: 'deuda' }] }]), texto(' y '), variable('deuda')] };
    await montar(expresion, porPieza(expresion));

    expect(pildoras()[0].getAttribute('aria-label')).toContain('Deuda');
    expect(pildoras()[0].title).toContain('Deuda');
    expect(pildoras()[0].title).not.toContain(nombre(2));

    raiz.querySelector<HTMLButtonElement>('[data-agregar-variable]')!.click();
    const opciones = [...raiz.querySelectorAll<HTMLElement>('[role="option"]')];
    expect(opciones.length).toBeGreaterThan(0);
    expect(opciones.every((o) => !o.textContent!.includes('Zzz'))).toBe(true);
    expect(opciones.some((o) => o.textContent!.includes('Documento'))).toBe(true);
  });
});

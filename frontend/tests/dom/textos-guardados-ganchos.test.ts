/**
 * The hooks of the saved-texts component (interface rules §14.2, T-HI-F22): `antesDeGuardar` and `abrirTexto`. The real
 * markup of `TextosGuardados.astro` is mounted; only the API is replaced, and the editor is a plain textarea.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { montarTextosGuardados, type ControladorTextos, type FabricaEditor, type OpcionesTextos } from '../../src/scripts/textos-guardados';
import { marcadoDe } from './marcado-astro';

const servidor = vi.hoisted(() => ({
  tipo: 'texto_plano' as 'texto_plano' | 'expresion',
  textos: new Map<number, { nombre: string; contenido: Record<string, unknown>; versiones: number }>(),
  escrituras: [] as string[],
  lecturasDeLista: 0,
}));

const respuesta = (id: number, version?: number) => {
  const texto = servidor.textos.get(id)!;
  const numero = version ?? texto.versiones;
  return {
    id,
    contexto: 'prueba.texto',
    nombre: texto.nombre,
    creado_en: '2026-12-01T10:00:00Z',
    actualizado_en: '2026-12-01T10:00:00Z',
    deshabilitado_en: null,
    version_vigente: texto.versiones,
    versiones: Array.from({ length: texto.versiones }, (_, i) => ({ numero: i + 1, creado_en: '2026-12-01T10:00:00Z', usada_en: null, usada: false })),
    version: { numero, creado_en: '2026-12-01T10:00:00Z', usada_en: null, usada: false, contenido: texto.contenido },
  };
};

vi.mock('../../src/lib/api-textos-guardados', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/lib/api-textos-guardados')>()),
  listarContextos: async () => [{ clave: 'prueba.texto', tipo: servidor.tipo }],
  listarTextos: async () => {
    servidor.lecturasDeLista += 1;
    return [...servidor.textos].map(([id, texto]) => ({
      id,
      contexto: 'prueba.texto',
      nombre: texto.nombre,
      version_vigente: texto.versiones,
      cantidad_versiones: texto.versiones,
      actualizado_en: '2026-12-01T10:00:00Z',
      vigente_usada: false,
      deshabilitado_en: null,
      eliminable: true,
    }));
  },
  obtenerTexto: async (id: number, version?: number) => respuesta(id, version),
  agregarVersion: async (id: number, contenido: Record<string, unknown>) => {
    servidor.escrituras.push(`version:${id}`);
    const texto = servidor.textos.get(id)!;
    texto.versiones += 1;
    texto.contenido = contenido;
    return respuesta(id);
  },
  crearTexto: async (_contexto: string, nombre: string, contenido: Record<string, unknown>) => {
    servidor.escrituras.push(`nuevo:${nombre}`);
    const id = servidor.textos.size + 1;
    servidor.textos.set(id, { nombre, contenido, versiones: 1 });
    return respuesta(id);
  },
}));

/** A textarea: `{texto}` for a plain-text context and an expression of one text node for the other. */
const editor: FabricaEditor = (anfitrion, { tipo, alCambiar }) => {
  const area = document.createElement('textarea');
  area.dataset.contenido = '';
  area.addEventListener('input', alCambiar);
  anfitrion.append(area);
  const plano = tipo === 'texto_plano';
  return {
    fijar(contenido, soloLectura) {
      const expresion = contenido?.expresion as { nodos?: Array<{ valor?: string }> } | undefined;
      area.value = contenido === null ? '' : plano ? String(contenido.texto ?? '') : (expresion?.nodos?.[0]?.valor ?? '');
      area.readOnly = soloLectura;
    },
    leer: () => (plano ? { texto: area.value } : { expresion: { nodos: area.value ? [{ tipo: 'texto', valor: area.value }] : [] } }),
    destruir: () => anfitrion.replaceChildren(),
    enfocar: () => area.focus(),
  };
};

let raiz: HTMLElement;
let controlador: ControladorTextos | null = null;

async function montar(opciones: Partial<OpcionesTextos> = {}): Promise<ControladorTextos> {
  document.body.innerHTML = `<div id="host">${marcadoDe('../../src/components/TextosGuardados.astro', 'textos-prueba')}</div>`;
  raiz = document.getElementById('textos-prueba')!;
  controlador = await montarTextosGuardados(raiz, { contexto: 'prueba.texto', editor, titulo: 'Mensajes de prueba', ...opciones });
  return controlador;
}

const q = <T extends HTMLElement>(selector: string) => raiz.querySelector<T>(selector)!;
const guardar = () => q<HTMLButtonElement>('[data-textos-guardar]');
const contenido = () => q<HTMLTextAreaElement>('[data-contenido]');
const esperarUnCuadro = () => new Promise((resolver) => setTimeout(resolver, 50));

function escribir(valor: string): void {
  contenido().value = valor;
  contenido().dispatchEvent(new Event('input', { bubbles: true }));
}

beforeEach(() => {
  servidor.tipo = 'texto_plano';
  servidor.textos = new Map([[1, { nombre: 'Uno', contenido: { texto: 'hola' }, versiones: 1 }]]);
  servidor.escrituras = [];
  servidor.lecturasDeLista = 0;
});

afterEach(() => {
  controlador?.destruir();
  controlador = null;
  document.body.innerHTML = '';
});

describe('antesDeGuardar', () => {
  it('sin el gancho, «Guardar» escribe y anuncia como hoy', async () => {
    await montar();
    escribir('hola dos');

    guardar().click();

    await vi.waitFor(() => expect(servidor.escrituras).toEqual(['version:1']));
    await vi.waitFor(() => expect(q('[data-textos-anuncio]').textContent).not.toBe(''));
    expect(guardar().hasAttribute('aria-busy')).toBe(false);
  });

  it('se llama al pulsar «Guardar» con el id, el nombre y el contenido; con true guarda como siempre', async () => {
    const antes = vi.fn(async () => true);
    await montar({ antesDeGuardar: antes });
    escribir('hola dos');

    guardar().click();

    await vi.waitFor(() => expect(servidor.escrituras).toEqual(['version:1']));
    expect(antes).toHaveBeenCalledOnce();
    expect(antes).toHaveBeenCalledWith({ id: 1, nombre: 'Uno', contenido: 'hola dos' });
    await vi.waitFor(() => expect(q('[data-textos-anuncio]').textContent).not.toBe(''));
  });

  it('en un contexto de expresión, el contenido es la expresión serializada en JSON', async () => {
    servidor.tipo = 'expresion';
    servidor.textos.set(1, { nombre: 'Uno', contenido: { expresion: { nodos: [{ tipo: 'texto', valor: 'hola' }] } }, versiones: 1 });
    const antes = vi.fn(async (_texto: { id: number | null; nombre: string; contenido: string }) => false);
    await montar({ antesDeGuardar: antes });
    escribir('hola dos');

    guardar().click();

    await vi.waitFor(() => expect(antes).toHaveBeenCalledOnce());
    expect(JSON.parse(antes.mock.calls[0][0].contenido)).toEqual({ nodos: [{ tipo: 'texto', valor: 'hola dos' }] });
  });

  it('un texto nuevo llega con id null y el nombre escrito', async () => {
    const antes = vi.fn(async () => false);
    const ctl = await montar({ antesDeGuardar: antes });
    q<HTMLButtonElement>('[data-textos-nuevo]').click();
    await vi.waitFor(() => expect(ctl.estado().id).toBeNull());
    const nombre = q<HTMLInputElement>('[data-textos-nombre]');
    nombre.value = 'Otro';
    nombre.dispatchEvent(new Event('input', { bubbles: true }));
    escribir('texto nuevo');

    guardar().click();

    await vi.waitFor(() => expect(antes).toHaveBeenCalledOnce());
    expect(antes).toHaveBeenCalledWith({ id: null, nombre: 'Otro', contenido: 'texto nuevo' });
  });

  it('no se llama si el componente no deja guardar (sin cambios)', async () => {
    const antes = vi.fn(async () => true);
    await montar({ antesDeGuardar: antes });

    guardar().click();
    await esperarUnCuadro();

    expect(antes).not.toHaveBeenCalled();
    expect(servidor.escrituras).toEqual([]);
  });

  it('un texto nuevo sin nombre no pasa: no se le pregunta a la página y el guardado sigue a la respuesta del servidor', async () => {
    const antes = vi.fn(async () => true);
    const ctl = await montar({ antesDeGuardar: antes });
    q<HTMLButtonElement>('[data-textos-nuevo]').click();
    await vi.waitFor(() => expect(ctl.estado().id).toBeNull());
    escribir('texto sin nombre');

    guardar().click();
    await vi.waitFor(() => expect(servidor.escrituras).toEqual(['nuevo:']));

    expect(antes).not.toHaveBeenCalled();
  });

  it('con false no escribe, no anuncia nada y «Guardar» no queda ocupado', async () => {
    const antes = vi.fn(async () => false);
    await montar({ antesDeGuardar: antes });
    escribir('hola dos');

    guardar().click();
    await vi.waitFor(() => expect(antes).toHaveBeenCalledOnce());
    await esperarUnCuadro();

    expect(servidor.escrituras).toEqual([]);
    expect(q('[data-textos-anuncio]').textContent).toBe('');
    expect(guardar().hasAttribute('aria-busy')).toBe(false);
    expect(guardar().disabled).toBe(false);
  });

  it('mientras la promesa no se resuelve, «Guardar» está ocupado e inactivo; al resolver true, guarda', async () => {
    let resolver: (valor: boolean) => void = () => undefined;
    const antes = vi.fn(() => new Promise<boolean>((r) => (resolver = r)));
    await montar({ antesDeGuardar: antes });
    escribir('hola dos');

    guardar().click();
    await vi.waitFor(() => expect(antes).toHaveBeenCalledOnce());

    expect(guardar().getAttribute('aria-busy')).toBe('true');
    expect(guardar().disabled).toBe(true);
    guardar().click();
    expect(antes).toHaveBeenCalledOnce();
    expect(servidor.escrituras).toEqual([]);

    resolver(true);
    await vi.waitFor(() => expect(servidor.escrituras).toEqual(['version:1']));
    expect(guardar().hasAttribute('aria-busy')).toBe(false);
  });

  it('si la promesa se rechaza, no escribe, no muestra nada y «Guardar» deja de estar ocupado', async () => {
    const antes = vi.fn(async () => {
      throw new Error('falla de la página');
    });
    const sinCapturar: unknown[] = [];
    const registrar = (motivo: unknown) => sinCapturar.push(motivo);
    process.on('unhandledRejection', registrar);
    await montar({ antesDeGuardar: antes });
    escribir('hola dos');

    guardar().click();
    await vi.waitFor(() => expect(antes).toHaveBeenCalledOnce());
    await esperarUnCuadro();
    process.off('unhandledRejection', registrar);

    // The component catches the refusal: it does not leave as an error of the page.
    expect(sinCapturar).toEqual([]);
    expect(servidor.escrituras).toEqual([]);
    expect(q('[data-textos-error]').textContent).toBe('');
    expect(q('[data-textos-anuncio]').textContent).toBe('');
    expect(guardar().hasAttribute('aria-busy')).toBe(false);
    expect(guardar().disabled).toBe(false);
  });
});

describe('abrirTexto', () => {
  it('lee la lista otra vez y abre ese texto en su versión vigente, sin cambios pendientes y sin pedir confirmación', async () => {
    const ctl = await montar();
    escribir('algo sin guardar');
    expect(ctl.hayCambios()).toBe(true);
    // The page saved another text by its own means.
    servidor.textos.set(2, { nombre: 'Dos', contenido: { texto: 'otro texto' }, versiones: 3 });
    const lecturas = servidor.lecturasDeLista;

    await ctl.abrirTexto(2);

    expect(servidor.lecturasDeLista).toBeGreaterThan(lecturas);
    expect(ctl.estado()).toMatchObject({ id: 2, nombre: 'Dos', version: 3, modo: 'editable', hayCambios: false });
    expect(ctl.hayCambios()).toBe(false);
    expect(contenido().value).toBe('otro texto');
    expect([...q<HTMLSelectElement>('[data-textos-select]').options].map((o) => o.textContent)).toContain('Dos');
    expect(q<HTMLSelectElement>('[data-textos-select]').value).toBe('2');
    expect(raiz.querySelector('dialog[open]')).toBeNull();
  });

  it('deja el foco en el select «Texto» y no anuncia nada', async () => {
    const ctl = await montar();
    servidor.textos.set(2, { nombre: 'Dos', contenido: { texto: 'otro texto' }, versiones: 1 });

    await ctl.abrirTexto(2);
    await esperarUnCuadro();

    expect(document.activeElement).toBe(q('[data-textos-select]'));
    expect(q('[data-textos-anuncio]').textContent).toBe('');
  });
});

/**
 * The list of MES form data shared by «Para subir a MES» and the follow-up detail: one row per datum, a copy button
 * that copies exactly what is read, and the failure that leaves the value selected.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setLanguage } from '../../src/lib/i18n';
import { pintarDatosCopiables } from '../../src/scripts/mowa-mes-datos-copiables';

const DATOS = [
  { clave: 'salida', etiqueta: 'Salida', valor: 'Número largo' },
  { clave: 'herramientas', etiqueta: 'Herramientas', valor: 'Ninguna' },
] as never;
const icono = () => document.createElement('i');

function lista(): HTMLElement {
  const dl = document.createElement('dl');
  document.body.append(dl);
  return dl;
}

beforeEach(() => {
  document.body.replaceChildren();
  setLanguage('es');
});

describe('pintarDatosCopiables', () => {
  it('pinta una fila por dato y repinta sin dejar las de antes', () => {
    const dl = lista();
    pintarDatosCopiables(dl, DATOS, vi.fn(), icono);
    pintarDatosCopiables(dl, DATOS, vi.fn(), icono);

    expect(dl.querySelectorAll('div')).toHaveLength(2);
    expect(dl.querySelector('dt')!.textContent).toBe('Salida');
    expect(dl.querySelector('.mm-subir__valor')!.textContent).toBe('Número largo');
    expect(dl.querySelector('button')!.getAttribute('aria-label')).toBe('Copiar Salida');
  });

  it('copia el valor y lo anuncia', async () => {
    const escribir = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: escribir }, configurable: true });
    const anunciar = vi.fn();
    const dl = lista();
    pintarDatosCopiables(dl, DATOS, anunciar, icono);

    dl.querySelector('button')!.click();
    await vi.waitFor(() => expect(anunciar).toHaveBeenCalledWith('Copiado: Salida'));

    expect(escribir).toHaveBeenCalledWith('Número largo');
  });

  it('si copiar falla, deja el valor seleccionado y anuncia el fallo', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('no')) },
      configurable: true,
    });
    document.execCommand = vi.fn().mockReturnValue(false);
    const anunciar = vi.fn();
    const dl = lista();
    pintarDatosCopiables(dl, DATOS, anunciar, icono);

    dl.querySelector('button')!.click();
    await vi.waitFor(() => expect(anunciar).toHaveBeenCalled());

    expect(anunciar.mock.calls[0][0]).toContain('No se pudo copiar Salida');
    expect(window.getSelection()!.toString()).toBe('Número largo');
  });
});

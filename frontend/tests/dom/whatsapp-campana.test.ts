/**
 * The WhatsApp of a campaign (W-1, docs/interfaz-comun.md 4.2.1): the line with the shared number, the notice without one, the field of
 * «Usar otro en esta campaña» and what the block tells its screen. The markup is the component's own.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';

import { applyTranslations, setLanguage, t } from '../../src/lib/i18n';
import { montarWhatsappCampana, type ControlDeWhatsapp, type WhatsappDeCampana } from '../../src/scripts/whatsapp-campana';
import { marcadoDe } from './marcado-astro';

const HREF = '/contacto?volver=%2Fwhatsmkt%2Fcampana';

const raiz = () => document.querySelector<HTMLElement>('[data-whatsapp-campana]')!;
const boton = () => raiz().querySelector<HTMLButtonElement>('[data-wc-alternar]')!;
const campo = () => raiz().querySelector<HTMLElement>('[data-wc-campo]')!;
const entrada = () => raiz().querySelector<HTMLInputElement>('input')!;
const error = () => raiz().querySelector<HTMLElement>('[data-wc-error]')!;
const linea = () => raiz().querySelector<HTMLElement>('[data-wc-linea]')!;
const falta = () => raiz().querySelector<HTMLElement>('[data-wc-falta]')!;

function escribir(texto: string): void {
  entrada().value = texto;
  entrada().dispatchEvent(new Event('input', { bubbles: true }));
}

function montar(propio: string | null = null): { control: ControlDeWhatsapp; avisos: WhatsappDeCampana[] } {
  const avisos: WhatsappDeCampana[] = [];
  const control = montarWhatsappCampana(raiz(), { propio, alCambiar: (valor) => avisos.push(valor) });
  return { control, avisos };
}

beforeEach(() => {
  setLanguage('es');
  document.body.innerHTML = marcadoDe('../../src/components/WhatsappCampana.astro', 'wm-whatsapp');
});

describe('el marcado', () => {
  it('sale oculto, con el campo cerrado, y el botón sabe a qué controla', () => {
    expect(raiz().hidden).toBe(true);
    expect(campo().hidden).toBe(true);
    expect(boton().getAttribute('aria-expanded')).toBe('false');
    expect(boton().getAttribute('aria-controls')).toBe(campo().id);
    expect(campo().id).toBe('wm-whatsapp-campo');
    expect(entrada().id).toBe('wm-whatsapp-numero');
    expect(entrada().type).toBe('tel');
    expect(error().getAttribute('role')).toBe('alert');
  });

  it('no nombra el canal: ni el componente ni su guion', () => {
    const fuentes = ['../../src/components/WhatsappCampana.astro', '../../src/scripts/whatsapp-campana.ts'];
    fuentes.forEach((ruta) => {
      expect(readFileSync(fileURLToPath(new URL(ruta, import.meta.url)), 'utf8')).not.toMatch(/whatsmkt/i);
    });
  });
});

describe('pintar', () => {
  it('muestra el bloque con la línea del número compartido y el enlace a Datos de contacto con su vuelta', () => {
    const { control } = montar();

    control.pintar({ visible: true, compartido: '900000123', href: HREF });

    expect(raiz().hidden).toBe(false);
    expect(linea().hidden).toBe(false);
    expect(falta().hidden).toBe(true);
    expect(linea().textContent).toBe('WhatsApp de contacto: 900000123, el de Datos de contacto');
    const enlace = linea().querySelector('a')!;
    expect(enlace.getAttribute('href')).toBe(HREF);
    expect(enlace.textContent).toBe('Datos de contacto');
    expect(boton().textContent).toBe('Usar otro en esta campaña');
  });

  it('sin número compartido, el aviso es un notice--info con su enlace y la línea no está', () => {
    const { control } = montar();

    control.pintar({ visible: true, compartido: null, href: HREF });

    expect(falta().hidden).toBe(false);
    expect(falta().classList.contains('notice--info')).toBe(true);
    expect(linea().hidden).toBe(true);
    expect(falta().textContent).toContain('Todavía no hay un WhatsApp de contacto. Agrégalo en Datos de contacto o usa otro en esta campaña.');
    expect(falta().querySelector('a')!.getAttribute('href')).toBe(HREF);
  });

  it('con `visible: false` oculta el bloque y conserva lo escrito', () => {
    const { control } = montar();
    control.pintar({ visible: true, compartido: null, href: HREF });
    boton().click();
    escribir('900000456');

    control.pintar({ visible: false, compartido: null, href: HREF });
    expect(raiz().hidden).toBe(true);
    control.pintar({ visible: true, compartido: null, href: HREF });

    expect(raiz().hidden).toBe(false);
    expect(entrada().value).toBe('900000456');
    expect(campo().hidden).toBe(false);
  });

  it('repintar con lo mismo no mueve el foco ni lo escrito, y el enlace es el mismo nodo', () => {
    const { control } = montar();
    control.pintar({ visible: true, compartido: '900000123', href: HREF });
    const enlace = linea().querySelector('a')!;
    enlace.focus();

    control.pintar({ visible: true, compartido: '900000123', href: HREF });

    expect(linea().querySelector('a')).toBe(enlace);
    expect(document.activeElement).toBe(enlace);
  });

  it('cambiar de idioma repinta los textos del bloque sin tocar lo escrito', () => {
    const { control } = montar();
    control.pintar({ visible: true, compartido: '900000123', href: HREF });
    boton().click();
    escribir('900000456');
    entrada().focus();

    setLanguage('en');
    applyTranslations();
    control.pintar({ visible: true, compartido: '900000123', href: HREF });

    expect(boton().textContent).toBe('Use the one in Contact details');
    expect(entrada().value).toBe('900000456');
    expect(document.activeElement).toBe(entrada());
    expect(raiz().querySelector('label')!.textContent).toBe('WhatsApp for this campaign');
  });
});

describe('«Usar otro en esta campaña»', () => {
  it('abre el campo con el foco, y el botón pasa a «Usar el de Datos de contacto»; la línea y el aviso se van', () => {
    const { control } = montar();
    control.pintar({ visible: true, compartido: '900000123', href: HREF });

    boton().click();

    expect(campo().hidden).toBe(false);
    expect(boton().getAttribute('aria-expanded')).toBe('true');
    expect(boton().textContent).toBe('Usar el de Datos de contacto');
    expect(document.activeElement).toBe(entrada());
    expect(linea().hidden).toBe(true);
    expect(falta().hidden).toBe(true);
    expect(campo().querySelector('.tag--info')!.textContent).toBe('Solo esta campaña');
  });

  it('«Usar el de Datos de contacto» vacía el campo, lo quita, devuelve el foco al botón y avisa que vuelve a valer el compartido', () => {
    const { control, avisos } = montar();
    control.pintar({ visible: true, compartido: '900000123', href: HREF });
    boton().click();
    escribir('900000456');

    boton().click();

    expect(entrada().value).toBe('');
    expect(campo().hidden).toBe(true);
    expect(boton().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(boton());
    expect(linea().hidden).toBe(false);
    expect(control.valor()).toEqual({ numero: null, valido: true });
    expect(avisos.at(-1)).toEqual({ numero: null, valido: true });
  });

  it('el botón no pierde el clic: su mousedown no mueve el foco fuera del campo', () => {
    const { control } = montar();
    control.pintar({ visible: true, compartido: null, href: HREF });
    boton().click();
    escribir('90');

    const mousedown = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
    boton().dispatchEvent(mousedown);

    expect(mousedown.defaultPrevented).toBe(true);
  });

  it('con `enfocar()` el foco va al campo abierto, o al botón si está cerrado', () => {
    const { control } = montar();
    control.pintar({ visible: true, compartido: null, href: HREF });

    control.enfocar();
    expect(document.activeElement).toBe(boton());
    boton().click();
    boton().focus();
    control.enfocar();
    expect(document.activeElement).toBe(entrada());
  });
});

describe('el número y su error', () => {
  it('un número inválido muestra su error al dejar el campo, unido por aria-describedby, y se quita al corregirlo', () => {
    const { control } = montar();
    control.pintar({ visible: true, compartido: null, href: HREF });
    boton().click();

    escribir('12345');
    expect(error().textContent).toBe('');
    entrada().dispatchEvent(new Event('blur'));

    expect(error().textContent).toBe('El teléfono no es válido: debe tener 9 dígitos y empezar con 9.');
    expect(error().textContent).toBe(t('textoEnriquecido.codigo.telefono_invalido'));
    expect(entrada().getAttribute('aria-invalid')).toBe('true');
    expect(entrada().getAttribute('aria-describedby')).toBe('wm-whatsapp-hint wm-whatsapp-error');
    expect(document.getElementById('wm-whatsapp-hint')).not.toBeNull();

    escribir('900000123');

    expect(error().textContent).toBe('');
    expect(entrada().hasAttribute('aria-invalid')).toBe(false);
    expect(control.valor()).toEqual({ numero: '900000123', valido: true });
  });

  it('un error en pantalla sigue ahí mientras lo escrito siga siendo inválido', () => {
    const { control } = montar();
    control.pintar({ visible: true, compartido: null, href: HREF });
    boton().click();
    escribir('12345');
    entrada().dispatchEvent(new Event('blur'));

    escribir('123456');

    expect(error().textContent).not.toBe('');
    expect(entrada().getAttribute('aria-invalid')).toBe('true');
  });

  it('vacío no es un error: vale el compartido', () => {
    const { control } = montar();
    control.pintar({ visible: true, compartido: '900000123', href: HREF });
    boton().click();

    entrada().dispatchEvent(new Event('blur'));

    expect(error().textContent).toBe('');
    expect(control.valor()).toEqual({ numero: null, valido: true });
  });

  it('el número es lo escrito, recortado', () => {
    const { control } = montar();
    control.pintar({ visible: true, compartido: null, href: HREF });
    boton().click();

    escribir('  900000123 ');

    expect(control.valor()).toEqual({ numero: '900000123', valido: true });
  });

  it('el error se vuelve a decir en el otro idioma', () => {
    const { control } = montar();
    control.pintar({ visible: true, compartido: null, href: HREF });
    boton().click();
    escribir('12345');
    entrada().dispatchEvent(new Event('blur'));

    setLanguage('en');
    control.pintar({ visible: true, compartido: null, href: HREF });

    expect(error().textContent).not.toBe('');
    expect(error().textContent).not.toContain('El teléfono');
  });
});

describe('alCambiar', () => {
  it('avisa solo cuando cambia el número o su validez', () => {
    const { avisos } = montar();

    boton().click();
    expect(avisos).toHaveLength(0);

    escribir('9');
    escribir('90');
    expect(avisos).toEqual([
      { numero: '9', valido: false },
      { numero: '90', valido: false },
    ]);

    escribir('90 ');
    expect(avisos).toHaveLength(2);

    escribir('900000123');
    expect(avisos.at(-1)).toEqual({ numero: '900000123', valido: true });
  });

  it('abrir con un número vacío no avisa, y repintar tampoco', () => {
    const { control, avisos } = montar();

    control.pintar({ visible: true, compartido: '900000123', href: HREF });
    control.pintar({ visible: true, compartido: '900000124', href: HREF });
    boton().click();

    expect(avisos).toHaveLength(0);
  });

  it('`propio` abre el campo con ese número, sin avisar ni mover el foco', () => {
    const { control, avisos } = montar('900000789');

    expect(campo().hidden).toBe(false);
    expect(entrada().value).toBe('900000789');
    expect(boton().getAttribute('aria-expanded')).toBe('true');
    expect(avisos).toHaveLength(0);
    expect(document.activeElement).not.toBe(entrada());
    expect(control.valor()).toEqual({ numero: '900000789', valido: true });
  });

  it('con `propio` y cerrar el campo avisa que vuelve a valer el compartido', () => {
    const { control, avisos } = montar('900000789');
    control.pintar({ visible: true, compartido: '900000123', href: HREF });

    boton().click();

    expect(avisos).toEqual([{ numero: null, valido: true }]);
  });
});

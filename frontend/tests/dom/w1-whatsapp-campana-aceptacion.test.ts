/**
 * Criterios 7 a 11 de W-1: el bloque «WhatsApp de la campaña», pieza común (`components/WhatsappCampana.astro` y
 * `scripts/whatsapp-campana.ts`). Se escribe desde el corte `docs/modulos/whatsmkt/cortes/W-1.md`, sin leer la
 * solución. Monta el marcado real del componente con `marcadoDe`, y llama a `montarWhatsappCampana` como lo hace la
 * pantalla. Lo que hace el navegador (el foco con el teclado y el clic de verdad) va en el e2e.
 *
 * Supuestos: el evento que dispara `alCambiar` es `input` o `change` (la prueba manda los dos y comprueba que solo
 * avisa con un cambio); el error sale con `blur` (`focus()` y `blur()`). Datos sintéticos: teléfonos 900000xxx.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setLanguage } from '../../src/lib/i18n';
import { montarWhatsappCampana, type WhatsappDeCampana } from '../../src/scripts/whatsapp-campana';
import { marcadoDe } from './marcado-astro';

const ID = 'whatsapp-campana';
const RUTA_COMPONENTE = '../../src/components/WhatsappCampana.astro';
const RUTA_GUION = '../../src/scripts/whatsapp-campana.ts';
const COMPARTIDO = '900000111';
const PROPIO = '900000222';
const OTRO = '900000333';
const INVALIDO = '800000000';
const HREF_CONTACTO = '/contacto?volver=%2Fwhatsmkt%2Fcampana';
const DATOS_CON_COMPARTIDO = { visible: true, compartido: COMPARTIDO, href: HREF_CONTACTO };
const DATOS_SIN_COMPARTIDO = { visible: true, compartido: null, href: HREF_CONTACTO };

const leer = (ruta: string): string => readFileSync(fileURLToPath(new URL(ruta, import.meta.url)), 'utf8');

function montar(opciones: { propio?: string | null; alCambiar?: (valor: WhatsappDeCampana) => void } = {}) {
  document.body.innerHTML = marcadoDe(RUTA_COMPONENTE, ID);
  const raiz = document.querySelector<HTMLElement>('[data-whatsapp-campana]')!;
  setLanguage('es', raiz);
  const control = montarWhatsappCampana(raiz, { alCambiar: vi.fn(), ...opciones });
  return { raiz, control };
}

const linea = (raiz: HTMLElement) => raiz.querySelector<HTMLElement>('[data-wc-linea]')!;
const aviso = (raiz: HTMLElement) => raiz.querySelector<HTMLElement>('[data-wc-falta]')!;
const boton = (raiz: HTMLElement) => raiz.querySelector<HTMLButtonElement>('[data-wc-alternar]')!;
const campo = (raiz: HTMLElement) => raiz.querySelector<HTMLElement>('[data-wc-campo]')!;
const numero = (raiz: HTMLElement) => raiz.querySelector<HTMLInputElement>('input[type="tel"]')!;
const error = (raiz: HTMLElement) => raiz.querySelector<HTMLElement>(`#${ID}-error`)!;

/** Visible para la prueba: ni él ni un ancestro dentro del bloque llevan `hidden`. */
const visible = (el: HTMLElement): boolean => el.closest('[hidden]') === null;

/** Un error sin texto o oculto cuenta como sin error. */
const sinError = (el: HTMLElement): boolean => !visible(el) || (el.textContent ?? '').trim() === '';

/** Escribe como el teclado: el valor y el evento `input`, y luego `change`, que no debe avisar otra vez. */
function escribir(input: HTMLInputElement, valor: string): void {
  input.value = valor;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

beforeEach(() => {
  document.body.innerHTML = '';
});

// ---- Criterio 7 ------------------------------------------------------------------

describe('criterio 7: por defecto la línea con el compartido; sin compartido, el aviso', () => {
  it('sale oculto hasta el primer pintado', () => {
    const { raiz } = montar();

    expect(raiz.hidden).toBe(true);
  });

  it('la línea muestra el número compartido y un enlace a Datos de contacto con vuelta; el aviso no se ve', () => {
    const { raiz, control } = montar();

    control.pintar(DATOS_CON_COMPARTIDO);

    expect(visible(raiz)).toBe(true);
    expect(visible(linea(raiz))).toBe(true);
    expect(linea(raiz).textContent).toContain(COMPARTIDO);
    const enlace = linea(raiz).querySelector<HTMLAnchorElement>('a')!;
    expect(enlace.getAttribute('href')).toBe(HREF_CONTACTO);
    expect(enlace.textContent?.trim()).toBe('Datos de contacto');
    expect(visible(aviso(raiz))).toBe(false);
  });

  it('sin compartido, el aviso es notice--info con su enlace, y la línea no se ve', () => {
    const { raiz, control } = montar();

    control.pintar(DATOS_SIN_COMPARTIDO);

    expect(visible(aviso(raiz))).toBe(true);
    expect(aviso(raiz).classList.contains('notice')).toBe(true);
    expect(aviso(raiz).classList.contains('notice--info')).toBe(true);
    expect(aviso(raiz).querySelector<HTMLAnchorElement>('a')!.getAttribute('href')).toBe(HREF_CONTACTO);
    expect(visible(linea(raiz))).toBe(false);
  });

  it('si el mensaje no lleva el enlace, el bloque entero se oculta', () => {
    const { raiz, control } = montar();
    control.pintar(DATOS_CON_COMPARTIDO);

    control.pintar({ ...DATOS_CON_COMPARTIDO, visible: false });

    expect(raiz.hidden).toBe(true);
  });
});

// ---- Criterio 8 ------------------------------------------------------------------

describe('criterio 8: «Usar otro» abre el campo; «Usar el de Datos de contacto» lo quita', () => {
  it('«Usar otro en esta campaña» abre el campo con el foco y aria-expanded="true"', () => {
    const { raiz, control } = montar();
    control.pintar(DATOS_CON_COMPARTIDO);

    boton(raiz).click();

    expect(visible(campo(raiz))).toBe(true);
    expect(boton(raiz).getAttribute('aria-expanded')).toBe('true');
    expect(boton(raiz).getAttribute('aria-controls')).toBe(`${ID}-campo`);
    expect(document.activeElement).toBe(numero(raiz));
  });

  it('«Usar el de Datos de contacto» vacía el campo, lo quita, devuelve el foco al botón y vuelve a valer el compartido', () => {
    const { raiz, control } = montar();
    control.pintar(DATOS_CON_COMPARTIDO);
    boton(raiz).click();
    escribir(numero(raiz), PROPIO);

    boton(raiz).click();

    expect(visible(campo(raiz))).toBe(false);
    expect(numero(raiz).value).toBe('');
    expect(document.activeElement).toBe(boton(raiz));
    expect(control.valor()).toEqual({ numero: null, valido: true });
  });

  it('el botón es un button nativo, así que el teclado lo activa', () => {
    const { raiz, control } = montar();
    control.pintar(DATOS_CON_COMPARTIDO);

    expect(boton(raiz).tagName).toBe('BUTTON');
    expect(boton(raiz).type).toBe('button');
  });
});

// ---- Criterio 9 ------------------------------------------------------------------

describe('criterio 9: el error de un número inválido sale al dejar el campo', () => {
  it('sale al salir del campo, unido por aria-describedby, y se quita al corregirlo', () => {
    const { raiz, control } = montar();
    control.pintar(DATOS_CON_COMPARTIDO);
    boton(raiz).click();
    numero(raiz).value = INVALIDO;

    numero(raiz).focus();
    numero(raiz).blur();

    expect(visible(error(raiz))).toBe(true);
    expect((error(raiz).textContent ?? '').trim()).not.toBe('');
    expect(error(raiz).getAttribute('role')).toBe('alert');
    const describedby = numero(raiz).getAttribute('aria-describedby') ?? '';
    expect(describedby.split(' ')).toEqual(expect.arrayContaining([`${ID}-hint`, `${ID}-error`]));

    escribir(numero(raiz), PROPIO);

    expect(sinError(error(raiz))).toBe(true);
  });

  it('un campo vacío no es error al salir', () => {
    const { raiz, control } = montar();
    control.pintar(DATOS_CON_COMPARTIDO);
    boton(raiz).click();

    numero(raiz).focus();
    numero(raiz).blur();

    expect(sinError(error(raiz))).toBe(true);
  });
});

// ---- Criterio 10 -----------------------------------------------------------------

describe('criterio 10: alCambiar avisa solo con cambios; propio y repintar no avisan ni mueven el foco', () => {
  it('alCambiar avisa solo cuando cambia el número o si es válido', () => {
    const alCambiar = vi.fn();
    const { raiz, control } = montar({ alCambiar });
    control.pintar(DATOS_CON_COMPARTIDO);
    boton(raiz).click();

    escribir(numero(raiz), PROPIO);
    expect(alCambiar).toHaveBeenCalledTimes(1);
    expect(alCambiar).toHaveBeenLastCalledWith({ numero: PROPIO, valido: true });

    escribir(numero(raiz), PROPIO);
    control.pintar(DATOS_CON_COMPARTIDO);
    expect(alCambiar).toHaveBeenCalledTimes(1);

    escribir(numero(raiz), INVALIDO);
    expect(alCambiar).toHaveBeenCalledTimes(2);
    expect(alCambiar).toHaveBeenLastCalledWith({ numero: INVALIDO, valido: false });
  });

  it('propio abre el campo con ese número, sin avisar y sin mover el foco', () => {
    const alCambiar = vi.fn();
    const { raiz, control } = montar({ propio: OTRO, alCambiar });
    // El bloque nace oculto hasta el primer pintado (criterio 7): el campo se mira después de pintar.
    control.pintar(DATOS_CON_COMPARTIDO);

    expect(visible(campo(raiz))).toBe(true);
    expect(numero(raiz).value).toBe(OTRO);
    expect(alCambiar).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(numero(raiz));
  });

  it('repintar con lo mismo conserva lo escrito y el foco', () => {
    const { raiz, control } = montar();
    control.pintar(DATOS_CON_COMPARTIDO);
    boton(raiz).click();
    numero(raiz).focus();
    escribir(numero(raiz), PROPIO);

    control.pintar(DATOS_CON_COMPARTIDO);

    expect(numero(raiz).value).toBe(PROPIO);
    expect(document.activeElement).toBe(numero(raiz));
  });

  it('cambiar de idioma y repintar conserva lo escrito y el foco', () => {
    const { raiz, control } = montar();
    control.pintar(DATOS_CON_COMPARTIDO);
    boton(raiz).click();
    numero(raiz).focus();
    escribir(numero(raiz), PROPIO);

    setLanguage('en', raiz);
    control.pintar(DATOS_CON_COMPARTIDO);

    expect(numero(raiz).value).toBe(PROPIO);
    expect(document.activeElement).toBe(numero(raiz));
  });
});

// ---- Criterio 11 -----------------------------------------------------------------

describe('criterio 11: el componente y su guion no nombran WhatsMKT', () => {
  const componente = leer(RUTA_COMPONENTE);
  const guion = leer(RUTA_GUION);

  it('ni el componente ni el guion nombran WhatsMKT: ni en clases, ni en claves, ni en importaciones', () => {
    expect(componente).not.toMatch(/whatsmkt/i);
    expect(guion).not.toMatch(/whatsmkt/i);
  });

  it('las claves de texto no nombran WhatsMKT, y existen en es y en', () => {
    // Ajuste de fase 2 (decisión de leader_architec): la clave del error es textoEnriquecido.codigo.telefono_invalido,
    // y vale. Se exige que no nombre WhatsMKT y que exista en las dos lenguas. Se leen todas las claves con punto
    // de los literales del guion (también las de los operadores ternarios) y los data-i18n del componente.
    const claves = [
      ...[...componente.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]),
      ...[...guion.matchAll(/'([a-zA-Z]+(?:\.[a-zA-Z_]+)+)'/g)].map((m) => m[1]),
    ];
    const es = JSON.parse(leer('../../src/i18n/es.json')) as Record<string, string>;
    const en = JSON.parse(leer('../../src/i18n/en.json')) as Record<string, string>;

    expect(claves.length).toBeGreaterThan(0);
    for (const clave of claves) {
      expect(clave, `la clave ${clave} nombra WhatsMKT`).not.toMatch(/whatsmkt/i);
      expect(es[clave], `${clave} en es.json`).toBeDefined();
      expect(en[clave], `${clave} en en.json`).toBeDefined();
    }
  });
});

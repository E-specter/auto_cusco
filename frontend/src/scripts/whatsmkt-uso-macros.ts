/**
 * «Macros de …» of the WhatsMKT settings (T-WM-F6, docs/whatsmkt-interfaz.md §17.8): under the default definition, one row per macro of the SAVED definition
 * with the messages that use it. It follows what is saved, never the `select` before «Guardar definición» (D1), and it is not there without a saved
 * definition, while it is read, or when reading it fails: «Ningún mensaje la usa» is only said when the answer says so.
 *
 *     const uso = montarUsoMacros({ raiz, definicionId: () => estado.configuracion?.definicion_defecto_id ?? null });
 *     void uso.releer();   // at load, and after anything that changes the messages or the definition
 *     uso.repintar();      // a change of language
 */

import { obtenerDefinicion } from '../lib/api-definiciones';
import { obtenerUsoMacros } from '../lib/api-whatsmkt';
import { locale, t } from '../lib/i18n';
import { macrosDeLaDefinicionGuardada, type MacroDeDefinicion } from '../lib/whatsmkt-mensaje-macros';
import { filasDeUsoDeMacros, type FilaDeUso, type UsoMacros } from '../lib/whatsmkt-uso-macros';
import { citado, nombresDelCatalogo, type NombresDelCatalogo } from './whatsmkt-mensajes';

export interface OpcionesUsoMacros {
  /** `[data-uso-macros]`: the block, with its `h3` and its `ul` already in the page. */
  raiz: HTMLElement;
  /** The default definition that is SAVED (the page's configuration), or `null`. */
  definicionId: () => number | null;
}

export interface ControladorUsoMacros {
  /** Reads the definition and the use again; an answer that arrives after a newer call is dropped. */
  releer(): Promise<void>;
  repintar(): void;
}

/** What was read; the rows are made when they are drawn, so a change of language names them again. */
interface Datos {
  id: number;
  nombre: string;
  macros: MacroDeDefinicion[];
  uso: UsoMacros[];
  nombres: NombresDelCatalogo;
}

const nodo = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, clase: string): HTMLElementTagNameMap[K] => {
  const creado = document.createElement(etiqueta);
  creado.className = clase;
  return creado;
};

/** «MACRO1 · Nombres del titular»; a column with nothing to call it by is its marker alone, as the catalogue of the editor says it. */
const nombreDeFila = (fila: FilaDeUso): string => (fila.etiqueta === null ? `MACRO${fila.n}` : t('whatsmkt.mensaje.macro', { n: fila.n, etiqueta: fila.etiqueta }));

function mensajesDeFila(fila: FilaDeUso): string {
  if (fila.mensajes.length === 0) return t('whatsmkt.uso.ninguno');
  const nombres = fila.mensajes.map((mensaje) => (mensaje.deshabilitado ? t('whatsmkt.uso.deshabilitado', { nombreCitado: citado(mensaje.nombre) }) : citado(mensaje.nombre)));
  return t('whatsmkt.uso.mensajes', { lista: new Intl.ListFormat(locale(), { type: 'conjunction' }).format(nombres) });
}

export function montarUsoMacros(opciones: OpcionesUsoMacros): ControladorUsoMacros {
  const titulo = opciones.raiz.querySelector<HTMLElement>('#wm-uso-titulo')!;
  const lista = opciones.raiz.querySelector<HTMLElement>('ul')!;
  let datos: Datos | null = null;
  /** Each call takes the next number: only the last one may write. */
  let ultima = 0;

  function pintar(): void {
    opciones.raiz.hidden = datos === null;
    if (datos === null) return;
    titulo.textContent = t('whatsmkt.uso.titulo', { nombreCitado: citado(datos.nombre) });
    lista.replaceChildren(
      ...filasDeUsoDeMacros(datos.macros, datos.uso, datos.nombres.variable, datos.nombres.funcion).map((fila) => {
        const item = document.createElement('li');
        item.className = 'wm-uso__fila';
        const nombre = nodo('span', 'wm-uso__nombre');
        nombre.textContent = nombreDeFila(fila);
        const mensajes = nodo('p', 'field__hint');
        mensajes.textContent = mensajesDeFila(fila);
        item.append(nombre, mensajes);
        return item;
      }),
    );
  }

  async function releer(): Promise<void> {
    const propia = ++ultima;
    const id = opciones.definicionId();
    // Another definition, or none: what was on screen is not its. The same one stays until the new answer, so the block does not blink.
    if (id === null || datos?.id !== id) {
      datos = null;
      pintar();
    }
    if (id === null) return;
    try {
      const [definicion, uso, nombres] = await Promise.all([obtenerDefinicion(id), obtenerUsoMacros(), nombresDelCatalogo()]);
      if (propia !== ultima) return;
      datos = { id, nombre: definicion.nombre, macros: macrosDeLaDefinicionGuardada(definicion.version.contenido.columnas), uso: uso.macros, nombres };
    } catch {
      // Not shown rather than made up: a failure here is not «ningún mensaje la usa», and the rest of the panel does not depend on it.
      if (propia !== ultima) return;
      datos = null;
    }
    pintar();
  }

  return { releer, repintar: pintar };
}

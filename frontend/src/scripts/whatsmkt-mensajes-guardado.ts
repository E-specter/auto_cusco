/**
 * The summary before a message is saved with columns that are new (T-WM-F5, docs/whatsmkt-interfaz.md §17.6 and §17.7): one dialog that says what
 * saving will write (the version of the message, the version of the definition with its new columns, the ones it reuses), saves on confirm and
 * answers what the backend answers: the definition changed meanwhile (409), the definition refused the columns, the definition was saved and the
 * message was not, or the call failed. It writes nothing until the person confirms; a 409 asks for the summary again and never saves by itself.
 *
 *     const resultado = await pedirGuardado({ dialogo, boton, pedido, destinoColumnas });
 *
 * The page puts the dialog (`[data-guardado-resumen]`); this fills it and moves its focus.
 */

import { ApiError, mensajeDeError } from '../lib/api';
import { problemasDeError } from '../lib/api-definiciones';
import {
  guardarConColumnas,
  resumenDeGuardado,
  type DefinicionGuardada,
  type PeticionGuardadoConColumnas,
  type PeticionResumenGuardado,
  type ResumenGuardado,
} from '../lib/api-whatsmkt';
import { ocupado } from '../lib/dom';
import { openWhenFree } from '../lib/dialogs';
import type { Expresion } from '../lib/expresion';
import { locale, t, traducirPorPrefijo } from '../lib/i18n';
import { textoDeProblema } from '../lib/plataformas-texto';
import { textoDeProblemaDelMensaje } from '../lib/whatsmkt-mensaje';
import { mensajeProblema } from './editor-texto';

/** The sentence of a definition the constructor refused. */
const CLAVE_DEFINICION_INVALIDA = 'whatsmkt.guardado.definicionInvalida';
const CODIGO_DESACTUALIZADA = 'definicion_desactualizada';
const CODIGO_DEFINICION_INVALIDA = 'definicion_invalida';
const CODIGO_TEXTO_INVALIDO = 'texto_guardado_invalido';
const CODIGO_NOMBRE_REPETIDO = 'nombre_repetido';
const ESTADO_INVALIDO = 400;
const ESTADO_CONFLICTO = 409;

export interface PedidoDeGuardado {
  /** The message to add a version to, or `null` for a new one. */
  textoId: number | null;
  /** The name of a new message; a saved one ignores it. */
  nombre: string;
  expresion: Expresion;
  /** The label of the column each pending node creates, by the index of the node. */
  etiquetas: Record<string, string>;
}

export interface OpcionesDeGuardado {
  dialogo: HTMLDialogElement;
  /** The «Guardar» of the panel: busy while the summary is asked for. */
  boton: HTMLButtonElement;
  pedido: PedidoDeGuardado;
  /** Where «Editar en Columnas de carga» goes and how it reads. */
  destinoColumnas: () => { href: string; texto: string };
}

export type ResultadoDeGuardado =
  /** Saved: the message and, if it had new columns, the definition. */
  | { tipo: 'guardado'; resumen: ResumenGuardado }
  /** The dialog was closed with nothing saved. `definicionCambio`: the definition has other columns now; `sinDefinicion`: there is no default definition any more. */
  | { tipo: 'cerrado'; definicionCambio: boolean; sinDefinicion: boolean }
  /** The backend refused the message itself (its text or its name): the editor says it, not the dialog. */
  | { tipo: 'rechazado'; error: ApiError };

const citado = (nombre: string): string => t('camposAdicionales.nombreCitado', { campo: nombre });

const nodo = <K extends keyof HTMLElementTagNameMap>(etiqueta: K, texto = ''): HTMLElementTagNameMap[K] => {
  const creado = document.createElement(etiqueta);
  creado.textContent = texto;
  return creado;
};

/** What the error says of the message, as the editor's summary says it (the module's own sentence, or the engine's). */
const textoDelProblemaDelMensaje = (problema: Parameters<typeof mensajeProblema>[0] & { codigo_contexto?: string | null }): string =>
  textoDeProblemaDelMensaje(problema) ?? mensajeProblema(problema);

/** The definition that was written when the message was not, if the error says so. */
function definicionGuardadaDe(error: unknown): DefinicionGuardada | null {
  const guardada = error instanceof ApiError ? error.cuerpo?.definicion_guardada : null;
  return guardada ? (guardada as DefinicionGuardada) : null;
}

/** The reason a refused message gives, in the words of the editor; the server's own sentence for anything else. */
function motivoDe(error: unknown): string {
  const problemas = problemasDeError(error);
  return problemas.length > 0 ? problemas.map(textoDelProblemaDelMensaje).join(' ') : mensajeDeError(error);
}

export function pedirGuardado(opciones: OpcionesDeGuardado): Promise<ResultadoDeGuardado> {
  const { dialogo, boton, pedido } = opciones;
  const q = <T extends Element>(selector: string) => dialogo.querySelector<T>(selector)!;
  const el = {
    aviso: q<HTMLElement>('[data-guardado-aviso]'),
    avisoTexto: q<HTMLElement>('[data-guardado-aviso-texto]'),
    alerta: q<HTMLElement>('[data-guardado-alerta]'),
    alertaTexto: q<HTMLElement>('[data-guardado-alerta-texto]'),
    motivo: q<HTMLElement>('[data-guardado-motivo]'),
    lista: q<HTMLElement>('[data-guardado-lista]'),
    problemas: q<HTMLElement>('[data-guardado-problemas]'),
    nota: q<HTMLElement>('[data-guardado-nota]'),
    editar: q<HTMLAnchorElement>('[data-guardado-editar]'),
    seguir: q<HTMLButtonElement>('[data-guardado-seguir]'),
    confirmar: q<HTMLButtonElement>('[data-guardado-confirmar]'),
  };
  const alta = new AbortController();
  let resumen: ResumenGuardado | null = null;
  let definicionCambio = false;
  let sinDefinicion = false;

  return new Promise((resolver) => {
    let terminado = false;
    const terminar = (resultado: ResultadoDeGuardado): void => {
      if (terminado) return;
      terminado = true;
      alta.abort();
      if (dialogo.open) dialogo.close();
      resolver(resultado);
    };
    const cerrar = (): void => terminar({ tipo: 'cerrado', definicionCambio, sinDefinicion });

    /** What the summary asks about: the message as it is in the editor. */
    const consulta = (): PeticionResumenGuardado => ({
      texto_id: pedido.textoId,
      ...(pedido.textoId === null ? { nombre: pedido.nombre } : {}),
      expresion: pedido.expresion,
      etiquetas: pedido.etiquetas,
    });
    /** What saving sends: the same, and the definition and the version the summary was made on (the 409 compares them). */
    const cuerpo = (): PeticionGuardadoConColumnas => ({
      ...consulta(),
      definicion_id: resumen?.definicion?.id ?? null,
      version_base: resumen?.definicion?.version_actual ?? null,
    });

    function liberarBoton(): void {
      boton.removeAttribute('aria-busy');
      boton.disabled = false;
    }

    /** Opens the dialog the first time; later calls only repaint it. */
    async function abrir(): Promise<void> {
      liberarBoton();
      if (dialogo.open) return;
      // The focus comes back here when the dialog closes (it is the one that was in the page when it opened).
      boton.focus();
      await openWhenFree(dialogo);
    }

    /** The parts of the dialog that are on: what the state shows and what it hides. */
    function vista(partes: { aviso?: string; alerta?: string; motivo?: string; lista?: boolean; problemas?: boolean; guardar?: boolean; editar?: boolean }): void {
      el.aviso.hidden = partes.aviso === undefined;
      el.avisoTexto.textContent = partes.aviso ?? '';
      el.alerta.hidden = partes.alerta === undefined;
      el.alertaTexto.textContent = partes.alerta ?? '';
      el.motivo.hidden = !partes.motivo;
      el.motivo.textContent = partes.motivo ?? '';
      el.lista.hidden = !partes.lista;
      // What is hidden is emptied too: a list of an earlier summary would still be there for a reader of the tree.
      if (!partes.lista) el.lista.replaceChildren();
      el.nota.hidden = !partes.lista;
      el.problemas.hidden = !partes.problemas;
      el.confirmar.hidden = !partes.guardar;
      const destino = opciones.destinoColumnas();
      el.editar.hidden = !partes.editar;
      el.editar.href = destino.href;
      el.editar.textContent = destino.texto;
    }

    function pintarLista(r: ResumenGuardado): void {
      const items: HTMLElement[] = [];
      const m = r.mensaje;
      items.push(
        nodo(
          'li',
          m.version_actual === null
            ? t('whatsmkt.guardado.mensajePrimera', { nombreCitado: citado(m.nombre) })
            : t('whatsmkt.guardado.mensaje', { nombreCitado: citado(m.nombre), nueva: m.version_nueva, actual: m.version_actual }),
        ),
      );
      const d = r.definicion;
      if (d && d.version_nueva !== null && r.nuevas.length > 0) {
        const item = nodo(
          'li',
          t(r.nuevas.length === 1 ? 'whatsmkt.guardado.definicionUna' : 'whatsmkt.guardado.definicion', {
            nombreCitado: citado(d.nombre),
            nueva: d.version_nueva,
            actual: d.version_actual,
            n: r.nuevas.length,
          }),
        );
        const columnas = nodo('ul');
        columnas.append(...r.nuevas.map((c) => nodo('li', t('whatsmkt.guardado.columna', { n: c.columna, expresion: c.etiqueta ?? '' }))));
        item.append(columnas);
        items.push(item);
      }
      if (r.reusadas.length > 0) {
        const lista = new Intl.ListFormat(locale(), { type: 'conjunction' }).format(r.reusadas.map((c) => String(c.columna)));
        items.push(
          nodo('li', r.reusadas.length === 1 ? t('whatsmkt.guardado.reusadaUna', { n: r.reusadas[0].columna }) : t('whatsmkt.guardado.reusadas', { lista })),
        );
      }
      el.lista.replaceChildren(...items);
      el.nota.textContent = t('whatsmkt.guardado.nota');
    }

    /** The summary on screen, with the warning of a 409 above it when there is one (the focus goes to the warning, and to «Guardar» without it). */
    function mostrarResumen(r: ResumenGuardado, aviso?: string): void {
      resumen = r;
      pintarLista(r);
      vista({ aviso, lista: true, guardar: true });
      (aviso === undefined ? el.confirmar : el.aviso).focus();
    }

    function mostrarError(error: unknown): void {
      vista({ alerta: mensajeDeError(error), lista: resumen !== null, guardar: resumen !== null });
      if (resumen !== null) el.confirmar.focus();
      else el.seguir.focus();
    }

    /** The definition refused the new columns: the constructor's problems, and the way to the constructor. Nothing was written. */
    function mostrarInvalida(error: ApiError): void {
      el.problemas.replaceChildren(...problemasDeError(error).map((problema) => nodo('li', problema.codigo.startsWith('plataforma_') ? textoDeProblema(problema) : traducirPorPrefijo('textoEnriquecido.codigo', problema.codigo, problema.detalle))));
      vista({ alerta: t(CLAVE_DEFINICION_INVALIDA), problemas: true, editar: true });
      el.seguir.focus();
    }

    function mostrarSoloDefinicion(guardada: DefinicionGuardada, error: unknown): void {
      definicionCambio = true;
      vista({ alerta: t('whatsmkt.guardado.soloDefinicion', { nombreCitado: citado(guardada.nombre), n: guardada.version }), motivo: motivoDe(error) });
      el.seguir.focus();
    }

    /** The definition is not the one the summary was made on: the summary again, with the warning, or the warning alone when there is no definition. */
    async function alDesactualizada(error: ApiError): Promise<void> {
      definicionCambio = true;
      const nombre = error.cuerpo?.nombre;
      if (typeof nombre !== 'string') {
        sinDefinicion = true;
        resumen = null;
        vista({ aviso: t('whatsmkt.codigo.definicion_desactualizada_sinDefinicion') });
        el.aviso.focus();
        return;
      }
      const aviso = t('whatsmkt.codigo.definicion_desactualizada', { nombreCitado: citado(nombre), version: Number(error.cuerpo?.version) });
      resumen = null;
      try {
        mostrarResumen(await resumenDeGuardado(consulta()), aviso);
      } catch (otro) {
        await alFallar(otro);
      }
    }

    /** What a refusal is: the editor's (the message or its name), or the dialog's. */
    async function alFallar(error: unknown): Promise<void> {
      const guardada = definicionGuardadaDe(error);
      if (error instanceof ApiError && !guardada) {
        const delMensaje = error.status === ESTADO_INVALIDO && error.codigo === CODIGO_TEXTO_INVALIDO;
        const delNombre = error.status === ESTADO_CONFLICTO && error.codigo === CODIGO_NOMBRE_REPETIDO;
        if (delMensaje || delNombre) return terminar({ tipo: 'rechazado', error });
      }
      await abrir();
      if (guardada) return mostrarSoloDefinicion(guardada, error);
      if (error instanceof ApiError && error.status === ESTADO_INVALIDO && error.codigo === CODIGO_DEFINICION_INVALIDA) return mostrarInvalida(error);
      if (error instanceof ApiError && error.status === ESTADO_CONFLICTO && error.codigo === CODIGO_DESACTUALIZADA) return alDesactualizada(error);
      return mostrarError(error);
    }

    async function confirmar(): Promise<void> {
      if (resumen === null) return;
      ocupado(el.confirmar, true);
      try {
        terminar({ tipo: 'guardado', resumen: await guardarConColumnas(pedido.textoId, cuerpo()) });
      } catch (error) {
        await alFallar(error);
      } finally {
        ocupado(el.confirmar, false);
      }
    }

    el.confirmar.addEventListener('click', () => void confirmar(), { signal: alta.signal });
    el.seguir.addEventListener('click', cerrar, { signal: alta.signal });
    // Escape closes the dialog on its own: it is «Seguir editando», and nothing was written.
    dialogo.addEventListener('close', cerrar, { signal: alta.signal });

    boton.setAttribute('aria-busy', 'true');
    boton.disabled = true;
    void (async () => {
      try {
        const primero = await resumenDeGuardado(consulta());
        await abrir();
        mostrarResumen(primero);
      } catch (error) {
        await alFallar(error);
      }
    })();
  });
}

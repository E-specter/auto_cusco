/**
 * Behaviour of the rich-text editor (docs/motor-texto-enriquecido-interfaz.md
 * §2 to §4; mount contract §9.2). The markup is `components/EditorTexto.astro`.
 *
 * The page renders the component, listens for `expresioncambiada` on its root
 * and then calls `montarEditor`. The editor talks to the backend itself:
 * validation and preview 500 ms after the last change, cancelling the request
 * before. It never decides on its own whether the text is valid, how long it
 * can get or what a function returns — it shows what the backend answered.
 *
 * State lives in `lib/expresion.ts` (pieces) and `lib/editor-texto.ts`
 * (helpers); this file only paints it and wires the controls.
 */

import { ApiError } from '../lib/api';
import {
  obtenerCatalogo,
  previsualizarTexto,
  validarTexto,
  type CatalogoTexto,
  type MuestraTexto,
  type PrevisualizacionTexto,
  type ValidacionTexto,
} from '../lib/api-texto-enriquecido';
import { etiquetaVariable, humanizarNombre } from '../lib/campos';
import {
  aVariableDirecta,
  agruparPorOrigen,
  anclaDe,
  anchoDeTramo,
  argumentosIniciales,
  cambiarVariableDirecta,
  conArgumento,
  consultaDelBuscador,
  disparadorEn,
  errorDeParametro,
  esReferencia,
  leerArgumento,
  nivelDeLargo,
  nodoDePieza,
  piezaDeAncla,
  resumenFunciones,
  textoArgumento,
  tramoPegado,
  type Ancla,
  type NivelLargo,
} from '../lib/editor-texto';
import {
  aExpresion,
  agregarFuncion,
  catalogoDe,
  desdeExpresion,
  editarTramo,
  fijarArgumentos,
  funcionesCompatibles,
  insertarVariable,
  marcarObligatoria,
  moverFuncion,
  posicionTramo,
  quitarFuncion,
  quitarVariable,
  tipoEnPosicion,
  ubicarProblemas,
  type Argumento,
  type Expresion,
  type LlamadaFuncion,
  type Pieza,
  type PiezaVariable,
  type Problema,
  type ProblemaUbicado,
} from '../lib/expresion';
import { t, traducirPorPrefijo } from '../lib/i18n';
import { crearSelectorPatronFecha } from './selector-patron-fecha';
import { crearBuscadorFunciones } from './selector-funcion';
import { crearBuscadorVariables, etiquetaTipo, type BuscadorVariables } from './selector-variable';
import type { components } from '../lib/contrato-api';

type Esquemas = components['schemas'];
type FuncionCatalogo = Esquemas['FuncionRespuesta'];
type ParametroCatalogo = Esquemas['ParametroRespuesta'];
type Columna = Esquemas['ColumnaRespuesta'];

export const EVENTO_EXPRESION = 'expresioncambiada';

/**
 * The variables that are the contact's WhatsApp link, in MOWA and in WhatsMKT: their pill carries the message-circle icon.
 * shortcut: los nombres de las variables de WhatsApp van fijos; pasar a un dato del catálogo si aparece un tercero.
 */
const VARIABLES_WHATSAPP = new Set(['whatsapp_contacto', 'whatsapp']);

/**
 * The variable search while it is open: where in which text run it will insert and what was typed to filter it. From `[@`
 * (`desdeBoton` false) `inicio` is where the trigger starts and the text run drives the search; from the button it is the
 * caret, and the search has a field of its own.
 */
type Disparo = { indice: number; inicio: number; desdeBoton: boolean; consulta: string; buscador: BuscadorVariables };

/** Same wait as the portfolio summary: long enough not to fire on every key. */
const ESPERA = 500;

export interface LargoTexto {
  /** Length of the sample's text; `null` until a preview arrives. */
  actual: number | null;
  /** The most the text can reach, when the backend could bound it. */
  maximo: number | null;
  /** The context's limit (160 for the MOWA MES speech); `null` without one. */
  limite: number | null;
  /** Why the backend could not bound it, when it could not. */
  sinCota: { codigo: string; detalle: string } | null;
}

export interface EstadoEditor {
  expresion: Expresion;
  /** 'externo' after `fijarExpresion`: not an unsaved change. */
  origen: 'usuario' | 'externo';
  /** A validation is scheduled or in flight. */
  pendiente: boolean;
  /** No problems in the last finished validation. */
  valida: boolean;
  /** Placed on the editor's pieces (`pieza: null` is the whole text). */
  problemas: ProblemaUbicado[];
  largo: LargoTexto;
}

/** A variable node of an expression: what `piezaAlInsertar` gives back and what `expresion()` carries for a pill. */
export type NodoVariable = Extract<Expresion['nodos'][number], { tipo: 'variable' }>;

/** What a page is asked about each pill (§14.1): the node it is in `expresion().nodos`, its variable and its calls. */
export interface PiezaDecorable {
  nodo: number;
  nombre: string;
  funciones: readonly LlamadaFuncion[];
}

/** What a page adds to a pill: only what is seen and read changes, never the expression nor its problems. */
export interface DecoracionPieza {
  /** In place of the catalogue's label; it goes into the 24-letter cut. */
  nombre?: string;
  /** After the name, outside the cut: `aria-hidden`, so what it says belongs in `accesible`. */
  insignia?: { texto: string; error?: boolean };
  /** The accessible name the editor builds («Titular, mayúsculas»); «con un problema» and «Abre…» are still added. */
  accesible?: string;
  /** Lines under the panel's heading, already translated. */
  notasPanel?: string[];
  /** The panel offers no functions: this text and, if any, a link. */
  sinFunciones?: { texto: string; enlace?: { texto: string; href: string } };
}

export interface OpcionesEditor {
  /** The catalogue context: variables, functions, limit and threshold come from it. */
  contexto: string;
  /** Initial expression; `null` is an empty one. */
  expresion?: Expresion | null;
  /** `false`: the page sets the sample with `fijarMuestra` (the column builder). */
  controlMuestra?: boolean;
  /** `'ninguno'`: the screen shows one summary for every editor (§9.4). */
  resumen?: 'propio' | 'ninguno';
  /** An old version, opened to look at: nothing can change (§5.1). */
  soloLectura?: boolean;
  /**
   * A direct-variable column (§5.3): a select of variables instead of the line
   * of pieces, and the variable's panel of functions always open. An
   * expression with text is reduced to its first variable.
   */
  soloVariable?: boolean;
  /**
   * What the panel of a piece says where the context does not admit functions (`admite_funciones: false` in the catalogue):
   * the page's own words and, if it has one, a link to where they are made. The engine names no channel and brings no text.
   * Without it a context that does not admit functions just does not offer «Agregar función».
   */
  sinFunciones?: { texto: string; enlace?: { texto: string; href: string } };
  /**
   * How the pill of a variable the context does not know is named (a saved text may carry one: a macro that no longer exists).
   * Without it, the technical name as it is.
   */
  nombreDesconocida?: (nombre: string) => string;
  /**
   * Asked for every pill each time the expression changes (and on `repintarPiezas`), so a mark that depends on the order is
   * renumbered live. `null`, or a field it lacks, leaves that part as without the hook (§14.1).
   */
  decorarPieza?: (pieza: PiezaDecorable) => DecoracionPieza | null;
  /**
   * Measures the length the counter shows, for a context that counts the saved text and not the preview with data (§14.1). Synchronous
   * and cheap: it is asked each time the counter is painted. With a number, that number replaces the preview's in the whole counter
   * (text, level, colour, tags, announcement; no «· hasta», no `sin_cota` note); with `null`, or without it, the counter is the preview's.
   */
  medirLargo?: (expresion: Expresion) => number | null;
  /**
   * `false`: no panel offers «Obligatoria» (nor its hint), for a context where the mark decides nothing (§14.1). Only the control goes: a
   * piece that comes marked keeps `obligatoria: true` in `expresion()`, also when its functions change. Default `true`.
   */
  admiteObligatoria?: boolean;
  /**
   * Asked when a variable is chosen in the search (button or `[@`), before it goes in: the node it gives replaces the chosen variable, with
   * its functions and its mark, in a single insertion (one change, one event, the announcement and the panel about the one that went in).
   * `null`, or without it, the chosen variable goes in as it is (§14.1). Synchronous.
   */
  piezaAlInsertar?: (nombre: string) => NodoVariable | null;
  /** `false`: the editor does not show its preview (title, sample control, result, hints); the counter stays. */
  vistaPrevia?: boolean;
  muestra?: MuestraTexto;
}

export interface ControladorEditor {
  /** Replace the expression, close panels and validate again. Not a user change. */
  fijarExpresion(expresion: Expresion | null): void;
  fijarMuestra(muestra: MuestraTexto): void;
  /** Open the problem's piece and focus its field. `indice` counts `estado().problemas`. */
  irAProblema(indice: number): void;
  /** The current tree, ready for the request. */
  expresion(): Expresion;
  estado(): EstadoEditor;
  /**
   * Before saving: `true` when the text may be saved. Otherwise the summary
   * turns into an alert and the focus goes to the first problem (with
   * `resumen: 'propio'`); with a validation still pending it just says no.
   */
  comprobarAntesDeGuardar(): boolean;
  fijarSoloLectura(soloLectura: boolean): void;
  /**
   * A note about the sample, already translated, shown right under the
   * preview it qualifies and said once to a screen reader («Ningún producto
   * de la muestra cae en…»). `null` removes it. The page owns the text: it
   * calls this again after a language change.
   */
  fijarNotaMuestra(texto: string | null): void;
  /** Asks `decorarPieza` again for every pill without changing the expression and without emitting (after a save, a language change). */
  repintarPiezas(): void;
  /**
   * The page's line between the pieces and the preview, already translated, in a polite live region that is always there.
   * `null` empties it; the editor never empties it by itself.
   */
  fijarAviso(aviso: { texto: string; nivel: 'hint' | 'warning' } | null): void;
  /** A second counter after the characters' one; said once to a screen reader when it turns to error. `null` removes it. */
  fijarContadorExtra(contador: { texto: string; error: boolean } | null): void;
  /** Puts the focus on the pill of node `nodo` of the expression, without opening its panel. Anything else does nothing. */
  irAPieza(nodo: number): void;
  /**
   * Unmount: removes the document listeners, cancels the scheduled and the
   * in-flight requests and stops emitting. The markup stays; the page removes
   * it. Call it before taking the component out of the page.
   */
  destruir(): void;
}

interface ProblemaAnclado {
  problema: Problema;
  ancla: Ancla;
}

interface Vista {
  columna: Columna;
  excluida: Esquemas['ExclusionFilaRespuesta'] | null;
  /** Variable piece id → node index, as of the request that produced it. */
  nodos: Map<string, number>;
}

const ejemplo = (): MuestraTexto => ({ tipo: 'ejemplo', cantidad: 1 });

/** A problem's message: the code's text, or the backend's detail for a code we lack. */
export function mensajeProblema(problema: Pick<Problema, 'codigo' | 'detalle'>): string {
  return traducirPorPrefijo('textoEnriquecido.codigo', problema.codigo, problema.detalle);
}

function nombreTraducido(clave: string, respaldo: string): string {
  const texto = t(clave);
  return texto === clave ? humanizarNombre(respaldo) : texto;
}

export async function montarEditor(raiz: HTMLElement, opciones: OpcionesEditor): Promise<ControladorEditor> {
  const id = raiz.id;
  const q = <T extends Element>(selector: string) => raiz.querySelector<T>(selector)!;
  const el = {
    resumen: q<HTMLElement>('[data-resumen]'),
    resumenTitulo: q<HTMLElement>('[data-resumen-titulo]'),
    resumenLista: q<HTMLElement>('[data-resumen-lista]'),
    linea: q<HTMLElement>('[data-linea]'),
    errorTramo: q<HTMLElement>('[data-error-tramo]'),
    agregar: q<HTMLButtonElement>('[data-agregar-variable]'),
    pista: q<HTMLElement>('[data-pista-disparador]'),
    disparadorAnuncio: q<HTMLElement>('[data-disparador-anuncio]'),
    selectorHueco: q<HTMLElement>('[data-selector-hueco]'),
    panelHueco: q<HTMLElement>('[data-panel-hueco]'),
    controlMuestra: q<HTMLElement>('[data-control-muestra]'),
    botonesMuestra: [...raiz.querySelectorAll<HTMLButtonElement>('[data-muestra]')],
    producto: q<HTMLElement>('[data-producto]'),
    fecha: q<HTMLInputElement>('[data-muestra-fecha]'),
    pagare: q<HTMLInputElement>('[data-muestra-pagare]'),
    errorMuestra: q<HTMLElement>('[data-muestra-error]'),
    resultado: q<HTMLElement>('[data-resultado]'),
    largoTexto: q<HTMLElement>('[data-largo-texto]'),
    largoNivel: q<HTMLElement>('[data-largo-nivel]'),
    largoAnuncio: q<HTMLElement>('[data-largo-anuncio]'),
    aviso: q<HTMLElement>('[data-aviso]'),
    notaMuestra: q<HTMLElement>('[data-nota-muestra]'),
    notaAnuncio: q<HTMLElement>('[data-nota-anuncio]'),
    sinConexion: q<HTMLElement>('[data-sin-conexion]'),
    problemasFila: q<HTMLElement>('[data-problemas-fila]'),
    directa: q<HTMLElement>('[data-directa]'),
    directaSelect: q<HTMLSelectElement>('[data-directa-select]'),
    barra: q<HTMLElement>('[data-barra]'),
  };
  const soloVariable = Boolean(opciones.soloVariable);
  raiz.classList.toggle('editor-texto--sinVista', opciones.vistaPrevia === false);
  /** After `destruir()`: no request, no event, no repaint from outside. */
  let destruido = false;

  const icono = (nombre: string): Node =>
    q<HTMLTemplateElement>(`template[data-icono="${nombre}"]`).content.firstElementChild!.cloneNode(true);

  let catalogo: CatalogoTexto;
  try {
    catalogo = await obtenerCatalogo(opciones.contexto);
  } catch (error) {
    el.linea.replaceChildren();
    const aviso = document.createElement('p');
    aviso.className = 'muted';
    aviso.textContent = t('editorTexto.sinCatalogo');
    el.linea.append(aviso);
    throw error;
  }
  const tipos = catalogoDe(catalogo);
  /** `false` in the catalogue of a context that takes no functions (the message of a channel): nothing to add to a piece. */
  const admiteFunciones = catalogo.contexto.admite_funciones;

  const piezasDe = (expresion: Expresion | null | undefined): Pieza[] =>
    desdeExpresion(soloVariable ? aVariableDirecta(expresion) : expresion);

  const s = {
    piezas: piezasDe(opciones.expresion),
    /** Id of the variable whose panel is open. */
    abierta: null as string | null,
    /** The variable search, open from `[@` or from the button; `null` when closed. */
    disparo: null as Disparo | null,
    /** Last text run with focus and its caret: where «Insertar variable» opens the search. */
    ultimoTramo: null as { indice: number; cursor: number } | null,
    /** Piece whose part of the result is highlighted (hover or focus). */
    resaltada: null as string | null,
    problemas: [] as ProblemaAnclado[],
    origen: 'externo' as 'usuario' | 'externo',
    programado: false,
    enCurso: false,
    validada: false,
    valida: false,
    sinConexion: false,
    cota: null as number | null,
    sinCota: null as ValidacionTexto['sin_cota'],
    vista: null as Vista | null,
    muestra: opciones.muestra ?? ejemplo(),
    soloLectura: Boolean(opciones.soloLectura),
    /** The summary speaks up only after a refused save, until the next edit. */
    alertar: false,
    nivelAnunciado: null as NivelLargo | null,
    /** The page's second counter is in error: it is said to a screen reader only when it turns so. */
    extraEnError: false,
    /** What the sample's hints said last, so a repaint that changes nothing does not make a screen reader say it again. */
    pistas: '',
  };

  const resumenPropio = (opciones.resumen ?? 'propio') === 'propio';

  // ---- Reading the catalogue -------------------------------------------------------------

  const variableDe = (nombre: string) => catalogo.contexto.variables.find((v) => v.nombre === nombre);
  const funcionDe = (nombre: string): FuncionCatalogo | undefined =>
    catalogo.funciones.find((f) => f.nombre === nombre);
  const desconocida = (nombre: string): boolean => !variableDe(nombre);
  const nombreVariable = (nombre: string): string => {
    const variable = variableDe(nombre);
    return variable ? etiquetaVariable(variable) : (opciones.nombreDesconocida?.(nombre) ?? nombre);
  };
  const nombreFuncion = (nombre: string): string => {
    const funcion = funcionDe(nombre);
    return funcion ? nombreTraducido(funcion.clave_nombre, nombre) : humanizarNombre(nombre);
  };
  const nombreParametro = (parametro: ParametroCatalogo): string =>
    nombreTraducido(parametro.clave_nombre, parametro.nombre);

  const indiceDe = (idPieza: string): number =>
    s.piezas.findIndex((p) => p.tipo === 'variable' && p.id === idPieza);
  const piezaAbierta = (): PiezaVariable | null => {
    const pieza = s.abierta === null ? undefined : s.piezas[indiceDe(s.abierta)];
    return pieza?.tipo === 'variable' ? pieza : null;
  };

  // ---- Problems --------------------------------------------------------------------------

  function problemasActuales(): ProblemaUbicado[] {
    return s.problemas.map(({ problema, ancla }) => ({ ...problema, pieza: piezaDeAncla(s.piezas, ancla) }));
  }

  const problemasDePieza = (indice: number) => problemasActuales().filter((p) => p.pieza === indice);

  /** A problem's message; a refused parameter says the range the catalogue gives (interface rules §13.4). */
  function mensajeDe(problema: ProblemaUbicado): string {
    const fi = problema.ubicacion?.funcion;
    const nombre = problema.ubicacion?.parametro;
    const pieza = problema.pieza === null ? undefined : s.piezas[problema.pieza];
    if (problema.codigo === 'parametro_invalido' && pieza?.tipo === 'variable' && fi !== null && fi !== undefined && nombre) {
      const llamada = pieza.funciones[fi];
      const funcion = llamada ? funcionDe(llamada.nombre) : undefined;
      const indice = funcion?.parametros.findIndex((p) => p.nombre === nombre) ?? -1;
      const parametro = funcion?.parametros[indice];
      const error = parametro ? errorDeParametro(parametro, llamada.args[indice]) : null;
      if (parametro && error) return t(error.clave, { ...error.valores, parametro: nombreParametro(parametro) });
    }
    return mensajeProblema(problema);
  }

  /**
   * How the editor calls a piece that is already on the line: the page's `nombre`, whole and without the badge, and otherwise the
   * catalogue's label. The pill, its panel, the announcement on insert, the run after it, the place of a problem and the «falta el
   * dato» note all say it this way (§14.1). The search and a variable used as a parameter keep `nombreVariable`.
   */
  function nombreDePieza(pieza: PiezaVariable): string {
    return decoracionDe(pieza)?.nombre ?? nombreVariable(pieza.nombre);
  }

  function nombreTramo(indice: number): string {
    const posicion = posicionTramo(s.piezas, indice);
    const anterior = s.piezas[indice - 1];
    return t(`editorTexto.tramo.${posicion.caso}`, {
      variable: posicion.variable && anterior?.tipo === 'variable' ? nombreDePieza(anterior) : '',
    });
  }

  /** Where a problem is, in words, for the summary («Titular · Primeros caracteres»). */
  function lugarProblema(problema: ProblemaUbicado): string {
    if (problema.pieza === null) return t('editorTexto.problema.todo');
    const pieza = s.piezas[problema.pieza];
    if (!pieza) return t('editorTexto.problema.todo');
    if (pieza.tipo === 'texto') return nombreTramo(problema.pieza);
    const partes = [nombreDePieza(pieza)];
    const indiceFuncion = problema.ubicacion?.funcion;
    const llamada = indiceFuncion === null || indiceFuncion === undefined ? undefined : pieza.funciones[indiceFuncion];
    if (llamada) {
      partes.push(nombreFuncion(llamada.nombre));
      const parametro = funcionDe(llamada.nombre)?.parametros.find((p) => p.nombre === problema.ubicacion?.parametro);
      if (parametro) partes.push(nombreParametro(parametro));
    }
    return partes.join(' · ');
  }

  // ---- Event -----------------------------------------------------------------------------

  const pendiente = () => s.programado || s.enCurso;

  function largo(): LargoTexto {
    return {
      actual: s.vista?.columna.largo ?? null,
      maximo: s.cota,
      limite: catalogo.contexto.limite_largo,
      sinCota: s.sinCota ? { codigo: s.sinCota.codigo, detalle: s.sinCota.detalle } : null,
    };
  }

  function estado(): EstadoEditor {
    return {
      expresion: aExpresion(s.piezas),
      origen: s.origen,
      pendiente: pendiente(),
      valida: s.validada && s.valida,
      problemas: problemasActuales(),
      largo: largo(),
    };
  }

  function emitir(): void {
    if (destruido) return;
    raiz.dispatchEvent(new CustomEvent<EstadoEditor>(EVENTO_EXPRESION, { bubbles: true, detail: estado() }));
  }

  // ---- Validation and preview ------------------------------------------------------------

  let temporizador: ReturnType<typeof setTimeout> | undefined;
  let controlador: AbortController | null = null;

  function programar(): void {
    if (destruido) return;
    s.programado = true;
    el.resultado.classList.add('editor-texto__resultado--pendiente');
    clearTimeout(temporizador);
    temporizador = setTimeout(() => void comprobar(), ESPERA);
  }

  function peticionMuestra(): MuestraTexto | null {
    if (s.muestra.tipo !== 'producto_real') return s.muestra;
    // A real product needs both fields; until then the last preview stays.
    return s.muestra.fecha_corte && s.muestra.pagare ? s.muestra : null;
  }

  async function comprobar(): Promise<void> {
    s.programado = false;
    s.enCurso = true;
    controlador?.abort();
    const propio = new AbortController();
    controlador = propio;

    const enviadas = s.piezas;
    const expresion = aExpresion(enviadas);
    const muestra = peticionMuestra();

    const [validacion, vista] = await Promise.allSettled([
      validarTexto(opciones.contexto, expresion, propio.signal),
      muestra
        ? previsualizarTexto({ contexto: opciones.contexto, expresion, muestra }, propio.signal)
        : Promise.resolve(null),
    ]);
    if (propio.signal.aborted || destruido) return;
    s.enCurso = false;

    if (validacion.status === 'fulfilled') {
      s.problemas = ubicarProblemas(validacion.value.problemas, enviadas).map((problema) => ({
        problema,
        ancla: anclaDe(enviadas, problema.pieza),
      }));
      s.validada = true;
      s.valida = validacion.value.problemas.length === 0;
      s.cota = validacion.value.cota;
      s.sinCota = validacion.value.sin_cota;
      s.sinConexion = false;
    } else {
      // Unreachable or refused: nothing may be saved on a guess.
      s.valida = false;
      s.sinConexion = true;
    }

    if (vista.status === 'fulfilled') {
      el.errorMuestra.textContent = '';
      el.pagare.removeAttribute('aria-invalid');
      if (vista.value) recibirVista(vista.value, enviadas);
    } else if (vista.reason instanceof ApiError && vista.reason.codigo) {
      // An unknown pagaré or date is said under its field; the last preview stays.
      el.errorMuestra.textContent = mensajeProblema({ codigo: vista.reason.codigo, detalle: vista.reason.detail });
      el.pagare.setAttribute('aria-invalid', 'true');
    }

    if (!s.programado) el.resultado.classList.remove('editor-texto__resultado--pendiente');
    pintarProblemas();
    pintarVista();
    emitir();
  }

  function recibirVista(respuesta: PrevisualizacionTexto, enviadas: Pieza[]): void {
    const fila = respuesta.filas[0];
    const columna = fila?.columnas[0];
    if (!fila || !columna) return;
    s.vista = { columna, excluida: fila.excluida, nodos: nodoDePieza(enviadas) };
  }

  /** After any change by the analyst. */
  function cambio(): void {
    s.origen = 'usuario';
    s.alertar = false;
    programar();
    pintarResumen();
    // A page that measures the text itself gets its counter right now, without the preview's wait and round trip (§14.1).
    if (opciones.medirLargo) pintarLargo();
    // A page's hook is asked again for every pill, in the open panel too (the order of the pieces may have changed).
    if (opciones.decorarPieza) {
      actualizarPildoras();
      pintarNombrePanel();
      pintarNotas();
    }
    emitir();
  }

  // ---- Line of pieces ------------------------------------------------------------------------

  const soportaAjuste = typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content');

  /** Browsers without `field-sizing` (Firefox): size the run to its text. */
  function ajustar(area: HTMLTextAreaElement): void {
    if (soportaAjuste) return;
    area.style.inlineSize = `${anchoDeTramo(area.value)}ch`;
    area.style.blockSize = 'auto';
    area.style.blockSize = `${area.scrollHeight}px`;
  }

  /**
   * What the page's `decorarPieza` said for each pill, asked for all of them whenever the pieces change. The pieces are an
   * immutable array that every edit replaces, so the answer is kept for that array and asked again only for the next one.
   */
  let decoradas: { de: Pieza[]; por: Map<string, DecoracionPieza | null> } | null = null;

  function decoracionDe(pieza: PiezaVariable): DecoracionPieza | null {
    const decorar = opciones.decorarPieza;
    if (!decorar) return null;
    if (decoradas?.de !== s.piezas) {
      const nodos = nodoDePieza(s.piezas);
      const pedidas = s.piezas.filter((p): p is PiezaVariable => p.tipo === 'variable');
      decoradas = {
        de: s.piezas,
        por: new Map(pedidas.map((p) => [p.id, decorar({ nodo: nodos.get(p.id)!, nombre: p.nombre, funciones: p.funciones })])),
      };
    }
    return decoradas.por.get(pieza.id) ?? null;
  }

  function etiquetaPieza(
    pieza: PiezaVariable,
    conProblema: boolean,
    decoracion: DecoracionPieza | null,
  ): { visible: string; titulo: string; accesible: string } {
    const variable = decoracion?.nombre ?? nombreVariable(pieza.nombre);
    const resumen = resumenFunciones(pieza.funciones, nombreFuncion, nombreVariable);
    // The whole chain goes in the tooltip and in the accessible name; the pill itself reads short (interface rules §13.5).
    const titulo = resumen ? `${variable} · ${resumen}` : variable;
    const visible =
      pieza.funciones.length === 0
        ? variable
        : pieza.funciones.length === 1
          ? `${variable} · ${nombreFuncion(pieza.funciones[0].nombre).toLowerCase()}`
          : t('editorTexto.pildora.funciones', { variable, n: pieza.funciones.length });
    const accesible = [
      // The page's own name, when it gives one, replaces what the editor builds; the problem and «Abre…» are still the editor's.
      decoracion?.accesible ??
        [
          // «{nombre}, no existe en este contexto»: the name says it, so it does not add «con un problema».
          desconocida(pieza.nombre) ? t('editorTexto.pieza.desconocida', { variable }) : t('editorTexto.pieza.variable', { variable }),
          resumen ? `, ${resumen}` : '',
          variableDe(pieza.nombre)?.archivado ? `, ${t('camposAdicionales.archivado')}` : '',
        ].join(''),
      conProblema && !desconocida(pieza.nombre) ? t('editorTexto.pieza.conProblema') : '',
      '. ',
      t('editorTexto.pieza.abre'),
    ].join('');
    return { visible, titulo, accesible };
  }

  function crearTramo(indice: number, valor: string): HTMLTextAreaElement {
    const area = document.createElement('textarea');
    area.className = 'editor-texto__tramo';
    area.rows = 1;
    area.value = valor;
    area.dataset.tramo = String(indice);
    area.readOnly = s.soloLectura;
    area.setAttribute('aria-label', nombreTramo(indice));

    const recordar = () => {
      s.ultimoTramo = { indice, cursor: area.selectionStart ?? area.value.length };
    };
    const alMoverElCursor = () => {
      recordar();
      revisarBuscador(area, indice, false);
    };
    area.addEventListener('focus', recordar);
    area.addEventListener('keyup', alMoverElCursor);
    area.addEventListener('pointerup', alMoverElCursor);
    area.addEventListener('select', alMoverElCursor);
    area.addEventListener('blur', () => {
      if (disparoDelTramo(indice)) cerrarBuscador();
    });
    area.addEventListener('input', () => {
      s.piezas = editarTramo(s.piezas, indice, area.value);
      recordar();
      ajustar(area);
      area.closest('.editor-texto__par')?.classList.toggle('editor-texto__par--junto', tramoPegado(area.value));
      revisarBuscador(area, indice, true);
      cambio();
    });
    area.addEventListener('keydown', (evento) => {
      const disparo = disparoDelTramo(indice);
      if (disparo && teclaDelBuscador(evento, area, disparo)) return;
      const alInicio = area.selectionStart === 0 && area.selectionEnd === 0;
      const alFinal = area.selectionStart === area.value.length && area.selectionEnd === area.value.length;
      if (evento.key === 'Backspace' && alInicio && indice > 0) {
        evento.preventDefault();
        enfocarPieza(indice - 1);
      } else if (evento.key === 'Delete' && alFinal && indice < s.piezas.length - 1) {
        evento.preventDefault();
        enfocarPieza(indice + 1);
      }
    });
    return area;
  }

  function crearPildora(indice: number, pieza: PiezaVariable): HTMLButtonElement {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'editor-texto__pieza';
    boton.dataset.pieza = pieza.id;
    boton.setAttribute('aria-controls', `${id}-panel`);
    boton.setAttribute('aria-expanded', String(s.abierta === pieza.id));
    const texto = document.createElement('span');
    texto.className = 'editor-texto__piezaTexto';
    boton.append(texto);
    pintarPildora(boton, pieza, problemasDePieza(indice).length > 0);

    boton.addEventListener('click', () => alternarPanel(pieza.id));
    boton.addEventListener('keydown', (evento) => {
      if ((evento.key === 'Delete' || evento.key === 'Backspace') && !s.soloLectura) {
        evento.preventDefault();
        quitar(pieza.id);
      }
    });
    boton.addEventListener('focus', () => resaltar(pieza.id));
    boton.addEventListener('blur', () => resaltar(null));
    boton.addEventListener('pointerenter', () => resaltar(pieza.id));
    boton.addEventListener('pointerleave', () => resaltar(null));
    return boton;
  }

  function pintarPildora(boton: HTMLButtonElement, pieza: PiezaVariable, conProblema: boolean): void {
    // A variable the context does not know is in error whether or not the backend has said so yet.
    const conError = conProblema || desconocida(pieza.nombre);
    const decoracion = decoracionDe(pieza);
    const { visible, titulo, accesible } = etiquetaPieza(pieza, conError, decoracion);
    const texto = boton.querySelector<HTMLElement>('.editor-texto__piezaTexto')!;
    texto.textContent = visible;
    // The page's mark goes after the name and outside the element that cuts it, so it is never cut; what it says is in `accesible`.
    boton.querySelector('[data-insignia]')?.remove();
    if (decoracion?.insignia) {
      const insignia = document.createElement('span');
      insignia.className = `mono editor-texto__insignia${decoracion.insignia.error ? ' editor-texto__insignia--error' : ''}`;
      insignia.dataset.insignia = '';
      insignia.setAttribute('aria-hidden', 'true');
      insignia.textContent = decoracion.insignia.texto;
      texto.after(insignia);
    }
    if (variableDe(pieza.nombre)?.archivado) {
      const marca = document.createElement('span');
      marca.className = 'tag tag--advertencia editor-texto__archivado';
      marca.textContent = t('camposAdicionales.archivado');
      texto.append(' ', marca);
    }
    boton.setAttribute('aria-label', accesible);
    boton.title = titulo;
    boton.classList.toggle('editor-texto__pieza--problema', conError);
    boton.querySelector('svg')?.remove();
    // The problem's icon wins; the contact WhatsApp is the one pill that carries its own (message-circle).
    if (conError) boton.prepend(icono('triangle-alert'));
    else if (VARIABLES_WHATSAPP.has(pieza.nombre)) boton.prepend(icono('message-circle'));
  }

  function pintarLinea(): void {
    // A pill and the run after it go in a pair: while the run is short (empty, or one sign) the pair stays together on a row;
    // otherwise the pair dissolves (`display: contents`) and pill and run flow as items of the line.
    const hijos: HTMLElement[] = [];
    let pildora: HTMLButtonElement | null = null;
    s.piezas.forEach((pieza, indice) => {
      if (pieza.tipo === 'variable') {
        pildora = crearPildora(indice, pieza);
        return;
      }
      const tramo = crearTramo(indice, pieza.valor);
      if (pildora) {
        const par = document.createElement('span');
        par.className = 'editor-texto__par';
        par.classList.toggle('editor-texto__par--junto', tramoPegado(pieza.valor));
        par.append(pildora, tramo);
        hijos.push(par);
        pildora = null;
      } else {
        hijos.push(tramo);
      }
    });
    el.linea.replaceChildren(...hijos);
    el.linea.querySelectorAll('textarea').forEach(ajustar);
    pintarProblemasLinea();
  }

  function nombreAccesible(control: HTMLElement): string {
    const por = control.getAttribute('aria-labelledby');
    return (
      control.getAttribute('aria-label') ??
      (por ? document.getElementById(por)?.textContent : null) ??
      (control as HTMLInputElement).labels?.[0]?.textContent ??
      control.textContent ??
      ''
    ).trim();
  }

  function enfocarPieza(indice: number): void {
    el.linea.querySelector<HTMLElement>(`[data-pieza="${(s.piezas[indice] as PiezaVariable).id}"]`)?.focus();
  }

  function enfocarTramo(indice: number, cursor: number): void {
    const area = el.linea.querySelector<HTMLTextAreaElement>(`[data-tramo="${indice}"]`);
    if (!area) return;
    area.focus();
    area.setSelectionRange(cursor, cursor);
    s.ultimoTramo = { indice, cursor };
  }

  // ---- Inserting and removing variables ------------------------------------------------------

  const areaDe = (indice: number) => el.linea.querySelector<HTMLTextAreaElement>(`[data-tramo="${indice}"]`);

  function anunciarBuscador(texto: string): void {
    el.disparadorAnuncio.textContent = texto;
  }

  /** What the context does not offer, in words, or `undefined` when it offers everything or the text is not translated. */
  function textoDeAlcance(): string | undefined {
    const clave = catalogo.contexto.clave_alcance;
    const texto = clave ? t(clave) : '';
    return texto && texto !== clave ? texto : undefined;
  }

  /** Where, from the viewport's left edge, the character `indice` of a text run starts (a mirror of the run measures it). */
  function xDelCaracter(area: HTMLTextAreaElement, indice: number): number {
    const espejo = document.createElement('div');
    const estilo = getComputedStyle(area);
    Object.assign(espejo.style, {
      position: 'absolute',
      visibility: 'hidden',
      whiteSpace: 'pre-wrap',
      overflowWrap: 'break-word',
      width: `${area.offsetWidth + 4}px`,
      font: estilo.font,
      letterSpacing: estilo.letterSpacing,
      padding: estilo.padding,
      border: estilo.border,
      boxSizing: estilo.boxSizing,
    });
    espejo.textContent = area.value.slice(0, indice);
    const marca = document.createElement('span');
    marca.textContent = '\u200b';
    espejo.append(marca);
    document.body.append(espejo);
    const x = area.getBoundingClientRect().left + marca.offsetLeft - area.scrollLeft;
    espejo.remove();
    return x;
  }

  /**
   * Puts the search under the line, at the caret's column, as wide as a search needs (interface rules §13.2); where the line is
   * about as narrow as the search (a phone) it keeps the whole width of the line. The search opened from the button has no
   * caret to follow and stays at the left.
   */
  function alinearAlCursor(panel: HTMLElement, area: HTMLTextAreaElement, desde: number): void {
    const ANCHO = 448;
    const linea = el.linea.getBoundingClientRect();
    if (linea.width <= ANCHO + 32) return;
    const sangria = Math.max(0, Math.min(xDelCaracter(area, desde) - linea.left, linea.width - ANCHO));
    panel.style.inlineSize = `${ANCHO}px`;
    panel.style.marginInlineStart = `${sangria}px`;
  }

  /** The search a text run drives, if it is the run `indice` (the button's search has a field of its own). */
  const disparoDelTramo = (indice: number): Disparo | null =>
    s.disparo && !s.disparo.desdeBoton && s.disparo.indice === indice ? s.disparo : null;

  /**
   * Opens the search that will insert at `inicio` of a text run (interface rules §13.2). From `[@` the focus stays in the run,
   * which becomes a combobox over the list until the search closes. From the button the search brings its own field,
   * which takes the focus and is the combobox; Escape closes it and gives the focus back to the button.
   */
  function abrirBuscador(indice: number, inicio: number, desdeBoton: boolean, aviso = ''): void {
    const area = areaDe(indice);
    if (!area || s.soloLectura) return;
    cerrarBuscador();
    const buscador = crearBuscadorVariables({
      id: `${id}-variable`,
      variables: catalogo.contexto.variables.filter((v) => !v.archivado),
      ejemplo: catalogo.contexto.ejemplo,
      alcance: textoDeAlcance(),
      onElegir: insertar,
      conCampo: desdeBoton,
      onCerrar: (porEscape) => {
        cerrarBuscador();
        if (porEscape) el.agregar.focus();
      },
    });
    s.disparo = { indice, inicio, desdeBoton, consulta: '', buscador };
    if (!desdeBoton) {
      area.setAttribute('role', 'combobox');
      area.setAttribute('aria-expanded', 'true');
      area.setAttribute('aria-controls', buscador.listaId);
      area.setAttribute('aria-autocomplete', 'list');
      apuntarActiva(area, s.disparo);
    }
    el.agregar.setAttribute('aria-expanded', 'true');
    el.selectorHueco.replaceChildren(buscador.raiz);
    if (!desdeBoton) alinearAlCursor(buscador.raiz, area, inicio);
    buscador.campo?.focus();
    anunciarBuscador([t('editorTexto.disparador.abierto'), aviso].filter(Boolean).join(' '));
  }

  function cerrarBuscador(): void {
    const disparo = s.disparo;
    if (!disparo) return;
    s.disparo = null;
    const area = areaDe(disparo.indice);
    for (const atributo of ['role', 'aria-expanded', 'aria-controls', 'aria-autocomplete', 'aria-activedescendant']) {
      area?.removeAttribute(atributo);
    }
    el.agregar.setAttribute('aria-expanded', 'false');
    el.selectorHueco.replaceChildren();
  }

  function apuntarActiva(area: HTMLTextAreaElement, disparo: Disparo): void {
    const activa = disparo.buscador.idActiva();
    if (activa) area.setAttribute('aria-activedescendant', activa);
    else area.removeAttribute('aria-activedescendant');
  }

  /** After the caret or the text of a run changed: filter, close, or (only when typing) open the search. */
  function revisarBuscador(area: HTMLTextAreaElement, indice: number, tecleando: boolean): void {
    const cursor = area.selectionStart ?? area.value.length;
    const disparo = disparoDelTramo(indice);
    if (disparo) {
      const consulta = consultaDelBuscador(area.value, disparo.inicio, cursor);
      if (consulta !== null) {
        if (consulta !== disparo.consulta) {
          disparo.consulta = consulta;
          disparo.buscador.filtrar(consulta);
          apuntarActiva(area, disparo);
        }
        return;
      }
      cerrarBuscador();
    }
    const inicio = tecleando ? disparadorEn(area.value, cursor) : null;
    if (inicio !== null) abrirBuscador(indice, inicio, false);
  }

  /** The keys of the open search; `true` when it took the key. Enter and Tab insert, Escape leaves the text as typed. */
  function teclaDelBuscador(evento: KeyboardEvent, area: HTMLTextAreaElement, disparo: Disparo): boolean {
    if (evento.isComposing) return false;
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      disparo.buscador.mover(evento.key === 'ArrowDown' ? 1 : -1);
      apuntarActiva(area, disparo);
      return true;
    }
    if (evento.key === 'Escape') {
      evento.preventDefault();
      evento.stopPropagation();
      cerrarBuscador();
      return true;
    }
    if (evento.key === 'Enter' || (evento.key === 'Tab' && !evento.shiftKey)) {
      const nombre = disparo.buscador.activa();
      // With no match Enter does nothing, and Tab moves on (leaving the run closes the search).
      if (nombre === null && evento.key === 'Tab') return false;
      evento.preventDefault();
      if (nombre !== null) insertar(nombre);
      return true;
    }
    return false;
  }

  /** «Insertar variable»: the search with its own field, to insert at the last caret or, if there was none, at the end of the text. */
  function abrirDesdeElBoton(): void {
    const ultimo = s.ultimoTramo;
    const hayTramo = ultimo !== null && s.piezas[ultimo.indice]?.tipo === 'texto';
    const indice = hayTramo ? ultimo.indice : s.piezas.length - 1;
    const area = areaDe(indice);
    if (!area) return;
    const cursor = hayTramo ? Math.min(ultimo.cursor, area.value.length) : area.value.length;
    abrirBuscador(indice, cursor, true, hayTramo ? '' : t('editorTexto.disparador.alFinal'));
  }

  /**
   * Puts the variable where the search opened, in place of what was typed to find it. From `[@` the caret ends after the
   * piece, so the analyst keeps typing; from the button the piece opens its panel (§2.2), to add functions.
   */
  function insertar(nombre: string): void {
    const disparo = s.disparo;
    if (!disparo) return;
    // The page may give the whole node that goes in, in place of the chosen variable (§14.1).
    const entra = opciones.piezaAlInsertar?.(nombre) ?? null;
    const area = areaDe(disparo.indice);
    const tecleando = !disparo.desdeBoton;
    const conPanel = !tecleando && admiteFunciones;
    // From `[@` what was typed to find the variable goes away with the trigger; from the button nothing was typed in the text.
    if (tecleando && area) {
      const fin = area.selectionStart ?? area.value.length;
      s.piezas = editarTramo(s.piezas, disparo.indice, area.value.slice(0, disparo.inicio) + area.value.slice(fin));
    }
    const insertada = insertarVariable(s.piezas, disparo.indice, disparo.inicio, entra?.nombre ?? nombre);
    const indiceVariable = insertada.indiceVariable;
    // The same conversion as `fijarExpresion`: the node becomes a piece (with its own id) where the chosen variable went.
    const nodo = entra && desdeExpresion({ nodos: [entra] }).find((p): p is PiezaVariable => p.tipo === 'variable');
    s.piezas = nodo ? insertada.piezas.map((p, i) => (i === indiceVariable ? nodo : p)) : insertada.piezas;
    const pieza = s.piezas[indiceVariable] as PiezaVariable;
    s.ultimoTramo = { indice: indiceVariable + 1, cursor: 0 };
    if (conPanel) s.abierta = pieza.id;
    cerrarBuscador();
    pintarLinea();
    anunciarBuscador(t('editorTexto.disparador.insertada', { variable: nombreDePieza(pieza) }));
    if (!conPanel) {
      enfocarTramo(indiceVariable + 1, 0);
    } else {
      pintarPanel();
      mostrarPanel();
      // A piece that takes no functions has no «Agregar función»: the focus goes to the link and, with none, to «Cerrar».
      (decoracionDe(pieza)?.sinFunciones ? ['enlace', 'cerrar'] : ['agregar-funcion']).some((clave) => enfocarEnPanel(clave));
    }
    // The new pill stays whole in the box even when the focus went to the panel (§14.1).
    el.linea.querySelector<HTMLElement>(`[data-pieza="${pieza.id}"]`)?.scrollIntoView({ block: 'nearest' });
    cambio();
  }

  function quitar(idPieza: string): void {
    const indice = indiceDe(idPieza);
    if (indice < 0) return;
    const { piezas, indiceTramo, cursor } = quitarVariable(s.piezas, indice);
    s.piezas = piezas;
    if (s.abierta === idPieza) s.abierta = null;
    pintarLinea();
    pintarPanel();
    enfocarTramo(indiceTramo, cursor);
    cambio();
  }

  // ---- Panel of the open piece ----------------------------------------------------------------

  function alternarPanel(idPieza: string): void {
    // A direct variable's panel is the whole editor: it never closes.
    if (soloVariable) return;
    s.abierta = s.abierta === idPieza ? null : idPieza;
    el.linea.querySelectorAll<HTMLElement>('[data-pieza]').forEach((boton) => {
      boton.setAttribute('aria-expanded', String(boton.dataset.pieza === s.abierta));
    });
    pintarPanel();
    if (s.abierta !== null) mostrarPanel();
  }

  function cerrarPanel(): void {
    const idPieza = s.abierta;
    if (idPieza === null) return;
    alternarPanel(idPieza);
    el.linea.querySelector<HTMLElement>(`[data-pieza="${idPieza}"]`)?.focus();
  }

  function enfocarEnPanel(clave: string): boolean {
    const destino = el.panelHueco.querySelector<HTMLElement>(`[data-foco="${CSS.escape(clave)}"]`);
    if (!destino || (destino as HTMLButtonElement).disabled) return false;
    destino.focus();
    return true;
  }

  /** Change the open piece's chain and repaint its panel, keeping the focus on `foco`. */
  function cambiarCadena(piezas: Pieza[], ...foco: string[]): void {
    s.piezas = piezas;
    pintarPanel();
    actualizarPildoras();
    for (const clave of foco) if (enfocarEnPanel(clave)) break;
    cambio();
  }

  function boton(clave: string, nombreIcono: string, etiqueta: string, accion: () => void, deshabilitado = false) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn--icon btn--sm btn--quiet';
    b.dataset.foco = clave;
    b.setAttribute('aria-label', etiqueta);
    b.title = etiqueta;
    b.disabled = deshabilitado || s.soloLectura;
    b.append(icono(nombreIcono));
    b.addEventListener('click', accion);
    return b;
  }

  function pintarPanel(): void {
    const pieza = piezaAbierta();
    if (!pieza) {
      s.abierta = null;
      el.panelHueco.replaceChildren();
      return;
    }
    const variable = variableDe(pieza.nombre);

    const panel = document.createElement('section');
    panel.className = 'panel editor-texto__panel';
    panel.setAttribute('aria-labelledby', `${id}-panel-titulo`);
    panel.addEventListener('keydown', (evento) => {
      if (evento.key === 'Escape' && !soloVariable) {
        evento.preventDefault();
        cerrarPanel();
      }
    });
    panel.addEventListener('focusin', () => resaltar(pieza.id));

    const cabeza = document.createElement('div');
    cabeza.className = 'panel__head editor-texto__panelCabeza';
    const titulo = document.createElement('h3');
    titulo.className = 'panel__title';
    titulo.id = `${id}-panel-titulo`;
    const tipo = document.createElement('span');
    tipo.className = 'tag tag--neutral';
    tipo.textContent = variable ? etiquetaTipo(variable.tipo) : '';
    const cerrar = document.createElement('button');
    cerrar.type = 'button';
    cerrar.className = 'btn btn--icon btn--sm btn--quiet';
    cerrar.dataset.foco = 'cerrar';
    cerrar.append(icono('x'));
    cerrar.addEventListener('click', cerrarPanel);
    cabeza.append(titulo, tipo);
    if (!soloVariable) cabeza.append(cerrar);

    const cuerpo = document.createElement('div');
    cuerpo.className = 'panel__body editor-texto__panelCuerpo';

    const errorPieza = document.createElement('p');
    errorPieza.className = 'field__error';
    errorPieza.dataset.errorPieza = '';
    cuerpo.append(errorPieza);

    if (pieza.funciones.length > 0 && !decoracionDe(pieza)?.sinFunciones) {
      const cadena = document.createElement('ol');
      cadena.className = 'editor-texto__cadena';
      pieza.funciones.forEach((llamada, fi) => cadena.append(crearFuncion(pieza, llamada, fi)));
      cuerpo.append(cadena);
    }

    cuerpo.append(crearAgregarFuncion(pieza));

    const casilla = document.createElement('label');
    casilla.className = 'editor-texto__casilla';
    const marca = document.createElement('input');
    marca.type = 'checkbox';
    marca.checked = pieza.obligatoria;
    marca.disabled = s.soloLectura;
    marca.dataset.foco = 'obligatoria';
    marca.setAttribute('aria-describedby', `${id}-obligatoria-hint`);
    marca.addEventListener('change', () => {
      s.piezas = marcarObligatoria(s.piezas, indiceDe(pieza.id), marca.checked);
      cambio();
    });
    const textoMarca = document.createElement('span');
    textoMarca.textContent = t('editorTexto.panel.obligatoria');
    casilla.append(marca, textoMarca);
    const hint = document.createElement('p');
    hint.className = 'field__hint';
    hint.id = `${id}-obligatoria-hint`;
    hint.textContent = t('editorTexto.panel.obligatoriaHint');

    const resultado = document.createElement('p');
    resultado.className = 'editor-texto__resultadoPieza';
    const resultadoEtiqueta = document.createElement('span');
    resultadoEtiqueta.className = 'muted';
    resultadoEtiqueta.textContent = t('editorTexto.panel.resultado');
    const resultadoValor = document.createElement('span');
    resultadoValor.className = 'mono';
    resultadoValor.dataset.resultadoPieza = '';
    resultado.append(resultadoEtiqueta, ' ', resultadoValor);

    const pie = document.createElement('div');
    pie.className = 'editor-texto__panelPie';
    const quitarBoton = document.createElement('button');
    quitarBoton.type = 'button';
    quitarBoton.className = 'btn btn--danger btn--sm';
    quitarBoton.dataset.foco = 'quitar-variable';
    quitarBoton.textContent = t('editorTexto.panel.quitarVariable');
    quitarBoton.disabled = s.soloLectura;
    quitarBoton.addEventListener('click', () => quitar(pieza.id));
    pie.append(quitarBoton);

    // Where the context takes no functions, or the page says this piece takes none, the piece has no result to show and nothing to
    // mark as required: only the page's words (above), the link and «Quitar variable». A context where the mark decides nothing
    // (`admiteObligatoria: false`) drops «Obligatoria» and its hint alone.
    const conFunciones = admiteFunciones && !decoracionDe(pieza)?.sinFunciones;
    if (conFunciones && opciones.admiteObligatoria !== false) cuerpo.append(casilla, hint);
    if (conFunciones) cuerpo.append(resultado);
    // A direct variable changes or clears from its select, not from here.
    if (!soloVariable) cuerpo.append(pie);
    panel.append(cabeza, cuerpo);
    el.panelHueco.replaceChildren(panel);
    pintarNombrePanel();
    pintarNotas();
    pintarErroresPanel();
    pintarResultadoPieza();
  }

  /**
   * The open piece's name in its panel: the title (with «(2.ª vez)» when the variable is repeated), «Cerrar» and the list of functions.
   * The page's `nombre` goes in whole, with no cut, and it is repainted in place when the page changes it, so the pill and its panel
   * are never called differently (§14.1).
   */
  function pintarNombrePanel(): void {
    const pieza = piezaAbierta();
    if (!pieza) return;
    const nombre = nombreDePieza(pieza);
    // The same variable more than once: the panel says which one it is («Titular (2.ª vez)»).
    const iguales = s.piezas.filter((p) => p.tipo === 'variable' && p.nombre === pieza.nombre);
    el.panelHueco.querySelector('.panel__title')!.textContent =
      iguales.length > 1 ? t('editorTexto.panel.vez', { variable: nombre, n: iguales.indexOf(pieza) + 1 }) : nombre;
    const cerrar = el.panelHueco.querySelector<HTMLElement>('[data-foco="cerrar"]');
    cerrar?.setAttribute('aria-label', t('editorTexto.panel.cerrar', { variable: nombre }));
    if (cerrar) cerrar.title = cerrar.getAttribute('aria-label')!;
    el.panelHueco.querySelector('.editor-texto__cadena')?.setAttribute('aria-label', t('editorTexto.panel.cadena', { variable: nombre }));
  }

  /** The page's notes for the open piece, one `.field__hint` per line, under the heading and before the functions. */
  function pintarNotas(): void {
    el.panelHueco.querySelectorAll('[data-nota-panel]').forEach((nota) => nota.remove());
    const pieza = piezaAbierta();
    const notas = (pieza && decoracionDe(pieza)?.notasPanel) || [];
    el.panelHueco.querySelector('[data-error-pieza]')?.after(
      ...notas.map((texto) => {
        const nota = document.createElement('p');
        nota.className = 'field__hint';
        nota.dataset.notaPanel = '';
        nota.textContent = texto;
        return nota;
      }),
    );
  }

  /** When a piece's panel opens, the panel comes into view; a repaint of the same panel does not move the page. */
  const mostrarPanel = () => el.panelHueco.firstElementChild?.scrollIntoView({ block: 'nearest' });

  function crearFuncion(pieza: PiezaVariable, llamada: PiezaVariable['funciones'][number], fi: number) {
    const funcion = funcionDe(llamada.nombre);
    const nombre = nombreFuncion(llamada.nombre);
    const fila = document.createElement('li');
    fila.className = 'editor-texto__funcion';
    fila.dataset.funcion = String(fi);

    const cabeza = document.createElement('div');
    cabeza.className = 'editor-texto__funcionCabeza';
    const titulo = document.createElement('span');
    titulo.className = 'editor-texto__funcionNombre';
    titulo.id = `${id}-f${fi}-nombre`;
    titulo.textContent = nombre;
    const acciones = document.createElement('div');
    acciones.className = 'editor-texto__funcionAcciones';
    const ultima = pieza.funciones.length - 1;
    acciones.append(
      boton(`subir-${fi}`, 'arrow-up', t('editorTexto.funcion.subir', { funcion: nombre }), () =>
        cambiarCadena(moverFuncion(s.piezas, indiceDe(pieza.id), fi, -1), `subir-${fi - 1}`, `bajar-${fi - 1}`),
      fi === 0),
      boton(`bajar-${fi}`, 'arrow-down', t('editorTexto.funcion.bajar', { funcion: nombre }), () =>
        cambiarCadena(moverFuncion(s.piezas, indiceDe(pieza.id), fi, 1), `bajar-${fi + 1}`, `subir-${fi + 1}`),
      fi === ultima),
      boton(`quitar-${fi}`, 'x', t('editorTexto.funcion.quitar', { funcion: nombre }), () =>
        cambiarCadena(quitarFuncion(s.piezas, indiceDe(pieza.id), fi), `quitar-${fi}`, `quitar-${fi - 1}`, 'agregar-funcion'),
      ),
    );
    cabeza.append(titulo, acciones);
    fila.append(cabeza);

    if (funcion) {
      const descripcion = document.createElement('p');
      descripcion.className = 'field__hint';
      descripcion.textContent = nombreTraducido(funcion.clave_descripcion, '');
      if (descripcion.textContent) fila.append(descripcion);
      funcion.parametros.forEach((parametro, pi) =>
        fila.append(crearParametro(pieza, llamada, fi, parametro, pi)),
      );
    }

    const error = document.createElement('p');
    error.className = 'field__error';
    error.dataset.errorFuncion = String(fi);
    fila.append(error);
    return fila;
  }

  /** Parameters switched to «Otra variable» with no variable to take: the mode has no value to show it, so it is kept here (§2.6). */
  const modoVariableVacio = new Set<string>();

  function crearParametro(
    pieza: PiezaVariable,
    llamada: PiezaVariable['funciones'][number],
    fi: number,
    parametro: ParametroCatalogo,
    pi: number,
  ): HTMLElement {
    const control = `${id}-f${fi}-${parametro.nombre}`;
    const errorId = `${control}-error`;
    const clave = `${fi}:${parametro.nombre}`;
    const argumento = llamada.args[pi];
    const etiqueta = nombreParametro(parametro);
    // The type of an 'entrada' parameter is whatever reaches this function.
    const tipo = parametro.tipo === 'entrada' ? tipoEnPosicion(tipos, pieza, fi) : parametro.tipo;

    const fijar = (valor: Argumento | undefined) => {
      const actual = s.piezas[indiceDe(pieza.id)] as PiezaVariable;
      s.piezas = fijarArgumentos(s.piezas, indiceDe(pieza.id), fi, conArgumento(actual.funciones[fi].args, pi, valor));
      actualizarPildoras();
      cambio();
    };
    const desdeTexto = (texto: string): Argumento | undefined =>
      texto === '' && !parametro.obligatorio ? undefined : leerArgumento(texto, tipo);

    const error = document.createElement('p');
    error.className = 'field__error';
    error.id = errorId;
    error.dataset.errorParametro = clave;

    if (parametro.opciones.length > 0) {
      const selector = crearSelectorPatronFecha({
        id: control,
        etiqueta,
        opciones: parametro.opciones,
        cerradas: parametro.opciones_cerradas,
        marcas: funcionDe(llamada.nombre)?.familia === 'fecha' ? catalogo.marcas_fecha : [],
        valor: textoArgumento(argumento),
        describe: errorId,
        onCambio: (valor) => fijar(desdeTexto(valor)),
      });
      selector.querySelectorAll<HTMLElement>('select, input').forEach((c) => {
        c.dataset.controlParametro = clave;
        (c as HTMLInputElement).disabled = s.soloLectura;
      });
      selector.querySelector<HTMLElement>('select')!.dataset.foco = `param-${fi}-${pi}`;
      selector.append(error);
      return selector;
    }

    const campoFijo = (): HTMLInputElement => {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'input';
      input.id = control;
      input.autocomplete = 'off';
      input.value = textoArgumento(argumento);
      if (tipo === 'numero') input.inputMode = parametro.entero ? 'numeric' : 'decimal';
      if (parametro.por_defecto !== null && parametro.por_defecto !== undefined) {
        input.placeholder = String(parametro.por_defecto);
      }
      input.disabled = s.soloLectura;
      input.dataset.controlParametro = clave;
      input.dataset.foco = `param-${fi}-${pi}`;
      input.setAttribute('aria-describedby', errorId);
      input.addEventListener('input', () => fijar(desdeTexto(input.value)));
      return input;
    };

    if (!parametro.acepta_variable) {
      const campo = document.createElement('div');
      campo.className = 'field';
      const label = document.createElement('label');
      label.className = 'field__label';
      label.htmlFor = control;
      label.textContent = etiqueta;
      campo.append(label, campoFijo(), error);
      return campo;
    }

    // A literal or another variable: two options, then the matching control.
    const grupo = document.createElement('fieldset');
    grupo.className = 'field editor-texto__alternativa';
    const leyenda = document.createElement('legend');
    leyenda.className = 'field__label';
    leyenda.textContent = etiqueta;
    const modos = document.createElement('div');
    modos.className = 'segmented';
    const llave = `${pieza.id}:${clave}`;
    const esVariable = esReferencia(argumento) || modoVariableVacio.has(llave);
    const actual = esReferencia(argumento) ? argumento.variable : null;
    const compatibles = catalogo.contexto.variables.filter(
      (v) => (tipo === null || v.tipo === tipo) && (!v.archivado || v.nombre === actual),
    );

    const cambiarModo = (aVariable: boolean) => {
      if (aVariable === esVariable) return;
      const primera = compatibles[0];
      if (aVariable && !primera) modoVariableVacio.add(llave);
      else modoVariableVacio.delete(llave);
      const valor: Argumento | undefined = aVariable
        ? primera
          ? { variable: primera.nombre }
          : undefined
        : parametro.obligatorio
          ? ''
          : undefined;
      const actual = s.piezas[indiceDe(pieza.id)] as PiezaVariable;
      cambiarCadena(
        fijarArgumentos(s.piezas, indiceDe(pieza.id), fi, conArgumento(actual.funciones[fi].args, pi, valor)),
        `param-${fi}-${pi}`,
      );
    };
    for (const [aVariable, texto] of [
      [false, t('editorTexto.parametro.fijo')],
      [true, t('editorTexto.parametro.variable')],
    ] as const) {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'segmented__item';
      item.textContent = texto;
      item.setAttribute('aria-pressed', String(aVariable === esVariable));
      item.disabled = s.soloLectura;
      item.dataset.foco = `modo-${fi}-${pi}-${aVariable ? 'variable' : 'fijo'}`;
      item.addEventListener('click', () => cambiarModo(aVariable));
      modos.append(item);
    }

    let entrada: HTMLElement;
    let aviso: HTMLElement | null = null;
    if (esVariable) {
      const select = document.createElement('select');
      select.className = 'input';
      select.id = control;
      select.disabled = s.soloLectura || (compatibles.length === 0 && actual === null);
      select.dataset.controlParametro = clave;
      select.dataset.foco = `param-${fi}-${pi}`;
      select.setAttribute('aria-label', etiqueta);
      // A saved variable that does not fit is shown first, chosen and disabled, with why (§2.6).
      const guardada = actual !== null && !compatibles.some((v) => v.nombre === actual) ? actual : null;
      if (guardada !== null) {
        const enCatalogo = catalogo.contexto.variables.find((v) => v.nombre === guardada);
        const opcion = document.createElement('option');
        opcion.value = guardada;
        opcion.selected = true;
        opcion.disabled = true;
        opcion.dataset.invalida = '';
        opcion.textContent = enCatalogo
          ? t('editorTexto.parametro.incompatible', {
              variable: etiquetaVariable(enCatalogo),
              tipoVariable: etiquetaTipo(enCatalogo.tipo),
            })
          : t('editorTexto.parametro.noExiste', { nombre: guardada });
        select.append(opcion);
      }
      for (const variable of compatibles) {
        const opcion = document.createElement('option');
        opcion.value = variable.nombre;
        opcion.textContent = etiquetaVariable(variable);
        opcion.selected = esReferencia(argumento) && variable.nombre === argumento.variable;
        select.append(opcion);
      }
      const clavePista =
        tipo === null
          ? null
          : compatibles.length === 0
            ? 'editorTexto.parametro.sinCompatibles'
            : guardada !== null
              ? 'editorTexto.parametro.incompatible.hint'
              : null;
      const describe = [errorId];
      if (clavePista && tipo !== null) {
        aviso = document.createElement('p');
        aviso.className = 'field__hint field__hint--advertencia';
        aviso.id = `${control}-aviso`;
        aviso.dataset.hintParametro = clave;
        aviso.dataset.texto = t(clavePista, { tipoPedido: etiquetaTipo(tipo) });
        aviso.textContent = aviso.dataset.texto;
        describe.push(aviso.id);
      }
      select.setAttribute('aria-describedby', describe.join(' '));
      select.addEventListener('change', () => {
        select.querySelector('[data-invalida]')?.remove();
        if (aviso) {
          aviso.dataset.texto = '';
          aviso.textContent = '';
        }
        fijar({ variable: select.value });
      });
      entrada = select;
    } else {
      const input = campoFijo();
      input.setAttribute('aria-label', etiqueta);
      entrada = input;
    }
    grupo.append(leyenda, modos, entrada, ...(aviso ? [aviso] : []), error);
    return grupo;
  }

  function crearAgregarFuncion(pieza: PiezaVariable): HTMLElement {
    const campo = document.createElement('div');
    campo.className = 'field editor-texto__agregarFuncion';
    // A piece the page says takes no functions (§14.1) shows the text and its link as a button; the context's own words are
    // the same text with the link inside the sentence.
    const dePieza = decoracionDe(pieza)?.sinFunciones;
    const palabras = dePieza ?? (admiteFunciones ? undefined : opciones.sinFunciones);
    if (dePieza || !admiteFunciones) {
      if (!palabras) return campo;
      const nota = document.createElement('p');
      nota.className = 'field__hint';
      nota.dataset.sinFunciones = '';
      nota.textContent = palabras.texto;
      campo.append(nota);
      if (palabras.enlace) {
        const enlace = document.createElement('a');
        enlace.href = palabras.enlace.href;
        const textoEnlace = document.createElement('span');
        textoEnlace.textContent = palabras.enlace.texto;
        if (dePieza) {
          enlace.className = 'btn btn--sm';
          enlace.dataset.foco = 'enlace';
          enlace.append(icono('square-pen'), textoEnlace);
          campo.append(enlace);
        } else {
          enlace.textContent = palabras.enlace.texto;
          nota.append(' ', enlace);
        }
      }
      return campo;
    }
    const tipo = tipoEnPosicion(tipos, pieza);
    const compatibles = funcionesCompatibles(tipos, tipo);
    if (compatibles.length === 0) {
      const nada = document.createElement('p');
      nada.className = 'muted';
      nada.tabIndex = -1;
      nada.dataset.foco = 'agregar-funcion';
      nada.textContent = t('editorTexto.funcion.ninguna');
      campo.append(nada);
      return campo;
    }

    const grupos = catalogo.familias
      .map((familia) => {
        const funciones = compatibles.filter((f) => f.familia === familia);
        return { familia, nombre: nombreTraducido(funciones[0]?.clave_familia ?? '', familia), funciones };
      })
      .filter((g) => g.funciones.length > 0);

    // A button that opens the list: search field, families, each function with its description and what it would give.
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'btn btn--sm';
    boton.id = `${id}-agregar-funcion`;
    boton.dataset.foco = 'agregar-funcion';
    boton.disabled = s.soloLectura;
    boton.setAttribute('aria-expanded', 'false');
    boton.setAttribute('aria-controls', `${id}-funciones`);
    const textoBoton = document.createElement('span');
    textoBoton.textContent = t('editorTexto.funcion.agregar');
    boton.append(icono('plus'), textoBoton);
    const hueco = document.createElement('div');
    hueco.id = `${id}-funciones`;

    let pedidos: AbortController | null = null;
    const cerrar = (devolverFoco: boolean) => {
      pedidos?.abort();
      hueco.replaceChildren();
      boton.setAttribute('aria-expanded', 'false');
      if (devolverFoco) boton.focus();
    };
    const elegir = (nombre: string) => {
      const funcion = funcionDe(nombre);
      if (!funcion) return;
      const nueva = pieza.funciones.length;
      cambiarCadena(
        agregarFuncion(s.piezas, indiceDe(pieza.id), { nombre: funcion.nombre, args: argumentosIniciales(funcion.parametros) }),
        `param-${nueva}-0`,
        `quitar-${nueva}`,
      );
    };
    boton.addEventListener('click', () => {
      pedidos?.abort();
      const propios = new AbortController();
      pedidos = propios;
      const buscador = crearBuscadorFunciones({
        id: `${id}-funcion`,
        grupos,
        nombreDe: (funcion) => nombreFuncion(funcion.nombre),
        descripcionDe: (funcion) => nombreTraducido(funcion.clave_descripcion, ''),
        resultados: (funciones) => resultadosDeFunciones(pieza, funciones, propios.signal),
        onElegir: elegir,
        onCerrar: cerrar,
      });
      boton.setAttribute('aria-expanded', 'true');
      hueco.replaceChildren(buscador.raiz);
      buscador.campo.focus();
    });
    campo.append(boton, hueco);
    return campo;
  }

  /**
   * What each function without a required parameter would give added at the end of the piece's chain, with the example record,
   * by function name. One request: an expression with a node per function, and the preview answers node by node, so one that
   * fails (a problem located at its node) only leaves its own row without a result. The backend evaluates; the editor asks.
   */
  async function resultadosDeFunciones(
    pieza: PiezaVariable,
    funciones: readonly FuncionCatalogo[],
    signal: AbortSignal,
  ): Promise<Map<string, string>> {
    const resultados = new Map<string, string>();
    const probadas = funciones.filter((f) => !f.parametros.some((p) => p.obligatorio));
    if (probadas.length === 0) return resultados;
    const piezas: PiezaVariable[] = probadas.map((funcion) => ({
      ...pieza,
      funciones: [...pieza.funciones, { nombre: funcion.nombre, args: argumentosIniciales(funcion.parametros) }],
    }));
    const respuesta = await previsualizarTexto({ contexto: opciones.contexto, expresion: aExpresion(piezas), muestra: ejemplo() }, signal);
    const columna = respuesta.filas[0]?.columnas[0];
    for (const nodo of columna?.nodos ?? []) {
      const falla = columna?.problemas.some((p) => p.ubicacion?.nodo === nodo.indice);
      if (!falla && !nodo.vacio && probadas[nodo.indice]) resultados.set(probadas[nodo.indice].nombre, nodo.texto);
    }
    return resultados;
  }

  // ---- Painting problems ------------------------------------------------------------------------

  /** Pills' names and marks, in place: never rebuilds a run the analyst is typing in. */
  function actualizarPildoras(): void {
    s.piezas.forEach((pieza, indice) => {
      if (pieza.tipo !== 'variable') return;
      const boton = el.linea.querySelector<HTMLButtonElement>(`[data-pieza="${pieza.id}"]`);
      if (boton) pintarPildora(boton, pieza, problemasDePieza(indice).length > 0);
    });
    // The run after a piece says that piece's name: it follows the pills, in place (the focus, the caret and the text stay).
    el.linea.querySelectorAll<HTMLTextAreaElement>('[data-tramo]').forEach((area) => {
      area.setAttribute('aria-label', nombreTramo(Number(area.dataset.tramo)));
    });
  }

  function pintarProblemasLinea(): void {
    const problemas = problemasActuales();
    const deTramos = problemas.filter((p) => p.pieza !== null && s.piezas[p.pieza]?.tipo === 'texto');
    el.linea.querySelectorAll<HTMLTextAreaElement>('[data-tramo]').forEach((area) => {
      const conProblema = deTramos.some((p) => p.pieza === Number(area.dataset.tramo));
      area.classList.toggle('editor-texto__tramo--problema', conProblema);
      if (conProblema) {
        area.setAttribute('aria-invalid', 'true');
        area.setAttribute('aria-describedby', el.errorTramo.id);
      } else {
        area.removeAttribute('aria-invalid');
        area.removeAttribute('aria-describedby');
      }
    });
    el.errorTramo.textContent = deTramos
      .map((p) => `${nombreTramo(p.pieza!)}: ${mensajeProblema(p)}`)
      .join(' ');
  }

  function pintarErroresPanel(): void {
    const pieza = piezaAbierta();
    if (!pieza) return;
    const panel = el.panelHueco;
    panel.querySelectorAll<HTMLElement>('[data-error-pieza], [data-error-funcion], [data-error-parametro]').forEach((e) => {
      e.textContent = '';
    });
    panel.querySelectorAll('[data-control-parametro]').forEach((c) => c.removeAttribute('aria-invalid'));
    panel.querySelectorAll<HTMLElement>('[data-hint-parametro]').forEach((h) => {
      h.textContent = h.dataset.texto ?? '';
    });

    for (const problema of problemasDePieza(indiceDe(pieza.id))) {
      const fi = problema.ubicacion?.funcion;
      const parametro = problema.ubicacion?.parametro;
      const mensaje = mensajeDe(problema);
      let destino: HTMLElement | null = null;
      if (fi !== null && fi !== undefined && parametro) {
        destino = panel.querySelector(`[data-error-parametro="${CSS.escape(`${fi}:${parametro}`)}"]`);
        panel
          .querySelectorAll(`[data-control-parametro="${CSS.escape(`${fi}:${parametro}`)}"]`)
          .forEach((c) => c.setAttribute('aria-invalid', 'true'));
      }
      if (!destino && fi !== null && fi !== undefined) destino = panel.querySelector(`[data-error-funcion="${fi}"]`);
      destino ??= panel.querySelector('[data-error-pieza]');
      if (destino) destino.textContent = destino.textContent ? `${destino.textContent} ${mensaje}` : mensaje;
      // The field's own error says it already: the warning hint stays out (§2.6).
      if (fi !== null && fi !== undefined && parametro && problema.codigo === 'parametro_invalido') {
        const pista = panel.querySelector<HTMLElement>(`[data-hint-parametro="${CSS.escape(`${fi}:${parametro}`)}"]`);
        if (pista) pista.textContent = '';
      }
    }
  }

  const textoProblema = (problema: ProblemaUbicado): string => `${lugarProblema(problema)}: ${mensajeDe(problema)}`;

  /** The summary's places again, in the same items: nothing is rebuilt, and only what changed is rewritten. */
  function renombrarResumen(): void {
    problemasActuales().forEach((problema, indice) => {
      const texto = document.getElementById(`${id}-problema-${indice}`);
      const nuevo = textoProblema(problema);
      if (texto && texto.textContent !== nuevo) texto.textContent = nuevo;
    });
  }

  function pintarResumen(): void {
    const problemas = problemasActuales();
    if (!resumenPropio || problemas.length === 0) {
      el.resumen.hidden = true;
      el.resumen.removeAttribute('role');
      return;
    }
    el.resumenTitulo.textContent =
      problemas.length === 1 ? t('editorTexto.resumen.uno') : t('editorTexto.resumen.varios', { n: problemas.length });
    el.resumenLista.replaceChildren(
      ...problemas.map((problema, indice) => {
        const item = document.createElement('li');
        const texto = document.createElement('span');
        texto.id = `${id}-problema-${indice}`;
        texto.textContent = textoProblema(problema);
        const ir = document.createElement('button');
        ir.type = 'button';
        ir.className = 'editor-texto__ir';
        ir.textContent = t('editorTexto.resumen.ir');
        ir.setAttribute('aria-describedby', texto.id);
        ir.addEventListener('click', () => irAProblema(indice));
        item.append(texto, ' ', ir);
        return item;
      }),
    );
    if (s.alertar) el.resumen.setAttribute('role', 'alert');
    else el.resumen.removeAttribute('role');
    el.resumen.hidden = false;
  }

  function pintarProblemas(): void {
    actualizarPildoras();
    pintarProblemasLinea();
    pintarErroresPanel();
    pintarResumen();
  }

  // ---- Preview ----------------------------------------------------------------------------------

  function parteDeNodo(nodo: Columna['nodos'][number]): HTMLElement {
    if (nodo.vacio) {
      const marca = document.createElement('span');
      marca.className = 'marca-vacio';
      marca.setAttribute('role', 'img');
      marca.setAttribute('aria-label', t('editorTexto.vacio'));
      marca.dataset.nodo = String(nodo.indice);
      return marca;
    }
    const parte = document.createElement('span');
    parte.dataset.nodo = String(nodo.indice);
    parte.textContent = nodo.texto;
    return parte;
  }

  function resaltar(idPieza: string | null): void {
    s.resaltada = idPieza ?? s.abierta;
    el.resultado.querySelectorAll('.editor-texto__parte--resaltada').forEach((p) => {
      p.classList.remove('editor-texto__parte--resaltada');
    });
    const nodo = s.resaltada === null ? undefined : s.vista?.nodos.get(s.resaltada);
    if (nodo === undefined) return;
    el.resultado.querySelector(`[data-nodo="${nodo}"]`)?.classList.add('editor-texto__parte--resaltada');
  }

  function pintarResultadoPieza(): void {
    const destino = el.panelHueco.querySelector<HTMLElement>('[data-resultado-pieza]');
    if (!destino) return;
    const pieza = piezaAbierta();
    const indiceNodo = pieza ? s.vista?.nodos.get(pieza.id) : undefined;
    const nodo = indiceNodo === undefined ? undefined : s.vista?.columna.nodos.find((n) => n.indice === indiceNodo);
    destino.replaceChildren(nodo ? parteDeNodo(nodo) : document.createTextNode('—'));
  }

  function pintarVista(): void {
    const columna = s.vista?.columna;
    if (!columna) {
      el.resultado.textContent = '';
    } else if (columna.nodos.length === 0) {
      el.resultado.replaceChildren();
      const vacio = document.createElement('span');
      vacio.className = 'muted';
      vacio.textContent = t('editorTexto.vista.vacia');
      el.resultado.append(vacio);
    } else {
      el.resultado.replaceChildren(...columna.nodos.map(parteDeNodo));
    }
    resaltar(s.resaltada);
    pintarResultadoPieza();
    pintarLargo();

    el.sinConexion.hidden = !s.sinConexion;
    pintarPistas();
  }

  /** What the sample says about its data, under the preview; also repainted alone when the pieces' names change. */
  function pintarPistas(): void {
    const columna = s.vista?.columna;
    // What the sample says about its data is not an error of what was written: it goes under the preview as hints (§13.6),
    // first «Con este producto, falta el dato de {variable}.» for each variable that came empty, then the row's own reasons.
    // Not for a context that takes no functions (its variables are the channel's, not the product's) nor for a variable the
    // context does not know: that one is a problem of the text, said in the summary with the code's own words.
    const vacias = admiteFunciones
      ? (columna?.nodos ?? [])
          .filter((nodo) => nodo.vacio && nodo.tipo === 'variable')
          .map((nodo) => {
            const idPieza = [...(s.vista?.nodos ?? [])].find(([, indice]) => indice === nodo.indice)?.[0];
            const pieza = s.piezas.find((p): p is PiezaVariable => p.tipo === 'variable' && p.id === idPieza);
            return pieza && !desconocida(pieza.nombre) ? t('editorTexto.muestra.vacia', { variable: nombreDePieza(pieza) }) : null;
          })
          .filter((texto): texto is string => texto !== null)
      : [];
    const datos = [
      ...vacias,
      ...[...(s.vista?.excluida ? [s.vista.excluida] : []), ...(columna?.problemas ?? [])].map((problema) => mensajeProblema(problema)),
    ];
    // The list is a polite live region that is never hidden (an empty list takes no room): content that appears in a region
    // that was hidden is not announced reliably. It is rewritten only when what it says changes.
    const pistas = datos.join('\n');
    if (pistas !== s.pistas) {
      s.pistas = pistas;
      el.problemasFila.replaceChildren(
        ...datos.map((texto) => {
          const item = document.createElement('li');
          item.className = 'field__hint';
          item.textContent = texto;
          return item;
        }),
      );
    }
  }

  function pintarLargo(): void {
    const vista = largo();
    // A page that measures the saved text (`medirLargo`) replaces the preview's length in the whole counter: its number, its level, no «· hasta» and no `sin_cota` note.
    const medido = opciones.medirLargo?.(aExpresion(s.piezas)) ?? null;
    const { actual, maximo, limite, sinCota } = medido === null ? vista : { ...vista, actual: medido, maximo: null, sinCota: null };
    if (actual === null) {
      el.largoTexto.textContent = '';
      el.largoNivel.hidden = true;
      return;
    }
    // One form in every place (interface rules §13.6): «{n} / {tope} caracteres», or «{n} caracteres» with no limit; and when the
    // data can make it longer, «· hasta {maximo} con los datos más largos».
    const partes = [limite === null ? t('editorTexto.largo.actual', { n: actual }) : t('editorTexto.largo.deTope', { n: actual, tope: limite })];
    if (maximo !== null) {
      if (maximo > actual) partes.push(t('editorTexto.largo.hasta', { maximo }));
    } else if (sinCota) {
      partes.push(`· ${t('editorTexto.largo.sinCota', { motivo: mensajeProblema(sinCota) })}`);
    }
    el.largoTexto.textContent = partes.join(' ');

    // Only two tags, and only when there is something to say: near the limit (the context's threshold) and over it.
    const nivel = nivelDeLargo(maximo ?? actual, limite, catalogo.contexto.umbral_advertencia);
    const conAviso = nivel === 'cerca' || nivel === 'excedido';
    // Over the limit the counter turns the error colour, with no box of its own (the tag says it too).
    el.largoTexto.classList.toggle('editor-texto__largo--error', nivel === 'excedido');
    el.largoNivel.hidden = !conAviso;
    el.largoNivel.className = `tag tag--${nivel === 'excedido' ? 'error' : 'advertencia'}`;
    el.largoNivel.textContent = conAviso ? t(nivel === 'excedido' ? 'editorTexto.largo.pasa' : 'editorTexto.largo.cerca') : '';
    // Said once when the threshold or the limit is crossed, never on every key; the first paint is silent.
    if (s.nivelAnunciado !== null && nivel !== s.nivelAnunciado && conAviso) {
      el.largoAnuncio.textContent = el.largoNivel.textContent;
    }
    s.nivelAnunciado = nivel;
  }

  // ---- Sample control ---------------------------------------------------------------------------

  function pintarMuestra(): void {
    el.controlMuestra.hidden = opciones.controlMuestra === false;
    const real = s.muestra.tipo === 'producto_real';
    for (const b of el.botonesMuestra) {
      b.setAttribute('aria-pressed', String((b.dataset.muestra === 'producto_real') === real));
    }
    el.producto.hidden = !real;
  }

  function muestraReal(): MuestraTexto {
    return {
      tipo: 'producto_real',
      fecha_corte: el.fecha.value || null,
      pagare: el.pagare.value.trim() || null,
      cantidad: 1,
    };
  }

  for (const b of el.botonesMuestra) {
    b.addEventListener('click', () => {
      s.muestra = b.dataset.muestra === 'producto_real' ? muestraReal() : ejemplo();
      el.errorMuestra.textContent = '';
      el.pagare.removeAttribute('aria-invalid');
      pintarMuestra();
      programar();
    });
  }
  for (const campo of [el.fecha, el.pagare]) {
    campo.addEventListener('input', () => {
      s.muestra = muestraReal();
      programar();
    });
  }

  // ---- Reaching a problem -----------------------------------------------------------------------

  function irAProblema(indice: number): void {
    const problema = problemasActuales()[indice];
    if (!problema) return;
    const pieza = problema.pieza === null ? undefined : s.piezas[problema.pieza];
    if (!pieza) {
      (el.resumen.hidden ? el.linea.querySelector<HTMLElement>('[data-tramo]') : el.resumen)?.focus();
      return;
    }
    if (pieza.tipo === 'texto') {
      enfocarTramo(problema.pieza!, pieza.valor.length);
      return;
    }
    if (s.abierta !== pieza.id) alternarPanel(pieza.id);
    const fi = problema.ubicacion?.funcion;
    const parametro = problema.ubicacion?.parametro;
    if (fi !== null && fi !== undefined) {
      const pi = funcionDe(pieza.funciones[fi]?.nombre ?? '')?.parametros.findIndex((p) => p.nombre === parametro) ?? -1;
      if (pi >= 0 && enfocarEnPanel(`param-${fi}-${pi}`)) return;
      if (enfocarEnPanel(`quitar-${fi}`)) return;
    }
    if (soloVariable) el.directaSelect.focus();
    else el.linea.querySelector<HTMLElement>(`[data-pieza="${pieza.id}"]`)?.focus();
  }

  // ---- Direct variable ----------------------------------------------------------------------------

  function abrirDirecta(): void {
    const variable = s.piezas.find((p): p is PiezaVariable => p.tipo === 'variable');
    s.abierta = variable?.id ?? null;
  }

  function pintarDirecta(): void {
    if (!soloVariable) return;
    const elegida = s.piezas.find((p): p is PiezaVariable => p.tipo === 'variable')?.nombre ?? '';
    const ninguna = document.createElement('option');
    ninguna.value = '';
    ninguna.textContent = t('editorTexto.directa.elegir');
    const grupos = agruparPorOrigen(catalogo.contexto.variables).map(([origen, variables]) => {
      const grupo = document.createElement('optgroup');
      const contexto = catalogo.contextos.find((c) => c.nombre === origen);
      grupo.label = contexto ? nombreTraducido(contexto.clave_nombre, origen) : origen;
      for (const variable of variables.filter((v) => !v.archivado || v.nombre === elegida)) {
        const opcion = document.createElement('option');
        opcion.value = variable.nombre;
        const campo = etiquetaVariable(variable);
        opcion.textContent = variable.archivado
          ? t('camposAdicionales.archivadoEnLista', { campo })
          : variable.adicional
            ? t('camposAdicionales.opcionVariable', { campo, tipo: etiquetaTipo(variable.tipo) })
            : `${campo} (${etiquetaTipo(variable.tipo)})`;
        grupo.append(opcion);
      }
      return grupo;
    });
    el.directaSelect.replaceChildren(ninguna, ...grupos);
    // A saved variable the catalogue no longer has stays visible, so the backend's problem has a place.
    if (elegida && !variableDe(elegida)) {
      const perdida = document.createElement('option');
      perdida.value = elegida;
      perdida.textContent = humanizarNombre(elegida);
      el.directaSelect.append(perdida);
    }
    el.directaSelect.value = elegida;
  }

  el.directaSelect.addEventListener('change', () => {
    s.piezas = desdeExpresion(cambiarVariableDirecta(aExpresion(s.piezas), el.directaSelect.value));
    abrirDirecta();
    pintarLinea();
    pintarPanel();
    cambio();
  });

  // ---- Wiring -----------------------------------------------------------------------------------

  el.agregar.addEventListener('click', abrirDesdeElBoton);

  function fijarSoloLectura(soloLectura: boolean): void {
    s.soloLectura = soloLectura;
    el.agregar.disabled = soloLectura;
    el.directaSelect.disabled = soloLectura;
    el.pista.hidden = soloVariable || soloLectura;
    if (soloLectura) cerrarBuscador();
    raiz.classList.toggle('editor-texto--soloLectura', soloLectura);
    pintarLinea();
    pintarPanel();
  }

  // The panel is rebuilt, so a focus inside it would fall to body: remember the control and give it back.
  // `porPosicion`: the accessible name changes with the language, so the same control is found by its place.
  function recordarFocoDelPanel(): (porPosicion: boolean) => void {
    const controlesDelPanel = () =>
      [...el.panelHueco.querySelectorAll<HTMLElement>('a[href], button, select, input, textarea')].filter(
        (c) => !(c as HTMLButtonElement).disabled,
      );
    const enfocado = el.panelHueco.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    if (!enfocado) return () => {};
    const rol = enfocado.tagName;
    const nombre = nombreAccesible(enfocado);
    const posicion = controlesDelPanel().indexOf(enfocado);
    return (porPosicion) => {
      const controles = controlesDelPanel();
      const igual = porPosicion ? controles[posicion] : controles.find((c) => c.tagName === rol && nombreAccesible(c) === nombre);
      (igual ?? controles[0])?.focus();
    };
  }

  function alCambiarIdioma(): void {
    const devolverFoco = recordarFocoDelPanel();
    cerrarBuscador();
    pintarDirecta();
    pintarLinea();
    pintarPanel();
    pintarResumen();
    pintarVista();
    devolverFoco(true);
  }
  document.addEventListener('languagechange', alCambiarIdioma);

  el.directa.hidden = !soloVariable;
  el.linea.hidden = soloVariable;
  el.barra.hidden = soloVariable;
  if (soloVariable) abrirDirecta();
  pintarDirecta();
  fijarSoloLectura(s.soloLectura);
  pintarMuestra();
  programar();

  return {
    fijarExpresion(expresion) {
      s.piezas = piezasDe(expresion);
      s.abierta = null;
      if (soloVariable) abrirDirecta();
      s.ultimoTramo = null;
      s.problemas = [];
      s.validada = false;
      s.origen = 'externo';
      s.alertar = false;
      cerrarBuscador();
      pintarDirecta();
      pintarLinea();
      pintarPanel();
      pintarResumen();
      if (opciones.medirLargo) pintarLargo();
      programar();
      emitir();
    },
    fijarMuestra(muestra) {
      s.muestra = muestra;
      pintarMuestra();
      programar();
    },
    irAProblema,
    expresion: () => aExpresion(s.piezas),
    estado,
    comprobarAntesDeGuardar() {
      if (pendiente()) return false;
      if (s.validada && s.valida) return true;
      if (resumenPropio) {
        s.alertar = true;
        pintarResumen();
        if (problemasActuales().length > 0) irAProblema(0);
        else el.resumen.focus();
      }
      return false;
    },
    fijarSoloLectura,
    fijarNotaMuestra(texto) {
      const nueva = texto ?? '';
      const cambio = nueva !== el.notaMuestra.textContent;
      el.notaMuestra.textContent = nueva;
      el.notaMuestra.hidden = nueva === '';
      // The visible note is not a live region: one that appears from hidden is not announced
      // reliably. The announcement goes to its own region, and only when the note changes.
      if (cambio) el.notaAnuncio.textContent = nueva;
    },
    repintarPiezas() {
      const devolverFoco = recordarFocoDelPanel();
      decoradas = null;
      actualizarPildoras();
      // The names that are on screen and stay there: the runs, the place of each problem and the «falta el dato» notes.
      pintarProblemasLinea();
      renombrarResumen();
      pintarPistas();
      pintarPanel();
      if (opciones.medirLargo) pintarLargo();
      devolverFoco(false);
    },
    fijarAviso(aviso) {
      const texto = document.createElement('p');
      texto.textContent = aviso?.texto ?? '';
      texto.className = 'field__hint';
      const nota = document.createElement('div');
      nota.className = 'notice notice--warning';
      nota.append(icono('triangle-alert'), texto);
      el.aviso.replaceChildren(...(aviso ? [aviso.nivel === 'warning' ? nota : texto] : []));
    },
    fijarContadorExtra(contador) {
      el.largoTexto.parentElement!.querySelectorAll('[data-contador-extra], [data-contador-separador]').forEach((nodo) => nodo.remove());
      if (contador) {
        const separador = document.createElement('span');
        separador.dataset.contadorSeparador = '';
        separador.setAttribute('aria-hidden', 'true');
        separador.textContent = '·';
        const extra = document.createElement('span');
        extra.className = `mono${contador.error ? ' editor-texto__largo--error' : ''}`;
        extra.dataset.contadorExtra = '';
        extra.textContent = contador.texto;
        if (contador.error) {
          const pasa = document.createElement('span');
          pasa.className = 'tag tag--error';
          pasa.dataset.i18n = 'editorTexto.largo.pasa';
          pasa.textContent = t('editorTexto.largo.pasa');
          extra.append(' ', pasa);
          if (!s.extraEnError) el.largoAnuncio.textContent = `${contador.texto} ${pasa.textContent}`;
        }
        el.largoTexto.parentElement!.append(separador, extra);
      }
      s.extraEnError = Boolean(contador?.error);
    },
    irAPieza(nodo) {
      const idPieza = [...nodoDePieza(s.piezas)].find(([, indice]) => indice === nodo)?.[0];
      const boton = idPieza === undefined ? null : el.linea.querySelector<HTMLElement>(`[data-pieza="${idPieza}"]`);
      boton?.focus();
      boton?.scrollIntoView({ block: 'nearest' });
    },
    destruir() {
      destruido = true;
      document.removeEventListener('languagechange', alCambiarIdioma);
      clearTimeout(temporizador);
      controlador?.abort();
      s.programado = false;
      s.enCurso = false;
    },
  };
}

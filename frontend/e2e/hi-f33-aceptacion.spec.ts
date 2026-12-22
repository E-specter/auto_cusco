/**
 * Aceptación de T-HI-F33 (docs/modulos/herramientas/cortes/T-HI-F33.md), criterios 1 a 10: en `/columnas`, cada «Ir al
 * problema» de una columna deja el foco en un control de esa columna, a la vista.
 *
 * Escrita desde el corte y la regla (docs/motor-texto-enriquecido-interfaz.md §9.1, §9.4 y §17.2), sin leer la solución.
 * La API falsa de definiciones da el 400 con `respuestas.guardarVersion`; la del motor, la validación del editor (las
 * variables de `marcadas` salen con problema, o lo que devuelva `validacion`) y, en un caso, una validación que falla en la
 * red. Los textos se leen de `src/i18n/es.json`. Todo es sintético.
 *
 * El resumen muestra el texto de un problema según su `codigo`: `variable_desconocida` sale con su frase
 * (`textoEnriquecido.codigo.variable_desconocida`), no con su `detalle`. Por eso el botón de esos problemas se busca por esa
 * frase, y con dos problemas iguales, por posición (el resumen los lista en el orden en que llegan).
 *
 * La pareja que separa una solución correcta de una que solo mira `campo`: el veto de la plataforma
 * (`regla_de_la_plataforma`, con `campo: null`) no abre la fila; un problema del contenido (`variable_desconocida`, también
 * con `campo: null`) sí la abre. Por eso cada caso lleva su `codigo`.
 *
 * El resumen de la pantalla se busca con `.cl-pie [data-resumen]:visible`: el editor de una fila abierta tiene su propio
 * `[data-resumen]`, oculto, que no cuenta.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';

import type { components } from '../src/lib/contrato-api';
import type { ReglasPlataforma } from '../src/lib/plataformas';
import { apiVacia, montarApi, type Manejador } from './api-falsa';
import {
  apiDefiniciones,
  contenidoSintetico,
  definicionFalsa,
  manejadorDefiniciones,
  plataformaSintetica,
  type ApiFalsaDefiniciones,
  type DefinicionFalsa,
  type Respuesta,
} from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido, type ApiFalsaTextoEnriquecido } from './api-falsa-texto-enriquecido';

// ---- Tipos del contrato -------------------------------------------------------------------------------

type Esquemas = components['schemas'];
type Contenido = Esquemas['ContenidoGuardadoRespuesta'];
type ColumnaFalsa = Contenido['columnas'][number];
type Expresion = Esquemas['ExpresionGuardadaRespuesta'];
type Nodo = Expresion['nodos'][number];
type Problema = Esquemas['ProblemaTextoRespuesta'];
type Validacion = Esquemas['ValidacionRespuesta'];
type PeticionValidacion = Esquemas['PeticionValidacion'];
type Segmentacion = NonNullable<Contenido['segmentacion']>;

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) -------------------------

const RUTA = '/columnas';
const ID_DEFINICION = 1;
const VERSION_BASE = 2;
const ESTADO_INVALIDO = 400;
const ANCHO_ESCRITORIO = 1280;
const ANCHO_MOVIL = 360;
const ANCHOS = [ANCHO_ESCRITORIO, ANCHO_MOVIL];
const ALTO_PANTALLA = 800;
/** Más que los 500 ms de espera del editor, para que su validación y su vista previa terminen antes de mirar el foco. */
const PAUSA_ASENTAR_MS = 1000;
/** Fracción del ancho y del alto para el punto del centro del control. */
const CENTRO = 0.5;
/** Hasta cuántos px hacia dentro del borde se miran las esquinas: una cabecera fija puede tapar solo un trozo del control. */
const INSET_PX = 2;
const NODO_TITULAR = 0;
const NODO_TELEFONO = 2;
const NODO_TEXTO = 1;
/** `normalizar` pone un tramo vacío delante de cada variable: «{titular} te recuerda…» tiene el tramo de texto en la pieza 2. */
const PIEZA_TEXTO = 2;
const DESDE_UNO = 1;
const HASTA_PREVENTIVA = 0;
const HASTA_UNO_A_OCHO = 8;
const DESDE_NUEVE = 9;
const HASTA_NUEVE_A_TREINTA = 30;
const POSICION_FIJA = 1;
const PLATAFORMA = 'sintetica';
const SEGMENTO_UNO_A_OCHO = '1_a_8';
const SEGMENTO_NUEVE = '9_a_30';
const VALOR_EDITADO = 'tres editada';
const PRIMERO = 0;
const SEGUNDO = 1;

/** Once nombres cortos y en orden: la primera es fija en la plataforma, la segunda es directa, la última es una fecha. */
const NOMBRES = [
  'uno',
  'dos',
  'tres',
  'cuatro',
  'cinco',
  'seis',
  'siete',
  'ocho',
  'nueve',
  'diez',
  'once',
  'doce',
  'trece',
  'catorce',
  'quince',
  'dieciseis',
];
const PRIMERA = 'uno';
const DIRECTA = 'dos';
const TERCERA = 'tres';
const ULTIMA = 'dieciseis';
const TITULAR = 'titular';
const TELEFONO = 'telefono';

// ---- Textos: se leen del diccionario, no se copian ----------------------------------------------------

const DICCIONARIO = JSON.parse(readFileSync(join(process.cwd(), 'src', 'i18n', 'es.json'), 'utf8')) as Record<string, string>;

/** El texto de una clave, con sus marcadores `{nombre}` sustituidos. Falla si la clave no existe. */
function textoDe(clave: string, valores: Record<string, string | number> = {}): string {
  const plantilla = DICCIONARIO[clave];
  if (!plantilla) throw new Error(`Falta la clave ${clave} en es.json`);
  return Object.entries(valores).reduce((texto, [nombre, valor]) => texto.replace(`{${nombre}}`, String(valor)), plantilla);
}

const TEXTO_IR = textoDe('columnas.problemas.ir');
const TEXTO_EN_DEFINICION = textoDe('columnas.problemas.enDefinicion');
/** Lo que el resumen muestra por un `variable_desconocida`: su frase, no su `detalle`. */
const TEXTO_VARIABLE = textoDe('textoEnriquecido.codigo.variable_desconocida');

// ---- Expresiones, columnas y definición ---------------------------------------------------------------

const variable = (nombre: string): Nodo => ({ tipo: 'variable', nombre, funciones: [], obligatoria: false });
const texto = (valor: string): Nodo => ({ tipo: 'texto', valor });
const expresion = (...nodos: Nodo[]): Expresion => ({ nodos });

const COMPUESTA = (): Expresion => expresion(variable(TITULAR), texto(' te recuerda tu cuota'));

const TABLA = [
  { clave: 'preventiva', etiqueta: 'Preventiva', desde: null, hasta: HASTA_PREVENTIVA },
  { clave: SEGMENTO_UNO_A_OCHO, etiqueta: '1 a 8', desde: DESDE_UNO, hasta: HASTA_UNO_A_OCHO },
  { clave: SEGMENTO_NUEVE, etiqueta: '9 a 30', desde: DESDE_NUEVE, hasta: HASTA_NUEVE_A_TREINTA },
];

/** Segmentación calculada: con ella, cada columna tiene la casilla «Variar por segmento». */
const SEGMENTACION: Segmentacion = {
  criterio: { tipo: 'calculado', variable_dias: 'dias_atraso', tabla: TABLA },
  politica: 'excluir',
};

const [modelo] = contenidoSintetico().columnas;

/**
 * Dieciséis columnas: «uno» es compuesta, «dos» es una variable directa y la última es una fecha compuesta. Los ajustes
 * se dan por nombre; con dieciséis filas, la última queda fuera de la ventana y hace falta desplazarse.
 */
function columnasDefinidas(ajustes: Record<string, Partial<ColumnaFalsa>> = {}): ColumnaFalsa[] {
  return NOMBRES.map((nombre, orden) => ({
    ...modelo,
    nombre,
    orden,
    expresion: nombre === DIRECTA ? expresion(variable(TELEFONO)) : COMPUESTA(),
    ...(nombre === ULTIMA ? { tipo: 'fecha' as const, formato_fecha: 'dd/mm/aaaa' } : {}),
    ...ajustes[nombre],
  }));
}

interface Escenario {
  /** Ajustes de columna por nombre (expresión, tipo, variantes...). */
  ajustes?: Record<string, Partial<ColumnaFalsa>>;
  /** Por defecto, segmentación calculada; `null` para una definición sin segmentar. */
  segmentacion?: Segmentacion | null;
  /** Clave de la plataforma de la definición; `null` para un archivo libre. */
  plataforma?: string | null;
  plataformas?: ReglasPlataforma[];
  /** Variables que la validación del editor marca con problema (por nombre). */
  marcadas?: string[];
  /** Una validación propia del editor; reemplaza a `marcadas`. */
  validacion?: (cuerpo: PeticionValidacion) => Validacion;
  /** Respuestas de guardar, en orden. */
  respuestas: Respuesta[];
  /** La validación del editor falla en la red. */
  validacionCortada?: boolean;
  ancho?: number;
}

function definicionDe({ ajustes = {}, segmentacion = SEGMENTACION, plataforma = null }: Escenario): DefinicionFalsa {
  const base = definicionFalsa({ id: ID_DEFINICION, nombre: 'SMS F33', versiones: VERSION_BASE, plataforma });
  return {
    ...base,
    versiones: base.versiones.map((version) => ({
      ...version,
      contenido: { ...version.contenido, segmentacion, columnas: columnasDefinidas(ajustes) },
    })),
  };
}

// ---- Problemas y respuestas guionadas -----------------------------------------------------------------

const problema = (parcial: Partial<Problema> & { detalle: string }): Problema => ({
  codigo: 'definicion_invalida',
  ubicacion: null,
  nombre: null,
  columna: null,
  segmento: null,
  campo: null,
  ...parcial,
});

/** Índice (desde 0) de una columna por su nombre. */
const en = (nombre: string) => NOMBRES.indexOf(nombre);

/** Un problema del contenido de una columna: la variable del nodo que falla. */
const problemaDeContenido = (
  nombreColumna: string,
  campo: string | null,
  nodo: number,
  variableQueFalla: string,
  detalle: string,
  segmento: string | null = null,
): Problema =>
  problema({
    codigo: 'variable_desconocida',
    campo,
    columna: en(nombreColumna),
    segmento,
    ubicacion: { nodo, funcion: null, parametro: null },
    nombre: variableQueFalla,
    detalle,
  });

const rechazo = (problemas: Problema[]): Respuesta => ({
  estado: ESTADO_INVALIDO,
  cuerpo: { detail: 'La definición no se puede guardar', codigo: 'definicion_invalida', problemas },
});

/** Una validación del editor que marca con problema cada variable de `marcadas` que aparece en la expresión. */
function validacionQueMarca(marcadas: readonly string[]) {
  return (cuerpo: PeticionValidacion): Validacion => ({
    problemas: cuerpo.expresion.nodos.flatMap((nodo, indice) => {
      const nombre = nodo.tipo === 'variable' ? (nodo.nombre ?? '') : '';
      return nombre !== '' && marcadas.includes(nombre)
        ? [
            {
              codigo: 'variable_desconocida' as const,
              detalle: `La variable ${nombre} no existe en este contexto`,
              ubicacion: { nodo: indice, funcion: null, parametro: null },
              nombre,
              columna: null,
              segmento: null,
              campo: 'expresion',
            },
          ]
        : [];
    }),
    tipo: 'texto',
    cota: null,
    sin_cota: null,
    variables: [],
  });
}

/** Una validación del editor que falla en la red: el pedido se anota y se corta. */
function manejadorCortado(intentos: string[]): Manejador {
  return async (route, ruta) => {
    if (ruta !== '/texto-enriquecido/validacion') return false;
    intentos.push(ruta);
    await route.abort('failed');
    return true;
  };
}

const PLATAFORMA_SIN_FIJAS = plataformaSintetica({ clave: PLATAFORMA, columnas_fijas: [], tipo_resto: null });
const PLATAFORMA_CON_FIJA = plataformaSintetica({
  clave: PLATAFORMA,
  columnas_fijas: [
    {
      posicion: POSICION_FIJA,
      nombre: PRIMERA,
      contenido_por_defecto: '51[@telefono]',
      tipo: 'texto',
      celda_texto: false,
      contenido_editable: false,
    },
  ],
  tipo_resto: null,
});

// ---- Montaje ------------------------------------------------------------------------------------------

interface Montado {
  intentos: string[];
}

/** Fija idioma y tema, monta las APIs falsas y abre `/columnas` con la definición 1. */
async function abrir(page: Page, escenario: Escenario): Promise<Montado> {
  const api: ApiFalsaDefiniciones = apiDefiniciones();
  api.definiciones.push(definicionDe(escenario));
  api.plataformas = escenario.plataformas ?? [];
  api.respuestas.guardarVersion = escenario.respuestas;

  const motor: ApiFalsaTextoEnriquecido = apiTextoEnriquecidoVacia();
  motor.validacion = escenario.validacion ?? validacionQueMarca(escenario.marcadas ?? []);
  const intentos: string[] = [];

  const base = apiVacia();
  base.manejadores = [
    ...(escenario.validacionCortada ? [manejadorCortado(intentos)] : []),
    manejarTextoEnriquecido(motor),
    manejadorDefiniciones(api),
  ];

  await page.addInitScript((ajuste) => localStorage.setItem('app:appearance', JSON.stringify(ajuste)), {
    theme: 'light',
    language: 'es',
  });
  await page.setViewportSize({ width: escenario.ancho ?? ANCHO_ESCRITORIO, height: ALTO_PANTALLA });
  await montarApi(page, base);
  await page.goto(RUTA);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel(textoDe('columnas.definicion.elegir')).selectOption(String(ID_DEFINICION));
  await expect(nombreDe(page, PRIMERA)).not.toHaveValue('');
  return { intentos };
}

/** Cambia el nombre de la columna «tres» (las demás conservan el suyo) y guarda: vuelve el 400 con sus problemas. */
async function guardarConProblemas(page: Page): Promise<void> {
  await nombreDe(page, TERCERA).fill(VALOR_EDITADO);
  await page.locator('.cl-pie [data-guardar]').click();
  await expect(resumenVisible(page)).toBeVisible();
}


// ---- Localizadores ------------------------------------------------------------------------------------

const resumenVisible = (page: Page) => page.locator('.cl-pie [data-resumen]:visible');
/** «Ir al problema» del ítem del resumen cuyo texto contiene `texto` (el de su `detalle`, o la frase de su código). Con dos
 *  ítems iguales, `posicion` cuenta desde 0 en el orden del resumen. */
const botonIr = (page: Page, texto: string, posicion = PRIMERO) =>
  resumenVisible(page)
    .locator('[data-resumen-lista] li')
    .filter({ hasText: texto })
    .getByRole('button', { name: TEXTO_IR, exact: true })
    .nth(posicion);
/** El texto con el que el resumen muestra un problema: la frase de `variable_desconocida`, o su `detalle`. */
const textoEnLista = (p: Problema) => (p.codigo === 'variable_desconocida' ? TEXTO_VARIABLE : p.detalle);
const nombreDe = (page: Page, nombre: string) =>
  page.getByLabel(textoDe('columnas.col.nombreDe', { numero: en(nombre) + 1 }), { exact: true });
/** La fila cerrada de una columna: `tr[data-columna]` dentro de `[data-filas]`. */
const filaCerrada = (page: Page, nombre: string) => page.locator('[data-filas] > tr[data-columna]').nth(en(nombre));
/** El botón Editar o Cerrar de la fila de una columna. */
const botonFila = (page: Page, nombre: string) =>
  page
    .locator('[data-filas]')
    .getByRole('button', { name: textoDe('columnas.editar', { nombre }), exact: true })
    .or(page.locator('[data-filas]').getByRole('button', { name: textoDe('columnas.cerrar', { nombre }), exact: true }));
/** La fila expandida: una sola a la vez, `tr.table__detalle[data-detalle]`. */
const filaAbierta = (page: Page) => page.locator('tr.table__detalle[data-detalle]');
const editor = (page: Page) => page.locator('#columna-editor');
/** La píldora de una variable del editor abierto; el nombre accesible puede llevar «, con un problema». */
const pieza = (page: Page, variableQueBusca: string) =>
  editor(page).getByRole('button', { name: textoDe('editorTexto.pieza.variable', { variable: textoDe(`campo.${variableQueBusca}`) }) });
/** El primer control del formato de la fila abierta (`[data-formato]`), en orden de lectura. */
const primerControlDelFormato = (page: Page) =>
  filaAbierta(page).locator('[data-formato] select, [data-formato] input, [data-formato] textarea, [data-formato] button').first();

// ---- Foco y ventana -----------------------------------------------------------------------------------

/**
 * Espera el foco final: que llegue, que el editor termine su validación y su vista previa (500 ms), y que siga ahí.
 * Un foco que cae a `body` durante el repintado no pasa.
 */
async function focoFinal(page: Page, destino: Locator): Promise<void> {
  await expect(destino).toBeFocused();
  await page.waitForTimeout(PAUSA_ASENTAR_MS);
  await expect(destino).toBeFocused();
}

const dentroDelEditor = (page: Page) => editor(page).evaluate((el) => el.contains(document.activeElement));

/** Como `focoFinal`, pero para «dentro del editor»: el foco puede quedar en cualquiera de sus controles. */
async function focoDentroDelEditor(page: Page): Promise<void> {
  await expect.poll(() => dentroDelEditor(page)).toBe(true);
  await page.waitForTimeout(PAUSA_ASENTAR_MS);
  await expect.poll(() => dentroDelEditor(page)).toBe(true);
}

/** Lo que un punto de la diagonal de una esquina redondeada tiene que dejar dentro: el arco recorta 1 − √½ del radio. */
const FRACCION_ESQUINA = 1 - Math.SQRT1_2;

/**
 * `true` si el control queda entero dentro de la ventana y lo que hay en su centro y en las cuatro esquinas es él o su
 * etiqueta. Cada esquina va a `INSET_PX` hacia dentro, más lo que el radio del borde recorta en diagonal: una píldora tiene
 * sus esquinas fuera de la forma a 2 px. Un control oculto del todo se mide por su etiqueta. Mirar solo el centro dejaría
 * pasar una cabecera fija que tapa una esquina.
 */
const enVentanaSinTapar = (destino: Locator) =>
  destino.evaluate(
    (el, [centro, inset, fraccion]) => {
      const etiqueta = (el as HTMLInputElement).labels?.[0];
      const visual = el.getBoundingClientRect().width > 0 || !etiqueta ? el : etiqueta;
      const medida = visual.getBoundingClientRect();
      const dentro =
        medida.left >= 0 && medida.top >= 0 && medida.right <= window.innerWidth && medida.bottom <= window.innerHeight;
      if (!dentro) return false;
      const estilo = getComputedStyle(visual);
      const radios = [
        estilo.borderTopLeftRadius,
        estilo.borderTopRightRadius,
        estilo.borderBottomLeftRadius,
        estilo.borderBottomRightRadius,
      ].map((radio) => parseFloat(radio) || 0);
      const radio = Math.min(Math.max(...radios), medida.width * centro, medida.height * centro);
      const margen = inset + radio * fraccion;
      const puntos = [
        [medida.left + medida.width * centro, medida.top + medida.height * centro],
        [medida.left + margen, medida.top + margen],
        [medida.right - margen, medida.top + margen],
        [medida.left + margen, medida.bottom - margen],
        [medida.right - margen, medida.bottom - margen],
      ];
      return puntos.every(([x, y]) => {
        const tope = document.elementFromPoint(x, y);
        return tope !== null && (visual === tope || visual.contains(tope) || el.contains(tope));
      });
    },
    [CENTRO, INSET_PX, FRACCION_ESQUINA],
  );

const alturaDeLaPagina = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight);

// ---- Criterio 1: el veto de la plataforma va al nombre, sin abrir la fila ----------------------------

const DETALLE_VETO = 'Veto de prueba: la plataforma no deja cambiar esta columna';

test('1: un veto de la plataforma (campo null, codigo regla_de_la_plataforma) lleva el foco al nombre de su columna, sin abrir la fila', async ({
  page,
}) => {
  const veto = problema({ codigo: 'regla_de_la_plataforma', campo: null, columna: en(PRIMERA), detalle: DETALLE_VETO });
  await abrir(page, { plataforma: PLATAFORMA, plataformas: [PLATAFORMA_SIN_FIJAS], respuestas: [rechazo([veto])] });
  await guardarConProblemas(page);

  await botonIr(page, DETALLE_VETO).click();

  await focoFinal(page, nombreDe(page, PRIMERA));
  await expect(filaAbierta(page)).toHaveCount(0);
  await expect(botonFila(page, PRIMERA)).toHaveAttribute('aria-expanded', 'false');
});

test('1: el veto con campo «plataforma» también lleva el foco al nombre, sin abrir la fila', async ({ page }) => {
  const veto = problema({ codigo: 'regla_de_la_plataforma', campo: 'plataforma', columna: en(PRIMERA), detalle: DETALLE_VETO });
  await abrir(page, { plataforma: PLATAFORMA, plataformas: [PLATAFORMA_SIN_FIJAS], respuestas: [rechazo([veto])] });
  await guardarConProblemas(page);

  await botonIr(page, DETALLE_VETO).click();

  await focoFinal(page, nombreDe(page, PRIMERA));
  await expect(filaAbierta(page)).toHaveCount(0);
});

// ---- Criterio 2: un problema del contenido abre la fila y lleva el foco a su editor ------------------

const DETALLE_CONTENIDO = 'Problema de prueba: la variable de «uno» no existe';

test('2: un problema del contenido con campo null (variable_desconocida) abre la fila y lleva el foco a la píldora de su variable', async ({
  page,
}) => {
  await abrir(page, {
    marcadas: [TITULAR],
    respuestas: [rechazo([problemaDeContenido(PRIMERA, null, NODO_TITULAR, TITULAR, DETALLE_CONTENIDO)])],
  });
  await guardarConProblemas(page);

  await botonIr(page, TEXTO_VARIABLE).click();

  await expect(editor(page)).toHaveCount(1);
  await expect(botonFila(page, PRIMERA)).toHaveAttribute('aria-expanded', 'true');
  await focoFinal(page, pieza(page, TITULAR));
});

test('2: un problema de la expresión de una columna compuesta abre la fila y lleva el foco a la píldora de su variable', async ({
  page,
}) => {
  await abrir(page, {
    marcadas: [TITULAR],
    respuestas: [rechazo([problemaDeContenido(PRIMERA, 'expresion', NODO_TITULAR, TITULAR, DETALLE_CONTENIDO)])],
  });
  await guardarConProblemas(page);

  await botonIr(page, TEXTO_VARIABLE).click();

  await expect(editor(page)).toHaveCount(1);
  await expect(botonFila(page, PRIMERA)).toHaveAttribute('aria-expanded', 'true');
  await focoFinal(page, pieza(page, TITULAR));
});

test('2: un problema de la expresión de una variable directa abre la fila y lleva el foco al selector de la variable', async ({
  page,
}) => {
  const detalle = 'Problema de prueba: la variable directa de «dos» no existe';
  await abrir(page, {
    marcadas: [TELEFONO],
    respuestas: [rechazo([problemaDeContenido(DIRECTA, 'expresion', NODO_TITULAR, TELEFONO, detalle)])],
  });
  await guardarConProblemas(page);

  await botonIr(page, TEXTO_VARIABLE).click();

  await expect(editor(page)).toHaveCount(1);
  await expect(botonFila(page, DIRECTA)).toHaveAttribute('aria-expanded', 'true');
  await focoFinal(page, page.locator('#columna-editor-directa'));
});

// ---- Criterio 3: en el tramo, cada botón lleva a su píldora ------------------------------------------

test('3: con dos problemas del mismo segmento, cada «Ir al problema» lleva a la píldora de su variable', async ({ page }) => {
  const detalleTitular = 'Problema de prueba: el titular de «uno» no existe';
  const detalleTelefono = 'Problema de prueba: el teléfono de «uno» no existe';
  await abrir(page, {
    ajustes: { [PRIMERA]: { expresion: expresion(variable(TITULAR), texto(' y '), variable(TELEFONO)) } },
    marcadas: [TITULAR, TELEFONO],
    respuestas: [
      rechazo([
        problemaDeContenido(PRIMERA, 'expresion', NODO_TITULAR, TITULAR, detalleTitular),
        problemaDeContenido(PRIMERA, 'expresion', NODO_TELEFONO, TELEFONO, detalleTelefono),
      ]),
    ],
  });
  await guardarConProblemas(page);

  // Los dos son variable_desconocida: el resumen los lista en el orden del guardado (titular, luego teléfono).
  await botonIr(page, TEXTO_VARIABLE, SEGUNDO).click();
  await focoFinal(page, pieza(page, TELEFONO));

  await expect(botonIr(page, TEXTO_VARIABLE, PRIMERO)).toBeVisible();
  await botonIr(page, TEXTO_VARIABLE, PRIMERO).click();
  await focoFinal(page, pieza(page, TITULAR));
});

test('3: un problema ubicado en un tramo de texto lleva el foco a ese tramo', async ({ page }) => {
  const detalle = 'Problema de prueba: el tramo de texto de «uno» no sirve';
  await abrir(page, {
    validacion: () => ({
      problemas: [
        {
          codigo: 'definicion_invalida',
          detalle,
          ubicacion: { nodo: NODO_TEXTO, funcion: null, parametro: null },
          nombre: null,
          columna: null,
          segmento: null,
          campo: 'expresion',
        },
      ],
      tipo: 'texto',
      cota: null,
      sin_cota: null,
      variables: [],
    }),
    respuestas: [
      rechazo([
        problema({
          codigo: 'definicion_invalida',
          campo: 'expresion',
          columna: en(PRIMERA),
          ubicacion: { nodo: NODO_TEXTO, funcion: null, parametro: null },
          detalle,
        }),
      ]),
    ],
  });
  await guardarConProblemas(page);

  await botonIr(page, detalle).click();

  await focoFinal(page, editor(page).locator(`[data-tramo="${PIEZA_TEXTO}"]`));
});

// ---- Criterio 4: si el editor no encuentra el problema, el foco queda en el editor -------------------

test('4: si la validación del editor no encuentra el problema, el foco queda dentro del editor', async ({ page }) => {
  await abrir(page, {
    marcadas: [],
    respuestas: [rechazo([problemaDeContenido(PRIMERA, 'expresion', NODO_TITULAR, TITULAR, DETALLE_CONTENIDO)])],
  });
  await guardarConProblemas(page);

  await botonIr(page, TEXTO_VARIABLE).click();

  await expect(editor(page)).toHaveCount(1);
  await focoDentroDelEditor(page);
});

test('4: si la validación del editor falla en la red, el foco queda dentro del editor', async ({ page }) => {
  const { intentos } = await abrir(page, {
    validacionCortada: true,
    marcadas: [TITULAR],
    respuestas: [rechazo([problemaDeContenido(PRIMERA, 'expresion', NODO_TITULAR, TITULAR, DETALLE_CONTENIDO)])],
  });
  await guardarConProblemas(page);

  await botonIr(page, TEXTO_VARIABLE).click();

  await expect.poll(() => intentos.length).toBeGreaterThan(0);
  await expect(editor(page)).toHaveCount(1);
  await focoDentroDelEditor(page);
});

// ---- Criterio 5: con segmento, el editor elige ese segmento -----------------------------------------

const DETALLE_SEGMENTO = 'Problema de prueba: el teléfono del segmento 1 a 8 no existe';

test('5: con segmento, el editor queda con ese segmento elegido y el foco en la píldora de su variable', async ({ page }) => {
  await abrir(page, {
    ajustes: {
      [PRIMERA]: {
        variantes: [{ segmento: SEGMENTO_UNO_A_OCHO, expresion: expresion(variable(TELEFONO), texto(' te llama')) }],
      },
    },
    marcadas: [TELEFONO],
    respuestas: [
      rechazo([
        problema({
          campo: 'expresion',
          columna: en(PRIMERA),
          segmento: SEGMENTO_UNO_A_OCHO,
          ubicacion: { nodo: NODO_TITULAR, funcion: null, parametro: null },
          nombre: TELEFONO,
          detalle: DETALLE_SEGMENTO,
        }),
      ]),
    ],
  });
  await guardarConProblemas(page);

  await botonIr(page, DETALLE_SEGMENTO).click();

  await expect(editor(page).locator(`[data-segmento-botones] button[data-segmento="${SEGMENTO_UNO_A_OCHO}"]`)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await focoFinal(page, pieza(page, TELEFONO));
});

test('5: con segmento null, el editor queda con el contenido por defecto elegido y el foco en su píldora', async ({ page }) => {
  const detalle = 'Problema de prueba: el titular del contenido por defecto no existe';
  await abrir(page, {
    ajustes: {
      [PRIMERA]: {
        expresion: expresion(variable(TITULAR), texto(' te recuerda')),
        variantes: [{ segmento: SEGMENTO_NUEVE, expresion: expresion(texto('Propio.')) }],
      },
    },
    marcadas: [TITULAR],
    respuestas: [rechazo([problemaDeContenido(PRIMERA, 'expresion', NODO_TITULAR, TITULAR, detalle, null)])],
  });
  await guardarConProblemas(page);

  await botonIr(page, TEXTO_VARIABLE).click();

  await expect(editor(page).locator('[data-segmento-botones] button[data-segmento=""]')).toHaveAttribute('aria-pressed', 'true');
  await focoFinal(page, pieza(page, TITULAR));
});

// ---- Criterio 6: cada otro campo lleva a su control ---------------------------------------------------

test('6: un problema de «tipo» lleva el foco al selector de tipo de la fila, sin abrirla', async ({ page }) => {
  const detalle = 'Problema de prueba: el tipo de «uno» no sirve';
  await abrir(page, { respuestas: [rechazo([problema({ campo: 'tipo', columna: en(PRIMERA), detalle })])] });
  await guardarConProblemas(page);

  await botonIr(page, detalle).click();

  await focoFinal(page, filaCerrada(page, PRIMERA).locator('[data-campo="tipo"]'));
  await expect(filaAbierta(page)).toHaveCount(0);
});

test('6: un problema de «formato_fecha» abre la fila y lleva el foco al primer control del formato', async ({ page }) => {
  const detalle = 'Problema de prueba: el formato de la fecha no sirve';
  await abrir(page, { respuestas: [rechazo([problema({ campo: 'formato_fecha', columna: en(ULTIMA), detalle })])] });
  await guardarConProblemas(page);

  await botonIr(page, detalle).click();

  await expect(filaAbierta(page)).toHaveCount(1);
  await focoFinal(page, primerControlDelFormato(page));
});

test('6: un problema de «formato_financiero» abre la fila y lleva el foco al primer control del formato', async ({ page }) => {
  const detalle = 'Problema de prueba: el formato del importe no sirve';
  await abrir(page, {
    ajustes: { [TERCERA]: { tipo: 'financiero' } },
    respuestas: [rechazo([problema({ campo: 'formato_financiero', columna: en(TERCERA), detalle })])],
  });
  await guardarConProblemas(page);

  await botonIr(page, detalle).click();

  await expect(filaAbierta(page)).toHaveCount(1);
  await focoFinal(page, primerControlDelFormato(page));
});

test('6: un problema de «variantes» abre la fila y lleva el foco a la casilla de variar por segmento', async ({ page }) => {
  const detalle = 'Problema de prueba: las variantes de «uno» no sirven';
  await abrir(page, { respuestas: [rechazo([problema({ campo: 'variantes', columna: en(PRIMERA), detalle })])] });
  await guardarConProblemas(page);

  await botonIr(page, detalle).click();

  await expect(filaAbierta(page)).toHaveCount(1);
  await focoFinal(page, filaAbierta(page).locator('[data-variar]'));
});

['orden', 'celda_texto', 'campo_sin_control'].forEach((campo) => {
  test(`6: un problema de «${campo}», sin control propio, lleva el foco al nombre de la columna`, async ({ page }) => {
    const detalle = `Problema de prueba: el valor «${campo}» de «uno» no sirve`;
    await abrir(page, { respuestas: [rechazo([problema({ campo, columna: en(PRIMERA), detalle })])] });
    await guardarConProblemas(page);

    await botonIr(page, detalle).click();

    await focoFinal(page, nombreDe(page, PRIMERA));
  });
});

// ---- Criterio 7: sin control, el foco va al nombre, nunca a body --------------------------------------

test('7: el tipo de una columna fija (su selector está inactivo) lleva el foco al nombre', async ({ page }) => {
  const detalle = 'Problema de prueba: el tipo de la columna fija no sirve';
  await abrir(page, {
    plataforma: PLATAFORMA,
    plataformas: [PLATAFORMA_CON_FIJA],
    respuestas: [rechazo([problema({ campo: 'tipo', columna: en(PRIMERA), detalle })])],
  });
  await guardarConProblemas(page);

  await botonIr(page, detalle).click();

  await focoFinal(page, nombreDe(page, PRIMERA));
});

test('7: el contenido de una columna fija no editable (sin editor) lleva el foco al nombre', async ({ page }) => {
  const detalle = 'Problema de prueba: el contenido de la columna fija no sirve';
  await abrir(page, {
    plataforma: PLATAFORMA,
    plataformas: [PLATAFORMA_CON_FIJA],
    respuestas: [rechazo([problemaDeContenido(PRIMERA, 'expresion', NODO_TITULAR, TITULAR, detalle)])],
  });
  await guardarConProblemas(page);

  await botonIr(page, TEXTO_VARIABLE).click();

  await focoFinal(page, nombreDe(page, PRIMERA));
});

test('7: «variantes» en una definición sin segmentación (sin casilla) lleva el foco al nombre', async ({ page }) => {
  const detalle = 'Problema de prueba: las variantes sin segmentación no sirven';
  await abrir(page, {
    segmentacion: null,
    respuestas: [rechazo([problema({ campo: 'variantes', columna: en(DIRECTA), detalle })])],
  });
  await guardarConProblemas(page);

  await botonIr(page, detalle).click();

  await focoFinal(page, nombreDe(page, DIRECTA));
});

test('7: el formato de un tipo que no lleva formato (texto) lleva el foco al nombre', async ({ page }) => {
  const detalle = 'Problema de prueba: el formato de un texto no sirve';
  await abrir(page, { respuestas: [rechazo([problema({ campo: 'formato_fecha', columna: en(DIRECTA), detalle })])] });
  await guardarConProblemas(page);

  await botonIr(page, detalle).click();

  await focoFinal(page, nombreDe(page, DIRECTA));
});

// ---- Criterio 8: a la vista, a 1280 y a 360, con dieciséis columnas ----------------------------------

interface CasoAVista {
  nombre: string;
  problema: Problema;
  marcadas?: string[];
  objetivo: (page: Page) => Locator;
}

const CASOS_A_LA_VISTA: CasoAVista[] = [
  {
    nombre: 'el nombre',
    problema: problema({ codigo: 'regla_de_la_plataforma', campo: null, columna: en(ULTIMA), detalle: 'Veto a vista: el nombre' }),
    objetivo: (page) => nombreDe(page, ULTIMA),
  },
  {
    nombre: 'una píldora',
    problema: problemaDeContenido(ULTIMA, 'expresion', NODO_TITULAR, TITULAR, 'Problema a vista: la píldora'),
    marcadas: [TITULAR],
    objetivo: (page) => pieza(page, TITULAR),
  },
  {
    nombre: 'el tipo',
    problema: problema({ campo: 'tipo', columna: en(ULTIMA), detalle: 'Problema a vista: el tipo' }),
    objetivo: (page) => filaCerrada(page, ULTIMA).locator('[data-campo="tipo"]'),
  },
  {
    nombre: 'el formato',
    problema: problema({ campo: 'formato_fecha', columna: en(ULTIMA), detalle: 'Problema a vista: el formato' }),
    objetivo: (page) => primerControlDelFormato(page),
  },
  {
    nombre: 'la casilla de variar',
    problema: problema({ campo: 'variantes', columna: en(ULTIMA), detalle: 'Problema a vista: la casilla' }),
    objetivo: (page) => filaAbierta(page).locator('[data-variar]'),
  },
];

ANCHOS.forEach((ancho) => {
  CASOS_A_LA_VISTA.forEach((caso) => {
    test(`8: a ${ancho} px, ${caso.nombre} de la última columna queda entero a la vista y sin tapar`, async ({ page }) => {
      await abrir(page, {
        ancho,
        plataforma: PLATAFORMA,
        plataformas: [PLATAFORMA_SIN_FIJAS],
        marcadas: caso.marcadas ?? [],
        respuestas: [rechazo([caso.problema])],
      });
      await guardarConProblemas(page);

      await botonIr(page, textoEnLista(caso.problema)).click();

      // Hace falta desplazarse: la página es más alta que la ventana.
      await expect.poll(() => alturaDeLaPagina(page)).toBeGreaterThan(ALTO_PANTALLA);
      const destino = caso.objetivo(page);
      await focoFinal(page, destino);
      await expect.poll(() => enVentanaSinTapar(destino)).toBe(true);
    });
  });
});

// ---- Criterio 9: dos pulsaciones y otra fila abierta --------------------------------------------------

const DETALLE_NUEVE = 'Problema de prueba: el titular de «uno» para las pulsaciones';

test('9: pulsar otra vez el mismo «Ir al problema», con la fila abierta, no la cierra y deja el foco en el mismo sitio', async ({
  page,
}) => {
  await abrir(page, {
    marcadas: [TITULAR],
    respuestas: [rechazo([problemaDeContenido(PRIMERA, 'expresion', NODO_TITULAR, TITULAR, DETALLE_NUEVE)])],
  });
  await guardarConProblemas(page);

  await botonIr(page, TEXTO_VARIABLE).click();
  await focoFinal(page, pieza(page, TITULAR));
  await expect(botonIr(page, TEXTO_VARIABLE)).toBeVisible();

  await botonIr(page, TEXTO_VARIABLE).click();

  await focoFinal(page, pieza(page, TITULAR));
  await expect(filaAbierta(page)).toHaveCount(1);
  await expect(editor(page)).toHaveCount(1);
  await expect(botonFila(page, PRIMERA)).toHaveAttribute('aria-expanded', 'true');
});

test('9: dos pulsaciones seguidas, la segunda durante el montaje del editor, abren la fila una vez y dejan el foco en la píldora', async ({
  page,
}) => {
  await abrir(page, {
    marcadas: [TITULAR],
    respuestas: [rechazo([problemaDeContenido(PRIMERA, 'expresion', NODO_TITULAR, TITULAR, DETALLE_NUEVE)])],
  });
  await guardarConProblemas(page);
  // Las dos pulsaciones van en una misma tarea. El primer clic arranca el montaje del editor, que termina en otra tarea
  // (su catálogo ya viene en caché de la carga de la página, así que no hay red que retener). Al segundo clic, el editor
  // aún no tiene píldoras: el segundo clic cae durante el montaje, y no después de él.
  const montandoAlSegundo = await botonIr(page, TEXTO_VARIABLE).evaluate((boton: HTMLElement) => {
    boton.click();
    const sinPiezas = document.querySelector('#columna-editor [data-pieza]') === null;
    boton.click();
    return sinPiezas;
  });
  expect(montandoAlSegundo, 'al segundo clic el editor aún no tiene píldoras: cae durante el montaje').toBe(true);

  await focoFinal(page, pieza(page, TITULAR));
  await expect(filaAbierta(page)).toHaveCount(1);
  await expect(editor(page)).toHaveCount(1);
  await expect(botonFila(page, PRIMERA)).toHaveAttribute('aria-expanded', 'true');
});

test('9: con otra fila abierta, «Ir al problema» abre la de la columna del problema y cierra la otra', async ({ page }) => {
  await abrir(page, {
    marcadas: [TITULAR],
    respuestas: [rechazo([problemaDeContenido(PRIMERA, 'expresion', NODO_TITULAR, TITULAR, DETALLE_NUEVE)])],
  });
  await botonFila(page, DIRECTA).click();
  await expect(botonFila(page, DIRECTA)).toHaveAttribute('aria-expanded', 'true');
  await guardarConProblemas(page);

  await botonIr(page, TEXTO_VARIABLE).click();

  await focoFinal(page, pieza(page, TITULAR));
  await expect(filaAbierta(page)).toHaveCount(1);
  await expect(botonFila(page, PRIMERA)).toHaveAttribute('aria-expanded', 'true');
  await expect(botonFila(page, DIRECTA)).toHaveAttribute('aria-expanded', 'false');
});

// ---- Criterio 10: lo que ya funcionaba no cambia ------------------------------------------------------

test('10: un problema de «nombre» se enfoca sin abrir la fila', async ({ page }) => {
  const detalle = 'Problema de prueba: el nombre de «uno» no sirve';
  await abrir(page, { respuestas: [rechazo([problema({ campo: 'nombre', columna: en(PRIMERA), detalle })])] });
  await guardarConProblemas(page);

  await botonIr(page, detalle).click();

  await focoFinal(page, nombreDe(page, PRIMERA));
  await expect(filaAbierta(page)).toHaveCount(0);
});

test('10: un problema de «valor_por_defecto» se enfoca sin abrir la fila', async ({ page }) => {
  const detalle = 'Problema de prueba: el valor por defecto de «uno» no sirve';
  await abrir(page, { respuestas: [rechazo([problema({ campo: 'valor_por_defecto', columna: en(PRIMERA), detalle })])] });
  await guardarConProblemas(page);

  await botonIr(page, detalle).click();

  await focoFinal(page, filaCerrada(page, PRIMERA).locator('[data-campo="valor_por_defecto"]'));
  await expect(filaAbierta(page)).toHaveCount(0);
});

test('10: un problema de «etiqueta» abre la fila y enfoca su campo', async ({ page }) => {
  const detalle = 'Problema de prueba: la etiqueta de «uno» no sirve';
  await abrir(page, { respuestas: [rechazo([problema({ campo: 'etiqueta', columna: en(PRIMERA), detalle })])] });
  await guardarConProblemas(page);

  await botonIr(page, detalle).click();

  await expect(filaAbierta(page)).toHaveCount(1);
  await focoFinal(page, filaAbierta(page).locator('[data-campo="etiqueta"]'));
});

test('10: un problema de la definición sin campo «nombre» no lleva «Ir al problema»', async ({ page }) => {
  const detalle = 'Problema de prueba: la definición no tiene columnas';
  await abrir(page, { respuestas: [rechazo([problema({ campo: 'columnas', detalle })])] });
  await guardarConProblemas(page);

  const item = resumenVisible(page).locator('[data-resumen-lista] li').filter({ hasText: detalle });
  await expect(item).toContainText(TEXTO_EN_DEFINICION);
  await expect(botonIr(page, detalle)).toHaveCount(0);
});

test('10: un problema de la definición en su campo «nombre» lleva «Ir al problema» y el foco va al nombre de la definición', async ({
  page,
}) => {
  const detalle = 'Problema de prueba: el nombre de la definición no sirve';
  await abrir(page, { respuestas: [rechazo([problema({ campo: 'nombre', detalle })])] });
  await guardarConProblemas(page);

  await botonIr(page, detalle).click();

  await focoFinal(page, page.getByLabel(textoDe('columnas.definicion.nombre'), { exact: true }));
});

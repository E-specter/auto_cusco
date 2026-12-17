/**
 * Fixtures de la aceptación de T-HI-F26 (docs/modulos/herramientas/cortes/T-HI-F26.md, y la regla §2.6 junto a §2.3 de
 * docs/motor-texto-enriquecido-interfaz.md). El caso es `sumar_dias` con su parámetro `dias` (número, `acepta_variable`),
 * en la página de prueba `/pruebas/editor-texto`.
 *
 * El catálogo se arma aquí, sobre el sintético de la API falsa, con etiquetas fijas: los textos de los avisos no dependen
 * de cómo la plataforma etiqueta cada variable. Todo es sintético. Lo que va dentro de `page.evaluate` se serializa: no
 * usa constantes ni helpers de este archivo, así que los números y textos que necesita se pasan como argumento.
 */
import { expect, type Locator, type Page } from '@playwright/test';

import type { components } from '../src/lib/contrato-api';
import { apiVacia, montarApi } from './api-falsa';
import { apiTextoEnriquecidoVacia, catalogoSintetico, manejarTextoEnriquecido, type ApiFalsaTextoEnriquecido } from './api-falsa-texto-enriquecido';

type Esquemas = components['schemas'];

export type Catalogo = ReturnType<typeof catalogoSintetico>;
export type Variable = Catalogo['contexto']['variables'][number];
export type Problema = Esquemas['ProblemaTextoRespuesta'];
export type Motor = ApiFalsaTextoEnriquecido;

// ---- Constantes con nombre (el hook no admite números sueltos fuera de 0 y 1) -----------------------

export const CONTEXTO = 'cartera';
const TRES = 3;
const UNO = 1;
export const CERO = 0;

// ---- Nombres, textos y claves del caso (es y en) ------------------------------------------------------

/** La etiqueta del `select` y del campo del parámetro `dias` (`textoEnriquecido.funcion.sumar_dias.parametro.dias`). */
export const NOMBRE_PARAMETRO_ES = 'Cantidad de días';
export const NOMBRE_PARAMETRO_EN = 'Number of days';
/** La clave del error del campo en `data-error-parametro`: `<índice de la función>:<nombre del parámetro>`. */
export const CLAVE_ERROR = '0:dias';

export const FECHA = 'fecha_vencimiento_cuota';
export const SALDO = 'saldo_capital_pendiente';
export const DIAS_ATRASO = 'dias_atraso_ajustados';
export const NO_EXISTE = 'no_existe_xyz';
export const MONTO_MORA = 'monto_mora';

export const TEXTO_INCOMPATIBLE_FECHA = 'Vencimiento de la cuota · es fecha, no sirve aquí';
export const TEXTO_INCOMPATIBLE_FECHA_EN = "Vencimiento de la cuota · it is date, it doesn't fit here";
export const TEXTO_NO_EXISTE = 'no_existe_xyz · ya no existe';
export const TEXTO_NO_EXISTE_EN = 'no_existe_xyz · no longer exists';
export const TEXTO_INCOMPATIBLE_MONEDA = 'Monto en mora · es moneda, no sirve aquí';

export const PISTA_INCOMPATIBLE = 'Este valor pide una variable de tipo número. Elige otra o usa un valor fijo.';
export const PISTA_INCOMPATIBLE_EN = 'This value needs a variable of type number. Choose another one or use a fixed value.';
export const PISTA_SIN_COMPATIBLES = 'No hay variables de tipo número. Usa un valor fijo.';
export const PISTA_SIN_COMPATIBLES_EN = 'There are no variables of type number. Use a fixed value.';
export const PISTA_MONEDA = 'Este valor pide una variable de tipo moneda. Elige otra o usa un valor fijo.';
export const PISTA_SIN_COMPATIBLES_MONEDA = 'No hay variables de tipo moneda. Usa un valor fijo.';

// ---- Catálogo sintético con variables de etiqueta fija -----------------------------------------------

/** Una variable del catálogo. `tipo` puede no tener clave `editorTexto.tipo.*` (criterio 10): por eso el tipo es libre. */
export function variable(nombre: string, tipo: string, etiqueta: string): Variable {
  return {
    nombre,
    tipo,
    clave_nombre: null,
    origen: CONTEXTO,
    etiqueta,
    adicional: false,
    archivado: false,
    tema: 'fechas',
  } as Variable;
}

export const TITULAR = variable('titular', 'texto', 'Titular');
export const FECHA_VARIABLE = variable(FECHA, 'fecha', 'Vencimiento de la cuota');
const SALDO_VARIABLE = variable(SALDO, 'numero', 'Saldo de capital pendiente');
const DIAS_VARIABLE = variable(DIAS_ATRASO, 'numero', 'Días de atraso ajustados');
export const MONTO_VARIABLE = variable(MONTO_MORA, 'moneda', 'Monto en mora');

export function catalogoCon(variables: Variable[]): Catalogo {
  const base = catalogoSintetico(CONTEXTO);
  return { ...base, contexto: { ...base.contexto, variables } };
}

/** Dos variables compatibles con `dias` (número), en este orden: el orden de la lista de hoy. */
export const catalogoConDosNumeros = (): Catalogo => catalogoCon([TITULAR, FECHA_VARIABLE, SALDO_VARIABLE, DIAS_VARIABLE]);

/** Ninguna variable de tipo número: nada es compatible con `dias`. */
export const catalogoSinNumeros = (): Catalogo => catalogoCon([TITULAR, FECHA_VARIABLE]);

/** Como el de dos números, más una variable de tipo sin clave (`moneda`), que no es compatible con `dias`. */
export const catalogoConTipoSinClave = (): Catalogo =>
  catalogoCon([TITULAR, FECHA_VARIABLE, SALDO_VARIABLE, DIAS_VARIABLE, MONTO_VARIABLE]);

/**
 * El parámetro `dias` pide un tipo sin clave (`moneda`): el aviso lo dice tal cual (criterio 10). Por defecto no hay
 * ninguna variable de ese tipo; con `MONTO_VARIABLE` en `variables`, sí la hay.
 */
export function catalogoConParametroMoneda(variables: Variable[] = [TITULAR, FECHA_VARIABLE, SALDO_VARIABLE, DIAS_VARIABLE]): Catalogo {
  const base = catalogoCon(variables);
  const funciones = base.funciones.map((f) =>
    f.nombre === 'sumar_dias' ? { ...f, parametros: f.parametros.map((p) => ({ ...p, tipo: 'moneda' })) } : f,
  );
  return { ...base, funciones } as unknown as Catalogo;
}

export function motorCon(catalogo: Catalogo): Motor {
  const motor = apiTextoEnriquecidoVacia();
  motor.catalogos[CONTEXTO] = catalogo;
  return motor;
}

// ---- Expresiones ----------------------------------------------------------------------------------------

/** La referencia a una variable, como la guarda un parámetro en modo «Otra variable». */
export const referencia = (nombre: string) => ({ variable: nombre });

/** Una fecha (la de la pieza) que suma `dias`: el argumento de `dias` es lo que se prueba. */
export const expresionDias = (dias: unknown) => ({
  nodos: [{ tipo: 'variable', nombre: FECHA, funciones: [{ nombre: 'sumar_dias', args: [dias] }] }],
});

/** Un valor fijo de `dias`: el parámetro arranca en «Valor fijo». */
export const DIAS_FIJOS = TRES;

// ---- Problemas de la validación ------------------------------------------------------------------------

export function problema(codigo: Problema['codigo'], ubicacion: Problema['ubicacion'], cambios: Partial<Problema> = {}): Problema {
  return { codigo, detalle: codigo, ubicacion, nombre: null, columna: null, segmento: null, campo: null, ...cambios };
}

/** `parametro_invalido` en `dias`, de `sumar_dias`, en el primer nodo. */
export const problemaDias = (): Problema => problema('parametro_invalido', { nodo: CERO, funcion: CERO, parametro: 'dias' });

// ---- Montaje ---------------------------------------------------------------------------------------------

export interface Caso {
  motor: Motor;
  expresion: unknown;
  extra?: string;
  idioma?: 'es' | 'en';
  tema?: 'light' | 'dark';
}

/** Monta la API falsa, abre la página de prueba con el caso y abre el panel de la pieza (la única que hay). */
export async function abrirParametro(page: Page, caso: Caso): Promise<void> {
  if (caso.idioma || caso.tema) {
    const preferencias = { theme: caso.tema ?? 'light', language: caso.idioma ?? 'es' };
    await page.addInitScript((elegidas) => localStorage.setItem('app:appearance', JSON.stringify(elegidas)), preferencias);
  }
  const api = apiVacia();
  api.manejadores = [manejarTextoEnriquecido(caso.motor)];
  await montarApi(page, api);
  const query = new URLSearchParams({ componente: 'editor', contexto: CONTEXTO, expresion: JSON.stringify(caso.expresion) });
  await page.goto(`/pruebas/editor-texto?${query}${caso.extra ?? ''}`);
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
  await linea(page).locator('[data-pieza]').first().click();
}

// ---- Localizadores ---------------------------------------------------------------------------------------

export const editor = (page: Page) => page.locator('#editor-prueba');
const linea = (page: Page) => editor(page).locator('.editor-texto__linea');

/** El `select` de las variables del parámetro `dias` (modo «Otra variable»). */
export const campo = (page: Page, nombre = NOMBRE_PARAMETRO_ES) =>
  editor(page).getByRole('combobox', { name: nombre, exact: true });

/** El `input` del valor fijo de `dias`. */
export const campoFijo = (page: Page, nombre = NOMBRE_PARAMETRO_ES) =>
  editor(page).getByRole('textbox', { name: nombre, exact: true });

export const botonModo = (page: Page, texto: string) => editor(page).getByRole('button', { name: texto, exact: true });

/** Un aviso `.field__hint` con ese texto. Con `toHaveCount(CERO)` o `toHaveText` se mide el texto entero. */
export const pista = (page: Page, texto: string) => editor(page).locator('.field__hint').filter({ hasText: texto });

export const errorDeDias = (page: Page) => editor(page).locator(`[data-error-parametro="${CLAVE_ERROR}"]`);

// ---- Lectura de lo que hay en el DOM y en la API falsa -------------------------------------------------

export interface Opcion {
  valor: string;
  texto: string;
  deshabilitada: boolean;
  elegida: boolean;
}

/** Las opciones del `select` tal cual están en el DOM: valor, texto, si están deshabilitadas y si están elegidas. */
export const opciones = (select: Locator): Promise<Opcion[]> =>
  select.evaluate((el) =>
    Array.from((el as HTMLSelectElement).options, (o) => ({
      valor: o.value,
      texto: o.textContent ?? '',
      deshabilitada: o.disabled,
      elegida: o.selected,
    })),
  );

type Expresion = { nodos: Array<{ funciones?: Array<{ args?: unknown[] }> }> };

/** La expresión de la última validación que pidió el editor: lo que quedó guardado. */
export function ultimaExpresion(motor: Motor): Expresion | undefined {
  const pedidos = motor.pedidos.filter((p) => p.ruta === '/texto-enriquecido/validacion');
  return (pedidos[pedidos.length - UNO]?.cuerpo as { expresion: Expresion } | undefined)?.expresion;
}

/** El argumento `dias` de la expresión guardada (la primera función del primer nodo). */
export function argumentoDias(motor: Motor): unknown {
  return ultimaExpresion(motor)?.nodos[CERO]?.funciones?.[CERO]?.args?.[CERO];
}

// ---- Color del aviso, medido con una sonda del navegador (sin fijar el hexadecimal) ---------------------

/** El color computado del token `--color-warning-text`, puesto en una sonda del propio navegador. */
export const colorDeAviso = (page: Page) =>
  page.evaluate(() => {
    const sonda = document.createElement('span');
    sonda.style.color = 'var(--color-warning-text)';
    document.body.append(sonda);
    const color = getComputedStyle(sonda).color;
    sonda.remove();
    return color;
  });

export const colorDe = (locator: Locator) => locator.evaluate((el) => getComputedStyle(el).color);

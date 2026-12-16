/**
 * Apoyo de la aceptación del grupo B de T-WM-F5 (docs/modulos/whatsmkt/cortes/T-WM-F5.md, B-1 a B-9 y el criterio 25), en un archivo propio.
 * Encima de la API falsa del dev (`api-falsa-whatsmkt-mensajes.ts`, `macros-falsas.ts`) añade lo que ese fake no da:
 *
 * - el rechazo de `POST /textos-guardados` con seis macros distintas (`demasiadas_macros`, RF-WM-47): el guardado de siempre, sin
 *   columnas pendientes, lo refusa el backend; el fake no lo hace, así que la prueba lo pone aquí;
 * - una validación con cota y con `sin_cota` (datos más largos, criterio 25 b): el fake responde `cota` y `sin_cota` a null;
 * - la retención de una respuesta por su pathname (la previsualización o la validación), para medir el contador con la vista previa en pausa;
 * - el registro de las escrituras que hace la página, por el evento de la petición, para comprobar que no se escribe nada.
 *
 * Todo lo de aquí es de prueba: los valores son inventados y los teléfonos, 900000xxx.
 */
import type { Page, Route } from '@playwright/test';

import { respuestaDeRegla, type MensajesFalsos } from './api-falsa-whatsmkt-mensajes';
import { json } from './apoyo';
import type { ColumnaFalsa } from './macros-falsas';

export const RUTA_VALIDACION = '/api/texto-enriquecido/validacion';
export const RUTA_PREVISUALIZACION = '/api/texto-enriquecido/previsualizacion';
export const RUTA_TEXTOS = '/api/textos-guardados';
export const RUTA_RESUMEN = '/api/whatsmkt/mensajes/resumen-guardado';

export const DEFINICION_ID = 11;
export const MENSAJE_ID = 201;
export const SEGUNDO_MENSAJE_ID = 102;
export const NOMBRE_MENSAJE = 'Vencimiento y cuota';
export const MAXIMO_MACROS = 5;

/** Un `Número` de macro escrito en el texto guardado. Acepta «[$MACRO3$]» y «[$MACRO10$]»; rechaza «[$MACRO$]» y «[MACRO3]».
 * Probar: https://regex101.com/?regex=%5C%5B%5C%24MACRO(%5Cd%2B)%5C%24%5C%5D&flags=g&testString=%5B%24MACRO3%24%5D%20%5B%24MACRO10%24%5D%20%5B%24MACRO%24%5D%20%5BMACRO3%5D
 */
const MACRO_ESCRITA = /\[\$MACRO(\d+)\$\]/g;
const INDICE_NUMERO = 1;
const RESPUESTA_CORRECTA = 200;
const NODO_VARIABLE = 1;

/** Las columnas de la definición del escenario: titular (macro 1, columna 2), vencimiento (2, 3), cuota (3, 4) y una compuesta (4, 5). */
export function columnasDeEscenario(): ColumnaFalsa[] {
  return [
    { etiqueta: 'Nombres del titular', pieza: { nombre: 'titular', funciones: [] } },
    { etiqueta: 'Vencimiento de la cuota', pieza: { nombre: 'fecha_vencimiento_cuota', funciones: [] } },
    { etiqueta: 'Monto de la cuota', pieza: { nombre: 'monto_cuota', funciones: [] } },
    { etiqueta: 'Pago mínimo', pieza: null },
  ];
}

/** Cuántas macros distintas escribe un texto guardado (cada `[$MACROn$]` con su n). */
export function macrosDistintasEscritas(cuerpo: string): number {
  return new Set(Array.from(cuerpo.matchAll(MACRO_ESCRITA), (coincidencia) => coincidencia[INDICE_NUMERO])).size;
}

/**
 * El guardado de siempre (`POST /api/textos-guardados…`) con más de cinco macros distintas responde el 400 del backend. Se registra
 * DESPUÉS de la falsa: si el cuerpo tiene pocas macros, `route.fallback()` pasa a la falsa.
 */
export async function refusarTextosConDemasiadasMacros(page: Page): Promise<void> {
  await page.route(
    (url) => url.pathname.startsWith(RUTA_TEXTOS),
    async (route: Route) => {
      const peticion = route.request();
      const macros = macrosDistintasEscritas(peticion.postData() ?? '');
      if (peticion.method() !== 'POST' || macros <= MAXIMO_MACROS) return route.fallback();
      const detalle = `El mensaje usa ${macros} macros: WhatsMKT admite hasta ${MAXIMO_MACROS}.`;
      const regla = respuestaDeRegla('demasiadas_macros', { n: macros, maximo: MAXIMO_MACROS }, detalle);
      return json(route, regla.estado, regla.cuerpo);
    },
  );
}

/**
 * La validación con cota y con `sin_cota` (datos más largos): el contador no puede decir «· hasta» ni la nota de sin cota (criterio 25 b).
 * Se registra DESPUÉS de la falsa y contesta sin pasarle la petición: la respuesta es de la prueba, sin problemas de variables.
 */
export async function validacionConCota(page: Page, cota: number): Promise<void> {
  await page.route(
    (url) => url.pathname === RUTA_VALIDACION,
    async (route: Route) => {
      // El código de `SinCotaRespuesta` del contrato (`CodigoTexto`), con el nodo 1 de la expresión de la prueba: la variable del titular.
      const sinCota = { codigo: 'sin_cota_variable', detalle: 'El largo depende del dato', ubicacion: { nodo: NODO_VARIABLE, funcion: null, parametro: null } };
      return json(route, RESPUESTA_CORRECTA, { problemas: [], tipo: 'texto', cota, sin_cota: sinCota, variables: [] });
    },
  );
}

/**
 * Retiene la respuesta de un pathname hasta que la prueba la suelte (la lógica de `retenerElResumen`). Devuelve la función que suelta.
 * Se usa el pathname y no una regex: una regex sobre la URL también capturaría otras rutas de la página.
 */
export async function retener(page: Page, ruta: string): Promise<() => void> {
  let soltar: () => void = () => undefined;
  const espera = new Promise<void>((resolver) => {
    soltar = resolver;
  });
  await page.route(
    (url) => url.pathname === ruta,
    async (route: Route) => {
      await espera;
      await route.fallback();
    },
  );
  return () => soltar();
}

/**
 * Las escrituras que hace la página (POST, PUT, PATCH o DELETE contra textos guardados o mensajes de WhatsMKT), contadas por el evento
 * de la petición. Así se ve si la página escribió, aunque la falsa lo haya rechazado.
 */
export function escriturasDeLaPagina(page: Page): string[] {
  const escrituras: string[] = [];
  const METODOS_DE_ESCRITURA = ['POST', 'PUT', 'PATCH', 'DELETE'];
  page.on('request', (peticion) => {
    const ruta = new URL(peticion.url()).pathname;
    const es = METODOS_DE_ESCRITURA.includes(peticion.method()) && (ruta.startsWith(RUTA_TEXTOS) || ruta.includes('/whatsmkt/mensajes'));
    if (es) escrituras.push(`${peticion.method()} ${ruta}`);
  });
  return escrituras;
}

/** Las versiones guardadas de un texto por su nombre: el contenido de la última, o `null` si no existe. */
export function textoUltimoGuardado(mensajes: MensajesFalsos, nombre: string): string | null {
  const texto = mensajes.textos.textos.find((t) => t.nombre === nombre);
  if (!texto) return null;
  const ultima = texto.versiones[texto.versiones.length - 1];
  return (ultima.contenido as { texto: string }).texto;
}

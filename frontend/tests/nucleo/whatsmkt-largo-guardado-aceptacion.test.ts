/**
 * Aceptación de T-WM-F5, grupo B, criterio 25 (a): `largoGuardado` de `lib/whatsmkt-mensaje-macros.ts` (docs/modulos/whatsmkt/cortes/T-WM-F5.md,
 * «Interfaz pública», y docs/whatsmkt-interfaz.md §17.3 y §17.5; RF-WM-26 y DU-WM-3). Es la medida del contador de caracteres: el texto como se
 * va a guardar, cada píldora como su `[$MACROn$]` y `[whatsapp]` como 26. Sin DOM ni red. Los valores son inventados.
 *
 * El `n` de una pendiente es el que escribiría `resolver_macros`: `macros.length + 1` para la primera pendiente distinta, `+ 2` para la
 * segunda, y una repetida usa el mismo. Una columna que reusa cuenta con su `macro`, y una macro escrita a mano, con su número.
 */
import { describe, expect, it } from 'vitest';

import type { Expresion, LlamadaFuncion, Nodo } from '../../src/lib/expresion';
import { largoGuardado, type MacroDeDefinicion } from '../../src/lib/whatsmkt-mensaje-macros';

// Números y textos con nombre. Las longitudes de los marcadores salen de su propia cadena, no de un número escrito.
const HOLA = 'Hola ';
const PAGAS = 'Pagas ';
const TEXTO_CORCHETES = '[whatsapp]';
const MARCADOR_DOS = '[$MACRO2$]';
const MARCADOR_TRES = '[$MACRO3$]';
const MARCADOR_CUATRO = '[$MACRO4$]';
const MARCADOR_CINCO = '[$MACRO5$]';
const MARCADOR_DIEZ = '[$MACRO10$]';
const LARGO_WHATSAPP = 26;
const MACRO_TITULAR = 1;
const MACRO_VENCIMIENTO = 2;
const MACRO_CUOTA = 3;
const DOS = 2;
const CANTIDAD_RELLENO = 6;
const MAYUSCULAS: LlamadaFuncion = { nombre: 'mayusculas', args: [] };

const t = (valor: string): Nodo => ({ tipo: 'texto', valor });
const v = (nombre: string, funciones: LlamadaFuncion[] = []): Nodo => ({ tipo: 'variable', nombre, funciones });
const e = (...nodos: Nodo[]): Expresion => ({ nodos });

/** La definición por defecto de tres columnas: titular (macro 1), vencimiento (macro 2) y cuota (macro 3). */
const DEFINICION_TRES: MacroDeDefinicion[] = [
  { macro: MACRO_TITULAR, columna: MACRO_TITULAR + 1, etiqueta: 'Nombres del titular', variable: { nombre: 'titular', funciones: [] } },
  { macro: MACRO_VENCIMIENTO, columna: MACRO_VENCIMIENTO + 1, etiqueta: 'Vencimiento', variable: { nombre: 'fecha_vencimiento_cuota', funciones: [] } },
  { macro: MACRO_CUOTA, columna: MACRO_CUOTA + 1, etiqueta: 'Monto de la cuota', variable: { nombre: 'monto_cuota', funciones: [] } },
];

/** Una definición de nueve macros: las tres de arriba y seis compuestas, para que una pendiente sea la macro 10. */
const DEFINICION_NUEVE: MacroDeDefinicion[] = [
  ...DEFINICION_TRES,
  ...Array.from({ length: CANTIDAD_RELLENO }, (_, i) => ({
    macro: MACRO_CUOTA + 1 + i,
    columna: MACRO_CUOTA + 1 + DOS + i,
    etiqueta: `Compuesta ${i + 1}`,
    variable: null,
  })),
];

describe('largoGuardado: el texto como se guarda (criterio 25 a)', () => {
  it('una macro guardada cuenta como su [$MACROn$], no como el nombre de la variable', () => {
    // «Hola » (5) y [$MACRO3$] (10): el monto de la cuota es la macro 3 de la definición, no el nombre «monto_cuota».
    expect(largoGuardado(e(t(HOLA), v('monto_cuota')), DEFINICION_TRES), 'el largo de «Hola [cuota guardada]»').toBe(HOLA.length + MARCADOR_TRES.length);
  });

  it('una pendiente cuenta como el siguiente número de la definición: macros.length + 1', () => {
    // La primera pendiente distinta es la macro 4: «Pagas » (6) y [$MACRO4$] (10).
    expect(largoGuardado(e(t(PAGAS), v('telefono')), DEFINICION_TRES), 'el largo con una pendiente').toBe(PAGAS.length + MARCADOR_CUATRO.length);
  });

  it('con nueve macros, la primera pendiente es [$MACRO10$] y mide once: un número de dos cifras, no uno', () => {
    expect(largoGuardado(e(v('telefono')), DEFINICION_NUEVE), 'el largo de [$MACRO10$]').toBe(MARCADOR_DIEZ.length);
    expect(MARCADOR_DIEZ.length, 'la cadena de referencia').toBeGreaterThan(MARCADOR_CUATRO.length);
  });

  it('la segunda pendiente distinta es +2, y una repetida usa el mismo número', () => {
    // [$MACRO4$][$MACRO5$] (20) y, con la repetida, [$MACRO4$] (10) + «·» (1) + [$MACRO4$] (10).
    expect(largoGuardado(e(v('telefono'), v('region')), DEFINICION_TRES), 'dos pendientes distintas').toBe(MARCADOR_CUATRO.length + MARCADOR_CINCO.length);
    const separador = ' · ';
    const largoEsperado = MARCADOR_CUATRO.length * DOS + separador.length;
    expect(largoGuardado(e(v('telefono'), t(separador), v('telefono')), DEFINICION_TRES), 'una pendiente repetida').toBe(largoEsperado);
  });

  it('cambiar las funciones de una pendiente no cambia su número ni su largo', () => {
    const sola = largoGuardado(e(v('telefono')), DEFINICION_TRES);
    const conFuncion = largoGuardado(e(v('telefono', [MAYUSCULAS])), DEFINICION_TRES);
    expect(conFuncion, 'el largo con una función agregada a la pendiente').toBe(sola);
  });

  it('[whatsapp] de la píldora cuenta 26, y su texto escrito a mano cuenta por lo que es', () => {
    expect(largoGuardado(e(t(HOLA), v('whatsapp')), DEFINICION_TRES), 'la píldora de WhatsApp').toBe(HOLA.length + LARGO_WHATSAPP);
    // Un «[whatsapp]» escrito en el texto también cuenta 26: como `largo_del_mensaje` del backend, cada uno del texto guardado.
    expect(largoGuardado(e(t(TEXTO_CORCHETES)), DEFINICION_TRES), 'el texto «[whatsapp]» escrito').toBe(LARGO_WHATSAPP);
  });

  it('una macroN escrita a mano cuenta su número tal como se guarda', () => {
    expect(largoGuardado(e(v('macro2')), DEFINICION_TRES), 'el largo de la macro 2 escrita').toBe(MARCADOR_DOS.length);
  });

  it('una columna que no reusa (la misma variable con otra función) es una pendiente, con el siguiente número', () => {
    expect(largoGuardado(e(v('monto_cuota', [MAYUSCULAS])), DEFINICION_TRES), 'la cuota con una función que la definición no tiene').toBe(
      MARCADOR_CUATRO.length,
    );
  });
});

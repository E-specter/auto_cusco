/**
 * Aceptación de T-WM-F5, grupo A, lógica pura (docs/modulos/whatsmkt/cortes/T-WM-F5.md, criterios 1 a 9; y los números de B-1 y B-2, que se
 * prueban sin dibujo). Las firmas son las del corte, contra `lib/whatsmkt-mensaje-macros.ts`. «Columna n» es `columna` (macro + 1): la cuota
 * como [$MACRO3$] es la columna 4. El criterio 9 cruza los avisos con un resumen escrito a mano según la regla de B11, no con la API falsa.
 * Todos los valores son inventados.
 *
 * El corte escribe `Funcion` para una llamada de función; `lib/expresion.ts` la llama `LlamadaFuncion` (misma forma). Aquí se usa esa.
 */
import { describe, expect, it } from 'vitest';

import type { Expresion, LlamadaFuncion, Nodo } from '../../src/lib/expresion';
import { resolverMacrosFalso, type ColumnaFalsa } from '../../e2e/macros-falsas';
import { expresionDeMensaje } from '../../src/lib/whatsmkt-mensaje-expresion';
import {
  avisosDelCambio,
  columnaQueReusa,
  contarMacros,
  expresionConColumnas,
  numerosPorAparicion,
  type MacroDeDefinicion,
} from '../../src/lib/whatsmkt-mensaje-macros';

// Números sueltos, con nombre. Las macros y columnas de la definición del criterio 1 van abajo.
const UNO = 1;
const DOS = 2;
const TRES = 3;
const CUATRO = 4;
const CINCO = 5;
const SEIS = 6;
const OCHO = 8;

// La definición por defecto del criterio 1: titular (macro 1, columna 2), vencimiento (macro 2, columna 3) y cuota (macro 3, columna 4).
const MACRO_TITULAR = UNO;
const COLUMNA_TITULAR = DOS;
const MACRO_VENCIMIENTO = DOS;
const COLUMNA_VENCIMIENTO = TRES;
const MACRO_CUOTA = TRES;
const COLUMNA_CUOTA = CUATRO;

const t = (valor: string): Nodo => ({ tipo: 'texto', valor });
const v = (nombre: string, funciones: LlamadaFuncion[] = []): Nodo => ({ tipo: 'variable', nombre, funciones });
const e = (...nodos: Nodo[]): Expresion => ({ nodos });
const fn = (nombre: string, args: LlamadaFuncion['args'] = []): LlamadaFuncion => ({ nombre, args });
const marcador = (macro: number): string => `[$MACRO${macro}$]`;
const MAYUSCULAS = fn('mayusculas');
const PRIMEROS_OCHO = fn('primeros', [OCHO]);
const PRIMEROS_CINCO = fn('primeros', [CINCO]);

const DEFINICION: MacroDeDefinicion[] = [
  { macro: MACRO_TITULAR, columna: COLUMNA_TITULAR, etiqueta: 'Nombres del titular', variable: { nombre: 'titular', funciones: [] } },
  { macro: MACRO_VENCIMIENTO, columna: COLUMNA_VENCIMIENTO, etiqueta: 'Vencimiento', variable: { nombre: 'fecha_vencimiento_cuota', funciones: [] } },
  { macro: MACRO_CUOTA, columna: COLUMNA_CUOTA, etiqueta: 'Monto de la cuota', variable: { nombre: 'monto_cuota', funciones: [] } },
];
/** La misma definición como la guarda la API falsa (`macros-falsas.ts`, la regla de B11): el criterio 9 compara el aviso con ella. */
const COLUMNAS_FALSAS: ColumnaFalsa[] = [
  { etiqueta: 'Nombres del titular', pieza: { nombre: 'titular', funciones: [] } },
  { etiqueta: 'Vencimiento', pieza: { nombre: 'fecha_vencimiento_cuota', funciones: [] } },
  { etiqueta: 'Monto de la cuota', pieza: { nombre: 'monto_cuota', funciones: [] } },
];
/** Sin la cuota: la cuota es una variable pendiente. */
const SIN_CUOTA = DEFINICION.slice(0, DOS);

/** El número por aparición de la primera pastilla con ese nombre. */
function numeroDe(expresion: Expresion, nombre: string, macros: readonly MacroDeDefinicion[] = DEFINICION): number | null | undefined {
  const indice = expresion.nodos.findIndex((nodo) => nodo.tipo === 'variable' && nodo.nombre === nombre);
  return numerosPorAparicion(expresion, macros)[indice];
}

describe('criterio 1: el número por orden de aparición', () => {
  const cuotaVencimientoTitular = e(t('Tu cuota de '), v('monto_cuota'), t(' vence el '), v('fecha_vencimiento_cuota'), t(', '), v('titular'));

  it('la cuota, el vencimiento y el titular dan 1, 2 y 3 en el orden del texto; el texto y el enlace dan null', () => {
    expect(numerosPorAparicion(cuotaVencimientoTitular, DEFINICION)).toEqual([null, UNO, null, DOS, null, TRES]);
    expect(numerosPorAparicion(e(t('Hola'), v('whatsapp')), DEFINICION)).toEqual([null, null]);
  });

  it('una repetida lleva el mismo número que su primera aparición', () => {
    const repetida = e(...cuotaVencimientoTitular.nodos, v('monto_cuota'));
    expect(numerosPorAparicion(repetida, DEFINICION).at(-1)).toBe(UNO);
  });

  it('mover la cuota al final la renumera: el vencimiento pasa a 1 y la cuota a 3', () => {
    const movida = e(t('Tu cuota de '), v('fecha_vencimiento_cuota'), t(' vence el '), v('titular'), t(', '), v('monto_cuota'));
    expect(numeroDe(movida, 'fecha_vencimiento_cuota')).toBe(UNO);
    expect(numeroDe(movida, 'titular')).toBe(DOS);
    expect(numeroDe(movida, 'monto_cuota')).toBe(TRES);
  });
});

describe('criterio 2: las variables pendientes numeran igual que las guardadas', () => {
  it('una cuota sin columna tiene su número por aparición, igual que si la columna existiera', () => {
    const expresion = e(t('Tu cuota de '), v('monto_cuota'), t(' vence el '), v('fecha_vencimiento_cuota'), t(', '), v('titular'));

    const conPendiente = numerosPorAparicion(expresion, SIN_CUOTA);
    const conColumna = numerosPorAparicion(expresion, DEFINICION);

    expect(conPendiente).toEqual(conColumna);
    expect(conPendiente).toEqual([null, UNO, null, DOS, null, TRES]);
  });
});

describe('criterio 3: el tope cuenta las macros distintas', () => {
  it('la repetida cuenta una vez y [whatsapp] no cuenta', () => {
    expect(contarMacros(e(v('titular'), t(' y '), v('titular')), DEFINICION)).toBe(UNO);
    expect(contarMacros(e(v('titular'), v('whatsapp'), t(' '), v('titular')), DEFINICION)).toBe(UNO);
  });

  it('dos pastillas pendientes con la misma variable y funciones cuentan una; con otras funciones, cuentan dos', () => {
    expect(contarMacros(e(v('monto_cuota'), t(' y '), v('monto_cuota')), SIN_CUOTA)).toBe(UNO);
    expect(contarMacros(e(v('monto_cuota'), t(' y '), v('monto_cuota', [MAYUSCULAS])), SIN_CUOTA)).toBe(DOS);
  });

  it('una pastilla de la variable sin funciones reusa la columna guardada y cuenta como ella; con funciones, cuenta aparte', () => {
    expect(contarMacros(e(v('titular'), t(' y '), v('titular', [MAYUSCULAS])), DEFINICION)).toBe(DOS);
  });

  it('mezcla: una guardada, dos pendientes con la misma variable y el enlace cuentan dos', () => {
    const expresion = e(v('titular'), v('monto_cuota'), v('monto_cuota'), v('whatsapp'));
    expect(contarMacros(expresion, SIN_CUOTA)).toBe(DOS);
  });

  it('con seis distintas, la sexta lleva el número 6 (B-2), y la repetida de la primera sigue en 1 (B-1)', () => {
    const seis = e(
      t('a'),
      v('titular'),
      v('fecha_vencimiento_cuota'),
      v('monto_cuota'),
      v('telefono'),
      v('region'),
      v('agencia'),
      v('titular'),
    );
    expect(numerosPorAparicion(seis, DEFINICION)).toEqual([null, UNO, DOS, TRES, CUATRO, CINCO, SEIS, UNO]);
    expect(contarMacros(seis, DEFINICION)).toBe(SEIS);
  });
});

describe('criterio 4: la columna que reusa una variable', () => {
  it('una variable sin funciones reusa la columna sin funciones, y una con funciones no reusa ninguna', () => {
    expect(columnaQueReusa({ nombre: 'titular', funciones: [] }, DEFINICION)).toEqual(DEFINICION[0]);
    expect(columnaQueReusa({ nombre: 'titular', funciones: [MAYUSCULAS] }, DEFINICION)).toBeNull();
  });

  it('con dos columnas idénticas, la de menor macro, aunque venga después en la lista', () => {
    const macros: MacroDeDefinicion[] = [
      { macro: CINCO, columna: SEIS, etiqueta: 'Nombre corto (copia)', variable: { nombre: 'titular', funciones: [PRIMEROS_OCHO, MAYUSCULAS] } },
      { macro: DOS, columna: TRES, etiqueta: 'Nombre corto', variable: { nombre: 'titular', funciones: [PRIMEROS_OCHO, MAYUSCULAS] } },
    ];
    expect(columnaQueReusa({ nombre: 'titular', funciones: [PRIMEROS_OCHO, MAYUSCULAS] }, macros)?.macro).toBe(DOS);
  });

  it('las mismas funciones en otro orden no reusan; tampoco otros parámetros', () => {
    const macros: MacroDeDefinicion[] = [
      { macro: CUATRO, columna: CINCO, etiqueta: 'Nombre corto', variable: { nombre: 'titular', funciones: [PRIMEROS_OCHO, MAYUSCULAS] } },
    ];
    expect(columnaQueReusa({ nombre: 'titular', funciones: [MAYUSCULAS, PRIMEROS_OCHO] }, macros)).toBeNull();
    expect(columnaQueReusa({ nombre: 'titular', funciones: [PRIMEROS_CINCO, MAYUSCULAS] }, macros)).toBeNull();
  });

  it('una macro no reusable nunca se reusa', () => {
    const macros: MacroDeDefinicion[] = [{ macro: CUATRO, columna: CINCO, etiqueta: 'Compuesta', variable: null }];
    expect(columnaQueReusa({ nombre: 'titular', funciones: [] }, macros)).toBeNull();
    expect(columnaQueReusa({ nombre: 'titular', funciones: [] }, [...macros, DEFINICION[0]])).toEqual(DEFINICION[0]);
  });
});

describe('criterio 5: el aviso al insertar', () => {
  it('con columna igual, reusa con n = columna: la cuota da la columna 4', () => {
    expect(avisosDelCambio(e(t('Hola ')), e(t('Hola '), v('monto_cuota')), DEFINICION)).toEqual([
      { clave: 'whatsmkt.aviso.reusa', n: COLUMNA_CUOTA, expresion: v('monto_cuota') },
    ]);
  });

  it('sin columna igual, nueva', () => {
    expect(avisosDelCambio(e(t('Hola ')), e(t('Hola '), v('telefono')), DEFINICION)).toEqual([
      { clave: 'whatsmkt.aviso.nueva', expresion: v('telefono') },
    ]);
  });

  it('la misma expresión por segunda vez da repetida', () => {
    expect(avisosDelCambio(e(t('Hola '), v('telefono')), e(t('Hola '), v('telefono'), t(' y '), v('telefono')), DEFINICION)).toEqual([
      { clave: 'whatsmkt.aviso.repetida', expresion: v('telefono') },
    ]);
  });

  it('el enlace de WhatsApp no da aviso, ni una macro no reusable', () => {
    const compuesta: MacroDeDefinicion[] = [...DEFINICION, { macro: CUATRO, columna: CINCO, etiqueta: 'Compuesta', variable: null }];
    expect(avisosDelCambio(e(t('Hola ')), e(t('Hola '), v('whatsapp')), DEFINICION)).toEqual([]);
    expect(avisosDelCambio(e(t('Hola ')), e(t('Hola '), v('macro4')), compuesta)).toEqual([]);
  });
});

describe('criterio 6: cambiar funciones, quitar la última pastilla', () => {
  it('cambiar una función de la columna 3 da el aviso de la expresión nueva y aviso.anterior con n = 3, en ese orden', () => {
    const antes = e(t('Vence el '), v('fecha_vencimiento_cuota'));
    const despues = e(t('Vence el '), v('fecha_vencimiento_cuota', [MAYUSCULAS]));

    expect(avisosDelCambio(antes, despues, DEFINICION)).toEqual([
      { clave: 'whatsmkt.aviso.nueva', expresion: v('fecha_vencimiento_cuota', [MAYUSCULAS]) },
      { clave: 'whatsmkt.aviso.anterior', n: COLUMNA_VENCIMIENTO },
    ]);
  });

  it('quitar la última pastilla de una columna guardada da aviso.quitada con su columna', () => {
    const antes = e(t('Vence el '), v('fecha_vencimiento_cuota'));
    expect(avisosDelCambio(antes, e(t('Vence el ')), DEFINICION)).toEqual([
      { clave: 'whatsmkt.aviso.quitada', n: COLUMNA_VENCIMIENTO, expresion: v('fecha_vencimiento_cuota') },
    ]);
  });

  it('quitar una pendiente no da aviso', () => {
    expect(avisosDelCambio(e(t('Hola '), v('telefono')), e(t('Hola ')), DEFINICION)).toEqual([]);
  });

  it('cambiar la función de una pendiente da solo el aviso de la expresión nueva, sin aviso.anterior', () => {
    expect(avisosDelCambio(e(t('Hola '), v('telefono')), e(t('Hola '), v('telefono', [MAYUSCULAS])), DEFINICION)).toEqual([
      { clave: 'whatsmkt.aviso.nueva', expresion: v('telefono', [MAYUSCULAS]) },
    ]);
  });

  it('quitar una de dos pastillas de la misma columna no la quita de la definición: no da aviso', () => {
    const antes = e(t('Vence el '), v('fecha_vencimiento_cuota'), t(' y '), v('fecha_vencimiento_cuota'));
    expect(avisosDelCambio(antes, e(t('Vence el '), v('fecha_vencimiento_cuota')), DEFINICION)).toEqual([]);
  });
});

describe('criterio 7: la sexta macro', () => {
  const cinco = e(t('a'), v('titular'), v('fecha_vencimiento_cuota'), v('monto_cuota'), v('telefono'), v('region'));

  it('el cambio que deja seis macros distintas da solo aviso.sexta con n = 6', () => {
    const seis = e(...cinco.nodos, t(' '), v('agencia'));
    expect(avisosDelCambio(cinco, seis, DEFINICION)).toEqual([{ clave: 'whatsmkt.aviso.sexta', n: SEIS }]);
  });

  it('la quinta no da aviso de sexta: da el aviso de siempre', () => {
    const cuatro = e(t('a'), v('titular'), v('fecha_vencimiento_cuota'), v('monto_cuota'), v('telefono'));
    expect(avisosDelCambio(cuatro, e(...cuatro.nodos, t(' '), v('region')), DEFINICION)).toEqual([
      { clave: 'whatsmkt.aviso.nueva', expresion: v('region') },
    ]);
  });
});

describe('criterio 8: abrir un mensaje de antes de la fase B', () => {
  // La macro 2 no es reusable (compuesta); la 4 no existe en la definición; la 5 es la columna de nombre con mayúsculas.
  const MACRO_COMPUESTA = DOS;
  const MACRO_MAYUSCULAS = CINCO;
  const MACRO_INEXISTENTE = CUATRO;
  const MACROS_ABRIR: MacroDeDefinicion[] = [
    { macro: MACRO_TITULAR, columna: COLUMNA_TITULAR, etiqueta: 'Nombres del titular', variable: { nombre: 'titular', funciones: [] } },
    { macro: MACRO_COMPUESTA, columna: TRES, etiqueta: 'Compuesta', variable: null },
    { macro: MACRO_MAYUSCULAS, columna: SEIS, etiqueta: 'Nombre en mayúsculas', variable: { nombre: 'titular', funciones: [MAYUSCULAS] } },
  ];
  const TEXTO = `Hola ${marcador(MACRO_TITULAR)}, vence ${marcador(MACRO_COMPUESTA)} y ${marcador(MACRO_MAYUSCULAS)} o ${marcador(MACRO_INEXISTENTE)}. INFO por [whatsapp]`;

  it('cada macro reusable pasa a la pastilla de su variable; la no reusable y la inexistente quedan macroN; [whatsapp] igual', () => {
    expect(expresionConColumnas(TEXTO, MACROS_ABRIR)).toEqual(
      e(
        t('Hola '),
        v('titular'),
        t(', vence '),
        v(`macro${MACRO_COMPUESTA}`),
        t(' y '),
        v('titular', [MAYUSCULAS]),
        t(' o '),
        v(`macro${MACRO_INEXISTENTE}`),
        t('. INFO por '),
        v('whatsapp'),
      ),
    );
  });

  it('el enlace queda como lo lee expresionDeMensaje, y el texto sin marcadores queda igual', () => {
    const enlace = expresionConColumnas('Escribe a [whatsapp]', MACROS_ABRIR).nodos.at(-1);
    expect(enlace).toEqual(expresionDeMensaje('Escribe a [whatsapp]').nodos.at(-1));
    expect(expresionConColumnas('Sin marcadores', MACROS_ABRIR)).toEqual(e(t('Sin marcadores')));
  });

  it('abrir no da aviso, no cambia las macros y da lo mismo dos veces', () => {
    const copia = JSON.stringify(MACROS_ABRIR);
    const abierta = expresionConColumnas(TEXTO, MACROS_ABRIR);

    expect(avisosDelCambio(abierta, abierta, MACROS_ABRIR)).toEqual([]);
    expect(expresionConColumnas(TEXTO, MACROS_ABRIR)).toEqual(abierta);
    expect(JSON.stringify(MACROS_ABRIR)).toBe(copia);
  });
});

describe('criterio 9: el aviso y el resumen dicen lo mismo', () => {
  // Resumen de cada caso, escrito a mano con la regla de B11: `columna` de cada columna que se reusa, y cuántas nuevas hay.
  // Se compara lo que el aviso dice (reusa con su n, nueva): el resumen no habla de aviso.anterior ni de aviso.repetida.
  const CASOS: ReadonlyArray<{ nombre: string; antes: Expresion; despues: Expresion; reusadas: number[]; nuevas: number }> = [
    { nombre: 'reusa la columna 3', antes: e(), despues: e(t('Vence el '), v('fecha_vencimiento_cuota')), reusadas: [COLUMNA_VENCIMIENTO], nuevas: 0 },
    { nombre: 'una variable sin columna es nueva', antes: e(), despues: e(t('Tel '), v('telefono')), reusadas: [], nuevas: UNO },
    {
      nombre: 'la cuota dos veces: reusa la 4 y la segunda es repetida',
      antes: e(),
      despues: e(v('monto_cuota'), t(' y '), v('monto_cuota')),
      reusadas: [COLUMNA_CUOTA],
      nuevas: 0,
    },
    {
      nombre: 'una mezcla de reusa y nueva',
      antes: e(),
      despues: e(v('monto_cuota'), t(' y '), v('telefono')),
      reusadas: [COLUMNA_CUOTA],
      nuevas: UNO,
    },
    {
      nombre: 'cambiar una función de la columna 3',
      antes: e(t('Vence el '), v('fecha_vencimiento_cuota')),
      despues: e(t('Vence el '), v('fecha_vencimiento_cuota', [MAYUSCULAS])),
      reusadas: [],
      nuevas: UNO,
    },
  ];

  CASOS.forEach((caso) => {
    it(`${caso.nombre}: el aviso coincide con el resumen de la API falsa`, () => {
      const avisos = avisosDelCambio(caso.antes, caso.despues, DEFINICION);
      // El resumen real de la falsa (la regla de B11) sobre el mismo texto que se guardaría.
      const resumen = resolverMacrosFalso(COLUMNAS_FALSAS, caso.despues.nodos);

      const reusadasDelAviso = avisos.flatMap((aviso) => (aviso.clave === 'whatsmkt.aviso.reusa' ? [aviso.n] : []));
      const nuevasDelAviso = avisos.filter((aviso) => aviso.clave === 'whatsmkt.aviso.nueva').length;

      expect(reusadasDelAviso).toEqual(resumen.reusadas.map((columna) => columna.columna));
      expect(nuevasDelAviso).toBe(resumen.nuevas.length);
      // La tabla de arriba, escrita a mano, dice lo mismo que el resumen.
      expect(reusadasDelAviso).toEqual(caso.reusadas);
      expect(nuevasDelAviso).toBe(caso.nuevas);
    });
  });
});

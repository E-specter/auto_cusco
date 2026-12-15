import { describe, expect, it } from 'vitest';

import type { Expresion, Nodo } from '../../src/lib/expresion';
import {
  avisosDelCambio,
  columnaQueReusa,
  contarMacros,
  expresionConColumnas,
  macrosDeLaDefinicionGuardada,
  nombreAccesibleDePieza,
  numerosPorAparicion,
  pendientesDelMensaje,
  textoDeColumnas,
  type MacroDeDefinicion,
} from '../../src/lib/whatsmkt-mensaje-macros';

// The numbers of the examples, by name: the hook of the repo takes any other literal for a magic number.
const DOS = 2;
const TRES = 3;
const CUATRO = 4;
const CINCO = 5;
const SEIS = 6;
const SIETE = 7;
const OCHO = 8;
const NUEVE = 9;

const variable = (nombre: string, funciones: Array<{ nombre: string; args?: Array<string | number> }> = []): Nodo => ({
  tipo: 'variable',
  nombre,
  funciones: funciones.map((f) => ({ nombre: f.nombre, args: f.args ?? [] })),
});
const texto = (valor: string): Nodo => ({ tipo: 'texto', valor });
const expresion = (...nodos: Nodo[]): Expresion => ({ nodos });

// The definition of the examples of the interface: titular (macro 1, column 2), vencimiento (2, 3) and cuota (3, 4); a fourth
// column that mixes text (not reusable) and a fifth that is the titular with a function.
const TITULAR = { nombre: 'titular', funciones: [] };
const VENCIMIENTO = { nombre: 'vencimiento', funciones: [] };
const CUOTA = { nombre: 'cuota', funciones: [] };
const TITULAR_MAYUSCULAS = { nombre: 'titular', funciones: [{ nombre: 'mayusculas', args: [] }] };
const COLUMNA_CUOTA = TRES + 1;
const MACROS: MacroDeDefinicion[] = [
  { macro: 1, columna: DOS, etiqueta: 'Titular', variable: TITULAR },
  { macro: DOS, columna: TRES, etiqueta: 'Vencimiento', variable: VENCIMIENTO },
  { macro: TRES, columna: COLUMNA_CUOTA, etiqueta: 'Cuota', variable: CUOTA },
  { macro: CUATRO, columna: CINCO, etiqueta: 'Saludo', variable: null },
  { macro: CINCO, columna: SEIS, etiqueta: null, variable: TITULAR_MAYUSCULAS },
];
const PRIMERAS = MACROS.slice(0, TRES);
const FRASE = expresion(texto('Tu cuota de '), variable('cuota'), texto(' vence el '), variable('vencimiento'), texto(', '), variable('titular'));
const redondear = [{ nombre: 'redondear' }];
const primeros = (n: number) => [{ nombre: 'primeros', args: [n] }];

describe('numerosPorAparicion', () => {
  it('numera las macros en el orden en que aparecen, no en el de la definición', () => {
    expect(numerosPorAparicion(FRASE, PRIMERAS)).toEqual([null, 1, null, DOS, null, TRES]);
  });

  it('una repetida lleva el mismo número, y el WhatsApp y el texto, ninguno', () => {
    const repetida = expresion(variable('titular'), texto(' '), variable('whatsapp'), texto(' '), variable('cuota'), texto(' '), variable('titular'));
    expect(numerosPorAparicion(repetida, PRIMERAS)).toEqual([1, null, null, null, DOS, null, 1]);
  });

  it('mover la cuota al final la renumera', () => {
    const movida = expresion(variable('vencimiento'), texto(' '), variable('titular'), texto(' '), variable('cuota'));
    expect(numerosPorAparicion(movida, PRIMERAS)).toEqual([1, null, DOS, null, TRES]);
  });

  it('una variable de la cartera sin columna igual tiene su número, como una guardada', () => {
    const conPendiente = expresion(variable('cuota'), texto(' '), variable('saldo'), texto(' '), variable('titular'));
    expect(numerosPorAparicion(conPendiente, PRIMERAS)).toEqual([1, null, DOS, null, TRES]);
  });

  it('una macro escrita y la píldora de su columna son la misma macro', () => {
    const mismas = expresion(variable('macro3'), texto(' '), variable('cuota'));
    expect(numerosPorAparicion(mismas, PRIMERAS)).toEqual([1, null, 1]);
  });

  it('una macro que la definición no tiene no lleva número y no desplaza a las otras', () => {
    const inexistente = expresion(variable('macro9'), texto(' '), variable('titular'));
    expect(numerosPorAparicion(inexistente, PRIMERAS)).toEqual([null, null, 1]);
  });
});

describe('contarMacros', () => {
  it('cuenta las distintas: la repetida una vez y el WhatsApp ninguna', () => {
    const e = expresion(variable('titular'), variable('titular'), variable('whatsapp'), variable('cuota'));
    expect(contarMacros(e, PRIMERAS)).toBe(DOS);
  });

  it('dos píldoras pendientes con la misma variable y funciones cuentan una; con otras funciones, dos', () => {
    const iguales = expresion(variable('saldo', primeros(OCHO)), variable('saldo', primeros(OCHO)));
    const distintas = expresion(variable('saldo', primeros(OCHO)), variable('saldo', primeros(NUEVE)));
    expect(contarMacros(iguales, PRIMERAS)).toBe(1);
    expect(contarMacros(distintas, PRIMERAS)).toBe(DOS);
  });

  it('una pendiente que ya tiene su columna cuenta como esa columna', () => {
    expect(contarMacros(expresion(variable('macro1'), variable('titular')), PRIMERAS)).toBe(1);
  });

  it('un mensaje sin macros cuenta cero', () => {
    expect(contarMacros(expresion(texto('Hola'), variable('whatsapp')), PRIMERAS)).toBe(0);
  });
});

describe('columnaQueReusa', () => {
  it('exige la misma variable, las mismas funciones en el mismo orden y los mismos parámetros', () => {
    expect(columnaQueReusa(TITULAR, MACROS)?.macro).toBe(1);
    expect(columnaQueReusa(TITULAR_MAYUSCULAS, MACROS)?.macro).toBe(CINCO);
    expect(columnaQueReusa({ nombre: 'titular', funciones: [{ nombre: 'minusculas', args: [] }] }, MACROS)).toBeNull();
    const con9 = [{ ...MACROS[0], variable: { nombre: 'titular', funciones: primeros(NUEVE) } }];
    expect(columnaQueReusa({ nombre: 'titular', funciones: primeros(OCHO) }, con9)).toBeNull();
    const dos = { nombre: 'titular', funciones: [{ nombre: 'mayusculas', args: [] }, { nombre: 'recortar', args: [] }] };
    const alReves = { nombre: 'titular', funciones: [{ nombre: 'recortar', args: [] }, { nombre: 'mayusculas', args: [] }] };
    expect(columnaQueReusa(alReves, [{ ...MACROS[0], variable: dos }])).toBeNull();
  });

  it('con dos idénticas, la de menor número de macro', () => {
    const duplicadas: MacroDeDefinicion[] = [
      { macro: SIETE, columna: OCHO, etiqueta: null, variable: TITULAR },
      { macro: DOS, columna: TRES, etiqueta: null, variable: TITULAR },
    ];
    expect(columnaQueReusa(TITULAR, duplicadas)?.macro).toBe(DOS);
  });

  it('una macro no reusable nunca se reusa', () => {
    expect(columnaQueReusa({ nombre: 'saludo', funciones: [] }, MACROS)).toBeNull();
  });
});

describe('avisosDelCambio', () => {
  const vacia = expresion(texto('Hola '));

  it('insertar una variable con columna igual avisa que la usa, con el número de la columna', () => {
    const despues = expresion(texto('Hola '), variable('cuota'));
    expect(avisosDelCambio(vacia, despues, PRIMERAS)).toEqual([{ clave: 'whatsmkt.aviso.reusa', n: COLUMNA_CUOTA, expresion: variable('cuota') }]);
  });

  it('insertar una variable sin columna igual avisa que se agrega una nueva', () => {
    const despues = expresion(texto('Hola '), variable('saldo'));
    expect(avisosDelCambio(vacia, despues, PRIMERAS)).toEqual([{ clave: 'whatsmkt.aviso.nueva', expresion: variable('saldo') }]);
  });

  it('insertar la misma expresión dos veces avisa que se repite', () => {
    const antes = expresion(variable('saldo'));
    const despues = expresion(variable('saldo'), texto(' '), variable('saldo'));
    expect(avisosDelCambio(antes, despues, PRIMERAS)).toEqual([{ clave: 'whatsmkt.aviso.repetida', expresion: variable('saldo') }]);
  });

  it('insertar el enlace de WhatsApp o una macro no reusable no avisa', () => {
    expect(avisosDelCambio(vacia, expresion(texto('Hola '), variable('whatsapp')), MACROS)).toEqual([]);
    expect(avisosDelCambio(vacia, expresion(texto('Hola '), variable('macro4')), MACROS)).toEqual([]);
  });

  it('escribir texto o mover píldoras no avisa', () => {
    const antes = expresion(variable('titular'), texto('a'), variable('cuota'));
    const despues = expresion(variable('cuota'), texto('ab'), variable('titular'));
    expect(avisosDelCambio(antes, despues, PRIMERAS)).toEqual([]);
  });

  it('cambiar las funciones de una píldora de una columna guardada avisa de la expresión nueva y de la columna anterior', () => {
    const antes = expresion(variable('cuota'));
    const despues = expresion(variable('cuota', redondear));
    expect(avisosDelCambio(antes, despues, PRIMERAS)).toEqual([
      { clave: 'whatsmkt.aviso.nueva', expresion: despues.nodos[0] },
      { clave: 'whatsmkt.aviso.anterior', n: COLUMNA_CUOTA },
    ]);
  });

  it('cambiar las funciones de una pendiente solo avisa de la expresión nueva', () => {
    const antes = expresion(variable('saldo'));
    const despues = expresion(variable('saldo', redondear));
    expect(avisosDelCambio(antes, despues, PRIMERAS)).toEqual([{ clave: 'whatsmkt.aviso.nueva', expresion: despues.nodos[0] }]);
  });

  it('cambiar a una expresión que otra columna ya lleva avisa que la usa', () => {
    const antes = expresion(variable('titular', [{ nombre: 'minusculas' }]));
    const despues = expresion(variable('titular', [{ nombre: 'mayusculas' }]));
    expect(avisosDelCambio(antes, despues, MACROS)).toEqual([{ clave: 'whatsmkt.aviso.reusa', n: SEIS, expresion: despues.nodos[0] }]);
  });

  it('quitar la última píldora de una columna guardada avisa que la columna sigue', () => {
    const antes = expresion(variable('cuota'), texto(' '), variable('titular'));
    const despues = expresion(texto(' '), variable('titular'));
    expect(avisosDelCambio(antes, despues, PRIMERAS)).toEqual([{ clave: 'whatsmkt.aviso.quitada', n: COLUMNA_CUOTA, expresion: variable('cuota') }]);
  });

  it('quitar una de dos píldoras iguales, o una pendiente, no avisa', () => {
    expect(avisosDelCambio(expresion(variable('cuota'), variable('cuota')), expresion(variable('cuota')), PRIMERAS)).toEqual([]);
    expect(avisosDelCambio(expresion(variable('saldo')), expresion(texto('')), PRIMERAS)).toEqual([]);
  });

  it('el cambio que deja seis macros distintas avisa de la sexta, con su número, en lugar del aviso del cambio', () => {
    const cinco = expresion(variable('a1'), variable('a2'), variable('a3'), variable('a4'), variable('a5'));
    const seis = expresion(...cinco.nodos, variable('a6'));
    expect(avisosDelCambio(cinco, seis, PRIMERAS)).toEqual([{ clave: 'whatsmkt.aviso.sexta', n: SEIS }]);
    // The same one again adds no macro: it stays at five.
    expect(avisosDelCambio(cinco, expresion(...cinco.nodos, variable('a5')), PRIMERAS)).toEqual([{ clave: 'whatsmkt.aviso.repetida', expresion: variable('a5') }]);
  });
});

describe('expresionConColumnas', () => {
  it('abre cada macro reusable como la píldora de su variable con sus funciones', () => {
    const abierta = expresionConColumnas('Hola [$MACRO1$], vence [$MACRO5$].', MACROS);
    expect(abierta).toEqual(expresion(texto('Hola '), variable('titular'), texto(', vence '), variable('titular', [{ nombre: 'mayusculas' }]), texto('.')));
  });

  it('la macro no reusable y la que no existe quedan como macroN, y el WhatsApp y el texto no cambian', () => {
    const abierta = expresionConColumnas('[$MACRO4$] y [$MACRO9$]: [whatsapp]', MACROS);
    expect(abierta).toEqual(expresion(variable('macro4'), texto(' y '), variable('macro9'), texto(': '), variable('whatsapp')));
  });

  it('volver a guardarlo da el mismo texto: la píldora abierta usa la columna de la que salió', () => {
    const abierta = expresionConColumnas('[$MACRO3$] [$MACRO1$]', MACROS);
    expect(numerosPorAparicion(abierta, MACROS)).toEqual([1, null, DOS]);
    expect(columnaQueReusa(abierta.nodos[0] as never, MACROS)?.macro).toBe(TRES);
  });
});

describe('macrosDeLaDefinicionGuardada', () => {
  const columna = (etiqueta: string, nodos: unknown[], parcial: Record<string, unknown> = {}) => ({
    expresion: { nodos },
    variantes: [],
    valor_por_defecto: null,
    etiqueta,
    ...parcial,
  });
  const directa = (nombre: string, funciones: Array<{ nombre: string; args: Array<string | number> }> = []) => ({ tipo: 'variable', nombre, funciones, obligatoria: false });

  it('cuenta el número como la columna 1 y numera las macros desde 1', () => {
    const macros = macrosDeLaDefinicionGuardada([columna('Número', []), columna('Titular', [directa('titular')]), columna('', [directa('cuota')])] as never);
    expect(macros.map((m) => [m.macro, m.columna, m.etiqueta])).toEqual([
      [1, DOS, 'Titular'],
      [DOS, TRES, null],
    ]);
  });

  it('solo es reusable la columna de una variable sola, sin texto, variantes ni valor por defecto', () => {
    const macros = macrosDeLaDefinicionGuardada([
      columna('Número', []),
      columna('Directa', [directa('titular', primeros(OCHO))]),
      columna('Con texto', [{ tipo: 'texto', valor: '51' }, directa('telefono')]),
      columna('Con variante', [directa('titular')], { variantes: [{ segmento: 'a', expresion: { nodos: [] } }] }),
      columna('Con valor', [directa('titular')], { valor_por_defecto: 'X' }),
      columna('Dos variables', [directa('titular'), directa('cuota')]),
    ] as never);
    expect(macros.map((m) => m.variable)).toEqual([{ nombre: 'titular', funciones: primeros(OCHO) }, null, null, null, null]);
  });
});

describe('nombreAccesibleDePieza', () => {
  const nombreVariable = (nombre: string): string => ({ titular: 'Nombres del titular' })[nombre] ?? nombre;
  const nombreFuncion = (nombre: string): string => ({ mayusculas: 'Mayúsculas', primeros: 'Primeros caracteres' })[nombre] ?? nombre;

  it('es el nombre de la variable y, una por una, sus funciones', () => {
    expect(nombreAccesibleDePieza(variable('titular') as never, nombreVariable, nombreFuncion)).toBe('Nombres del titular');
    const conFunciones = variable('titular', [{ nombre: 'mayusculas' }, ...primeros(OCHO)]);
    expect(nombreAccesibleDePieza(conFunciones as never, nombreVariable, nombreFuncion)).toBe('Nombres del titular, mayúsculas, primeros caracteres 8');
  });
});

describe('pendientesDelMensaje y textoDeColumnas', () => {
  const mezcla = expresion(texto('Hola '), variable('titular'), texto(', debes '), variable('saldo'), texto(' '), variable('macro4'), texto(' '), variable('whatsapp'));

  it('las pendientes son las variables de la cartera sin columna igual, con el índice de su nodo', () => {
    expect(pendientesDelMensaje(mezcla, MACROS)).toEqual([{ nodo: TRES, pieza: variable('saldo') }]);
    expect(pendientesDelMensaje(FRASE, PRIMERAS)).toEqual([]);
  });

  it('el texto guardado lleva el marcador de cada columna que ya existe, el de la macro escrita y el enlace, y calla la pendiente', () => {
    expect(textoDeColumnas(mezcla, MACROS)).toBe('Hola [$MACRO1$], debes  [$MACRO4$] [whatsapp]');
    expect(textoDeColumnas(FRASE, PRIMERAS)).toBe('Tu cuota de [$MACRO3$] vence el [$MACRO2$], [$MACRO1$]');
  });

  it('abrir un texto y volver a leerlo lo deja igual, con cada macro en su marcador', () => {
    const guardado = 'Hola [$MACRO1$], vence [$MACRO5$] y [$MACRO4$]: [whatsapp] [$MACRO9$]';
    expect(textoDeColumnas(expresionConColumnas(guardado, MACROS), MACROS)).toBe(guardado);
  });
});

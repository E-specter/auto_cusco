import { describe, expect, it } from 'vitest';

import type { Expresion, Nodo } from '../../src/lib/expresion';
import {
  avisosDelCambio,
  cambiaronLasMacros,
  columnaQueReusa,
  contarMacros,
  expresionConColumnas,
  largoGuardado,
  macrosDeLaDefinicionGuardada,
  nombreAccesibleDePieza,
  numerosPorAparicion,
  partesDeLaVistaConPendientes,
  pendientesDelMensaje,
  piezaDeMacro,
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

describe('textoDeColumnas con las pendientes y largoGuardado', () => {
  // Three saved macros and the pending ones that go after them: `macros.length + 1`, then `+ 2`.
  const pendiente = (nombre: string, funciones: Array<{ nombre: string; args?: Array<string | number> }> = []) => variable(nombre, funciones);

  it('cada pendiente es el marcador que escribiría el guardado: la primera distinta al final de la definición, la siguiente después', () => {
    const dos = expresion(texto('A '), pendiente('saldo'), texto(' B '), pendiente('region'), texto(' C '), pendiente('saldo'));
    expect(textoDeColumnas(dos, PRIMERAS, true)).toBe('A [$MACRO4$] B [$MACRO5$] C [$MACRO4$]');
  });

  it('la misma variable con otras funciones es otra pendiente, y una columna que ya existe conserva su número', () => {
    const mezcla = expresion(pendiente('saldo'), pendiente('saldo', redondear), variable('cuota'), variable('macro2'));
    expect(textoDeColumnas(mezcla, PRIMERAS, true)).toBe('[$MACRO4$][$MACRO5$][$MACRO3$][$MACRO2$]');
  });

  it('sin pedirlas, la pendiente sigue callada, como hoy', () => {
    expect(textoDeColumnas(expresion(texto('A '), pendiente('saldo')), PRIMERAS)).toBe('A ');
  });

  it('el largo guardado cuenta la pendiente como su marcador, el WhatsApp como 26 y nunca el nombre ni el ejemplo', () => {
    const MARCADOR = '[$MACRO4$]'.length;
    const ENLACE = 26;
    expect(largoGuardado(expresion(texto('Hola '), pendiente('saldo_capital_pendiente')), PRIMERAS)).toBe('Hola '.length + MARCADOR);
    expect(largoGuardado(expresion(texto('Hola '), variable('whatsapp')), PRIMERAS)).toBe('Hola '.length + ENLACE);
    expect(largoGuardado(expresion(variable('cuota')), PRIMERAS)).toBe('[$MACRO3$]'.length);
  });

  it('cambiar las funciones de una pendiente no cambia el largo', () => {
    const sola = expresion(texto('Hola '), pendiente('saldo'));
    const conFuncion = expresion(texto('Hola '), pendiente('saldo', [{ nombre: 'primeros', args: [CINCO] }]));
    expect(largoGuardado(conFuncion, PRIMERAS)).toBe(largoGuardado(sola, PRIMERAS));
  });

  it('el número de dos cifras pesa dos caracteres más', () => {
    const muchas: MacroDeDefinicion[] = Array.from({ length: NUEVE }, (_, i) => ({ macro: i + 1, columna: i + DOS, etiqueta: null, variable: null }));
    expect(largoGuardado(expresion(pendiente('saldo')), muchas)).toBe('[$MACRO10$]'.length);
  });

  it('cuenta caracteres, no unidades UTF-16', () => {
    expect(largoGuardado(expresion(texto('Año ñandú ')), PRIMERAS)).toBe(Array.from('Año ñandú ').length);
  });
});

describe('cambiaronLasMacros', () => {
  const base = expresion(texto('Hola '), variable('titular'), texto(' '), variable('whatsapp'));

  it('escribir texto, insertar el WhatsApp o mover las piezas no cambia las macros', () => {
    expect(cambiaronLasMacros(base, expresion(texto('Hola!! '), variable('titular'), texto(' '), variable('whatsapp')))).toBe(false);
    expect(cambiaronLasMacros(base, expresion(...base.nodos, variable('whatsapp')))).toBe(false);
    expect(cambiaronLasMacros(expresion(variable('titular'), variable('cuota')), expresion(variable('cuota'), variable('titular')))).toBe(false);
  });

  it('agregar, quitar o cambiar las funciones de una pieza sí las cambia', () => {
    expect(cambiaronLasMacros(base, expresion(...base.nodos, variable('cuota')))).toBe(true);
    expect(cambiaronLasMacros(base, expresion(texto('Hola '), variable('whatsapp')))).toBe(true);
    expect(cambiaronLasMacros(base, expresion(texto('Hola '), variable('titular', redondear), texto(' '), variable('whatsapp')))).toBe(true);
  });
});

describe('la marca obligatoria (§17.3): cuenta para reusar una columna, como en el backend', () => {
  const marcada = (nombre: string, funciones: Array<{ nombre: string; args?: Array<string | number> }> = []): Nodo =>
    ({ ...variable(nombre, funciones), obligatoria: true }) as Nodo;
  const sinMarcar = (nombre: string): Nodo => ({ ...variable(nombre), obligatoria: false }) as Nodo;
  // La columna 2 es el titular marcado como obligatorio en Columnas de carga; la 3, la cuota sin marcar.
  const CON_MARCA: MacroDeDefinicion[] = [
    { macro: 1, columna: DOS, etiqueta: 'Titular', variable: { ...TITULAR, obligatoria: true } },
    { macro: DOS, columna: TRES, etiqueta: 'Cuota', variable: CUOTA },
  ];

  it('una píldora sin marcar no reusa la columna marcada, y la marcada no reusa la que no lo está', () => {
    expect(columnaQueReusa(variable('titular') as never, CON_MARCA)).toBeNull();
    expect(columnaQueReusa(marcada('cuota') as never, CON_MARCA)).toBeNull();
    expect(columnaQueReusa(marcada('titular') as never, CON_MARCA)?.macro).toBe(1);
  });

  it('sin marca y obligatoria false son lo mismo', () => {
    expect(columnaQueReusa(sinMarcar('cuota') as never, CON_MARCA)?.macro).toBe(DOS);
    expect(columnaQueReusa(variable('cuota') as never, CON_MARCA)?.macro).toBe(DOS);
  });

  it('dos píldoras del mismo titular, una marcada y otra no, son dos macros: en el contador y en la numeración', () => {
    const dos = expresion(marcada('titular'), texto(' '), variable('titular'));
    expect(contarMacros(dos, CON_MARCA)).toBe(DOS);
    expect(numerosPorAparicion(dos, CON_MARCA)).toEqual([1, null, DOS]);
  });

  it('insertar el titular sin marcar con la columna marcada avisa que se agrega una columna nueva, no que reusa', () => {
    const avisos = avisosDelCambio(expresion(texto('Hola ')), expresion(texto('Hola '), variable('titular')), CON_MARCA);
    expect(avisos).toEqual([{ clave: 'whatsmkt.aviso.nueva', expresion: variable('titular') }]);
  });

  it('la píldora marcada que reusa la columna marcada avisa que la usa, con su columna', () => {
    const avisos = avisosDelCambio(expresion(texto('Hola ')), expresion(texto('Hola '), marcada('titular')), CON_MARCA);
    expect(avisos).toEqual([{ clave: 'whatsmkt.aviso.reusa', n: DOS, expresion: marcada('titular') }]);
  });

  it('la definición guardada lleva la marca de la columna, y una sin marca queda igual que antes', () => {
    const columna = (nombre: string, obligatoria: boolean) => ({
      expresion: { nodos: [{ tipo: 'variable', nombre, funciones: [], obligatoria }] },
      variantes: [],
      valor_por_defecto: null,
      etiqueta: nombre,
    });
    const macros = macrosDeLaDefinicionGuardada([columna('numero', false), columna('titular', true), columna('cuota', false)] as never);
    expect(macros.map((m) => m.variable)).toEqual([{ nombre: 'titular', funciones: [], obligatoria: true }, { nombre: 'cuota', funciones: [] }]);
  });

  it('abrir un mensaje que usa la columna marcada da la píldora marcada, y guardarlo no agrega una columna', () => {
    const abierta = expresionConColumnas('Hola [$MACRO1$] y [$MACRO2$]', CON_MARCA);
    expect(abierta).toEqual(expresion(texto('Hola '), marcada('titular'), texto(' y '), variable('cuota')));
    expect(pendientesDelMensaje(abierta, CON_MARCA)).toEqual([]);
    expect(textoDeColumnas(abierta, CON_MARCA)).toBe('Hola [$MACRO1$] y [$MACRO2$]');
  });

  it('abrir no copia la marca de una columna que no la tiene', () => {
    const abierta = expresionConColumnas('[$MACRO2$]', CON_MARCA);
    expect(abierta.nodos[0]).not.toHaveProperty('obligatoria');
  });

  it('la píldora marcada que cambia de funciones conserva la marca en lo que se manda: es otra pendiente, marcada', () => {
    const cambiada = expresion(marcada('titular', redondear));
    expect(pendientesDelMensaje(cambiada, CON_MARCA).map(({ pieza }) => pieza.obligatoria)).toEqual([true]);
  });
});

describe('piezaDeMacro (piezaAlInsertar del editor)', () => {
  const CON_MARCA: MacroDeDefinicion[] = [
    { macro: 1, columna: DOS, etiqueta: 'Titular', variable: { ...TITULAR_MAYUSCULAS, obligatoria: true } },
    { macro: DOS, columna: TRES, etiqueta: 'Saludo', variable: null },
  ];

  it('una macroN reusable da el nodo de su variable, con sus funciones y su marca', () => {
    expect(piezaDeMacro('macro1', CON_MARCA)).toEqual({ tipo: 'variable', nombre: 'titular', funciones: [{ nombre: 'mayusculas', args: [] }], obligatoria: true });
  });

  it('es una copia: cambiarla no cambia la definición', () => {
    const pieza = piezaDeMacro('macro1', CON_MARCA)!;
    pieza.funciones.push({ nombre: 'redondear', args: [] });
    expect(CON_MARCA[0].variable?.funciones).toHaveLength(1);
  });

  it('sin marca, el nodo no la lleva', () => {
    expect(piezaDeMacro('macro3', MACROS)).not.toHaveProperty('obligatoria');
  });

  it('una compuesta, una macro que la definición no tiene y cualquier otro nombre dan null: entra la variable elegida', () => {
    expect(piezaDeMacro('macro2', CON_MARCA)).toBeNull();
    expect(piezaDeMacro('macro9', CON_MARCA)).toBeNull();
    expect(piezaDeMacro('titular', CON_MARCA)).toBeNull();
    expect(piezaDeMacro('whatsapp', CON_MARCA)).toBeNull();
  });
});

describe('partesDeLaVistaConPendientes (§17.13)', () => {
  const FILA = ['Maria Perez', '05/10/2026', '250.00'];
  const nombre = (pieza: { nombre: string }): string => ({ saldo: 'Saldo pendiente' })[pieza.nombre] ?? pieza.nombre;
  const SIN_WHATSAPP = '(sin WhatsApp configurado)';

  it('cada pendiente va en su lugar como su nombre entre paréntesis y apagado, y el resto como siempre', () => {
    const frase = expresion(texto('Hola '), variable('titular'), texto(', debes '), variable('saldo'), texto('.'));
    expect(partesDeLaVistaConPendientes(frase, PRIMERAS, FILA, null, SIN_WHATSAPP, nombre)).toEqual([
      { texto: 'Hola Maria Perez, debes ', apagado: false },
      { texto: '(Saldo pendiente)', apagado: true },
      { texto: '.', apagado: false },
    ]);
  });

  it('el nombre lleva sus funciones, tal como el aviso lo dice', () => {
    const frase = expresion(variable('saldo', primeros(OCHO)));
    const conFunciones = (pieza: Parameters<typeof nombreAccesibleDePieza>[0]): string => nombreAccesibleDePieza(pieza, (variableNombre) => nombre({ nombre: variableNombre }), (f) => f);
    expect(partesDeLaVistaConPendientes(frase, PRIMERAS, FILA, null, SIN_WHATSAPP, conFunciones)).toEqual([{ texto: '(Saldo pendiente, primeros 8)', apagado: true }]);
  });

  it('sin pendientes es la vista de siempre, con el enlace de WhatsApp apagado si no hay número', () => {
    const frase = expresion(variable('titular'), texto(' '), variable('whatsapp'));
    expect(partesDeLaVistaConPendientes(frase, PRIMERAS, FILA, null, SIN_WHATSAPP, nombre)).toEqual([
      { texto: 'Maria Perez ', apagado: false },
      { texto: SIN_WHATSAPP, apagado: true },
    ]);
  });

  it('nunca usa un valor de ejemplo para la pendiente: sin filas, el nombre va igual', () => {
    expect(partesDeLaVistaConPendientes(expresion(texto('Debes '), variable('saldo')), PRIMERAS, [], null, SIN_WHATSAPP, nombre)).toEqual([
      { texto: 'Debes ', apagado: false },
      { texto: '(Saldo pendiente)', apagado: true },
    ]);
  });
});

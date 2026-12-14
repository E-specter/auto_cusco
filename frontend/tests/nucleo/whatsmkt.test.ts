/**
 * What the WhatsMKT configuration screen decides on its own: the MB <-> bytes conversion of the limits,
 * the time slots, the name examples, and the texts of the module's
 * error codes. The API stays the judge of every rule; these are the checks a field makes on leaving it.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { ApiError } from '../../src/lib/api';
import type { CodigoWhatsmkt, ErrorWhatsmkt } from '../../src/lib/api-whatsmkt';
import {
  BYTES_POR_MB,
  FECHA_DE_EJEMPLO,
  LARGO_MAXIMO_NOMBRE,
  RANGOS_TOPES,
  bytesAMb,
  errorDeModulo,
  horarioValido,
  leerTope,
  mbABytes,
  nombreDeCampana,
  nombresDeEjemplo,
  textoDeCodigo,
  textoDeHorarioInvalido,
  textoDeTope,
} from '../../src/lib/whatsmkt';
import { setLanguageForTests } from './idioma';

beforeAll(() => setLanguageForTests('es'));
afterEach(() => setLanguageForTests('es'));

/** The 422 body the API sends: every parameter travels, the ones the code does not use are null. */
function cuerpo(codigo: CodigoWhatsmkt, parcial: Partial<ErrorWhatsmkt> = {}): ErrorWhatsmkt {
  return { detail: 'motivo del servidor', codigo, horarios: null, variable: null, peso: null, maximo: null, tipo: null, ancho: null, alto: null, ...parcial };
}

describe('topes: MB en la pantalla, bytes en la API (1 MB = 1 000 000)', () => {
  it('toma el megabyte en base decimal', () => {
    expect(BYTES_POR_MB).toBe(1_000_000);
    expect(mbABytes(16)).toBe(16_000_000);
    expect(bytesAMb(16_000_000)).toBe(16);
  });

  it('muestra el valor de la API en la unidad del campo', () => {
    expect(textoDeTope('tope_video', 16_000_000)).toBe('16');
    expect(textoDeTope('tope_pdf', 1_500_000)).toBe('1.5');
    expect(textoDeTope('tope_mensaje', 4096)).toBe('4096');
  });

  it('manda en bytes lo que se escribe en MB, con decimales', () => {
    expect(leerTope('tope_video', '16')).toBe(16_000_000);
    expect(leerTope('tope_audio', '1.5')).toBe(1_500_000);
    expect(leerTope('tope_pdf', ' 2 ')).toBe(2_000_000);
    // The float product of 1.234567 * 1e6 is not a whole number: the bytes are rounded, never fractional.
    expect(leerTope('tope_pdf', '1.234567')).toBe(1_234_567);
  });

  it('ida y vuelta: lo que se guarda es lo que se vuelve a mostrar', () => {
    for (const mb of [1, 2.5, 16, 100, 2000]) {
      expect(leerTope('tope_video', textoDeTope('tope_video', mbABytes(mb)))).toBe(mbABytes(mb));
    }
  });

  it('el mensaje va en caracteres enteros, sin convertir', () => {
    expect(leerTope('tope_mensaje', '4096')).toBe(4096);
    expect(leerTope('tope_mensaje', '4096.5')).toBeNull();
  });

  it('un tope de cero, negativo o fuera de rango no llega a la API', () => {
    for (const texto of ['', '  ', 'abc', '1,5', '-3', '0', '0.99', '2001']) {
      expect(leerTope('tope_video', texto), texto).toBeNull();
    }
    expect(leerTope('tope_mensaje', '0')).toBeNull();
    expect(leerTope('tope_mensaje', '-1')).toBeNull();
    expect(leerTope('tope_mensaje', '2000000000')).toBe(2_000_000_000);
    expect(leerTope('tope_mensaje', '2000000001')).toBeNull();
  });

  it('el mínimo de cada campo es 1, el min="1" del marcado', () => {
    for (const rango of Object.values(RANGOS_TOPES)) expect(rango.minimo).toBe(1);
  });
});

describe('horarios de envío', () => {
  it('una franja vale si el inicio es anterior al fin', () => {
    expect(horarioValido('08:00', '14:00')).toBe(true);
    expect(horarioValido('14:00', '20:00')).toBe(true);
    expect(horarioValido('00:00', '23:59')).toBe(true);
  });

  it('la misma hora o al revés no valen', () => {
    expect(horarioValido('14:00', '14:00')).toBe(false);
    expect(horarioValido('14:00', '08:00')).toBe(false);
  });

  it('una hora mal escrita no vale', () => {
    for (const [inicio, fin] of [['', '14:00'], ['08:00', ''], ['8:00', '14:00'], ['08:00', '24:00'], ['08:60', '14:00']]) {
      expect(horarioValido(inicio, fin), `${inicio}-${fin}`).toBe(false);
    }
  });

  it('el error nombra la franja, en cada idioma', () => {
    expect(textoDeHorarioInvalido('horario_2')).toBe(
      'Horario 2 termina antes de empezar: la hora de inicio tiene que ser anterior a la de fin.',
    );
    setLanguageForTests('en');
    expect(textoDeHorarioInvalido('horario_1')).toBe(
      'Time slot 1 ends before it starts: the start time must be earlier than the end time.',
    );
  });
});

describe('nombre de la campaña', () => {
  const POR_DEFECTO = 'CUZCO_Vencida ({segmento}) whatsapp {fecha_corte}';

  it('reemplaza las dos variables', () => {
    expect(nombreDeCampana(POR_DEFECTO, { fecha_corte: '2026.10.29', segmento: 'Preventivo' })).toBe(
      'CUZCO_Vencida (Preventivo) whatsapp 2026.10.29',
    );
  });

  it('reemplaza una variable repetida y deja como está la que no conoce', () => {
    expect(nombreDeCampana('{segmento}-{segmento} {otra}', { segmento: 'A' })).toBe('A-A {otra}');
  });

  it('da un ejemplo por segmento, en su orden, con la fecha de ejemplo', () => {
    expect(nombresDeEjemplo(POR_DEFECTO, ['Preventivo', 'Tramo 2'])).toEqual([
      `CUZCO_Vencida (Preventivo) whatsapp ${FECHA_DE_EJEMPLO}`,
      `CUZCO_Vencida (Tramo 2) whatsapp ${FECHA_DE_EJEMPLO}`,
    ]);
  });

  it('el nombre por defecto cabe en el tope de 75 con la etiqueta más larga de los seis rangos', () => {
    const nombres = nombresDeEjemplo(POR_DEFECTO, ['Preventiva', '1 a 8 días', '9 a 30 días', '31 a 60 días', '61 a 90 días', '91 a 120 días']);
    expect(Math.max(...nombres.map((nombre) => nombre.length))).toBeLessThanOrEqual(LARGO_MAXIMO_NOMBRE);
  });
});

describe('códigos de error del módulo', () => {
  it('reconoce el 422 con su código y no otro fallo', () => {
    const cuerpoDeApi = cuerpo('horario_invalido', { horarios: ['horario_2'] });

    expect(errorDeModulo(new ApiError(422, 'x', 'horario_invalido', cuerpoDeApi))).toEqual(cuerpoDeApi);
    expect(errorDeModulo(new ApiError(404, 'x', null, { detail: 'x' }))).toBeNull();
    // The generic 422 of the validation has no code: it is not a rule of the module.
    expect(errorDeModulo(new ApiError(422, '', undefined, { detail: [{ msg: 'x' }] }))).toBeNull();
    expect(errorDeModulo(new Error('red'))).toBeNull();
  });

  it('pone los parámetros en el texto del código', () => {
    expect(textoDeCodigo(cuerpo('mensaje_largo'), { largo: 5000, maximo: 4096 })).toBe(
      'El mensaje tiene 5000 caracteres: el máximo es 4096.',
    );
    expect(textoDeCodigo(cuerpo('variable_inexistente'), { variable: '{otra}' })).toBe(
      'La variable {otra} no existe. Usa las de la lista.',
    );
  });

  it('un código que esta versión no traduce cae en la frase del servidor, nunca en la clave', () => {
    expect(textoDeCodigo(cuerpo('codigo_nuevo' as CodigoWhatsmkt))).toBe('motivo del servidor');
  });
});

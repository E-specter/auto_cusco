/**
 * The rules that W-1 adds to the WhatsMKT campaign screen and that need no browser: «Antes de crear» (`requisitosDeCampana`), which messages
 * enter the lot, the reason on the bar of «Crear», and the number of this campaign in the request and in the problems.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import type { ConfiguracionWhatsmkt, ProblemaCampana, SegmentoWhatsmkt } from '../../src/lib/api-whatsmkt';
import {
  borradorInicial,
  entradaDeCreacion,
  entradaDePrevisualizacion,
  mensajesQueEntran,
  motivoDeLaBarra,
  problemasLocales,
  requisitosDeCampana,
  type BorradorCampana,
  type DatosDeRequisitos,
  type SeleccionBase,
} from '../../src/lib/whatsmkt-campana';
import { setLanguageForTests } from './idioma';

beforeAll(() => setLanguageForTests('es'));
afterEach(() => setLanguageForTests('es'));

const CONFIGURACION: ConfiguracionWhatsmkt = {
  horario_1: { inicio: '08:00', fin: '14:00' },
  horario_2: { inicio: '14:00', fin: '20:00' },
  plantilla_nombre: 'CUZCO_Vencida ({segmento}) whatsapp {fecha_corte}',
  definicion_defecto_id: 11,
  tope_mensaje: 4096,
  tope_video: 16_000_000,
  tope_audio: 16_000_000,
  tope_pdf: 16_000_000,
  actualizado_en: null,
  variables_plantilla: ['fecha_corte', 'segmento'],
};

const SEGMENTOS: SegmentoWhatsmkt[] = [
  { clave: 'preventiva', etiqueta: 'Preventiva', desde: null, hasta: 0, texto_guardado_id: 7 },
  { clave: '1_a_8', etiqueta: '1 a 8 días', desde: 1, hasta: 8, texto_guardado_id: 8 },
];

const BASE: SeleccionBase = {
  fechaCorte: '2026-09-13',
  consulta: { filtros: [], orden: 'saldo desc', cantidad: 1000, indicadores: [] },
  guardadaId: 5,
};

const borrador = (cambios: Partial<BorradorCampana> = {}): BorradorCampana => ({
  ...borradorInicial(CONFIGURACION, SEGMENTOS),
  horarios: { horario_1: true, horario_2: false },
  ...cambios,
});

const VUELTA = '/whatsmkt/campana?seleccion=5';

const datos = (cambios: Partial<DatosDeRequisitos> = {}): DatosDeRequisitos => ({
  seleccion: { lista: true, id: 5 },
  supervisores: 3,
  definicion: { id: 11, hayDefiniciones: true },
  mensajes: { modo: 'por_segmento', mensajeGlobal: null, mensajesPorSegmento: { preventiva: 7, '1_a_8': 8 }, claves: ['preventiva', '1_a_8'], disponibles: new Set([7, 8, 9]) },
  previa: null,
  pideWhatsapp: false,
  whatsapp: { numero: null, valido: true },
  compartido: '900000123',
  volver: VUELTA,
  ...cambios,
});

const problema = (codigo: string, segmento: string | null): ProblemaCampana => ({ codigo, detalle: '', segmento, parametros: {} }) as ProblemaCampana;

const fila = (requisitos: ReturnType<typeof requisitosDeCampana>, clave: string) => requisitos.find((r) => r.clave === clave)!;

describe('requisitosDeCampana', () => {
  it('trae las cuatro filas en su orden, y la del WhatsApp solo si algún mensaje que entra lleva el enlace', () => {
    expect(requisitosDeCampana(datos()).map((r) => r.clave)).toEqual(['seleccion', 'supervisores', 'definicion', 'mensaje']);
    expect(requisitosDeCampana(datos({ pideWhatsapp: true })).map((r) => r.clave)).toEqual(['seleccion', 'supervisores', 'definicion', 'mensaje', 'whatsapp']);
  });

  it('con todo en orden, todas están listas', () => {
    expect(requisitosDeCampana(datos({ pideWhatsapp: true })).every((r) => r.listo)).toBe(true);
  });

  it('la selección falta mientras no hay una guardada que sirva, y enlaza a Cartera con la vuelta (con la selección si la hay)', () => {
    const sin = fila(requisitosDeCampana(datos({ seleccion: { lista: false, id: null } })), 'seleccion');
    const sinCantidad = fila(requisitosDeCampana(datos({ seleccion: { lista: false, id: 5 } })), 'seleccion');

    expect(sin.listo).toBe(false);
    expect(sin.enlace).toEqual({ href: '/cartera?volver=%2Fwhatsmkt%2Fcampana', texto: 'Ir a Cartera' });
    expect(sinCantidad.enlace!.href).toBe('/cartera?seleccion=5&volver=%2Fwhatsmkt%2Fcampana');
  });

  it('los supervisores faltan con 0, y el enlace vuelve a la campaña con su selección', () => {
    const f = fila(requisitosDeCampana(datos({ supervisores: 0 })), 'supervisores');

    expect(f.listo).toBe(false);
    expect(f.enlace).toEqual({ href: `/supervisores?volver=${encodeURIComponent(VUELTA)}`, texto: 'Ir a Supervisores' });
    expect(fila(requisitosDeCampana(datos({ supervisores: 1 })), 'supervisores').listo).toBe(true);
  });

  it('la definición falta sin una elegida; el enlace es el del botón del panel Archivo', () => {
    const edita = fila(requisitosDeCampana(datos({ definicion: { id: 11, hayDefiniciones: true } })), 'definicion');
    const elige = fila(requisitosDeCampana(datos({ definicion: { id: null, hayDefiniciones: true } })), 'definicion');
    const crea = fila(requisitosDeCampana(datos({ definicion: { id: null, hayDefiniciones: false } })), 'definicion');

    expect(edita.listo).toBe(true);
    expect(elige.listo).toBe(false);
    expect(elige.enlace).toEqual({ href: `/columnas?volver=${encodeURIComponent(VUELTA)}`, texto: 'Ir a Columnas de carga' });
    expect(crea.enlace!.href).toContain('plataforma=whatsmkt');
  });

  describe('el mensaje', () => {
    it('sin previsualización, falta el primer segmento sin mensaje, o uno que la lista ya no ofrece, y el enlace va a ese segmento', () => {
      const sinUno = fila(requisitosDeCampana(datos({ mensajes: { ...datos().mensajes, mensajesPorSegmento: { preventiva: 7, '1_a_8': null } } })), 'mensaje');
      const noOfrecido = fila(requisitosDeCampana(datos({ mensajes: { ...datos().mensajes, mensajesPorSegmento: { preventiva: 99, '1_a_8': 8 } } })), 'mensaje');

      expect(sinUno.listo).toBe(false);
      expect(sinUno.texto).toBe('Mensaje de cada segmento');
      expect(sinUno.enlace!.href).toBe(`/whatsmkt/configuracion?volver=${encodeURIComponent(VUELTA)}&ir=segmento%3A1_a_8`);
      expect(sinUno.enlace!.texto).toBe('Ir a Configuración');
      expect(noOfrecido.enlace!.href).toContain('ir=segmento%3Apreventiva');
    });

    it('en modo global habla del mensaje global, y su enlace va a los globales', () => {
      const global = (mensajeGlobal: number | null) => fila(requisitosDeCampana(datos({ mensajes: { ...datos().mensajes, modo: 'global', mensajeGlobal } })), 'mensaje');

      expect(global(9).listo).toBe(true);
      expect(global(null).listo).toBe(false);
      expect(global(null).texto).toBe('Mensaje');
      expect(global(null).enlace!.href).toContain('ir=globales');
    });

    it('con previsualización mandan sus problemas: sin_mensaje o mensaje_deshabilitado de un segmento, o del global', () => {
      const con = (problemas: ProblemaCampana[]) => fila(requisitosDeCampana(datos({ previa: { problemas } })), 'mensaje');

      expect(con([]).listo).toBe(true);
      expect(con([problema('mensaje_deshabilitado', '1_a_8')]).listo).toBe(false);
      expect(con([problema('mensaje_deshabilitado', '1_a_8')]).enlace!.href).toContain('ir=segmento%3A1_a_8');
      expect(con([problema('sin_mensaje', null)]).enlace!.href).toContain('ir=globales');
      // Another problem of the lot is not the message's.
      expect(con([problema('sin_supervisores', null)]).listo).toBe(true);
    });

    it('con previsualización, lo elegido en el formulario ya no cuenta', () => {
      const f = fila(requisitosDeCampana(datos({ previa: { problemas: [] }, mensajes: { ...datos().mensajes, mensajesPorSegmento: { preventiva: null, '1_a_8': null } } })), 'mensaje');

      expect(f.listo).toBe(true);
    });
  });

  describe('el WhatsApp de contacto', () => {
    const whatsapp = (cambios: Partial<DatosDeRequisitos>) => fila(requisitosDeCampana(datos({ pideWhatsapp: true, ...cambios })), 'whatsapp');

    it('vale el compartido, o el de la campaña si es válido', () => {
      expect(whatsapp({ compartido: '900000123' }).listo).toBe(true);
      expect(whatsapp({ compartido: null }).listo).toBe(false);
      expect(whatsapp({ compartido: null, whatsapp: { numero: '900000456', valido: true } }).listo).toBe(true);
    });

    it('un número de la campaña que no es válido no cuenta: queda el compartido, o nada', () => {
      expect(whatsapp({ compartido: null, whatsapp: { numero: '9000', valido: false } }).listo).toBe(false);
      expect(whatsapp({ compartido: '900000123', whatsapp: { numero: '9000', valido: false } }).listo).toBe(true);
    });

    it('enlaza a Datos de contacto con la vuelta', () => {
      expect(whatsapp({ compartido: null }).enlace).toEqual({
        href: `/contacto?volver=${encodeURIComponent(VUELTA)}`,
        texto: 'Ir a Datos de contacto',
      });
    });
  });

  it('en inglés los textos y los enlaces salen en inglés', () => {
    setLanguageForTests('en');

    const requisitos = requisitosDeCampana(datos({ supervisores: 0 }));

    expect(fila(requisitos, 'supervisores').texto).toBe('Supervisors');
    expect(fila(requisitos, 'supervisores').enlace!.texto).toBe('Go to Supervisors');
  });
});

describe('mensajesQueEntran', () => {
  const formulario = { modo: 'por_segmento' as const, mensajeGlobal: null, mensajesPorSegmento: { preventiva: 7, '1_a_8': null, otro: 8 } };

  it('sin previsualización, los elegidos en el formulario', () => {
    expect(mensajesQueEntran(formulario, null)).toEqual([7, 8]);
    expect(mensajesQueEntran({ ...formulario, modo: 'global', mensajeGlobal: 12 }, null)).toEqual([12]);
    expect(mensajesQueEntran({ ...formulario, modo: 'global' }, null)).toEqual([]);
  });

  it('con previsualización, los de sus cargas: un segmento sin productos no cuenta, aunque tenga mensaje', () => {
    const previa = { campanas: [{ mensaje: { texto_guardado_id: 8 } }, { mensaje: null }] } as never;

    expect(mensajesQueEntran(formulario, previa)).toEqual([8]);
  });
});

describe('el motivo de la barra', () => {
  const base = { ocupado: false, problemas: 0, errorDePrevia: '', sinCargas: '' };

  it('con problemas, los cuenta, como siempre', () => {
    expect(motivoDeLaBarra({ ...base, problemas: 2 })).toBe('Corrige 2 problemas para crear.');
    expect(motivoDeLaBarra({ ...base, problemas: 1 })).toBe('Corrige 1 problema para crear.');
  });

  it('sin problemas dice por qué más no se puede: el error de la previsualización, o que no hay ninguna carga', () => {
    expect(motivoDeLaBarra({ ...base, errorDePrevia: 'No se pudo calcular' })).toBe('No se pudo calcular');
    expect(motivoDeLaBarra({ ...base, sinCargas: 'Ningún segmento tiene productos' })).toBe('Ningún segmento tiene productos');
  });

  it('calculando o creando queda vacío, y listo para crear también', () => {
    expect(motivoDeLaBarra({ ...base, ocupado: true, problemas: 3, errorDePrevia: 'x', sinCargas: 'y' })).toBe('');
    expect(motivoDeLaBarra(base)).toBe('');
  });
});

describe('el número de esta campaña', () => {
  it('viaja en la previsualización y en la creación solo con el bloque a la vista y un número válido', () => {
    const propio = borrador({ whatsapp: '900000456', whatsappVisible: true });

    expect(entradaDePrevisualizacion(BASE, propio)!.whatsapp).toBe('900000456');
    expect(entradaDeCreacion(entradaDePrevisualizacion(BASE, propio)!, { campanas: [] }, propio, []).whatsapp).toBe('900000456');
  });

  it('si el bloque no se ve, o no hay número, la clave no se manda', () => {
    expect('whatsapp' in entradaDePrevisualizacion(BASE, borrador({ whatsapp: '900000456', whatsappVisible: false }))!).toBe(false);
    expect('whatsapp' in entradaDePrevisualizacion(BASE, borrador({ whatsapp: null, whatsappVisible: true }))!).toBe(false);
    expect('whatsapp' in entradaDePrevisualizacion(BASE, borrador())!).toBe(false);
  });

  it('mientras lo escrito no es válido, es un problema local en Mensaje; con el bloque oculto no lo es', () => {
    const textos = (b: BorradorCampana) => problemasLocales(b, ['fecha_corte', 'segmento'], []).filter((p) => p.codigo === 'telefono_invalido');

    expect(textos(borrador({ whatsappVisible: true, whatsappInvalido: true }))).toEqual([
      { seccion: 'mensaje', codigo: 'telefono_invalido', texto: 'El teléfono no es válido: debe tener 9 dígitos y empezar con 9.' },
    ]);
    expect(textos(borrador({ whatsappVisible: false, whatsappInvalido: true }))).toEqual([]);
    expect(textos(borrador({ whatsappVisible: true, whatsappInvalido: false }))).toEqual([]);
  });
});

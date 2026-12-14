/**
 * «A campaign with several loads» (T-WM-F13, RF-WM-55): the screens call the batch «campaña» / "campaign" and each of its files
 * «carga» / "load". A sweep over the keys of §16.4: the ones that speak of a load say so in both languages, English never says
 * "batch" in `whatsmkt.*`, and `crear.varias` is gone (the button always says «Crear campaña»).
 */
import { describe, expect, it } from 'vitest';

import en from '../../src/i18n/en.json';
import es from '../../src/i18n/es.json';

const textos = { es, en } as Record<string, Record<string, string>>;

const DICE_CARGA = [
  'previa.resumenVarias',
  'previa.resumenUna',
  'previa.campanas',
  'previa.segmentosUnidos',
  'previa.cincoMacros',
  'previa.sinExclusiones',
  'previa.exclusionesTruncadas',
  'previa.fuera.hint',
  'previa.fuera.truncadas',
  'mensaje.modo.segmentoHint',
  'mensaje.modo.globalHint',
  'mensaje.sinProductos',
  'nombre.resultante',
  'subir.creadas',
  'subir.creada',
  'subir.irSeguimiento',
  'seguimiento.intro',
  'seguimiento.enConstruccion',
  'seguimiento.lista',
  'seguimiento.tabla',
  'seguimiento.vacia',
  'seguimiento.descartadas.vacio',
  'seguimiento.encabezado',
  'seguimiento.encabezadoGlobal',
  'seguimiento.descartada',
  'seguimiento.restaurada',
  'seguimiento.eliminada',
  'seguimiento.pendientes',
  'seguimiento.pendientesUna',
  'seguimiento.yaDescartada',
  'seguimiento.pendiente.aviso',
  'informe.descartada',
  'informe.yaImportado',
  'confirmar.descartar.titulo',
  'confirmar.restaurar.titulo',
  'confirmar.eliminar.titulo',
  'confirmar.eliminar.cuerpo',
  'codigo.informe_ya_importado',
  'codigo.campana_descartada',
  'codigo.campana_no_descartada',
  'supervision.soloPrimera',
];

const PALABRA = { es: 'carga', en: 'load' } as Record<string, string>;

describe('la campaña y sus cargas (RF-WM-55)', () => {
  Object.keys(textos).forEach((idioma) => {
    it(`en ${idioma}, cada clave que habla de una carga lo dice`, () => {
      const sinCarga = DICE_CARGA.filter((clave) => !(textos[idioma][`whatsmkt.${clave}`] ?? '').toLowerCase().includes(PALABRA[idioma]));

      expect(sinCarga).toEqual([]);
    });
  });

  it('el inglés de whatsmkt.* no dice "batch" y el botón ya no tiene variante de varias', () => {
    const conBatch = Object.keys(en).filter((clave) => clave.startsWith('whatsmkt.') && (en as Record<string, string>)[clave].toLowerCase().includes('batch'));

    expect(conBatch).toEqual([]);
    expect('whatsmkt.crear.varias' in es || 'whatsmkt.crear.varias' in en).toBe(false);
  });

  it('el aviso de la ficha nombra la campaña por su número de lote, con una o con varias cargas', () => {
    expect(es['whatsmkt.subir.creada']).toContain('{lote}');
    expect(es['whatsmkt.subir.creadas']).toContain('{lote}');
    expect(en['whatsmkt.subir.creada']).toContain('{lote}');
  });
});

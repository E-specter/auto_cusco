import { describe, expect, it } from 'vitest';
import { destinoDeLaUrl, enlaceAConfiguracion } from '../../src/lib/whatsmkt-vuelta';

describe('enlaceAConfiguracion', () => {
  it('lleva el volver codificado y el destino de un segmento', () => {
    expect(enlaceAConfiguracion('/whatsmkt/campana?seleccion=7', { tipo: 'segmento', clave: 'preventivo' })).toBe(
      '/whatsmkt/configuracion?volver=%2Fwhatsmkt%2Fcampana%3Fseleccion%3D7&ir=segmento%3Apreventivo',
    );
  });

  it('nombra los destinos sin clave', () => {
    expect(enlaceAConfiguracion('/whatsmkt/campana', { tipo: 'globales' })).toBe('/whatsmkt/configuracion?volver=%2Fwhatsmkt%2Fcampana&ir=globales');
    expect(enlaceAConfiguracion('/whatsmkt/campana', { tipo: 'whatsapp' })).toBe('/whatsmkt/configuracion?volver=%2Fwhatsmkt%2Fcampana&ir=whatsapp');
  });

  it('ida y vuelta con destinoDeLaUrl', () => {
    const destino = { tipo: 'segmento', clave: 'mora_1' } as const;
    const url = enlaceAConfiguracion('/whatsmkt/campana', destino);
    expect(destinoDeLaUrl(url.slice(url.indexOf('?')))).toEqual(destino);
  });
});

describe('destinoDeLaUrl', () => {
  it('lee los tres destinos', () => {
    expect(destinoDeLaUrl('?ir=segmento:preventivo')).toEqual({ tipo: 'segmento', clave: 'preventivo' });
    expect(destinoDeLaUrl('?volver=%2Fwhatsmkt%2Fcampana&ir=globales')).toEqual({ tipo: 'globales' });
    expect(destinoDeLaUrl('?ir=whatsapp')).toEqual({ tipo: 'whatsapp' });
  });

  it.each(['', '?', '?ir=', '?ir=otro', '?ir=segmento:', '?ir=segmento', '?ir=globales:x', '?ir=WhatsApp', '?volver=/whatsmkt/campana'])(
    'ignora %j',
    (busqueda) => {
      expect(destinoDeLaUrl(busqueda)).toBeNull();
    },
  );
});

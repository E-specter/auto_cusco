/**
 * El enlace de la campaña a la configuración de WhatsMKT (T-WM-F8, criterio 12): `enlaceAConfiguracion` arma el enlace con el `volver`
 * codificado y el `ir`, y `destinoDeLaUrl` lee el `ir` de una búsqueda. Lo que no reconoce no es un destino. Los casos salen de la
 * interfaz pública del corte; la clave de un segmento se comprueba en la página, no aquí.
 */
import { describe, expect, it } from 'vitest';

import { destinoDeLaUrl, enlaceAConfiguracion } from '../../src/lib/whatsmkt-vuelta';

const ORIGEN = 'http://localhost';
const SELECCION = 7;
const VOLVER = `/whatsmkt/campana?seleccion=${SELECCION}`;
const RUTA_CONFIGURACION = '/whatsmkt/configuracion';

const SEGMENTO = { tipo: 'segmento', clave: 'tramo_2' } as const;
const GLOBALES = { tipo: 'globales' } as const;
const WHATSAPP = { tipo: 'whatsapp' } as const;

/** The query of a link, read the way the browser reads it. */
const consultaDe = (enlace: string) => new URL(enlace, ORIGEN).searchParams;

describe('enlaceAConfiguracion', () => {
  it('apunta a la configuración y lleva el volver codificado tal como llegó', () => {
    const enlace = enlaceAConfiguracion(VOLVER, SEGMENTO);

    expect(enlace.startsWith(`${RUTA_CONFIGURACION}?`), 'ruta del enlace').toBe(true);
    expect(enlace, 'volver codificado en el enlace').toContain(`volver=${encodeURIComponent(VOLVER)}`);
    expect(consultaDe(enlace).get('volver'), 'volver leído del enlace').toBe(VOLVER);
  });

  it.each([
    [SEGMENTO, 'segmento:tramo_2'],
    [GLOBALES, 'globales'],
    [WHATSAPP, 'whatsapp'],
  ])('el destino %j se escribe como ir=%s', (destino, esperado) => {
    expect(consultaDe(enlaceAConfiguracion(VOLVER, destino)).get('ir'), 'ir del enlace').toBe(esperado);
  });

  it.each([SEGMENTO, GLOBALES, WHATSAPP])('lo que arma se lee de vuelta con destinoDeLaUrl: %j', (destino) => {
    const enlace = enlaceAConfiguracion(VOLVER, destino);

    expect(destinoDeLaUrl(new URL(enlace, ORIGEN).search), 'ida y vuelta del destino').toEqual(destino);
  });
});

describe('destinoDeLaUrl', () => {
  it.each([
    ['?ir=segmento:preventivo', { tipo: 'segmento', clave: 'preventivo' }],
    ['?volver=%2Fwhatsmkt%2Fcampana&ir=globales', GLOBALES],
    ['?ir=whatsapp', WHATSAPP],
    // La clave de un segmento que no existe la decide la página contra la API: aquí se lee tal cual.
    ['?ir=segmento:no_existe', { tipo: 'segmento', clave: 'no_existe' }],
  ])('lee el destino de %s', (busqueda, esperado) => {
    expect(destinoDeLaUrl(busqueda), `destino de ${busqueda}`).toEqual(esperado);
  });

  it.each([
    '',
    '?',
    '?ir=',
    '?ir=otro',
    '?ir=segmento:',
    '?ir=WhatsApp',
    '?volver=%2Fwhatsmkt%2Fcampana',
  ])('lo que no reconoce no es un destino: %j', (busqueda) => {
    expect(destinoDeLaUrl(busqueda), `destino de ${busqueda}`).toBeNull();
  });
});

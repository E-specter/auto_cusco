/**
 * M-3, guardado por panel: cada «Guardar» manda lo suyo y el cuerpo exacto del `PUT`; lo escrito en otro panel no se
 * pierde; un fallo deja lo escrito y el panel con cambios; el tamaño en MB se escribe y se lee bien; y el pie fijo
 * dice el estado correcto. Criterios 6 a 20 de `docs/modulos/mowa_mes/cortes/M-3.md`. Protege datos: el cuerpo del
 * `PUT` y el estado de la API falsa, no solo lo que se ve. Teléfonos sintéticos (900000xxx).
 */
import { expect, test, type Page } from '@playwright/test';

import { apiMowaMes, PLANTILLA_POR_DEFECTO } from './api-falsa-mowa-mes';
import { montarConfiguracion, versionV2Sintetica } from './api-falsa-speech-v2';
import {
  abrir,
  ALTO_PIE_ESCRITORIO,
  ALTO_PIE_MOVIL,
  ANCHO_ESCRITORIO,
  ANCHO_MOVIL,
  BYTES_GUARDADOS,
  botonDescartar,
  botonGuardar,
  campo,
  clavesDe,
  editorDelSegmento,
  elegirSegmento,
  enlaceIndice,
  errorGeneral,
  escribirEnSegmento,
  esperarEditorListo,
  esperarPuts,
  estadoDe,
  fallarLecturaDeConfiguracion,
  irAlPanel,
  LIMITE_GUARDADO,
  PANELES,
  PLANTILLA_NUEVA,
  pedidos,
  pegadoAlBorde,
  pieSinFijar,
  REGISTROS_ACEPTADOS,
  REGISTROS_GUARDADOS,
  responderConfiguracion,
  retenerPeticion,
  retenerPut,
  RUTA,
  SEGMENTOS,
  segmentos,
  selectorDeVersion,
  tabularSinTapar,
  TARIFA_GUARDADA,
  tieneCambiosMarcados,
  TEXTOS,
  textoMb,
  titulo,
  ultimoPut,
  type Panel,
} from './mowa-mes-m3-apoyo';
import { fijarApariencia } from './ux2-apoyo';

const NUEVO_LIMITE = 2_400_000;
const LIMITE_DE_OTRA_PESTANA = 3_000_000;
const CUATRO_CAMPOS = ['bytes_por_archivo', 'limite_mensual', 'registros_por_archivo', 'tarifa_sms'];
const PANELES_DE_DOS: Panel[] = ['limites', 'plantilla'];

// ---- Criterio 6 -------------------------------------------------------------------------------------------------

test('criterio 6: guardar Límites y costo manda sus cuatro campos y no la plantilla; la plantilla escrita sigue con cambios', async ({ page }) => {
  const { api } = await abrir(page);

  await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
  await campo(page, 'limite').fill(String(NUEVO_LIMITE));
  await botonGuardar(page, 'limites').click();
  await esperarPuts(api, 1);

  const cuerpo = ultimoPut(api);
  expect(clavesDe(cuerpo)).toEqual(CUATRO_CAMPOS);
  expect(cuerpo).toMatchObject({
    limite_mensual: NUEVO_LIMITE,
    registros_por_archivo: REGISTROS_GUARDADOS,
    bytes_por_archivo: BYTES_GUARDADOS,
  });
  expect(Number(cuerpo.tarifa_sms)).toBe(TARIFA_GUARDADA);

  // Lo guardado en la API no cambia en la plantilla; la plantilla sigue escrita y con cambios.
  expect(api.configuracion.plantilla_nombre_archivo).toBe(PLANTILLA_POR_DEFECTO);
  await expect(campo(page, 'plantilla')).toHaveValue(PLANTILLA_NUEVA);
  await expect(estadoDe(page, 'plantilla')).toHaveText(TEXTOS.es.cambios);
  await expect(botonGuardar(page, 'plantilla')).toBeEnabled();
  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.guardado);
});

// ---- Criterio 7 -------------------------------------------------------------------------------------------------

test('criterio 7: guardar Nombre no cambia ningún límite ni la tarifa, aunque haya otros valores escritos', async ({ page }) => {
  const { api } = await abrir(page);

  await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
  // Un límite válido escrito, y otros valores inválidos a propósito: ninguno viaja al guardar el nombre.
  await campo(page, 'limite').fill(String(NUEVO_LIMITE));
  await campo(page, 'bytes').fill('abc');
  await campo(page, 'registros').fill('60000');
  await campo(page, 'tarifa').fill('0.05');
  await botonGuardar(page, 'plantilla').click();
  await esperarPuts(api, 1);

  const cuerpo = ultimoPut(api);
  expect(clavesDe(cuerpo)).toEqual(['limite_mensual', 'plantilla_nombre_archivo']);
  expect(cuerpo.limite_mensual).toBe(LIMITE_GUARDADO);
  expect(cuerpo.plantilla_nombre_archivo).toBe(PLANTILLA_NUEVA);

  expect(api.configuracion).toMatchObject({
    limite_mensual: LIMITE_GUARDADO,
    registros_por_archivo: REGISTROS_GUARDADOS,
    bytes_por_archivo: BYTES_GUARDADOS,
    plantilla_nombre_archivo: PLANTILLA_NUEVA,
  });
  expect(Number(api.configuracion.tarifa_sms)).toBe(TARIFA_GUARDADA);

  // Los valores escritos en Límites siguen en sus campos, y su panel sigue con cambios.
  await expect(campo(page, 'limite')).toHaveValue(String(NUEVO_LIMITE));
  await expect(campo(page, 'bytes')).toHaveValue('abc');
  await expect(campo(page, 'registros')).toHaveValue('60000');
  await expect(campo(page, 'tarifa')).toHaveValue('0.05');
  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.cambios);
});

// ---- Criterio 8 -------------------------------------------------------------------------------------------------

test('criterio 8: si el límite guardado cambió desde que se abrió, guardar el nombre conserva el nuevo', async ({ page }) => {
  const { api } = await abrir(page);

  // Otra pestaña cambió el límite guardado después de abrir esta.
  api.configuracion = { ...api.configuracion, limite_mensual: LIMITE_DE_OTRA_PESTANA };

  await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
  await botonGuardar(page, 'plantilla').click();
  await esperarPuts(api, 1);

  expect(ultimoPut(api).limite_mensual).toBe(LIMITE_DE_OTRA_PESTANA);
  expect(api.configuracion.limite_mensual).toBe(LIMITE_DE_OTRA_PESTANA);

  // El límite se vuelve a leer justo antes del PUT: el pedido que precede al último PUT es un GET de la configuración.
  const metodos = api.pedidos.filter((p) => p.ruta === RUTA).map((p) => p.metodo);
  const indicePut = metodos.lastIndexOf('PUT');
  expect(indicePut).toBeGreaterThan(0);
  expect(metodos[indicePut - 1]).toBe('GET');
});

// ---- Criterio 9 -------------------------------------------------------------------------------------------------

test('criterio 9: descartar el speech no toca lo escrito en Nombre ni en Límites', async ({ page }) => {
  await abrir(page);

  await campo(page, 'registros').fill(REGISTROS_ACEPTADOS);
  await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
  await escribirEnSegmento(page);
  // Es el primero con cambios: su estado es el enlace al siguiente.
  await expect(estadoDe(page, 'speech')).toHaveText(TEXTOS.es.otroPanel);

  await botonDescartar(page, 'speech').click();

  await expect(estadoDe(page, 'speech')).toHaveText(TEXTOS.es.sinCambios);
  await expect(editorDelSegmento(page)).not.toHaveValue(/pague ya/);
  await expect(campo(page, 'registros')).toHaveValue(REGISTROS_ACEPTADOS);
  await expect(campo(page, 'plantilla')).toHaveValue(PLANTILLA_NUEVA);
  // Ahora Nombre es el primero con cambios, y su estado enlaza a Límites.
  await expect(estadoDe(page, 'plantilla')).toHaveText(TEXTOS.es.otroPanel);
  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.cambios);
});

test('criterio 9: guardar el speech no toca lo escrito en Límites, y guardar Límites no toca el speech', async ({ page }) => {
  const { api, v2 } = await abrir(page, { ajustar: (a) => a.versiones.push(versionV2Sintetica(a.versiones[0])) });
  await selectorDeVersion(page).selectOption({ label: 'Speech v2' });
  await expect(segmentos(page)).toHaveCount(6);

  await campo(page, 'registros').fill(REGISTROS_ACEPTADOS);
  await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
  await page.locator('#mm-speech-nombre').fill('Speech 2 corregido');
  await escribirEnSegmento(page);
  // El editor revisa lo escrito antes de que el guardado pueda salir.
  await esperarEditorListo(page);

  // Guardar el speech: la versión 2 se edita, y la configuración no recibe ningún PUT.
  await botonGuardar(page, 'speech').click();
  await expect(estadoDe(page, 'speech')).toHaveText(TEXTOS.es.guardado);
  expect(v2.pedidos.filter((p) => p.metodo === 'PUT' && p.ruta === '/mowa-mes/speech/20')).toHaveLength(1);
  expect(pedidos(api, 'PUT')).toHaveLength(0);
  await expect(campo(page, 'registros')).toHaveValue(REGISTROS_ACEPTADOS);
  await expect(campo(page, 'plantilla')).toHaveValue(PLANTILLA_NUEVA);
  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.cambios);
  // Nombre es el primero con cambios: su estado es el enlace al siguiente, Límites.
  await expect(estadoDe(page, 'plantilla')).toHaveText(TEXTOS.es.otroPanel);

  // Lo contrario: escribir en el speech, guardar Límites, y que el speech siga con su cambio.
  await escribirEnSegmento(page, ', otro cambio.');
  await esperarEditorListo(page);
  await botonGuardar(page, 'limites').click();
  await esperarPuts(api, 1);
  expect(clavesDe(ultimoPut(api))).toEqual(CUATRO_CAMPOS);
  await expect(editorDelSegmento(page)).toHaveValue(/otro cambio/);
  // El speech es el primero con cambios (Nombre también los tiene): su estado enlaza a Nombre.
  await expect(estadoDe(page, 'speech')).toHaveText(TEXTOS.es.otroPanel);
  await expect(estadoDe(page, 'plantilla')).toHaveText(TEXTOS.es.cambios);
});

// ---- Criterio 10------------------------------------------------------------------------------------------------

PANELES_DE_DOS.forEach((p) => {
  test(`criterio 10: lo que se escribe en ${p} mientras se guarda ese panel no se pierde`, async ({ page }) => {
    const { api } = await abrir(page);
    const { llego, liberar } = await retenerPut(page);

    if (p === 'limites') await campo(page, 'limite').fill(String(NUEVO_LIMITE));
    else await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);

    await botonGuardar(page, p).click();
    await llego;
    // Mientras el PUT viaja, se escribe otro valor en el mismo panel.
    if (p === 'limites') await campo(page, 'limite').fill('2300000');
    else await campo(page, 'plantilla').fill('otra_{campana}');
    liberar();

    await esperarPuts(api, 1);
    if (p === 'limites') {
      expect(ultimoPut(api).limite_mensual).toBe(NUEVO_LIMITE);
      expect(api.configuracion.limite_mensual).toBe(NUEVO_LIMITE);
      await expect(campo(page, 'limite')).toHaveValue('2300000');
    } else {
      expect(ultimoPut(api).plantilla_nombre_archivo).toBe(PLANTILLA_NUEVA);
      expect(api.configuracion.plantilla_nombre_archivo).toBe(PLANTILLA_NUEVA);
      await expect(campo(page, 'plantilla')).toHaveValue('otra_{campana}');
    }
    await expect(estadoDe(page, p)).toHaveText(TEXTOS.es.cambios);
  });
});

const CRUCES: Array<[Panel, Panel]> = [
  ['limites', 'plantilla'],
  ['plantilla', 'limites'],
];
CRUCES.forEach(([guarda, escribe]) => {
  test(`criterio 10: al guardar ${guarda} se escribe en ${escribe}; lo escrito en ${escribe} sigue con cambios y ${guarda} guarda lo suyo`, async ({ page }) => {
    const { api } = await abrir(page);
    const { llego, liberar } = await retenerPut(page);

    if (guarda === 'limites') await campo(page, 'limite').fill(String(NUEVO_LIMITE));
    else await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
    await botonGuardar(page, guarda).click();
    await llego;
    if (escribe === 'limites') await campo(page, 'limite').fill('2300000');
    else await campo(page, 'plantilla').fill('otra_{campana}');
    liberar();

    await esperarPuts(api, 1);
    await expect(estadoDe(page, guarda)).toHaveText(TEXTOS.es.guardado);
    await expect(estadoDe(page, escribe)).toHaveText(TEXTOS.es.cambios);
    if (escribe === 'limites') await expect(campo(page, 'limite')).toHaveValue('2300000');
    else await expect(campo(page, 'plantilla')).toHaveValue('otra_{campana}');
    expect(clavesDe(ultimoPut(api))).toEqual(guarda === 'limites' ? CUATRO_CAMPOS : ['limite_mensual', 'plantilla_nombre_archivo']);
  });
});

test('criterio 10: lo que se escribe en el speech mientras se guarda una versión que se edita no se pierde', async ({ page }) => {
  const { v2 } = await abrir(page, { ajustar: (a) => void a.versiones.push(versionV2Sintetica(a.versiones[0])) });
  await selectorDeVersion(page).selectOption({ label: 'Speech v2' });
  await expect(segmentos(page)).toHaveCount(SEGMENTOS);
  await escribirEnSegmento(page);
  await esperarEditorListo(page);
  const { llego, liberar } = await retenerPeticion(page, '**/api/mowa-mes/speech/20', 'PUT');

  await botonGuardar(page, 'speech').click();
  await llego;
  await escribirEnSegmento(page, ', otro cambio.');
  liberar();

  await expect.poll(() => v2.pedidos.filter((p) => p.metodo === 'PUT' && p.ruta === '/mowa-mes/speech/20').length).toBe(1);
  const [edicion] = v2.pedidos.filter((p) => p.metodo === 'PUT' && p.ruta === '/mowa-mes/speech/20');
  expect(JSON.stringify(edicion.cuerpo)).toContain('pague ya y evite el cobro.');
  await expect(editorDelSegmento(page)).toHaveValue(/otro cambio/);
  await expect(estadoDe(page, 'speech')).toHaveText(TEXTOS.es.cambios);
});

test('criterio 10: lo que se escribe en el speech mientras se crea una versión nueva no se pierde', async ({ page }) => {
  const { v2 } = await abrir(page);
  await escribirEnSegmento(page);
  await page.locator('#mm-speech-nombre').fill('Speech por piezas');
  await esperarEditorListo(page);
  const { llego, liberar } = await retenerPeticion(page, '**/api/mowa-mes/speech', 'POST');

  await botonGuardar(page, 'speech').click();
  await llego;
  await escribirEnSegmento(page, ', otro cambio.');
  liberar();

  await expect.poll(() => v2.pedidos.filter((p) => p.metodo === 'POST' && p.ruta === '/mowa-mes/speech').length).toBe(1);
  await expect(editorDelSegmento(page)).toHaveValue(/otro cambio/);
  await expect(estadoDe(page, 'speech')).toHaveText(TEXTOS.es.cambios);
});

// ---- Criterio 11 ------------------------------------------------------------------------------------------------

test.describe('criterio 11: un fallo deja lo escrito y el panel con cambios', () => {
  test('400 con campo tarifa_sms: el mensaje va junto a la tarifa, con el foco en ella', async ({ page }) => {
    const { api } = await abrir(page);
    responderConfiguracion(api, [{ estado: 400, cuerpo: { detail: 'La tarifa no es válida', campo: 'tarifa_sms' } }]);

    await campo(page, 'tarifa').fill('0.05');
    await campo(page, 'limite').fill(String(NUEVO_LIMITE));
    await botonGuardar(page, 'limites').click();
    await esperarPuts(api, 1);

    await expect(page.locator('[data-tarifa-error]')).toHaveText('La tarifa no es válida');
    await expect(campo(page, 'tarifa')).toBeFocused();
    await expect(campo(page, 'tarifa')).toHaveValue('0.05');
    await expect(campo(page, 'limite')).toHaveValue(String(NUEVO_LIMITE));
    await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.cambios);
    expect(api.configuracion.limite_mensual).toBe(LIMITE_GUARDADO);
  });

  test('400 con campo de este panel (registros): el mensaje va al error general del panel, y el foco a su campo', async ({ page }) => {
    const { api } = await abrir(page);
    responderConfiguracion(api, [{ estado: 400, cuerpo: { detail: 'Revisa los registros', campo: 'registros_por_archivo' } }]);

    // Dentro del rango (el máximo es 50 000): la pantalla no lo frena y sí llega a la API, que responde el 400.
    await campo(page, 'registros').fill(REGISTROS_ACEPTADOS);
    await botonGuardar(page, 'limites').click();
    await esperarPuts(api, 1);

    await expect(errorGeneral(page, 'limites')).toHaveText('Revisa los registros');
    await expect(errorGeneral(page, 'limites')).toHaveAttribute('role', 'alert');
    await expect(campo(page, 'registros')).toBeFocused();
    await expect(campo(page, 'registros')).toHaveValue(REGISTROS_ACEPTADOS);
    await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.cambios);
  });

  test('400 sin campo: el mensaje va al error general del panel, con lo escrito', async ({ page }) => {
    const { api } = await abrir(page);
    responderConfiguracion(api, [{ estado: 400, cuerpo: { detail: 'Algo no cuadra' } }]);

    await campo(page, 'limite').fill(String(NUEVO_LIMITE));
    await botonGuardar(page, 'limites').click();
    await esperarPuts(api, 1);

    await expect(errorGeneral(page, 'limites')).toHaveText('Algo no cuadra');
    await expect(campo(page, 'limite')).toHaveValue(String(NUEVO_LIMITE));
    await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.cambios);
  });

  test('400 con un campo que no es de este panel: va al error general de Límites, no a la plantilla', async ({ page }) => {
    const { api } = await abrir(page);
    responderConfiguracion(api, [{ estado: 400, cuerpo: { detail: 'Nombre no válido', campo: 'plantilla_nombre_archivo' } }]);

    await campo(page, 'limite').fill(String(NUEVO_LIMITE));
    await botonGuardar(page, 'limites').click();
    await esperarPuts(api, 1);

    await expect(errorGeneral(page, 'limites')).toHaveText('Nombre no válido');
    await expect(page.locator('[data-plantilla-error]')).toBeEmpty();
    await expect(campo(page, 'limite')).toHaveValue(String(NUEVO_LIMITE));
  });

  test('500 al guardar Límites: lo escrito sigue, con el panel con cambios y su error general', async ({ page }) => {
    const { api } = await abrir(page);
    responderConfiguracion(api, [{ estado: 500, cuerpo: { detail: 'Error interno' } }]);

    await campo(page, 'limite').fill(String(NUEVO_LIMITE));
    await botonGuardar(page, 'limites').click();
    await esperarPuts(api, 1);

    await expect(errorGeneral(page, 'limites')).toHaveText(/\S/);
    await expect(campo(page, 'limite')).toHaveValue(String(NUEVO_LIMITE));
    await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.cambios);
    expect(api.configuracion.limite_mensual).toBe(LIMITE_GUARDADO);
  });

  test('sin red al guardar Límites: lo escrito sigue, y la API no cambia', async ({ page }) => {
    const { api } = await abrir(page);

    await campo(page, 'limite').fill(String(NUEVO_LIMITE));
    api.sinRed = true;
    await botonGuardar(page, 'limites').click();
    await esperarPuts(api, 1);

    await expect(errorGeneral(page, 'limites')).toHaveText(/\S/);
    await expect(campo(page, 'limite')).toHaveValue(String(NUEVO_LIMITE));
    await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.cambios);
    expect(api.configuracion.limite_mensual).toBe(LIMITE_GUARDADO);
  });
});

test.describe('criterio 11: un fallo de «Nombre de los archivos» deja lo escrito y el panel con cambios', () => {
  test('400 con campo plantilla_nombre_archivo: el mensaje va junto al nombre, con el foco en su campo', async ({ page }) => {
    const { api } = await abrir(page);
    responderConfiguracion(api, [{ estado: 400, cuerpo: { detail: 'El nombre no sirve', campo: 'plantilla_nombre_archivo' } }]);

    await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
    await botonGuardar(page, 'plantilla').click();
    await esperarPuts(api, 1);

    await expect(page.locator('[data-plantilla-error]')).toHaveText('El nombre no sirve');
    await expect(campo(page, 'plantilla')).toBeFocused();
    await expect(campo(page, 'plantilla')).toHaveValue(PLANTILLA_NUEVA);
    await expect(estadoDe(page, 'plantilla')).toHaveText(TEXTOS.es.cambios);
    expect(api.configuracion.plantilla_nombre_archivo).toBe(PLANTILLA_POR_DEFECTO);
  });

  test('500 al guardar Nombre: lo escrito sigue, con el panel con cambios y su error general', async ({ page }) => {
    const { api } = await abrir(page);
    responderConfiguracion(api, [{ estado: 500, cuerpo: { detail: 'Error interno' } }]);

    await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
    await botonGuardar(page, 'plantilla').click();
    await esperarPuts(api, 1);

    await expect(errorGeneral(page, 'plantilla')).toHaveText(/\S/);
    await expect(campo(page, 'plantilla')).toHaveValue(PLANTILLA_NUEVA);
    await expect(estadoDe(page, 'plantilla')).toHaveText(TEXTOS.es.cambios);
    expect(api.configuracion.plantilla_nombre_archivo).toBe(PLANTILLA_POR_DEFECTO);
  });

  test('sin red al guardar Nombre: lo escrito sigue, y la API no cambia', async ({ page }) => {
    const { api } = await abrir(page);

    await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
    // «Nombre» lee antes el límite guardado: sin red falla esa lectura, y el PUT no sale.
    api.sinRed = true;
    await botonGuardar(page, 'plantilla').click();

    await expect(errorGeneral(page, 'plantilla')).toHaveText(/\S/);
    expect(pedidos(api, 'PUT')).toHaveLength(0);
    await expect(campo(page, 'plantilla')).toHaveValue(PLANTILLA_NUEVA);
    await expect(estadoDe(page, 'plantilla')).toHaveText(TEXTOS.es.cambios);
    expect(api.configuracion.plantilla_nombre_archivo).toBe(PLANTILLA_POR_DEFECTO);
  });
});

// ---- Criterio 12------------------------------------------------------------------------------------------------

test('criterio 12: si la configuración no se pudo leer, ningún Guardar está activo', async ({ page }) => {
  await fijarApariencia(page, { language: 'es', theme: 'light' });
  await montarConfiguracion(page, apiMowaMes());
  await fallarLecturaDeConfiguracion(page);
  const fallo = page.waitForResponse((r) => r.url().includes('/api/mowa-mes/configuracion') && r.status() === 500);

  await page.goto(RUTA);
  await fallo;

  for (const p of PANELES) {
    await expect(botonGuardar(page, p)).toBeDisabled();
  }
});

// ---- Criterios 13 a 15: tamaño en MB --------------------------------------------------------------------------------

test('criterio 13: con 2000000 guardado, el campo muestra 2 y el hint dice «Entre 0.1 y 2 MB. Ahora: 2 MB.»', async ({ page }) => {
  await abrir(page);

  await expect(campo(page, 'bytes')).toHaveValue('2');
  await expect(page.getByText(TEXTOS.es.hintMb, { exact: true })).toBeVisible();
});

test('criterio 14: con 1999999 guardado, el campo muestra 1.999999; guardar otro límite manda 1999999; y los tamaños de la muestra vuelven iguales', async ({ page }) => {
  const { api } = await abrir(page, {
    ajustar: (a) => {
      a.configuracion = { ...a.configuracion, bytes_por_archivo: 1_999_999 };
    },
  });
  await expect(campo(page, 'bytes')).toHaveValue('1.999999');

  await campo(page, 'limite').fill(String(NUEVO_LIMITE));
  await botonGuardar(page, 'limites').click();
  await esperarPuts(api, 1);
  expect(ultimoPut(api)).toMatchObject({ limite_mensual: NUEVO_LIMITE, bytes_por_archivo: 1_999_999 });

  // Una muestra, no todos los enteros del rango: los bordes, los decimales delicados y varios valores al azar fijos.
  const muestra = [100_000, 100_001, 999_999, 1_000_000, 1_000_001, 1_234_567, 1_500_000, 1_999_998, 2_000_000];
  await muestra.reduce<Promise<void>>(async (previo, bytes, indice) => {
    await previo;
    await campo(page, 'bytes').fill(textoMb(bytes));
    await botonGuardar(page, 'limites').click();
    await esperarPuts(api, indice + 2);
    expect(ultimoPut(api).bytes_por_archivo).toBe(bytes);
    await expect(campo(page, 'bytes')).toHaveValue(textoMb(bytes));
    await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.guardado);
  }, Promise.resolve());
});

test('criterio 15: 1.5 y 1,5 mandan 1500000; 0.1 y 2 pasan; lo demás no viaja y el error dice el rango en MB, con el foco en el campo', async ({ page }) => {
  const { api } = await abrir(page);

  const validos: Array<[string, number]> = [
    ['1.5', 1_500_000],
    ['1,5', 1_500_000],
    ['0.1', 100_000],
    ['2', 2_000_000],
  ];
  await validos.reduce<Promise<void>>(async (previo, [texto, bytes], indice) => {
    await previo;
    await campo(page, 'bytes').fill(texto);
    await botonGuardar(page, 'limites').click();
    await esperarPuts(api, indice + 1);
    expect(ultimoPut(api).bytes_por_archivo).toBe(bytes);
  }, Promise.resolve());

  const invalidos = ['0.099999', '2.000001', '', 'abc', '-1', '1e6', '1.2.3', '1.1234567'];
  await invalidos.reduce<Promise<void>>(async (previo, texto) => {
    await previo;
    await campo(page, 'bytes').fill(texto);
    await botonGuardar(page, 'limites').click();
    await expect(errorGeneral(page, 'limites')).toHaveText(TEXTOS.es.rangoMb);
    await expect(campo(page, 'bytes')).toBeFocused();
  }, Promise.resolve());

  // Ningún valor inválido llegó a la API: solo los cuatro válidos.
  expect(pedidos(api, 'PUT')).toHaveLength(validos.length);
});

// ---- Criterios 16 a 20: el pie --------------------------------------------------------------------------------------

test('criterio 16: sin cambios, los pies dicen «Sin cambios», no están fijos y sus botones están inactivos', async ({ page }) => {
  await abrir(page);

  for (const p of PANELES) {
    await expect(estadoDe(page, p)).toHaveText(TEXTOS.es.sinCambios);
    await expect(botonGuardar(page, p)).toBeDisabled();
    await expect(botonDescartar(page, p)).toBeDisabled();
    expect(await pieSinFijar(page, p), `el pie de ${p} no está fijo sin cambios`).toBe(true);
  }
});

test('criterio 16: un cambio activa sus botones, dice «Cambios sin guardar» y se pega al borde con su formulario a la vista; Guardar deja «Guardado»; el siguiente cambio vuelve; devolver el campo quita el cambio', async ({ page }) => {
  await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_PIE_MOVIL });
  const { api } = await abrir(page);

  await campo(page, 'limite').fill(String(NUEVO_LIMITE));
  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.cambios);
  await expect(botonGuardar(page, 'limites')).toBeEnabled();
  await expect(botonDescartar(page, 'limites')).toBeEnabled();
  expect(await tieneCambiosMarcados(page, 'limites')).toBe(true);

  await irAlPanel(page, 'limites');
  expect(await pegadoAlBorde(page, 'limites')).toBe(true);

  await botonGuardar(page, 'limites').click();
  await esperarPuts(api, 1);
  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.guardado);
  await campo(page, 'limite').fill('2300000');
  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.cambios);

  // Lo escrito vuelve a lo guardado en esta visita: sin cambios, el pie deja de estar fijo y dice «Guardado».
  await campo(page, 'limite').fill(String(NUEVO_LIMITE));
  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.guardado);
  await expect(botonGuardar(page, 'limites')).toBeDisabled();
  expect(await tieneCambiosMarcados(page, 'limites')).toBe(false);
  expect(await pieSinFijar(page, 'limites')).toBe(true);
});

test('criterio 16: devolver el campo a lo guardado, sin haber guardado en esta visita, deja «Sin cambios»', async ({ page }) => {
  await abrir(page);

  await campo(page, 'limite').fill(String(NUEVO_LIMITE));
  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.cambios);
  await campo(page, 'limite').fill(String(LIMITE_GUARDADO));

  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.sinCambios);
  await expect(botonGuardar(page, 'limites')).toBeDisabled();
  expect(await pieSinFijar(page, 'limites')).toBe(true);
});

test('criterio 17: con cambios en dos paneles, solo se pega el primero, y su estado es el enlace al otro; el índice marca los dos', async ({ page }) => {
  await abrir(page);

  await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
  await campo(page, 'limite').fill(String(NUEVO_LIMITE));

  expect(await tieneCambiosMarcados(page, 'plantilla')).toBe(true);
  expect(await tieneCambiosMarcados(page, 'limites')).toBe(false);
  const enlace = estadoDe(page, 'plantilla').getByRole('link', { name: TEXTOS.es.otroPanel, exact: true });
  await expect(enlace).toHaveAttribute('href', '#mm-limites-title');
  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.cambios);

  await enlace.click();
  await expect(titulo(page, 'limites')).toBeFocused();

  await expect(enlaceIndice(page, 'plantilla')).toContainText(TEXTOS.es.indiceCambios);
  await expect(enlaceIndice(page, 'limites')).toContainText(TEXTOS.es.indiceCambios);
});

test('criterio 18: Descartar cambios de Límites devuelve lo guardado, limpia sus errores y no toca Nombre', async ({ page }) => {
  const { api } = await abrir(page);
  responderConfiguracion(api, [{ estado: 400, cuerpo: { detail: 'Revisa los registros', campo: 'registros_por_archivo' } }]);

  await campo(page, 'registros').fill(REGISTROS_ACEPTADOS);
  await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
  await botonGuardar(page, 'limites').click();
  await esperarPuts(api, 1);
  await expect(errorGeneral(page, 'limites')).toHaveText('Revisa los registros');

  await botonDescartar(page, 'limites').click();

  await expect(campo(page, 'registros')).toHaveValue(String(REGISTROS_GUARDADOS));
  await expect(errorGeneral(page, 'limites')).toBeEmpty();
  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.sinCambios);
  await expect(campo(page, 'plantilla')).toHaveValue(PLANTILLA_NUEVA);
  await expect(estadoDe(page, 'plantilla')).toHaveText(TEXTOS.es.cambios);
  // Descartar no manda nada a la API.
  expect(pedidos(api, 'PUT')).toHaveLength(1);
});

test('criterio 18: Descartar cambios del speech, con texto escrito, devuelve el editor a lo guardado y deja el panel sin cambios; no toca Límites', async ({ page }) => {
  await abrir(page);
  await elegirSegmento(page, 2);
  const guardado = await editorDelSegmento(page).inputValue();
  await campo(page, 'registros').fill(REGISTROS_ACEPTADOS);

  await escribirEnSegmento(page);
  await expect(estadoDe(page, 'speech')).toHaveText(TEXTOS.es.otroPanel);

  await botonDescartar(page, 'speech').click();

  await expect(editorDelSegmento(page)).toHaveValue(guardado);
  await expect(estadoDe(page, 'speech')).toHaveText(TEXTOS.es.sinCambios);
  await expect(botonDescartar(page, 'speech')).toBeDisabled();
  await expect(campo(page, 'registros')).toHaveValue(REGISTROS_ACEPTADOS);
  await expect(estadoDe(page, 'limites')).toHaveText(TEXTOS.es.cambios);
});

const PANELES_CON_CAMBIOS: Panel[] = ['plantilla', 'limites', 'speech'];
PANELES_CON_CAMBIOS.forEach((p) => {
  [ANCHO_MOVIL, ANCHO_ESCRITORIO].forEach((ancho) => {
    test(`criterio 19: al tabular por el formulario de ${p} con cambios, ningún campo enfocado queda bajo su pie a ${ancho} px`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: ancho === ANCHO_MOVIL ? ALTO_PIE_MOVIL : ALTO_PIE_ESCRITORIO });
      await abrir(page);

      if (p === 'speech') await escribirEnSegmento(page);
      else if (p === 'plantilla') await campo(page, 'plantilla').fill(PLANTILLA_NUEVA);
      else await campo(page, 'registros').fill(REGISTROS_ACEPTADOS);

      await irAlPanel(page, p);
      expect(await pegadoAlBorde(page, p), 'el pie está pegado: si no, la prueba no mira lo que podría tapar').toBe(true);
      const medidos = await tabularSinTapar(page, p);
      expect(medidos, 'se midió al menos un foco dentro del formulario').toBeGreaterThan(0);
    });
  });
});

/** Cambiar a cualquier versión que no sea la 20 (la que se edita): la primera opción distinta. */
async function cambiarALaOtraVersion(page: Page): Promise<void> {
  const otra = await selectorDeVersion(page).locator('option:not([value="20"])').first().getAttribute('value');
  await selectorDeVersion(page).selectOption(otra ?? '');
}

test('criterio 20: con cambios solo en el nombre de una versión que se edita, cambiar de versión avisa y se queda', async ({ page }) => {
  await abrir(page, { ajustar: (a) => void a.versiones.push(versionV2Sintetica(a.versiones[0])) });
  await selectorDeVersion(page).selectOption({ label: 'Speech v2' });
  await expect(segmentos(page)).toHaveCount(6);

  await page.locator('#mm-speech-nombre').fill('Speech 2 corregido');
  await cambiarALaOtraVersion(page);

  await expect(selectorDeVersion(page)).toHaveValue('20');
  await expect(page.locator('#mm-speech-error')).toHaveText(TEXTOS.es.cambioVersion);
});

test('criterio 20: con cambios en un mensaje, cambiar de versión avisa y se queda (igual que con el nombre)', async ({ page }) => {
  await abrir(page, { ajustar: (a) => void a.versiones.push(versionV2Sintetica(a.versiones[0])) });
  await selectorDeVersion(page).selectOption({ label: 'Speech v2' });
  await expect(segmentos(page)).toHaveCount(6);

  await escribirEnSegmento(page);
  await cambiarALaOtraVersion(page);

  await expect(selectorDeVersion(page)).toHaveValue('20');
  await expect(page.locator('#mm-speech-error')).toHaveText(TEXTOS.es.cambioVersion);
});

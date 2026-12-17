/**
 * WhatsMKT configuration, T-WM-F1b1, T-WM-B17: the notice of the shared contact WhatsApp and the default definition, end to end against an
 * intercepted API. The clock is fixed from the first spec, in `montarApiWhatsmkt`. Every number is synthetic (900000xxx).
 */
import { expect, test, type Page } from '@playwright/test';

import { json } from './apoyo';
import { apiWhatsmkt, definicionSintetica, errorWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { mensajeFalso, mensajesFalsos, montarMensajesWhatsmkt } from './api-falsa-whatsmkt-mensajes';

const RUTA = '/whatsmkt/configuracion';

const pedidosA = (api: ApiFalsaWhatsmkt, metodo: string, ruta: string) =>
  api.pedidos.filter((p) => p.metodo === metodo && p.ruta.split('?')[0] === ruta);

async function abrir(page: Page, api: ApiFalsaWhatsmkt): Promise<void> {
  await montarApiWhatsmkt(page, api);
  // The settings read the saved messages and the default definition; what a spec registers after this one answers first.
  await montarMensajesWhatsmkt(page, mensajesFalsos());
  await page.goto(RUTA);
  await expect(page.getByRole('heading', { name: 'Configuración de WhatsMKT', level: 1 })).toBeVisible();
  await expect(page.locator('[data-contenido]')).toBeVisible();
}

const definicion = (page: Page) => page.locator('#wm-definicion');
const errorDefinicion = (page: Page) => page.locator('[data-definicion-error]');
const guardar = (page: Page, nombre: string) => page.getByRole('button', { name: nombre });

test.describe('WhatsApp de contacto (el de Datos de contacto)', () => {
  const aviso = (page: Page) => page.locator('[data-sin-whatsapp]');

  test('la configuración ya no tiene el panel del número ni su formulario', async ({ page }) => {
    await abrir(page, apiWhatsmkt());

    await expect(page.locator('#wm-whatsapp')).toHaveCount(0);
    await expect(page.locator('[data-form-whatsapp]')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'WhatsApp de contacto' })).toHaveCount(0);
    await expect(guardar(page, 'Guardar WhatsApp')).toHaveCount(0);
  });

  test('sin número y con un mensaje habilitado que lleva el enlace, avisa y enlaza a Datos de contacto, con vuelta', async ({ page }) => {
    await abrir(page, apiWhatsmkt());

    await expect(aviso(page)).toBeVisible();
    await expect(aviso(page)).toHaveClass(/notice--warning/);
    await expect(aviso(page)).toHaveText('Sin WhatsApp de contacto, los mensajes que usan el enlace de WhatsApp no se pueden enviar. Agrégalo en Datos de contacto.');
    await expect(aviso(page).getByRole('link', { name: 'Datos de contacto' })).toHaveAttribute('href', '/contacto?volver=%2Fwhatsmkt%2Fconfiguracion');
  });

  test('en inglés dice lo mismo, con su enlace', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: 'en' })));
    await montarApiWhatsmkt(page, apiWhatsmkt());
    await montarMensajesWhatsmkt(page, mensajesFalsos());
    await page.goto(RUTA);
    await expect(page.locator('[data-contenido]')).toBeVisible();

    await expect(aviso(page)).toHaveText('Without a contact WhatsApp, messages that use the WhatsApp link cannot be sent. Add it in Contact details.');
    await expect(aviso(page).getByRole('link', { name: 'Contact details' })).toHaveAttribute('href', '/contacto?volver=%2Fwhatsmkt%2Fconfiguracion');
  });

  test('con número en Datos de contacto, el aviso no se ve', async ({ page }) => {
    const api = apiWhatsmkt();
    api.contacto.whatsapp = '900000123';
    await abrir(page, api);

    await expect(aviso(page)).toBeHidden();
  });

  test('sin mensajes que lleven el enlace, el aviso no se ve aunque no haya número', async ({ page }) => {
    const api = apiWhatsmkt();
    await montarApiWhatsmkt(page, api);
    const mensajes = mensajesFalsos();
    mensajes.textos.textos = [mensajeFalso(103, 'Oferta de octubre', ['Hola [$MACRO1$], tienes una oferta de octubre.'])];
    await montarMensajesWhatsmkt(page, mensajes);
    await page.goto(RUTA);
    await expect(page.locator('[data-contenido]')).toBeVisible();
    await expect(page.locator('#wm-mensajes-segmento')).toHaveAttribute('data-montado', 'true');

    await expect(aviso(page)).toBeHidden();
  });

  test('sin mensajes habilitados que lleven el enlace (el único está deshabilitado), el aviso no se ve', async ({ page }) => {
    const api = apiWhatsmkt();
    await montarApiWhatsmkt(page, api);
    const mensajes = mensajesFalsos();
    mensajes.textos.textos = [mensajeFalso(101, 'Preventivo', ['INFO por [whatsapp]'], { deshabilitado_en: '2026-10-10T10:00:00-05:00' })];
    await montarMensajesWhatsmkt(page, mensajes);
    await page.goto(RUTA);
    await expect(page.locator('[data-contenido]')).toBeVisible();
    await expect(page.locator('#wm-mensajes-segmento')).toHaveAttribute('data-montado', 'true');

    await expect(aviso(page)).toBeHidden();
  });

  test('guardar otro panel no manda el número: la configuración ya no lo lleva', async ({ page }) => {
    const api = apiWhatsmkt();
    await abrir(page, api);

    await page.locator('#wm-tope-mensaje').fill('3000');
    await guardar(page, 'Guardar topes').click();

    await expect(page.locator('[data-topes-estado]')).toHaveText('Guardado.');
    expect(JSON.stringify(pedidosA(api, 'PUT', '/whatsmkt/configuracion').at(-1)?.cuerpo)).not.toContain('whatsapp');
  });

  test('si no se puede leer Datos de contacto, la pantalla no dice que falta el número', async ({ page }) => {
    const api = apiWhatsmkt();
    await montarApiWhatsmkt(page, api);
    await montarMensajesWhatsmkt(page, mensajesFalsos());
    // Registered last, it answers first: only this call fails.
    await page.route('**/api/contacto', (ruta) => json(ruta, 500, { detail: 'Contacto no respondió' }));
    await page.goto(RUTA);

    await expect(page.locator('[data-dialog="error"]')).toBeVisible();
    await expect(page.locator('[data-error-body]')).toHaveText('Contacto no respondió');
    await expect(aviso(page)).toBeHidden();
  });
});

test.describe('definición por defecto', () => {
  test('ofrece «sin definición» y solo las de plataforma WhatsMKT', async ({ page }) => {
    await abrir(page, apiWhatsmkt());

    await expect(definicion(page).locator('option')).toHaveText([
      'Sin definición por defecto',
      'Contactos WhatsMKT',
      'Contactos WhatsMKT con apellido',
    ]);
    await expect(definicion(page)).toHaveValue('');
    // The one of another platform is not offered.
    await expect(definicion(page).locator('option', { hasText: 'Carga SMS de MES' })).toHaveCount(0);
    await expect(page.locator('[data-sin-definiciones]')).toBeHidden();
    await expect(page.locator('#wm-definicion-hint')).toHaveText(
      'La definición de columnas con la que parte cada campaña de WhatsMKT. En la campaña se puede elegir otra.',
    );
  });

  test('guarda la elegida y manda solo ese campo', async ({ page }) => {
    const api = apiWhatsmkt();
    await abrir(page, api);

    await definicion(page).selectOption({ label: 'Contactos WhatsMKT con apellido' });
    await guardar(page, 'Guardar definición').click();

    await expect(page.locator('[data-definicion-estado]')).toHaveText('Guardado.');
    expect(pedidosA(api, 'PUT', '/whatsmkt/configuracion').at(-1)?.cuerpo).toEqual({ definicion_defecto_id: 12 });
    await expect(definicion(page)).toHaveValue('12');
  });

  test('«sin definición» quita la elegida (null)', async ({ page }) => {
    const api = apiWhatsmkt();
    api.configuracion.definicion_defecto_id = 11;
    await abrir(page, api);
    await expect(definicion(page)).toHaveValue('11');

    await definicion(page).selectOption({ label: 'Sin definición por defecto' });
    await guardar(page, 'Guardar definición').click();

    expect(pedidosA(api, 'PUT', '/whatsmkt/configuracion').at(-1)?.cuerpo).toEqual({ definicion_defecto_id: null });
    await expect(definicion(page)).toHaveValue('');
  });

  test('si la API dice que no es de WhatsMKT (definicion_no_whatsmkt), el error va bajo la definición', async ({ page }) => {
    const api = apiWhatsmkt();
    api.respuestas.guardarConfiguracion = [{ estado: 422, cuerpo: errorWhatsmkt('definicion_no_whatsmkt') }];
    await abrir(page, api);

    await definicion(page).selectOption({ label: 'Contactos WhatsMKT' });
    await guardar(page, 'Guardar definición').click();

    await expect(errorDefinicion(page)).toHaveText('La definición elegida no es de WhatsMKT.');
    await expect(definicion(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(definicion(page)).toBeFocused();
  });

  test('si la definición ya no existe (404), el motivo de la API va bajo la definición', async ({ page }) => {
    const api = apiWhatsmkt();
    await abrir(page, api);
    // It disappears after the screen read the list.
    api.definiciones = api.definiciones.filter((d) => d.id !== 11);

    await definicion(page).selectOption({ label: 'Contactos WhatsMKT' });
    await guardar(page, 'Guardar definición').click();

    await expect(errorDefinicion(page)).toHaveText('No existe la definicion de columnas');
  });

  test('sin definiciones de WhatsMKT: el campo queda apagado, dice por qué y el enlace es para crear', async ({ page }) => {
    const api = apiWhatsmkt();
    api.definiciones = [definicionSintetica(13, 'Carga SMS de MES', 'mowa_mes')];
    await abrir(page, api);

    await expect(definicion(page)).toBeDisabled();
    await expect(definicion(page).locator('option')).toHaveText(['No hay definiciones de WhatsMKT']);
    await expect(page.locator('[data-sin-definiciones]')).toHaveClass(/notice--warning/);
    await expect(page.locator('[data-sin-definiciones]')).toHaveText(
      'Crea una definición de WhatsMKT en Columnas de carga para armar el archivo.',
    );
    await expect(guardar(page, 'Guardar definición')).toBeDisabled();
    const enlace = page.getByRole('link', { name: 'Crear en Columnas de carga' });
    await expect(enlace).toHaveAttribute('href', '/columnas?plataforma=whatsmkt&volver=%2Fwhatsmkt%2Fconfiguracion');
  });

  test('con definiciones y ninguna elegida, el enlace es «Editar en Columnas de carga» y lleva solo el camino de vuelta', async ({ page }) => {
    await abrir(page, apiWhatsmkt());

    await expect(page.getByRole('link', { name: 'Editar en Columnas de carga' })).toHaveAttribute('href', '/columnas?volver=%2Fwhatsmkt%2Fconfiguracion');
  });

  test('una definición guardada que ya no es de WhatsMKT sigue a la vista por su número, no se disfraza', async ({ page }) => {
    const api = apiWhatsmkt();
    api.configuracion.definicion_defecto_id = 13;
    await abrir(page, api);

    await expect(definicion(page)).toHaveValue('13');
    await expect(definicion(page).locator('option:checked')).toHaveText('#13');
  });

  test('si la lista de definiciones no se puede leer, lo dice en el panel y el resto de la pantalla funciona', async ({ page }) => {
    const api = apiWhatsmkt();
    await montarApiWhatsmkt(page, api);
    // The settings read the saved messages and the default definition; what a spec registers after this one answers first.
    await montarMensajesWhatsmkt(page, mensajesFalsos());
    // Registered last, it answers first: only this call fails.
    await page.route('**/api/definiciones-columnas', (ruta) => json(ruta, 500, { detail: 'La lista no respondió' }));
    await page.goto(RUTA);
    await expect(page.locator('[data-contenido]')).toBeVisible();

    await expect(errorDefinicion(page)).toHaveText('La lista no respondió');
    await expect(definicion(page)).toBeDisabled();
    // Nothing else went down with it.
    await expect(page.locator('#wm-tope-mensaje')).toHaveValue('4096');
  });
});

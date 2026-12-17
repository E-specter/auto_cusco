/**
 * Criterios 8, 16, 17, 18, 19 y 23 de W-1, en el navegador: el bloque «WhatsApp de la campaña» dentro de la pantalla
 * `/whatsmkt/campana`. Teclado, la fila «WhatsApp de contacto» que sigue al mensaje, el número propio que viaja en la
 * previsualización y en la creación, el número inválido y el sin número que no dejan crear, y el repintado al volver.
 *
 * Escrito desde el corte `docs/modulos/whatsmkt/cortes/W-1.md`. Los datos son sintéticos (900000xxx). Las peticiones se
 * leen con `waitForRequest`, sin tocar la forma interna de la falsa de campaña. El campo `sinEnlace` de la falsa son los ids
 * de textos sin `[whatsapp]`, y `conProductos` las claves de rango con productos.
 */
import { expect, test, type Page, type Request } from '@playwright/test';

import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt } from './api-falsa-whatsmkt-campana';
import { montarSeleccion } from './apoyo-seleccion';

const RUTA = '/whatsmkt/campana';
const SELECCION_NOMBRE = 'Preventiva top 1000';
const NUMERO_PROPIO = '900000777';
const NUMERO_CONTACTO = '900000555';
const INVALIDO = '800000000';
const RUTA_PREVIA = '/whatsmkt/campanas/previsualizacion';
const RUTA_CAMPANAS = '/whatsmkt/campanas';

function apiConfigurada(): ApiFalsaWhatsmkt {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = 11;
  api.segmentos[0].texto_guardado_id = 101;
  api.segmentos[1].texto_guardado_id = 102;
  return api;
}

/** La pantalla con la selección elegida y la primera previsualización lista. */
async function conSeleccion(page: Page, api = apiConfigurada(), campana = campanaFalsa()): Promise<ApiFalsaWhatsmkt> {
  await montarApiWhatsmkt(page, api);
  await montarCampanaWhatsmkt(page, campana);
  await montarSeleccion(page);
  await page.goto(RUTA);
  await expect(page.locator('h1')).toBeVisible();
  await page.getByLabel('Selección guardada').selectOption({ label: SELECCION_NOMBRE });
  await expect(page.locator('[data-resumen]')).toBeVisible();
  return api;
}

const bloque = (page: Page) => page.locator('[data-whatsapp-campana]');
const fila = (page: Page, nombre: string) => page.locator('[data-antes-de-crear] li').filter({ hasText: nombre });
const anuncios = (page: Page) => page.locator('[data-antes-de-crear] [role="status"]');
const crear = (page: Page) => page.locator('[data-crear]');
const motivo = (page: Page) => page.locator('#wm-crear-motivo');

/** El cuerpo de la petición, si su URL es la ruta y su número es el pedido (o ninguno, con `null`). */
const esPeticion = (ruta: string, numero: string | null) => (r: Request): boolean => {
  if (!r.url().includes(ruta) || r.method() !== 'POST') return false;
  return (r.postDataJSON()?.whatsapp ?? null) === numero;
};

/** Todas las peticiones de creación o de previsualización que salen de la página. */
function vigilarPeticiones(page: Page): Request[] {
  const salidas: Request[] = [];
  page.on('request', (r) => {
    if (r.method() === 'POST' && (r.url().includes(RUTA_PREVIA) || r.url().includes(RUTA_CAMPANAS))) salidas.push(r);
  });
  return salidas;
}

/** Pone el mensaje de un segmento: el select de `#wm-mensaje-<clave>` por la etiqueta de la opción. */
async function elegirMensaje(page: Page, clave: string, nombre: string): Promise<void> {
  await page.locator(`#wm-mensaje-${clave}`).selectOption({ label: nombre });
}

/** Marca el primer horario: sin él «Crear» queda apagado por `sin_horario`, y no por el número que prueba cada caso. */
const elegirHorario = (page: Page) => page.locator('[data-franja="horario_1"]').check();

// ---- Criterio 8 ------------------------------------------------------------------

test.describe('criterio 8: el teclado abre el campo, y vuelve al botón al quitarlo', () => {
  test('Enter en «Usar otro en esta campaña» lleva el foco al campo; Enter en «Usar el de Datos de contacto» lo devuelve al botón', async ({ page }) => {
    await conSeleccion(page);
    const boton = page.locator('[data-wc-alternar]');
    await boton.focus();

    await page.keyboard.press('Enter');
    await expect(page.locator('#wm-whatsapp-numero')).toBeFocused();
    await expect(boton).toHaveAttribute('aria-expanded', 'true');

    await boton.focus();
    await page.keyboard.press('Enter');
    await expect(boton).toBeFocused();
    await expect(page.locator('#wm-whatsapp-numero')).toBeHidden();
  });
});

// ---- Criterio 16 -----------------------------------------------------------------

test.describe('criterio 16: la fila sigue al mensaje que entra, y «Antes de crear» cambia con él', () => {
  test('un mensaje con el enlace y sin número saca «Falta» y anuncia la región; el mensaje sin enlace la quita', async ({ page }) => {
    // Ajuste de fase 2: el corte pide el anuncio «al cambiar» a un mensaje con el enlace. Se parte de uno sin enlace (103).
    const api = apiConfigurada();
    api.segmentos[0].texto_guardado_id = 103;
    await conSeleccion(page, api, campanaFalsa({ conProductos: ['preventiva'], sinEnlace: [103] }));
    await expect(fila(page, 'WhatsApp de contacto')).toHaveCount(0);

    await elegirMensaje(page, 'preventiva', 'Preventivo');
    await expect(fila(page, 'WhatsApp de contacto')).toContainText('Falta');
    await expect(anuncios(page)).toContainText('WhatsApp de contacto: Falta');

    await elegirMensaje(page, 'preventiva', 'Oferta de octubre');

    await expect(fila(page, 'WhatsApp de contacto')).toHaveCount(0);
    await expect(bloque(page)).toBeHidden();
    await expect(anuncios(page)).toContainText('Todo listo para crear');
  });
});

// ---- Criterio 17 -----------------------------------------------------------------

test.describe('criterio 17: el número propio viaja en la previsualización y en la creación', () => {
  test('lo que se escribe sale en la previsualización y en «Así lo verá el cliente»; quitarlo manda la petición sin número', async ({ page }) => {
    await conSeleccion(page);
    await page.locator('[data-wc-alternar]').click();
    const previa = page.waitForRequest(esPeticion(RUTA_PREVIA, NUMERO_PROPIO));

    await page.locator('#wm-whatsapp-numero').fill(NUMERO_PROPIO);
    await previa;

    await expect(page.locator('[data-campana]')).toContainText(NUMERO_PROPIO);
    const sinNumero = page.waitForRequest(esPeticion(RUTA_PREVIA, null));
    await page.locator('[data-wc-alternar]').click();
    await sinNumero;
  });

  test('la creación manda el número propio', async ({ page }) => {
    await conSeleccion(page);
    await page.locator('[data-wc-alternar]').click();
    await page.locator('#wm-whatsapp-numero').fill(NUMERO_PROPIO);
    await elegirHorario(page);
    const creacion = page.waitForRequest(esPeticion(RUTA_CAMPANAS, NUMERO_PROPIO));

    await crear(page).click();

    await creacion;
  });
});

// ---- Criterio 18 -----------------------------------------------------------------

test.describe('criterio 18: un número inválido no deja crear, y «Ir al campo» lleva el foco a él', () => {
  test('«Crear» queda apagado con el motivo, no sale ninguna petición con ese número, y el enlace enfoca el campo', async ({ page }) => {
    await conSeleccion(page, apiConfigurada(), campanaFalsa());
    await elegirHorario(page);
    const salidas = vigilarPeticiones(page);
    await page.locator('[data-wc-alternar]').click();
    await page.locator('#wm-whatsapp-numero').fill(INVALIDO);
    await page.locator('#wm-whatsapp-numero').blur();

    await expect(crear(page)).toBeDisabled();
    await expect(motivo(page)).toBeVisible();
    // Ajuste de fase 2: «Ir al campo» es un botón (`button.wm-enlace` en la lista de problemas), no un enlace.
    await page.getByRole('button', { name: 'Ir al campo' }).click();
    await expect(page.locator('#wm-whatsapp-numero')).toBeFocused();
    expect(salidas.some((r) => r.postDataJSON()?.whatsapp === INVALIDO)).toBe(false);
  });
});

// ---- Criterio 19 -----------------------------------------------------------------

test.describe('criterio 19: sin número no se crea, y con la excepción sí', () => {
  test('con un mensaje que lleva el enlace y sin número, «Crear» está apagado; con un número propio, activo', async ({ page }) => {
    await conSeleccion(page, apiConfigurada(), campanaFalsa({ conProductos: ['preventiva'] }));
    await elegirHorario(page);
    await expect(crear(page)).toBeDisabled();
    await expect(motivo(page)).toBeVisible();

    await page.locator('[data-wc-alternar]').click();
    await page.locator('#wm-whatsapp-numero').fill(NUMERO_PROPIO);

    await expect(crear(page)).toBeEnabled();
  });
});

// ---- Criterio 23 -----------------------------------------------------------------

test.describe('criterio 23: al volver con bfcache se releen los datos de contacto, sin perder la selección', () => {
  test('el número que llega tras volver pone la fila en Listo, y la selección sigue', async ({ page }) => {
    const api = apiConfigurada();
    api.contacto = { whatsapp: null };
    await conSeleccion(page, api, campanaFalsa({ conProductos: ['preventiva'] }));
    await expect(fila(page, 'WhatsApp de contacto')).toContainText('Falta');

    api.contacto = { whatsapp: NUMERO_CONTACTO };
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));

    await expect(fila(page, 'WhatsApp de contacto')).toContainText('Listo');
    await expect(page.getByLabel('Selección guardada').locator('option:checked')).toHaveText(SELECCION_NOMBRE);
  });
});

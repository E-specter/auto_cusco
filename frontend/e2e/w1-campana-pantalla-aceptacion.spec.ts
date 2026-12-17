/**
 * Criterios 12, 13, 14, 15, 20 y 26 de W-1, en el navegador: la pantalla `/whatsmkt/campana` con el patrón común. El orden
 * y los títulos de los pasos, el estado inicial sin selección, «Antes de crear» (cada fila con su enlace y su vuelta), el
 * bloque del WhatsApp según el mensaje que entra, la línea de supervisión y el cambio de idioma.
 *
 * Escrito desde el corte `docs/modulos/whatsmkt/cortes/W-1.md` y la regla `docs/whatsmkt-interfaz.md` §0.1 y §3. Corre contra
 * la API falsa de WhatsMKT y la de la campaña. Los campos `supervisores` y `sinEnlace` de la falsa los agrega el dev. Los
 * teléfonos son sintéticos (900000xxx).
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt, type CampanaFalsa } from './api-falsa-whatsmkt-campana';
import { montarSeleccion } from './apoyo-seleccion';
import { cambiarIdioma } from './p1-apoyo';

const RUTA = '/whatsmkt/campana';
const BASE = 'http://localhost';
const SELECCION_NOMBRE = 'Preventiva top 1000';
const NUMERO_PROPIO = '900000777';
const TEXTO_SIN_SELECCION = 'Elige una selección guardada para armar la campaña.';
const SIN_SUPERVISORES = 'No hay supervisores configurados: sin ellos no se crea la campaña.';

const TITULOS = {
  es: ['Base', 'Archivo de carga', 'Mensaje', 'Programación', 'Envío', 'Supervisión', 'Nombre en WhatsMKT', 'Previsualización'],
  en: ['Base', 'Load file', 'Message', 'Scheduling', 'Sending', 'Supervision', 'Name in WhatsMKT', 'Preview'],
} as const;

/** La configuración de una pantalla ya puesta: la definición por defecto y un mensaje para los dos primeros rangos. */
function apiConfigurada(): ApiFalsaWhatsmkt {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = 11;
  api.segmentos[0].texto_guardado_id = 101;
  api.segmentos[1].texto_guardado_id = 102;
  return api;
}

async function abrir(page: Page, api = apiConfigurada(), campana = campanaFalsa()): Promise<{ api: ApiFalsaWhatsmkt; campana: CampanaFalsa }> {
  await montarApiWhatsmkt(page, api);
  await montarCampanaWhatsmkt(page, campana);
  await montarSeleccion(page);
  await page.goto(RUTA);
  await expect(page.locator('h1')).toBeVisible();
  return { api, campana };
}

/**
 * Elige la selección guardada, y espera a que llegue la primera previsualización. Sin `previa` (una definición que no
 * hay, por ejemplo) no hay cargas que esperar: se espera solo a que la selección quede en Listo.
 */
async function conSeleccion(page: Page, api = apiConfigurada(), campana = campanaFalsa(), previa = true): Promise<{ api: ApiFalsaWhatsmkt; campana: CampanaFalsa }> {
  const montado = await abrir(page, api, campana);
  await page.getByLabel('Selección guardada').selectOption({ label: SELECCION_NOMBRE });
  if (previa) {
    await expect(page.locator('[data-campana]')).toBeVisible();
    await expect(page.locator('[data-resumen]')).toBeVisible();
  } else {
    await expect(page.locator('[data-antes-de-crear] li').filter({ hasText: 'Selección guardada' })).toContainText('Listo');
  }
  return montado;
}

const fila = (page: Page, nombre: string): Locator => page.locator('[data-antes-de-crear] li').filter({ hasText: nombre });
const anuncios = (page: Page): Locator => page.locator('[data-antes-de-crear] [role="status"]');
const bloque = (page: Page): Locator => page.locator('[data-whatsapp-campana]');

/** La ruta y el `volver` de un enlace, leídos como los lee el navegador. */
const destinoDe = (href: string | null) => new URL(href ?? '', BASE);

async function expectEnlace(enlace: Locator, ruta: string): Promise<void> {
  await expect(enlace).toBeVisible();
  await expect.poll(async () => destinoDe(await enlace.getAttribute('href')).pathname).toBe(ruta);
  await expect.poll(async () => destinoDe(await enlace.getAttribute('href')).searchParams.get('volver') ?? '').toContain('seleccion=1');
}

/** Los `h2` de los pasos a la vista, en orden, con su `tabindex="-1"`, y ninguna `{plataforma}` a la vista. */
async function expectTitulos(page: Page, titulos: readonly string[]): Promise<void> {
  // Ajuste de fase 2: el h2 de cada paso va dentro de `.panel__head`, no como hijo directo de la section.
  await expect(page.locator('section[id^="wm-sec-"] > .panel__head > h2:visible')).toHaveText([...titulos]);
  const sinTabindex = await page.locator('section[id^="wm-sec-"] > .panel__head > h2').evaluateAll((els) => els.filter((el) => el.getAttribute('tabindex') !== '-1').length);
  expect(sinTabindex).toBe(0);
  // Ajuste de fase 2: solo cuenta lo visible; un texto oculto con «{plataforma}» no es una a la vista.
  await expect(page.locator(':visible', { hasText: '{plataforma}' })).toHaveCount(0);
}

// ---- Criterio 12 -----------------------------------------------------------------

test.describe('criterio 12: los h2 a la vista siguen el orden, en es y en, sin {plataforma}', () => {
  test('en español, en el orden del corte', async ({ page }) => {
    await conSeleccion(page);

    await expectTitulos(page, TITULOS.es);
  });

  test('en inglés, el mismo orden y los títulos traducidos', async ({ page }) => {
    await conSeleccion(page);
    await cambiarIdioma(page, 'en');

    await expectTitulos(page, TITULOS.en);
  });
});

// ---- Criterio 13 -----------------------------------------------------------------

test.describe('criterio 13: sin selección, el aviso es informativo y «Antes de crear» dice «Falta»', () => {
  test('el aviso es notice--info, no hay ningún notice--danger, la lista dice qué elegir, y la selección falta', async ({ page }) => {
    await abrir(page);

    await expect(page.locator('.notice--info', { hasText: TEXTO_SIN_SELECCION })).toHaveCount(1);
    // Ajuste de fase 2: «a la vista» es `:visible`; un aviso con `hidden` sigue en el DOM.
    await expect(page.locator('.notice--danger:visible')).toHaveCount(0);
    await expect(page.getByLabel('Selección guardada').locator('option').first()).toHaveText('Elige una selección guardada');
    await expect(fila(page, 'Selección guardada')).toContainText('Falta');
  });
});

// ---- Criterio 14 -----------------------------------------------------------------

test.describe('criterio 14: cada requisito dice Listo o Falta, con su enlace y su vuelta, que conserva la selección', () => {
  test('supervisores y el WhatsApp de contacto faltan: enlazan a su pantalla y vuelven a la campaña con seleccion=1', async ({ page }) => {
    const api = apiConfigurada();
    api.contacto = { whatsapp: null };
    await conSeleccion(page, api, campanaFalsa({ supervisores: [] }));

    await expect(fila(page, 'Selección guardada')).toContainText('Listo');
    await expect(fila(page, 'Mensaje de cada segmento')).toContainText('Listo');
    const supervisores = fila(page, 'Supervisores');
    await expect(supervisores).toContainText('Falta');
    await expectEnlace(supervisores.getByRole('link', { name: 'Ir a Supervisores', exact: true }), '/supervisores');
    const whatsapp = fila(page, 'WhatsApp de contacto');
    await expect(whatsapp).toContainText('Falta');
    await expectEnlace(whatsapp.getByRole('link', { name: 'Ir a Datos de contacto', exact: true }), '/contacto');
  });

  test('sin la definición por defecto, «Definición de columnas» dice Falta, con un enlace que vuelve con la selección', async ({ page }) => {
    const api = apiConfigurada();
    api.configuracion.definicion_defecto_id = null;
    await conSeleccion(page, api, campanaFalsa(), false);

    const definicion = fila(page, 'Definición de columnas');
    await expect(definicion).toContainText('Falta');
    await expect.poll(async () => destinoDe(await definicion.getByRole('link').first().getAttribute('href')).searchParams.get('volver') ?? '').toContain('seleccion=1');
  });
});

// ---- Criterio 15 -----------------------------------------------------------------

test.describe('criterio 15: el bloque y su fila salen solo si un mensaje que entra lleva [whatsapp]', () => {
  test('con un mensaje de segmento que lleva el enlace, el bloque se ve y sale la fila «WhatsApp de contacto»', async ({ page }) => {
    await conSeleccion(page);

    await expect(bloque(page)).toBeVisible();
    await expect(fila(page, 'WhatsApp de contacto')).toHaveCount(1);
  });

  test('si ningún mensaje que entra lleva el enlace, no sale ni el bloque ni la fila', async ({ page }) => {
    await conSeleccion(page, apiConfigurada(), campanaFalsa({ sinEnlace: [101, 102, 103] }));

    await expect(bloque(page)).toBeHidden();
    await expect(fila(page, 'WhatsApp de contacto')).toHaveCount(0);
  });

  test('un segmento sin productos no cuenta: su mensaje con el enlace no saca el bloque', async ({ page }) => {
    // Solo «preventiva» tiene productos: su mensaje (101) no lleva el enlace; «1_a_8» lo lleva (102) pero no hace campaña.
    await conSeleccion(page, apiConfigurada(), campanaFalsa({ sinEnlace: [101], conProductos: ['preventiva'] }));

    await expect(bloque(page)).toBeHidden();
  });

  test('en global, el bloque sigue al mensaje global que se elige', async ({ page }) => {
    await conSeleccion(page, apiConfigurada(), campanaFalsa({ sinEnlace: [101] }));
    await page.getByRole('button', { name: 'Global' }).click();
    await page.locator('#wm-mensaje-global').selectOption({ label: 'Preventivo' });
    await expect(bloque(page)).toBeHidden();

    await page.locator('#wm-mensaje-global').selectOption({ label: 'Tramo 2' });
    await expect(bloque(page)).toBeVisible();
  });
});

// ---- Criterio 20 -----------------------------------------------------------------

function supervisoresDe(n: number): Array<{ numero: string; procedencia: string }> {
  return Array.from({ length: n }, (_, i) => ({ numero: `5190000090${i + 1}`, procedencia: 'Sintética' }));
}

test.describe('criterio 20: «Supervisión» dice cuántos van, con 0, 1 y 3, y su enlace vuelve', () => {
  const casos = [
    { n: 3, texto: 'Van los 3 supervisores por defecto.' },
    { n: 1, texto: 'Va 1 supervisor por defecto.' },
    { n: 0, texto: SIN_SUPERVISORES },
  ];

  for (const { n, texto } of casos) {
    test(`con ${n} supervisor${n === 1 ? '' : 'es'}, la línea dice lo que va`, async ({ page }) => {
      await conSeleccion(page, apiConfigurada(), campanaFalsa({ supervisores: supervisoresDe(n) }));

      const seccion = page.locator('#wm-sec-supervision');
      await expect(seccion).toContainText(texto);
      await expectEnlace(seccion.getByRole('link', { name: 'Editar en Supervisores', exact: true }), '/supervisores');
    });
  }
});

// ---- Criterio 26 -----------------------------------------------------------------

test.describe('criterio 26: cambiar de idioma repinta todo sin anunciar, y conserva lo elegido y la excepción', () => {
  test('el idioma cambia los títulos y no añade anuncio; la selección y el número propio siguen', async ({ page }) => {
    await conSeleccion(page);
    await page.locator('[data-wc-alternar]').click();
    await page.locator('#wm-whatsapp-numero').fill(NUMERO_PROPIO);
    await expect(page.locator('[data-campana]')).toContainText(NUMERO_PROPIO);
    const antes = (await anuncios(page).textContent()) ?? '';

    await cambiarIdioma(page, 'en');

    await expectTitulos(page, TITULOS.en);
    await expect(page.locator('#wm-whatsapp-numero')).toHaveValue(NUMERO_PROPIO);
    // Ajuste de fase 2: la etiqueta del select se traduce al cambiar de idioma; se ubica por la opción que contiene.
    await expect(page.locator('option:checked', { hasText: SELECCION_NOMBRE })).toHaveCount(1);
    // Ajuste de fase 2: «sin anunciar» es que la región no reciba texto nuevo: queda vacía o con lo que ya decía.
    const despues = ((await anuncios(page).textContent()) ?? '').trim();
    expect(despues === '' || despues === antes.trim(), `texto nuevo en la región al cambiar de idioma: «${despues}»`).toBe(true);
  });
});

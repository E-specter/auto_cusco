/**
 * Criterios 21, 22, 24 y 25 de W-1, en el navegador: la barra de creación de `/whatsmkt/campana`. El motivo y «Crear» a la
 * vista, la barra fija solo en escritorio y sin tapar el campo enfocado, el error de creación encima de los paneles con el
 * foco y el campo que se conserva, el aviso «Sin productos» separado de lo de alrededor, y axe sin violaciones en claro y
 * oscuro, a 360 y 1280 px, en los estados de la pantalla.
 *
 * Escrito desde el corte `docs/modulos/whatsmkt/cortes/W-1.md`. Los datos son sintéticos (900000xxx). La barra es
 * `[data-barra]`, el motivo `#wm-crear-motivo` y el error `[data-crear-error]`.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt, type CampanaFalsa } from './api-falsa-whatsmkt-campana';
import { montarSeleccion } from './apoyo-seleccion';
import { fijarApariencia } from './ux2-apoyo';

const RUTA = '/whatsmkt/campana';
const SELECCION_NOMBRE = 'Preventiva top 1000';
const NUMERO_PROPIO = '900000777';
const INVALIDO = '800000000';
const ESCRITORIO = 1280;
const TABLET = 768;
const MOVIL = 360;
const ALTO = 900;
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

function apiConfigurada(): ApiFalsaWhatsmkt {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = 11;
  api.segmentos[0].texto_guardado_id = 101;
  api.segmentos[1].texto_guardado_id = 102;
  return api;
}

interface Apertura {
  ancho: number;
  tema?: 'light' | 'dark';
  api?: ApiFalsaWhatsmkt;
  campana?: CampanaFalsa;
  conSeleccion?: boolean;
}

/** La pantalla a un ancho y tema dados, con la página cargada, y opcionalmente con la selección elegida. */
async function abrir(page: Page, { ancho, tema = 'light', api = apiConfigurada(), campana = campanaFalsa(), conSeleccion = true }: Apertura): Promise<void> {
  await fijarApariencia(page, { theme: tema, language: 'es' });
  await montarApiWhatsmkt(page, api);
  await montarCampanaWhatsmkt(page, campana);
  await montarSeleccion(page);
  await page.setViewportSize({ width: ancho, height: ALTO });
  await page.goto(RUTA);
  await expect(page.locator('h1')).toBeVisible();
  expect(await page.evaluate(() => window.innerWidth)).toBe(ancho);
  if (conSeleccion) {
    await page.getByLabel('Selección guardada').selectOption({ label: SELECCION_NOMBRE });
    // Ajuste de fase 2: la espera es la fila «Selección guardada» en Listo, no [data-resumen] (que solo sale con cargas).
    await expect(page.locator('[data-antes-de-crear] li').filter({ hasText: 'Selección guardada' })).toContainText('Listo');
  }
}

/** Marca el primer horario: sin él «Crear» queda apagado por `sin_horario`, y no por el número que prueba cada caso. */
const elegirHorario = (page: Page) => page.locator('[data-franja="horario_1"]').check();

const barra = (page: Page) => page.locator('[data-barra]');
const crear = (page: Page) => page.locator('[data-crear]');
const motivo = (page: Page) => page.locator('#wm-crear-motivo');

/** La caja de un locator dentro del viewport, en píxeles de la ventana. */
async function caja(locator: Locator) {
  const c = await locator.boundingBox();
  if (!c) throw new Error('El elemento no tiene caja');
  return c;
}

/** Dos cajas se cortan si comparten algún píxel. */
const seCortan = (a: { x: number; y: number; width: number; height: number }, b: { x: number; y: number; width: number; height: number }) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// ---- Criterio 21 -----------------------------------------------------------------

test.describe('criterio 21: la barra deja a la vista el motivo y «Crear»', () => {
  for (const ancho of [TABLET, ESCRITORIO]) {
    test(`a ${ancho} px, el motivo y «Crear» caen dentro de la ventana`, async ({ page }) => {
      await abrir(page, { ancho });

      const b = await caja(barra(page));
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(ALTO);
      await expect(motivo(page)).toBeVisible();
      await expect(crear(page)).toBeVisible();
    });
  }

  // Ajuste de fase 2: la regla común (docs/interfaz-comun.md §3.3 y ui.css) dice `position: sticky` a 48rem o más, no `fixed`.
  test('a escritorio la barra se pega al pie (sticky), y a 360 px no', async ({ page }) => {
    await abrir(page, { ancho: ESCRITORIO });
    expect(await barra(page).evaluate((el) => getComputedStyle(el).position)).toBe('sticky');

    await page.setViewportSize({ width: MOVIL, height: ALTO });
    await expect.poll(() => barra(page).evaluate((el) => getComputedStyle(el).position)).not.toBe('sticky');
  });

  test('a escritorio, la barra fija no tapa el campo del WhatsApp enfocado', async ({ page }) => {
    await abrir(page, { ancho: ESCRITORIO });
    await page.locator('[data-wc-alternar]').click();
    await page.locator('#wm-whatsapp-numero').focus();

    const campo = await caja(page.locator('#wm-whatsapp-numero'));
    const fijo = await caja(barra(page));
    expect(seCortan(campo, fijo)).toBe(false);
  });

  test('«Crear» enlaza el motivo por aria-describedby', async ({ page }) => {
    await abrir(page, { ancho: ESCRITORIO, campana: campanaFalsa({ conProductos: [] }) });

    const id = await motivo(page).getAttribute('id');
    await expect(crear(page)).toHaveAttribute('aria-describedby', new RegExp(`(^|\\s)${id}(\\s|$)`));
  });

  test('sin productos o con una previsualización fallida, el motivo no queda vacío', async ({ page }) => {
    await abrir(page, { ancho: ESCRITORIO, campana: campanaFalsa({ conProductos: [] }) });

    await expect(motivo(page)).not.toHaveText('');
    await expect(crear(page)).toBeDisabled();
  });
});

// ---- Criterio 22 -----------------------------------------------------------------

test.describe('criterio 22: un error de creación sale encima de los paneles, con el foco, y conserva lo escrito', () => {
  test('el error sale arriba de los paneles, recibe el foco, y el número propio sigue escrito', async ({ page }) => {
    await abrir(page, {
      ancho: ESCRITORIO,
      campana: campanaFalsa({ respuestasCrear: [{ estado: 500, cuerpo: {} }] }),
    });
    await page.locator('[data-wc-alternar]').click();
    await page.locator('#wm-whatsapp-numero').fill(NUMERO_PROPIO);
    await elegirHorario(page);

    await crear(page).click();

    const error = page.locator('[data-crear-error]');
    await expect(error).toBeVisible();
    const arriba = await caja(error);
    const paneles = await caja(page.locator('#wm-sec-base'));
    expect(arriba.y).toBeLessThan(paneles.y);
    expect(await page.evaluate(() => document.querySelector('[data-crear-error]')?.contains(document.activeElement) ?? false)).toBe(true);
    await expect(page.locator('#wm-whatsapp-numero')).toHaveValue(NUMERO_PROPIO);
  });

  test('tras crear con éxito, la barra se oculta y sale «Para subir a WhatsMKT»', async ({ page }) => {
    await abrir(page, { ancho: ESCRITORIO });
    await page.locator('[data-wc-alternar]').click();
    await page.locator('#wm-whatsapp-numero').fill(NUMERO_PROPIO);
    await elegirHorario(page);

    await crear(page).click();

    await expect(barra(page)).toBeHidden();
    await expect(page.getByText('Para subir a WhatsMKT', { exact: true })).toBeVisible();
  });
});

// ---- Criterio 24 -----------------------------------------------------------------

test.describe('criterio 24: el aviso «Sin productos» queda separado de lo de alrededor', () => {
  test('hay al menos 4 px entre el aviso y el bloque de arriba y el de abajo', async ({ page }) => {
    await abrir(page, { ancho: ESCRITORIO, campana: campanaFalsa({ conProductos: [] }) });

    const aviso = page.getByText('Sin productos en esta selección', { exact: false }).first();
    await expect(aviso).toBeVisible();
    const huecos = await aviso.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const arriba = el.previousElementSibling?.getBoundingClientRect();
      const abajo = el.nextElementSibling?.getBoundingClientRect();
      return { arriba: arriba ? r.top - arriba.bottom : null, abajo: abajo ? abajo.top - r.bottom : null };
    });

    expect(huecos.arriba).not.toBeNull();
    expect(huecos.abajo).not.toBeNull();
    expect(huecos.arriba as number).toBeGreaterThanOrEqual(4);
    expect(huecos.abajo as number).toBeGreaterThanOrEqual(4);
  });
});

// ---- Criterio 25 -----------------------------------------------------------------

interface Estado {
  nombre: string;
  preparar: (page: Page) => Promise<void>;
}

/** Los cuatro estados de la pantalla que axe revisa: sin selección, con un requisito que falta, con el campo abierto y con error, y todo listo. */
const ESTADOS: Estado[] = [
  {
    nombre: 'sin selección',
    preparar: async () => undefined,
  },
  {
    nombre: 'con un requisito que falta',
    preparar: async (page) => {
      await page.getByLabel('Selección guardada').selectOption({ label: SELECCION_NOMBRE });
      await expect(page.locator('[data-antes-de-crear] li').filter({ hasText: 'WhatsApp de contacto' })).toContainText('Falta');
    },
  },
  {
    nombre: 'con el campo abierto y un número inválido',
    preparar: async (page) => {
      await page.locator('[data-wc-alternar]').click();
      await page.locator('#wm-whatsapp-numero').fill(INVALIDO);
      await page.locator('#wm-whatsapp-numero').blur();
      await expect(page.locator('[data-whatsapp-campana] [role="alert"]')).toBeVisible();
    },
  },
  {
    nombre: 'todo listo',
    preparar: async (page) => {
      await page.locator('[data-wc-alternar]').click();
      await page.locator('#wm-whatsapp-numero').fill(NUMERO_PROPIO);
      await elegirHorario(page);
      await expect(crear(page)).toBeEnabled();
    },
  },
];

const AXE_TEMAS = ['light', 'dark'] as const;

test.describe('criterio 25: axe sin violaciones en claro y oscuro, a 360 y 1280 px, en cada estado', () => {
  for (const tema of AXE_TEMAS) {
    for (const ancho of [MOVIL, ESCRITORIO]) {
      for (const estado of ESTADOS) {
        test(`${estado.nombre}, ${tema}, ${ancho} px`, async ({ page }) => {
          await abrir(page, { ancho, tema, conSeleccion: estado.nombre !== 'sin selección' });
          await estado.preparar(page);

          const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();

          expect(resultado.violations).toEqual([]);
        });
      }
    }
  }

  test('a 360 px no hay desborde horizontal en el estado con todo listo', async ({ page }) => {
    await abrir(page, { ancho: MOVIL });
    await ESTADOS[3].preparar(page);

    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(desborde).toBeLessThanOrEqual(0);
  });
});

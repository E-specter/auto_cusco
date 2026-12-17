/**
 * T-WM-F13, «el lote es una campaña» (docs/whatsmkt-interfaz.md §15), end to end against an intercepted API: the preview of a lot where segments
 * with the same message come out as one campaign, the supervisors only in the first, the card of the lot and the tracking (list, filter and
 * detail). The lot of the fake is the one of §15.6: Preventiva and 31 a 60 días (the same text in two saved texts), 1 a 8 días alone, and
 * 61 a 90 and 91 a 120 días (a copy). Every text and number is invented.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt, texto, type CampanaFalsa } from './api-falsa-whatsmkt-campana';
import { conLoteUnido, montarSeguimientoWhatsmkt, seguimientoFalso } from './api-falsa-whatsmkt-seguimiento';
import { montarSeleccion } from './apoyo-seleccion';

const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const DEFINICION_WHATSMKT = 11;
const PREVENTIVO = 101;
const TRAMO_2 = 102;
const OFERTA = 103;
const PREVENTIVO_COPIA = 104;
const OFERTA_COPIA = 105;
/** The saved text each range of the lot uses: 31 a 60 and 91 a 120 use the copy of the text of the range before. */
const TEXTO_POR_RANGO: Record<string, number> = {
  preventiva: PREVENTIVO,
  '1_a_8': TRAMO_2,
  '31_a_60': PREVENTIVO_COPIA,
  '61_a_90': OFERTA,
  '91_a_120': OFERTA_COPIA,
};

const SEGUNDA = 1;
const TERCERA = 2;
const CAMPO_TELEFONOS = 4;
const COLUMNA_SEGMENTO = 3;
const CAMPANA_UNIDA = 41;
const CAMPANA_SEGUNDA = 42;
const CAMPANA_TERCERA = 43;
const CAMPANA_DE_ANTES = 38;
const CAMPANA_31_A_60 = 35;
const LARGO_DE_PREFIJO = 30;
const LARGO_RECORTE_HTML = 160;
const ALTO = 900;
const ESCRITORIO = 1280;
const MOVIL = 360;
const ANCHO_ESCRITORIO = { width: ESCRITORIO, height: ALTO };
const ANCHO_MOVIL = { width: MOVIL, height: ALTO };

/** The segments own their message, as the configuration leaves them. */
function apiDelLote(): ApiFalsaWhatsmkt {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = DEFINICION_WHATSMKT;
  // The WhatsApp every channel shares: a message with the link needs one to be created (W-1).
  api.contacto.whatsapp = '900000123';
  api.segmentos = api.segmentos.map((segmento) => ({ ...segmento, texto_guardado_id: TEXTO_POR_RANGO[segmento.clave] ?? segmento.texto_guardado_id }));
  return api;
}

const campanaDelLote = (parcial: Partial<CampanaFalsa> = {}): CampanaFalsa =>
  campanaFalsa({
    textos: [
      texto(PREVENTIVO, 'Preventivo'),
      texto(TRAMO_2, 'Tramo 2'),
      texto(OFERTA, 'Oferta de octubre'),
      texto(PREVENTIVO_COPIA, 'Preventivo copia'),
      texto(OFERTA_COPIA, 'Oferta copia'),
    ],
    mismoTexto: [
      [PREVENTIVO, PREVENTIVO_COPIA],
      [OFERTA, OFERTA_COPIA],
    ],
    conProductos: ['preventiva', '1_a_8', '31_a_60', '61_a_90', '91_a_120'],
    ...parcial,
  });

async function enIdioma(page: Page, idioma: 'es' | 'en', tema: 'light' | 'dark' = 'light'): Promise<void> {
  await page.addInitScript(([elegido, claro]) => localStorage.setItem('app:appearance', JSON.stringify({ theme: claro, language: elegido })), [idioma, tema] as const);
}

async function conPrevia(page: Page, campana = campanaDelLote(), idioma: 'es' | 'en' = 'es'): Promise<CampanaFalsa> {
  await montarApiWhatsmkt(page, apiDelLote());
  await montarCampanaWhatsmkt(page, campana);
  await montarSeleccion(page);
  await page.goto('/whatsmkt/campana');
  await page.getByLabel(idioma === 'es' ? 'Selección guardada' : 'Saved selection').selectOption({ label: 'Preventiva top 1000' });
  await expect(page.locator('[data-campana]')).toBeVisible();
  return campana;
}

const botones = (page: Page) => page.locator('[data-campanas] button');
const unidos = (page: Page) => page.locator('[data-segmentos-unidos]');
const soloPrimera = (page: Page) => page.locator('[data-supervision-solo-primera]');
const ficha = (page: Page) => page.locator('#wm-sec-ficha');
const cifraDeSupervision = (page: Page) => page.locator('[data-cifras] .stat').filter({ hasText: 'Supervisión' });

async function crearLote(page: Page): Promise<void> {
  await page.locator('[data-franja="horario_1"]').check();
  await expect(page.locator('[data-crear]')).toBeEnabled();
  await page.locator('[data-crear]').click();
  await expect(ficha(page)).toBeVisible();
}

test.describe('la previsualización de un lote con campañas unidas', () => {
  test('el .segmented va en el orden del primer rango, con la etiqueta de cada campaña y sus filas', async ({ page }) => {
    await conPrevia(page);

    await expect(botones(page)).toHaveText(['Preventiva y 31 a 60 días (725)', '1 a 8 días (480)', '61 a 90 y 91 a 120 días (240)']);
    await expect(page.locator('[data-resumen]')).toContainText('Se creará una campaña con 3 cargas');
  });

  test('la unida dice por qué se unió, nombra todos sus segmentos y lleva los supervisores', async ({ page }) => {
    await conPrevia(page);

    await expect(unidos(page)).toHaveText('Una sola carga para Preventiva y 31 a 60 días: usan el mismo mensaje.');
    await expect(page.locator('[data-nombre-rotulo]')).toHaveText('Nombre de la carga Preventiva y 31 a 60 días:');
    await expect(page.locator('[data-nombre-resultante]')).toHaveText('CUZCO_Vencida (Preventiva y 31 a 60 días) whatsapp 2026.09.13');
    await expect(cifraDeSupervision(page)).toContainText('2');
    await expect(soloPrimera(page)).toBeHidden();
  });

  test('las exclusiones de la unida suman la columna «Segmento» después de «Pagaré», con el segmento de cada producto', async ({ page }) => {
    await conPrevia(page);

    await expect(page.locator('[data-exclusiones] thead th')).toHaveText(['Pagaré', 'Segmento', 'Motivo', 'Detalle']);
    const segmentos = page.locator('[data-exclusiones] tbody tr td:nth-child(2)');
    await expect(segmentos.first()).toHaveText('Preventiva');
    await expect(segmentos.nth(1)).toHaveText('31 a 60 días');
  });

  test('la segunda campaña no lleva supervisores y lo dice; con un solo segmento no hay hint de unión ni columna «Segmento»', async ({ page }) => {
    await conPrevia(page);

    await botones(page).nth(SEGUNDA).click();

    await expect(unidos(page)).toBeHidden();
    await expect(soloPrimera(page)).toHaveText('Sin supervisores: en una campaña van solo en la primera carga, para que cada supervisor reciba un solo mensaje.');
    await expect(cifraDeSupervision(page)).toContainText('0');
    await expect(page.locator('[data-nombre-resultante]')).toHaveText('CUZCO_Vencida (1 a 8 días) whatsapp 2026.09.13');
    await expect(page.locator('[data-exclusiones] thead th')).toHaveText(['Pagaré', 'Motivo', 'Detalle']);
    // Her file has no supervision rows.
    await expect(page.locator('[data-muestra] tbody tr .tag')).toHaveCount(0);
  });

  test('la tercera es otra unida: su hint y su aviso de supervisores', async ({ page }) => {
    await conPrevia(page);

    await botones(page).nth(TERCERA).click();

    await expect(unidos(page)).toHaveText('Una sola carga para 61 a 90 y 91 a 120 días: usan el mismo mensaje.');
    await expect(soloPrimera(page)).toBeVisible();
    await expect(page.locator('[data-exclusiones] thead th')).toHaveText(['Pagaré', 'Segmento', 'Motivo', 'Detalle']);
  });

  test('en inglés la etiqueta se enumera con la lengua de la pantalla, y el nombre sigue en español', async ({ page }) => {
    await enIdioma(page, 'en');
    await conPrevia(page, campanaDelLote(), 'en');

    await expect(botones(page)).toHaveText(['Preventive and 31 to 60 days (725)', '1 to 8 days (480)', '61 to 90 and 91 to 120 days (240)']);
    await expect(unidos(page)).toHaveText('A single load for Preventive and 31 to 60 days: they use the same message.');
    await expect(page.locator('[data-nombre-rotulo]')).toHaveText('Load name Preventive and 31 to 60 days:');
    await expect(page.locator('[data-nombre-resultante]')).toHaveText('CUZCO_Vencida (Preventiva y 31 a 60 días) whatsapp 2026.09.13');
    await botones(page).nth(SEGUNDA).click();
    await expect(soloPrimera(page)).toHaveText('No supervisors: in a campaign they only go in the first load, so each supervisor gets a single message.');
  });

  test('cinco rangos en una campaña con una plantilla larga pasan de 75 caracteres: el nombre largo se dice y no se recorta', async ({ page }) => {
    await conPrevia(page, campanaDelLote({ mismoTexto: [[PREVENTIVO, TRAMO_2, OFERTA, PREVENTIVO_COPIA, OFERTA_COPIA]] }));

    await page.locator('#wm-plantilla').fill(`${'a'.repeat(LARGO_DE_PREFIJO)}{segmento}`);

    await expect(page.locator('[data-nombre-resultante]')).toHaveText(`${'a'.repeat(LARGO_DE_PREFIJO)}Preventiva, 1 a 8, 31 a 60, 61 a 90 y 91 a 120 días`);
    await expect(page.locator('[data-contador]')).toHaveText('81 / 75');
    await expect(page.locator('[data-problemas-lista] li').filter({ hasText: 'El nombre tiene 81 caracteres: el máximo es 75.' })).toHaveCount(1);
  });

  test('el prefijo de un problema de la unida nombra todos sus segmentos', async ({ page }) => {
    await conPrevia(page, campanaDelLote({ problemasExtra: [{ codigo: 'sin_whatsapp', detalle: 'Sin WhatsApp', segmento: '61_a_90', parametros: {} }] }));

    await expect(page.locator('[data-problemas-lista] li').filter({ hasText: '61 a 90 y 91 a 120 días · ' })).toHaveCount(1);
  });

  test('el mensaje deshabilitado de un segmento unido lleva su etiqueta, y «Ir al campo» va al select de su fila y no al primero de la unida', async ({ page }) => {
    const base = campanaDelLote();
    await conPrevia(
      page,
      campanaDelLote({ textos: base.textos.map((t) => (t.id === PREVENTIVO_COPIA ? { ...t, deshabilitado_en: '2026-10-12T10:00:00-05:00' } : t)) }),
    );

    const problema = page.locator('[data-problemas-lista] li').filter({ hasText: '31 a 60 días · El mensaje elegido está deshabilitado' });
    await expect(problema).toHaveCount(1);
    await problema.getByRole('button', { name: 'Ir al campo' }).click();

    await expect(page.locator('#wm-mensaje-31_a_60')).toBeFocused();
    await expect(page.locator('#wm-mensaje-preventiva')).not.toBeFocused();
  });

  test('un segmento que se une a otro no avisa «sin productos»: tiene campaña', async ({ page }) => {
    await conPrevia(page);

    await expect(page.locator('#wm-mensaje-31_a_60').locator('xpath=ancestor::tr').locator('[data-sin-productos]')).toBeHidden();
  });
});

test.describe('crear el lote unido', () => {
  test('el POST nombra la campaña por su primer segmento y conserva el mensaje de los otros; la ficha dice lo mismo que la previsualización', async ({ page }) => {
    const campana = await conPrevia(page);

    await crearLote(page);

    expect(Object.keys(campana.creaciones[0].nombres ?? {})).toEqual(['preventiva', '1_a_8', '61_a_90']);
    expect(campana.creaciones[0].mensajes).toMatchObject({
      preventiva: { texto_guardado_id: PREVENTIVO, version: 1 },
      '31_a_60': { texto_guardado_id: PREVENTIVO_COPIA },
      '91_a_120': { texto_guardado_id: OFERTA_COPIA },
    });
    await expect(ficha(page).locator('[data-ficha-campanas] button')).toHaveText(['Preventiva y 31 a 60 días', '1 a 8 días', '61 a 90 y 91 a 120 días']);
    await expect(ficha(page).locator('[data-ficha-unidos]')).toHaveText('Una sola carga para Preventiva y 31 a 60 días: usan el mismo mensaje.');
    // It is of the campaign chosen: under the selector and before «1. Descarga los archivos» (§15.4), not up with the notice of the lot.
    const alto = async (selector: string): Promise<number> => (await ficha(page).locator(selector).boundingBox())!.y;
    expect(await alto('[data-ficha-unidos]')).toBeGreaterThan(await alto('[data-ficha-campanas]'));
    expect(await alto('[data-ficha-unidos]')).toBeLessThan(await alto('.wm-pasos'));
    const telefonos = ficha(page).locator('.wm-ficha__dato').nth(CAMPO_TELEFONOS).locator('.wm-ficha__valor');
    await expect(telefonos).toHaveText('725');

    await ficha(page).locator('[data-ficha-campanas] button').nth(SEGUNDA).click();

    await expect(ficha(page).locator('[data-ficha-unidos]')).toBeHidden();
    await expect(telefonos).toHaveText('480');
    await expect(ficha(page).locator('.wm-ficha__dato').first().locator('.wm-ficha__valor')).toContainText('CUZCO_Vencida (1 a 8 días)');
  });
});

test.describe('el seguimiento de un lote unido', () => {
  async function abrir(page: Page, busqueda = ''): Promise<void> {
    await montarApiWhatsmkt(page, apiWhatsmkt());
    await montarSeguimientoWhatsmkt(page, conLoteUnido(seguimientoFalso()));
    await page.goto(`/whatsmkt/seguimiento${busqueda}`);
    await expect(page.locator('[data-vista="activas"]')).toContainText('Activas (');
  }
  const ids = async (page: Page) => await page.locator('[data-tabla] tbody tr').evaluateAll((filas) => filas.map((fila) => Number((fila as HTMLElement).dataset.campana)));
  const segmentoDeFila = (page: Page, id: number) => page.locator(`tr[data-campana="${id}"] td`).nth(COLUMNA_SEGMENTO);

  test('la columna «Segmento» lleva la etiqueta entera de la campaña', async ({ page }) => {
    await abrir(page);

    await expect(segmentoDeFila(page, CAMPANA_UNIDA)).toHaveText('Preventiva y 31 a 60 días');
    await expect(segmentoDeFila(page, CAMPANA_TERCERA)).toHaveText('61 a 90 y 91 a 120 días');
    await expect(segmentoDeFila(page, CAMPANA_SEGUNDA)).toHaveText('1 a 8 días');
  });

  test('el filtro tiene una opción por segmento, sin combinaciones, y «91 a 120 días» encuentra la campaña unida', async ({ page }) => {
    await abrir(page);
    const opciones = await page.locator('#wm-seg-segmento option').allTextContents();

    expect(opciones.filter((o) => o === '91 a 120 días'), 'una opción «91 a 120 días»').toHaveLength(1);
    expect(opciones.filter((o) => o === '61 a 90 días'), 'una opción «61 a 90 días»').toHaveLength(1);
    expect(opciones.filter((o) => o.includes(' y ')), 'ninguna combinación').toEqual([]);
    await page.locator('#wm-seg-segmento').selectOption('91_a_120');
    expect(await ids(page)).toEqual([CAMPANA_TERCERA]);
    await page.locator('#wm-seg-segmento').selectOption('31_a_60');
    // 35 is a 31 a 60 días of its own; 41 holds it with Preventiva.
    expect(await ids(page)).toEqual([CAMPANA_UNIDA, CAMPANA_31_A_60]);
  });

  test('el detalle de la unida dice todos sus segmentos, lleva la columna «Segmento» y no avisa de supervisores', async ({ page }) => {
    await abrir(page, `?campana=${CAMPANA_UNIDA}`);

    await expect(page.locator('[data-detalle-titulo]')).toHaveText('Carga 41 · Preventiva y 31 a 60 días · campaña 13');
    await expect(page.locator('[data-detalle-exclusiones] thead th')).toHaveText(['Pagaré', 'Segmento', 'Motivo', 'Detalle']);
    await expect(page.locator('[data-detalle-solo-primera]')).toBeHidden();
  });

  test('el detalle de la segunda sin supervisores lo dice; el de una campaña de antes no', async ({ page }) => {
    await abrir(page, `?campana=${CAMPANA_SEGUNDA}`);

    await expect(page.locator('[data-detalle-titulo]')).toHaveText('Carga 42 · 1 a 8 días · campaña 13');
    await expect(page.locator('[data-detalle-solo-primera]')).toBeVisible();
    await expect(page.locator('[data-detalle-exclusiones] thead th')).toHaveText(['Pagaré', 'Motivo', 'Detalle']);

    await page.goto(`/whatsmkt/seguimiento?campana=${CAMPANA_DE_ANTES}`);

    await expect(page.locator('[data-detalle-titulo]')).toHaveText('Carga 38 · Tramo 2 · campaña 12');
    await expect(page.locator('[data-detalle-solo-primera]')).toBeHidden();
  });
});

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, LARGO_RECORTE_HTML)}`).join(' | ')}`,
  );
  expect(resumen).toEqual([]);
}

test.describe('accesibilidad del lote unido', () => {
  // Contrast measured mid-entrance reads a half-faded paragraph as a failure: with reduced motion every screen lands in its final state.
  test.use({ reducedMotion: 'reduce' });

  (['light', 'dark'] as const).forEach((tema) =>
    ([
      ['1280', ANCHO_ESCRITORIO],
      ['360', ANCHO_MOVIL],
    ] as const).forEach(([ancho, tamano]) => {
      test(`previsualización con la unida y con la segunda, tema ${tema}, ${ancho} px`, async ({ page }) => {
        await page.setViewportSize(tamano);
        await enIdioma(page, 'es', tema);
        await conPrevia(page);
        await expect(page.locator('[data-previa]')).toHaveAttribute('data-calculando', 'false');
        await expect(unidos(page)).toBeVisible();
        await sinViolaciones(page);

        await botones(page).nth(SEGUNDA).click();
        await expect(soloPrimera(page)).toBeVisible();
        await sinViolaciones(page);
      });

      test(`ficha del lote unido, tema ${tema}, ${ancho} px`, async ({ page }) => {
        await page.setViewportSize(tamano);
        await enIdioma(page, 'es', tema);
        await conPrevia(page);
        await crearLote(page);
        await expect(ficha(page).locator('[data-ficha-unidos]')).toBeVisible();
        await sinViolaciones(page);
      });
    }),
  );
});

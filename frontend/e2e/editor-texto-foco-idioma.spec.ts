/**
 * T-HI-F30, criterios 7 a 9: al cambiar de idioma el panel de la pieza abierta se rehace y el foco que estaba dentro vuelve
 * al control equivalente (el mismo lugar del panel, con su nombre en el idioma nuevo). Fuera del panel no se mueve.
 * El cambio se hace con `click()` de JavaScript sobre el selector de idioma: así el foco no sale del panel antes del evento.
 * Todo es sintético.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

const EXPRESION = {
  nodos: [
    { tipo: 'texto', valor: 'Hola ' },
    { tipo: 'variable', nombre: 'titular', funciones: [{ nombre: 'primeros', args: [8] }] },
    { tipo: 'texto', valor: ' y ' },
    { tipo: 'variable', nombre: 'fecha_vencimiento_cuota', funciones: [] },
  ],
};

async function abrir(page: Page): Promise<void> {
  const api = apiVacia();
  api.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia())];
  await montarApi(page, api);
  await page.goto(`/pruebas/editor-texto?componente=editor&expresion=${encodeURIComponent(JSON.stringify(EXPRESION))}`);
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
}

const panel = (page: Page) => page.locator('#editor-prueba .editor-texto__panel');
// Un control de la barra: no se rehace al cambiar de idioma. (La línea y sus píldoras sí: su foco es de otro corte.)
const insertar = (page: Page) => page.locator('#editor-prueba .editor-texto__barra button').first();
const abrirPanel = async (page: Page) => {
  await page.locator('#editor-prueba [data-pieza]').first().click();
  await expect(panel(page)).toHaveCount(1);
};
const aIngles = (page: Page) => page.locator('[data-lang="en"]').evaluate((el: HTMLElement) => el.click());

/** Dónde está el foco: si cae dentro del panel, su lugar entre los controles del panel, su etiqueta y su nombre. */
const donde = (page: Page) =>
  page.evaluate(() => {
    const p = document.querySelector('#editor-prueba .editor-texto__panel');
    const a = document.activeElement as HTMLElement;
    const controles = p ? [...p.querySelectorAll<HTMLElement>('a[href], button, select, input, textarea')].filter((c) => !(c as HTMLButtonElement).disabled) : [];
    const nombre = a.getAttribute('aria-label') ?? a.textContent?.trim() ?? '';
    return { enBody: a === document.body, dentro: Boolean(p?.contains(a)), indice: controles.indexOf(a), etiqueta: a.tagName, nombre, total: controles.length };
  });

test('7: el foco en cada control del panel (botón, campo, lista) queda en el mismo lugar, con su nombre en inglés', async ({ page }) => {
  await abrir(page);
  await abrirPanel(page);
  const etiquetas = new Set<string>();
  let cambiaron = 0;
  const cuantos = await page.evaluate(
    () => document.querySelectorAll('#editor-prueba .editor-texto__panel :is(a[href], button, select, input, textarea):not([disabled])').length,
  );
  expect(cuantos).toBeGreaterThan(2);
  for (let i = 0; i < cuantos; i++) {
    await page.goto(page.url());
    await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
    await abrirPanel(page);
    await page.locator('#editor-prueba .editor-texto__panel :is(a[href], button, select, input, textarea):not([disabled])').nth(i).focus();
    const antes = await donde(page);
    etiquetas.add(antes.etiqueta);

    await aIngles(page);

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const despues = await donde(page);
    expect(despues.enBody, `control ${i} (${antes.etiqueta}): el foco no cae a body`).toBe(false);
    expect(despues.dentro).toBe(true);
    expect(despues.indice, `control ${i}: mismo lugar`).toBe(antes.indice);
    expect(despues.etiqueta).toBe(antes.etiqueta);
    // Algunos nombres vienen del catálogo de la API y no cambian con el idioma: basta con que cambie alguno.
    if (antes.nombre !== despues.nombre) cambiaron++;
  }
  expect(cambiaron, 'algún control cambia de nombre al idioma nuevo').toBeGreaterThan(0);
  expect(etiquetas.has('BUTTON')).toBe(true);
  expect(etiquetas.has('INPUT')).toBe(true);
  test.info().annotations.push({ type: 'etiquetas', description: [...etiquetas].join(',') });
});

test('8: con el foco fuera del panel (el selector de idioma, el texto) no se mueve', async ({ page }) => {
  await abrir(page);
  await abrirPanel(page);
  await page.locator('[data-lang="en"]').focus();
  await aIngles(page);
  expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.lang)).toBe('en');

  await insertar(page).focus();
  await page.locator('[data-lang="es"]').evaluate((el: HTMLElement) => el.click());
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(insertar(page)).toBeFocused();
});

test('9: sin panel abierto, cambiar de idioma no abre ninguno ni mueve el foco', async ({ page }) => {
  await abrir(page);
  await insertar(page).focus();
  await aIngles(page);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(panel(page)).toHaveCount(0);
  await expect(insertar(page)).toBeFocused();
});

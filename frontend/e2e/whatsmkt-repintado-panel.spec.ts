/**
 * T-WM-B16, criterio 25: a repaint of the pills (macros, language or definition changed) while the focus is inside the panel of a pill
 * happens at once, and the focus stays on the same control (T-HI-F24 gives it back). What is typed in a parameter field survives it.
 * The repaint is the one the page asks when the examples of the default definition arrive (the second of its two reads): the spec holds
 * that answer while it opens the panel, and lets it go with the focus inside. (`languagechange` would not do: the editor rebuilds its
 * panel on its own and drops the focus, which is not what is asked here.) Every text is invented.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiWhatsmkt, montarApiWhatsmkt } from './api-falsa-whatsmkt';
import { mensajesFalsos, montarMensajesWhatsmkt } from './api-falsa-whatsmkt-mensajes';

const editor = (page: Page) => page.locator('#wm-msg-segmento-editor');
const panel = (page: Page) => editor(page).locator('[data-panel-hueco]');
const aviso = (page: Page) => editor(page).locator('[data-aviso]');

/** Opens the panel of «Titular» with a function that has a parameter; returns what lets go of the examples, and so repaints the pills. */
async function abrirConParametro(page: Page): Promise<() => void> {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = 11;
  api.segmentos[0].texto_guardado_id = 101;
  api.segmentos[1].texto_guardado_id = 102;
  await montarApiWhatsmkt(page, api);
  await montarMensajesWhatsmkt(page, mensajesFalsos(), api);
  let soltar: () => void = () => undefined;
  const espera = new Promise<void>((resolver) => (soltar = resolver));
  await page.route(
    (url) => url.pathname === '/api/texto-enriquecido/previsualizacion',
    async (route) => {
      if ((route.request().postData() ?? '').includes('ejemplos_por_segmento')) await espera;
      await route.fallback();
    },
  );
  await page.goto('/whatsmkt/configuracion');
  await expect(page.locator('#wm-mensajes-segmento')).toHaveAttribute('data-montado', 'true');
  await expect(editor(page).locator('[data-tramo="2"]')).toHaveValue(/tu cuota vence el/);
  await editor(page).locator('[data-linea]').getByRole('button', { name: /^Titular, macro 1\./ }).click();
  await editor(page).getByRole('button', { name: 'Agregar función', exact: true }).click();
  await editor(page).getByRole('option').filter({ hasText: 'Primeros caracteres' }).click();
  await expect(panel(page).locator('input').first()).toBeVisible();
  return soltar;
}

/** Marks the control that has the focus: once the panel is rebuilt, the focused control is another node and the mark is gone. */
const marcar = (page: Page) => page.evaluate(() => ((document.activeElement as HTMLElement & { marca?: boolean }).marca = true));

const marcado = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement & { marca?: boolean }).marca === true);

const campoDelParametro = (page: Page) => panel(page).locator('input').first();
const botonQuitar = (page: Page) => panel(page).getByRole('button', { name: 'Quitar variable', exact: true });
const cambiosDelAviso = (page: Page) => page.evaluate(() => (window as unknown as { cambiosDelAviso: number }).cambiosDelAviso);

test.describe('repintado con el foco en el panel de una píldora', () => {
  for (const [nombre, control] of [
    ['el campo de un parámetro', campoDelParametro],
    ['un botón', botonQuitar],
  ] as const) {
    test(`repinta en el momento y el foco queda en el mismo control: ${nombre}`, async ({ page }) => {
      const soltar = await abrirConParametro(page);
      await control(page).focus();
      await marcar(page);

      soltar();

      // The panel was rebuilt now, not when the focus leaves: the control is another node, and the focus is on it.
      await expect.poll(() => marcado(page)).toBe(false);
      await expect(control(page)).toBeFocused();
    });
  }

  test('un repintado en medio del parámetro no pierde ni mueve lo escrito, y el aviso se dice una sola vez al salir', async ({ page }) => {
    const soltar = await abrirConParametro(page);
    await campoDelParametro(page).fill('');
    await page.keyboard.type('12');
    await expect(aviso(page)).not.toHaveText('');
    await aviso(page).evaluate((el) => {
      const w = window as unknown as { cambiosDelAviso: number };
      w.cambiosDelAviso = 0;
      new MutationObserver(() => (w.cambiosDelAviso += 1)).observe(el, { childList: true, characterData: true, subtree: true });
    });
    await marcar(page);

    soltar();
    await expect.poll(() => marcado(page)).toBe(false);
    await page.keyboard.type('34');

    await expect(campoDelParametro(page)).toHaveValue('1234');
    await expect(campoDelParametro(page)).toBeFocused();
    expect(await cambiosDelAviso(page), 'el aviso no se dice mientras se escribe').toBe(0);

    await campoDelParametro(page).blur();
    await expect.poll(() => cambiosDelAviso(page)).toBe(1);
    await page.waitForTimeout(300);
    expect(await cambiosDelAviso(page), 'y no se repite').toBe(1);
  });
});

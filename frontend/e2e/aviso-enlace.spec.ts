/**
 * T-HI-F30, criterios 1 a 5: un enlace dentro de un aviso toma el color del aviso y va subrayado (`ui.css`, `.notice a:not(.btn)`).
 * Se inyectan los cuatro tonos sobre una página cualquiera: la regla es de la hoja compartida, no de una pantalla.
 * Todo es sintético.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

const TONOS = ['info', 'warning', 'danger', 'success'] as const;
const TEMAS = ['light', 'dark'] as const;
/** AA para texto normal (WCAG 1.4.3). */
const MINIMO_AA = 4.5;
const MIDE = 255;

/** Un aviso por tono, cada uno con un enlace y un enlace con forma de botón; más un enlace suelto fuera de todo aviso. */
async function inyectar(page: Page): Promise<void> {
  await page.evaluate((tonos) => {
    const caja = document.createElement('div');
    caja.id = 'sonda-avisos';
    caja.innerHTML =
      tonos
        .map(
          (t) =>
            `<div class="notice notice--${t}" data-tono="${t}"><p>Texto <a href="#x" data-enlace>un enlace</a> y <a href="#y" class="btn btn--secondary" data-boton>Volver a Datos</a></p></div>`,
        )
        .join('') + '<p><a href="#z" data-suelto>enlace suelto</a> <a href="#w" class="btn btn--secondary" data-boton-suelto>Volver</a></p>';
    document.body.append(caja);
  }, [...TONOS]);
}

async function abrir(page: Page, tema: (typeof TEMAS)[number]): Promise<void> {
  await page.addInitScript((elegido) => {
    localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
  }, tema);
  const api = apiVacia();
  api.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia())];
  await montarApi(page, api);
  await page.goto('/pruebas/editor-texto?componente=editor');
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
  await inyectar(page);
}

/** Lo que el navegador calcula de un nodo: color y fondo en rgb (por un lienzo, que normaliza oklch y color-mix) y subrayado. */
const estilo = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((el) => {
    const rgb = (css: string): number[] => {
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      c.clearRect(0, 0, 1, 1);
      c.fillStyle = css;
      c.fillRect(0, 0, 1, 1);
      return [...c.getImageData(0, 0, 1, 1).data];
    };
    const e = getComputedStyle(el);
    return { color: rgb(e.color), fondo: rgb(e.backgroundColor), subrayado: e.textDecorationLine, offset: e.textUnderlineOffset };
  });

const luminancia = ([r, g, b]: number[]) => {
  const lin = (v: number) => {
    const s = v / MIDE;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
const contraste = (a: number[], b: number[]) => {
  const [alto, bajo] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (alto + 0.05) / (bajo + 0.05);
};

for (const tema of TEMAS) {
  test.describe(`tema ${tema}`, () => {
    test(`1 y 2: en los cuatro tonos el enlace toma el color del aviso, va subrayado y llega a AA`, async ({ page }) => {
      await abrir(page, tema);
      const tabla: string[] = [];
      for (const tono of TONOS) {
        const aviso = await estilo(page, `[data-tono="${tono}"]`);
        const enlace = await estilo(page, `[data-tono="${tono}"] [data-enlace]`);
        const razon = contraste(enlace.color, aviso.fondo);
        tabla.push(`${tema} ${tono}: ${razon.toFixed(2)}`);
        expect(enlace.color, `${tono}: mismo color que el aviso`).toEqual(aviso.color);
        expect(enlace.subrayado, `${tono}: subrayado`).toContain('underline');
        expect(razon, `${tono}: contraste ${razon.toFixed(2)}`).toBeGreaterThanOrEqual(MINIMO_AA);
      }
      test.info().annotations.push({ type: 'contraste', description: tabla.join(' | ') });
      console.log(`CONTRASTE ${tabla.join(' | ')}`);
    });

    test('3: al pasar el puntero conserva el color y el subrayado se separa; con el teclado el foco se ve', async ({ page }) => {
      await abrir(page, tema);
      const enlace = page.locator('[data-tono="warning"] [data-enlace]');
      const antes = await estilo(page, '[data-tono="warning"] [data-enlace]');
      await enlace.hover();
      await expect.poll(async () => (await estilo(page, '[data-tono="warning"] [data-enlace]')).offset).not.toBe(antes.offset);
      const durante = await estilo(page, '[data-tono="warning"] [data-enlace]');
      expect(durante.color).toEqual(antes.color);
      expect(durante.subrayado).toContain('underline');

      await page.mouse.move(0, 0);
      await enlace.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(enlace).toBeFocused();
      const contorno = await enlace.evaluate((el) => {
        const e = getComputedStyle(el);
        return { estilo: e.outlineStyle, ancho: parseFloat(e.outlineWidth) };
      });
      expect(contorno.estilo).not.toBe('none');
      expect(contorno.ancho).toBeGreaterThan(0);
    });

    test('4: un .btn dentro de un aviso se ve igual que fuera', async ({ page }) => {
      await abrir(page, tema);
      const fuera = await estilo(page, '[data-boton-suelto]');
      for (const tono of TONOS) {
        const dentro = await estilo(page, `[data-tono="${tono}"] [data-boton]`);
        expect(dentro.color, `${tono}: color`).toEqual(fuera.color);
        expect(dentro.fondo, `${tono}: fondo`).toEqual(fuera.fondo);
        expect(dentro.subrayado, `${tono}: subrayado`).toBe(fuera.subrayado);
      }
    });

    test('5: un enlace fuera de un aviso no cambia: color del acento y subrayado', async ({ page }) => {
      await abrir(page, tema);
      const suelto = await estilo(page, '[data-suelto]');
      const acento = await page.evaluate(() => {
        const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
        c.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-accent-text').trim();
        c.fillRect(0, 0, 1, 1);
        return [...c.getImageData(0, 0, 1, 1).data];
      });
      expect(suelto.color).toEqual(acento);
      expect(suelto.subrayado).toContain('underline');
    });
  });
}

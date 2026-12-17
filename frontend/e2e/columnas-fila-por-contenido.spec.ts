/**
 * /columnas: the row opens by its content (T-UX-2-CO-1, interface rules §15). The summary of the
 * content and «Editar» are two buttons of the same row; both open and close the same detail row.
 * Every name is synthetic.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import { apiDefiniciones, definicionFalsa, manejadorDefiniciones } from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

async function abrir(page: Page, versiones = 1, idioma: 'es' | 'en' = 'es', tema: 'light' | 'dark' = 'light') {
  await page.addInitScript(
    ([elegido, lengua]) => localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: lengua })),
    [tema, idioma],
  );
  const definiciones = apiDefiniciones();
  definiciones.definiciones.push(definicionFalsa({ id: 1, nombre: 'SMS preventivo', versiones }));
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(definiciones)];
  await montarApi(page, base);
  await page.goto('/columnas');
  await page.getByLabel(idioma === 'es' ? 'Definición guardada' : 'Saved definition').selectOption('1');
  await expect(page.locator('tr[data-columna]')).toHaveCount(2);
}

const fila = (page: Page, n: number) => page.locator('tr[data-columna]').nth(n);
const resumen = (page: Page, n: number) => fila(page, n).locator('.cl-contenido');
const editar = (page: Page, n: number) => fila(page, n).locator('.cl-abrir');

test.describe('el resumen del contenido abre la fila', () => {
  test('lo abre y lo cierra, con los dos botones en el mismo estado y el foco en el pulsado', async ({ page }) => {
    await abrir(page);

    await resumen(page, 1).click();
    await expect(page.locator('#columna-editor')).toBeVisible();
    await expect(resumen(page, 1)).toHaveAttribute('aria-expanded', 'true');
    await expect(editar(page, 1)).toHaveAttribute('aria-expanded', 'true');
    const detalle = await resumen(page, 1).getAttribute('aria-controls');
    expect(detalle).toBe(await editar(page, 1).getAttribute('aria-controls'));
    await expect(page.locator(`#${detalle}`)).toBeVisible();
    await expect(resumen(page, 1)).toBeFocused();

    await resumen(page, 1).click();
    await expect(page.locator('#columna-editor')).toHaveCount(0);
    await expect(resumen(page, 1)).toHaveAttribute('aria-expanded', 'false');
    await expect(resumen(page, 1)).toBeFocused();
  });

  test('abrir con Editar y cerrar con el resumen (y al revés) deja el foco en el botón pulsado', async ({ page }) => {
    await abrir(page);

    await editar(page, 1).click();
    await expect(editar(page, 1)).toBeFocused();
    await resumen(page, 1).click();
    await expect(page.locator('#columna-editor')).toHaveCount(0);
    await expect(resumen(page, 1)).toBeFocused();

    await resumen(page, 1).click();
    await expect(page.locator('#columna-editor')).toBeVisible();
    await editar(page, 1).click();
    await expect(page.locator('#columna-editor')).toHaveCount(0);
    await expect(editar(page, 1)).toBeFocused();
  });

  test('abrir otra fila cierra la que estaba abierta', async ({ page }) => {
    await abrir(page);

    await resumen(page, 0).click();
    await resumen(page, 1).click();

    await expect(page.locator('#columna-editor')).toHaveCount(1);
    await expect(resumen(page, 0)).toHaveAttribute('aria-expanded', 'false');
    await expect(resumen(page, 1)).toHaveAttribute('aria-expanded', 'true');
  });

  test('su nombre accesible empieza por el texto visible y nombra la columna', async ({ page }) => {
    await abrir(page);

    const visible = ((await resumen(page, 0).innerText()) ?? '').trim();
    const nombre = (await resumen(page, 0).getAttribute('aria-label')) ?? '';
    expect(visible).toContain('Teléfono');
    expect(nombre.startsWith(visible)).toBe(true);
    expect(nombre).toBe(`${visible}, contenido de telefono`);
  });

  test('se ve como texto: color de texto, a la izquierda y se parte en renglones', async ({ page }) => {
    await abrir(page);

    const estilo = await resumen(page, 0).evaluate((b) => {
      const e = getComputedStyle(b);
      return { color: e.color, texto: getComputedStyle(document.body).color, alinea: e.textAlign, blanco: e.whiteSpace };
    });
    expect(estilo.color).toBe(estilo.texto);
    expect(estilo.alinea).toBe('start');
    expect(estilo.blanco).toBe('normal');
  });
});

test.describe('una columna sin contenido', () => {
  test('dice «Agregar contenido» con su icono y al pulsarla abre la fila con el editor', async ({ page }) => {
    await abrir(page);
    await page.getByRole('button', { name: 'Agregar columna' }).click();
    const nueva = resumen(page, 2);

    await expect(nueva).toContainText('Agregar contenido');
    await expect(nueva.locator('svg')).toHaveCount(1);
    await expect(nueva).toHaveAttribute('aria-label', /^Agregar contenido a /);
    await expect(nueva).toHaveClass(/cl-contenido--agregar/);
    const accion = await page.evaluate(() => {
      const t = document.createElement('span');
      t.style.color = 'var(--color-accent-text)';
      document.body.append(t);
      const c = getComputedStyle(t).color;
      t.remove();
      return c;
    });
    await page.mouse.move(0, 0); // off the row: its hover tone changes the colour (and the colour eases back)
    await expect.poll(() => nueva.evaluate((b) => getComputedStyle(b).color)).toBe(accion);

    await nueva.click();
    await expect(page.locator('#columna-editor')).toBeVisible();
    await expect(nueva).toHaveAttribute('aria-expanded', 'true');
  });
});

test.describe('el error de la expresión', () => {
  test('queda debajo del botón, fuera de él, unido por aria-describedby', async ({ page }) => {
    const api = apiDefiniciones();
    api.respuestas.crear = [
      {
        estado: 400,
        cuerpo: {
          detail: 'La definición no se puede guardar.',
          codigo: 'definicion_invalida',
          problemas: [
            { codigo: 'expresion_invalida', detalle: 'x', ubicacion: null, nombre: null, columna: 0, segmento: null, campo: 'expresion' },
          ],
        },
      },
    ];
    const base = apiVacia();
    base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(api)];
    await montarApi(page, base);
    await page.goto('/columnas');
    await page.getByLabel('Nombre', { exact: true }).fill('SMS preventivo');
    await page.getByLabel('Nombre de la columna 1').fill('telefono');
    await page.getByRole('button', { name: 'Guardar' }).click();

    const boton = resumen(page, 0);
    const error = fila(page, 0).locator('.field__error[id^="cl-contenido-error-"]');
    await expect(error).toBeVisible();
    const id = await error.getAttribute('id');
    await expect(boton).toHaveAttribute('aria-describedby', id!);
    expect(await boton.evaluate((b, i) => b.contains(document.getElementById(i)), id!)).toBe(false);
    const [arriba, abajo] = [await error.boundingBox(), await boton.boundingBox()];
    expect(arriba!.y).toBeGreaterThanOrEqual(abajo!.y + abajo!.height - 1);
  });
});

test.describe('las variantes', () => {
  test('el .tag de variantes va dentro del botón y el nombre accesible sigue empezando por lo visible', async ({ page }) => {
    const definiciones = apiDefiniciones();
    const d = definicionFalsa({ id: 1, nombre: 'SMS preventivo' });
    d.versiones[0].contenido.columnas[0].variantes = [
      { segmento: 'a', expresion: { nodos: [{ tipo: 'texto', valor: 'uno' }] } },
      { segmento: 'b', expresion: { nodos: [{ tipo: 'texto', valor: 'dos' }] } },
    ];
    definiciones.definiciones.push(d);
    const base = apiVacia();
    base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(definiciones)];
    await montarApi(page, base);
    await page.goto('/columnas');
    await page.getByLabel('Definición guardada').selectOption('1');

    await expect(resumen(page, 0).locator('.tag')).toHaveText('2 variantes');
    // The tag is set in capitals: the name matches it as read, not as drawn.
    const visible = (await resumen(page, 0).innerText()).replace(/\s+/g, ' ').trim().toLowerCase();
    expect(((await resumen(page, 0).getAttribute('aria-label')) ?? '').toLowerCase().startsWith(visible)).toBe(true);
  });
});

test.describe('«Editar» lleva texto', () => {
  test('es la primera acción de la fila, con texto y su nombre accesible de siempre', async ({ page }) => {
    await abrir(page);

    const acciones = fila(page, 1).locator('.cl-acciones > *');
    await expect(acciones.first()).toHaveClass(/cl-abrir/);
    await expect(acciones.first()).toContainText('Editar');
    await expect(acciones.first()).toHaveAttribute('aria-label', 'Editar mensaje');
    await expect(acciones.first().locator('svg')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Subir mensaje' })).toBeVisible();

    await acciones.first().click();
    await expect(editar(page, 1)).toContainText('Cerrar');
    await expect(editar(page, 1)).toHaveAttribute('aria-label', 'Cerrar mensaje');
  });

  test('sale en inglés', async ({ page }) => {
    await abrir(page, 1, 'en');
    await page.getByRole('button', { name: 'Add column' }).click();

    await expect(editar(page, 1)).toContainText('Edit');
    await expect(editar(page, 1)).toHaveAttribute('aria-label', 'Edit mensaje');
    await expect(resumen(page, 2)).toContainText('Add content');
    await expect(resumen(page, 2)).toHaveAttribute('aria-label', /^Add content to /);
    await editar(page, 1).click();
    await expect(editar(page, 1)).toContainText('Close');
    await expect(resumen(page, 0)).toHaveAttribute('aria-label', /, content of telefono_?/);
  });
});

test.describe('una versión de solo lectura', () => {
  test('dice «Ver», sin «Agregar contenido», y el resumen igual abre la fila', async ({ page }) => {
    await abrir(page, 2);
    await page.getByLabel('Versión', { exact: true }).selectOption('1');
    await expect(page.getByText('Estás viendo la versión 1.')).toBeVisible();

    await expect(editar(page, 0)).toContainText('Ver');
    await expect(editar(page, 0)).toHaveAttribute('aria-label', 'Ver telefono_v1');
    await expect(page.getByText('Agregar contenido')).toHaveCount(0);

    await resumen(page, 1).click();
    await expect(page.locator('#columna-editor')).toBeVisible();
    await expect(editar(page, 1)).toContainText('Cerrar');
  });
});

test.describe('a 360 px', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
  });

  test('el botón de Contenido ocupa la celda, «Editar» va primero sin cortarse y nada mide menos de 44 px', async ({ page }) => {
    await abrir(page);

    const medidas = await fila(page, 1).evaluate((tr) => {
      const caja = (e: Element) => e.getBoundingClientRect();
      const celda = tr.querySelector('[data-celda="contenido"]')!;
      const boton = tr.querySelector('.cl-contenido')!;
      const abrirBtn = tr.querySelector<HTMLElement>('.cl-abrir')!;
      return {
        celda: caja(celda).width,
        boton: caja(boton).width,
        editarCortado: abrirBtn.scrollWidth > abrirBtn.clientWidth,
        editarX: caja(abrirBtn).left,
        masIzquierda: Math.min(...Array.from(tr.querySelectorAll('.cl-acciones .btn')).map((b) => caja(b).left)),
        botones: Array.from(tr.querySelectorAll('.cl-acciones .btn, .cl-contenido')).map((b) => [caja(b).width, caja(b).height]),
        desborda: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      };
    });
    expect(medidas.boton).toBeGreaterThan(medidas.celda * 0.9);
    expect(medidas.editarCortado).toBe(false);
    expect(medidas.editarX).toBe(medidas.masIzquierda);
    for (const [ancho, alto] of medidas.botones) {
      expect(ancho).toBeGreaterThanOrEqual(43.5);
      expect(alto).toBeGreaterThanOrEqual(43.5);
    }
    expect(medidas.desborda).toBe(false);
  });
});

for (const tema of ['light', 'dark'] as const) {
  for (const ancho of [1280, 360]) {
    test(`axe sin violaciones con una fila abierta, tema ${tema}, a ${ancho} px`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 900 });
      await abrir(page, 1, 'es', tema);
      await page.getByRole('button', { name: 'Agregar columna' }).click();

      // The empty column's own row: «Agregar contenido» on the open row's tone is the tightest contrast.
      await resumen(page, 2).click();
      await expect(page.locator('#columna-editor')).toBeVisible();
      const previa = page.locator('[data-previa]');
      if ((await previa.count()) > 0) await expect(previa).toHaveAttribute('data-calculando', 'false');
      const resultado = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(resultado.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
    });
  }
}

for (const tema of ['light', 'dark'] as const) {
  test(`axe: «Agregar contenido» con el puntero encima cumple el contraste, tema ${tema}`, async ({ page }) => {
    await abrir(page, 1, 'es', tema);
    await page.getByRole('button', { name: 'Agregar columna' }).click();

    await resumen(page, 2).hover();
    // The colour eases in: measure only once no transition is left running.
    await page.waitForFunction(() => document.getAnimations().length === 0);
    const resultado = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
    expect(resultado.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ') + ' ' + n.any.map((a) => a.message).join(';')).join(', ')}`)).toEqual([]);
  });
}

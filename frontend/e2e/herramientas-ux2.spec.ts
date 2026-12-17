/**
 * T-UX-2 (herramientas y núcleo): toda la cartera a la vista, «Usar esta selección en», «Sábanas» y tres textos.
 *
 * Generar carga: la opción vacía dice «Toda la cartera del día (sin filtros)», la línea de la barra nombra el origen,
 * y sin selección guardada «Generar y descargar» pide confirmar con el diálogo común. `?seleccion=` deja la
 * selección elegida y «Editar en Cartera» lleva la vuelta. Cartera: tras guardar, dónde usar la selección; con
 * cambios, el aviso de guardar primero. Sábanas: el nombre, las versiones bajo cada fecha y el plural de las filas
 * no guardadas. Nombres y datos sintéticos.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi, seleccionGuardada, version, type ApiFalsa } from './api-falsa';
import { apiArchivosCarga, manejadorArchivosCarga, type ApiFalsaArchivosCarga } from './api-falsa-archivos-carga';
import { apiDefiniciones, definicionFalsa, manejadorDefiniciones, type ApiFalsaDefiniciones } from './api-falsa-definiciones';

const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

test.use({ reducedMotion: 'reduce' });

async function sinViolaciones(page: Page): Promise<void> {
  const previa = page.locator('[data-previa]');
  if ((await previa.count()) > 0) await expect(previa).toHaveAttribute('data-calculando', 'false');
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  expect(resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

function apiBase(): ApiFalsa {
  const base = apiVacia();
  base.versiones = [version({ fecha_corte: '2026-09-10', vigente: true })];
  base.selecciones = [
    seleccionGuardada({ id: 1, nombre: 'Preventiva top 500', cantidad: 500, filtros: ['telefono:no_vacio'], orden: null }),
  ];
  return base;
}

// ---- Generar carga ------------------------------------------------------------------------------------------

const generar = (page: Page) => page.locator('[data-generar]');
const linea = (page: Page) => page.locator('[data-linea]');
const dialogo = (page: Page) => page.locator('[data-confirmar]');

interface Generar {
  base: ApiFalsa;
  definiciones: ApiFalsaDefiniciones;
  cargas: ApiFalsaArchivosCarga;
}

async function abrirGenerar(
  page: Page,
  ruta = '/generar-carga',
  idioma: 'es' | 'en' = 'es',
  tema: 'light' | 'dark' = 'light',
  ajustar?: (contexto: Generar) => void,
): Promise<Generar> {
  await page.addInitScript(
    ([lengua, elegido]) => localStorage.setItem('app:appearance', JSON.stringify({ language: lengua, theme: elegido })),
    [idioma, tema],
  );
  const base = apiBase();
  const definiciones = apiDefiniciones();
  definiciones.definiciones = [definicionFalsa({ id: 7, nombre: 'SMS preventivo', versiones: 2 })];
  const cargas = apiArchivosCarga();
  ajustar?.({ base, definiciones, cargas });
  base.manejadores = [manejadorDefiniciones(definiciones), manejadorArchivosCarga(cargas)];
  await montarApi(page, base);
  await page.goto(ruta);
  await expect(page.locator('[data-contenido]')).toBeVisible();
  return { base, definiciones, cargas };
}

async function conDefinicion(page: Page, definicion = 'SMS preventivo', etiqueta = 'Definición guardada') {
  await page.getByLabel(etiqueta).selectOption({ label: definicion });
  await expect(page.locator('[data-previa-contenido]')).toBeVisible();
  await expect(generar(page)).toBeEnabled();
}

const descargas = (cargas: ApiFalsaArchivosCarga) => cargas.pedidos.filter((p) => p.ruta === '/archivos-carga' && p.metodo === 'POST');

test.describe('Generar carga: toda la cartera a la vista (GC-1, D-3)', () => {
  test('la opción vacía dice «Toda la cartera del día (sin filtros)», y la intro es la nueva', async ({ page }) => {
    await abrirGenerar(page);

    const lista = page.getByLabel('Selección guardada');
    await expect(lista.locator('option').first()).toHaveText('Toda la cartera del día (sin filtros)');
    await expect(page.getByText('Arma el archivo que sale hacia una plataforma con una selección guardada')).toBeVisible();
  });

  test('la línea nombra el origen: toda la cartera sin selección, la selección «X» con una', async ({ page }) => {
    await abrirGenerar(page);
    await conDefinicion(page);

    await expect(linea(page)).toContainText('de toda la cartera del día, sin filtros en XLSX');
    await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 500' });
    await expect(linea(page)).toContainText('de la selección «Preventiva top 500» en XLSX');
    await expect(linea(page)).toContainText('«SMS preventivo»');
  });

  test('en inglés, la línea lleva comillas inglesas y el origen en inglés', async ({ page }) => {
    await abrirGenerar(page, '/generar-carga', 'en');
    await conDefinicion(page, 'SMS preventivo', 'Saved definition');

    await expect(linea(page)).toContainText("of the whole day's portfolio, with no filters will be generated in XLSX");
    await page.getByLabel('Saved selection').selectOption({ label: 'Preventiva top 500' });
    await expect(linea(page)).toContainText('of the selection “Preventiva top 500” will be generated in XLSX');
    await expect(page.getByLabel('Saved selection').locator('option').first()).toHaveText("The whole day's portfolio (no filters)");
  });

  test('sin selección guardada, generar abre el diálogo: foco en Cancelar, nada a la API y texto con el mismo n', async ({ page }) => {
    const { cargas } = await abrirGenerar(page);
    await conDefinicion(page);
    const n = (await linea(page).innerText()).match(/Se generarán (?:hasta )?([\d,]+) filas/)![1];

    await generar(page).click();

    await expect(dialogo(page)).toBeVisible();
    expect(await dialogo(page).evaluate((d: HTMLDialogElement) => d.matches(':modal'))).toBe(true);
    await expect(dialogo(page).getByRole('heading', { level: 2, name: '¿Generar con toda la cartera del día?' })).toBeVisible();
    await expect(dialogo(page).getByRole('button', { name: 'Cancelar' })).toBeFocused();
    await expect(dialogo(page)).toHaveAccessibleName('¿Generar con toda la cartera del día?');
    await expect(dialogo(page)).toHaveAccessibleDescription(/No elegiste una selección guardada/);
    await expect(dialogo(page)).toContainText(`El archivo llevará ${n} filas de toda la cartera del`);
    await expect(dialogo(page)).toContainText('sin filtros.');
    expect(descargas(cargas)).toHaveLength(0);
  });

  test('con «hasta» en la línea, el diálogo también dice «hasta» y avisa de los productos sin segmento', async ({ page }) => {
    await abrirGenerar(page, '/generar-carga', 'es', 'light', ({ definiciones }) => {
      const definicion = definicionFalsa({ id: 8, nombre: 'WhatsApp segmentado' });
      definicion.versiones[0].contenido.segmentacion = { criterio: { tipo: 'campo', campo: 'segmento_financiero' }, politica: 'excluir' };
      definiciones.definiciones = [definicion];
    });
    await conDefinicion(page, 'WhatsApp segmentado');
    await expect(linea(page)).toContainText('Se generarán hasta');

    await generar(page).click();

    await expect(dialogo(page)).toContainText('El archivo llevará hasta');
    await expect(dialogo(page)).toContainText('los productos sin segmento quedan fuera');
  });

  test('con 1 fila el texto va en singular', async ({ page }) => {
    await abrirGenerar(page, '/generar-carga', 'es', 'light', ({ cargas }) => (cargas.disponibles = 1));
    await conDefinicion(page);

    await generar(page).click();

    await expect(dialogo(page)).toContainText('El archivo llevará 1 fila de toda la cartera del');
  });

  test('Escape y «Cancelar» cierran sin generar y devuelven el foco al botón', async ({ page }) => {
    const { cargas } = await abrirGenerar(page);
    await conDefinicion(page);

    await generar(page).click();
    await page.keyboard.press('Escape');
    await expect(dialogo(page)).toBeHidden();
    await expect(generar(page)).toBeFocused();

    await generar(page).click();
    await dialogo(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialogo(page)).toBeHidden();
    await expect(generar(page)).toBeFocused();
    expect(descargas(cargas)).toHaveLength(0);
  });

  test('«Generar con toda la cartera» cierra el diálogo, genera y el resultado recibe el foco', async ({ page }) => {
    const { cargas } = await abrirGenerar(page);
    await conDefinicion(page);

    await generar(page).click();
    const [descarga] = await Promise.all([
      page.waitForEvent('download'),
      dialogo(page).getByRole('button', { name: 'Generar con toda la cartera' }).click(),
    ]);

    expect(descarga.suggestedFilename()).toBeTruthy();
    await expect(dialogo(page)).toBeHidden();
    await expect(page.locator('[data-resultado-exito]')).toBeFocused();
    expect(descargas(cargas)).toHaveLength(1);
  });

  test('tras confirmar una vez, «Cancelar» y Escape en un diálogo nuevo no vuelven a generar', async ({ page }) => {
    const { cargas } = await abrirGenerar(page);
    await conDefinicion(page);
    await generar(page).click();
    await Promise.all([
      page.waitForEvent('download'),
      dialogo(page).getByRole('button', { name: 'Generar con toda la cartera' }).click(),
    ]);
    await expect(page.locator('[data-resultado-exito]')).toBeFocused();
    expect(descargas(cargas)).toHaveLength(1);

    await generar(page).click();
    await dialogo(page).getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialogo(page)).toBeHidden();
    await generar(page).click();
    await page.keyboard.press('Escape');
    await expect(dialogo(page)).toBeHidden();

    await page.waitForTimeout(300);
    expect(descargas(cargas)).toHaveLength(1);
  });

  test('con una selección guardada genera al primer clic, sin diálogo', async ({ page }) => {
    const { cargas } = await abrirGenerar(page);
    await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 500' });
    await conDefinicion(page);

    const [descarga] = await Promise.all([page.waitForEvent('download'), generar(page).click()]);

    expect(descarga.suggestedFilename()).toBeTruthy();
    await expect(dialogo(page)).toBeHidden();
    expect(descargas(cargas)).toHaveLength(1);
  });

  test('a 360 px los botones van en columna a todo el ancho, primero el primario', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await abrirGenerar(page);
    await conDefinicion(page);

    await generar(page).click();

    const ok = dialogo(page).getByRole('button', { name: 'Generar con toda la cartera' });
    const cancelar = dialogo(page).getByRole('button', { name: 'Cancelar' });
    const [a, b] = [await ok.boundingBox(), await cancelar.boundingBox()];
    expect(a!.y).toBeLessThan(b!.y);
    expect(Math.abs(a!.width - b!.width)).toBeLessThan(1);
    expect(a!.width).toBeGreaterThan(250);
    await expect(cancelar).toBeFocused();
  });

  test('la barra de acción se llama «Generar y descargar» / "Generate and download"', async ({ page }) => {
    await abrirGenerar(page);
    await expect(page.locator('.gc-generar')).toHaveAccessibleName('Generar y descargar');
  });

  test('en inglés la barra de acción se llama "Generate and download"', async ({ page }) => {
    await abrirGenerar(page, '/generar-carga', 'en');
    await expect(page.locator('.gc-generar')).toHaveAccessibleName('Generate and download');
  });
});

test.describe('Generar carga: ?seleccion= y «Editar en Cartera»', () => {
  test('?seleccion=<id> deja esa selección elegida y la línea la nombra', async ({ page }) => {
    await abrirGenerar(page, '/generar-carga?seleccion=1');

    await expect(page.getByLabel('Selección guardada')).toHaveValue('1');
    await expect(page.locator('[data-seleccion-no-existe]')).toBeHidden();
    await conDefinicion(page);
    await expect(linea(page)).toContainText('de la selección «Preventiva top 500»');
  });

  test('un ?seleccion= que no existe avisa sobre el panel y deja la opción vacía', async ({ page }) => {
    await abrirGenerar(page, '/generar-carga?seleccion=999');

    const aviso = page.locator('[data-seleccion-no-existe]');
    await expect(aviso).toBeVisible();
    await expect(aviso).toHaveClass(/notice--warning/);
    await expect(aviso).toContainText('La selección que abriste ya no existe');
    await expect(page.getByLabel('Selección guardada')).toHaveValue('');
    // Above the panel «Selección».
    const [a, b] = [await aviso.boundingBox(), await page.locator('[data-selector]').boundingBox()];
    expect(a!.y).toBeLessThan(b!.y);
  });

  test('«Editar en Cartera» está en el panel «Selección» y lleva la vuelta, con y sin selección', async ({ page }) => {
    await abrirGenerar(page);

    const editar = page.locator('[data-selector]').getByRole('link', { name: 'Editar en Cartera' });
    await expect(editar).toBeVisible();
    expect(new URL((await editar.getAttribute('href'))!, 'http://x').search).toBe('?volver=%2Fgenerar-carga');

    await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 500' });
    const destino = new URL((await editar.getAttribute('href'))!, 'http://x');
    expect(destino.pathname).toBe('/cartera');
    expect(destino.searchParams.get('seleccion')).toBe('1');
    expect(destino.searchParams.get('volver')).toBe('/generar-carga');
  });

  test('en inglés «Editar en Cartera» sale en inglés', async ({ page }) => {
    await abrirGenerar(page, '/generar-carga', 'en');
    await expect(page.locator('[data-selector]').getByRole('link', { name: 'Edit in Portfolio' })).toBeVisible();
  });
});

// ---- Cartera --------------------------------------------------------------------------------------------------

const usarEn = (page: Page) => page.locator('[data-usar-en]');

async function abrirCartera(page: Page, ruta = '/cartera'): Promise<ApiFalsa> {
  const api = apiBase();
  const definiciones = apiDefiniciones();
  definiciones.definiciones = [definicionFalsa({ id: 7, nombre: 'SMS preventivo' })];
  const cargas = apiArchivosCarga();
  api.manejadores = [manejadorDefiniciones(definiciones), manejadorArchivosCarga(cargas)];
  await montarApi(page, api);
  await page.goto(ruta);
  await expect(page.locator('[data-selector-guardada]')).toBeVisible();
  return api;
}

async function guardarComoNueva(page: Page, nombre: string) {
  await page.getByLabel('Cantidad (primeros n)').fill('300');
  await page.getByRole('button', { name: 'Guardar como nueva' }).click();
  const guardar = page.getByRole('dialog', { name: 'Guardar la selección' });
  await guardar.getByLabel('Nombre').fill(nombre);
  await guardar.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(guardar).toBeHidden();
}

test.describe('Cartera: «Usar esta selección en» (CA-1, CA-2)', () => {
  test('la introducción es la nueva, y en Cartera la opción vacía sigue siendo «Nueva, sin guardar»', async ({ page }) => {
    await abrirCartera(page);

    await expect(page.getByText('Arma la selección del día y guárdala para usarla en una carga o una campaña.')).toBeVisible();
    await expect(page.getByLabel('Selección guardada').locator('option').first()).toHaveText('Nueva, sin guardar');
  });

  test('sin selección guardada y sin cambios no hay línea ni aviso', async ({ page }) => {
    await abrirCartera(page);

    await expect(usarEn(page)).toBeHidden();
  });

  test('al guardar aparece la línea con los tres destinos, cada uno con ?seleccion=<id>', async ({ page }) => {
    await abrirCartera(page);

    await guardarComoNueva(page, 'Top 300 nueva');

    const linea = usarEn(page);
    await expect(linea.getByText('Usar esta selección en:')).toBeVisible();
    await expect(linea.getByRole('link', { name: 'Generar carga' })).toHaveAttribute('href', '/generar-carga?seleccion=99');
    await expect(linea.getByRole('link', { name: 'MOWA MES: campaña' })).toHaveAttribute('href', '/mowa-mes/campana?seleccion=99');
    await expect(linea.getByRole('link', { name: 'WhatsMKT: campaña' })).toHaveAttribute('href', '/whatsmkt/campana?seleccion=99');
    await expect(usarEn(page).getByText('Guarda los cambios')).toBeHidden();
  });

  test('un cambio en la selección guardada reemplaza la línea por el aviso; al guardar vuelve la línea', async ({ page }) => {
    await abrirCartera(page);
    await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 500' });
    await expect(usarEn(page).getByRole('link', { name: 'Generar carga' })).toBeVisible();

    await page.getByLabel('Cantidad (primeros n)').fill('250');

    await expect(usarEn(page)).toContainText('Guarda los cambios para usar esta selección en una carga o una campaña.');
    await expect(usarEn(page).getByRole('link', { name: 'Generar carga' })).toBeHidden();

    await page.getByRole('button', { name: 'Guardar cambios' }).click();
    await expect(usarEn(page).getByRole('link', { name: 'Generar carga' })).toBeVisible();
    await expect(usarEn(page).getByText('Guarda los cambios')).toBeHidden();
  });

  for (const volver of ['%2Fmowa-mes%2Fcampana', '%2Fgenerar-carga']) {
    test(`con ?volver=${decodeURIComponent(volver)}, se ve el aviso de vuelta y no la línea ni su aviso`, async ({ page }) => {
      await abrirCartera(page, `/cartera?seleccion=1&volver=${volver}`);

      await expect(page.locator('[data-volver]')).toBeVisible();
      await expect(usarEn(page)).toBeHidden();

      await page.getByLabel('Cantidad (primeros n)').fill('250');

      await expect(page.locator('[data-volver]')).toBeVisible();
      await expect(usarEn(page)).toBeHidden();
      await expect(page.getByText('Guarda los cambios para usar esta selección')).toBeHidden();
    });
  }

  test('con un ?volver= inválido, la línea y su aviso salen como siempre', async ({ page }) => {
    await abrirCartera(page, '/cartera?seleccion=1&volver=%2Fotra-pantalla');

    await expect(page.locator('[data-volver]')).toBeHidden();
    await expect(usarEn(page).getByRole('link', { name: 'Generar carga' })).toBeVisible();
    await page.getByLabel('Cantidad (primeros n)').fill('250');
    await expect(usarEn(page)).toContainText('Guarda los cambios para usar esta selección');
  });

  test('de punta a punta: el enlace a Generar carga llega con la selección elegida', async ({ page }) => {
    await abrirCartera(page);
    await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 500' });

    await usarEn(page).getByRole('link', { name: 'Generar carga' }).click();

    await expect(page).toHaveURL(/\/generar-carga\?seleccion=1$/);
    await expect(page.getByLabel('Selección guardada')).toHaveValue('1');
  });

  test('en inglés la línea y el aviso salen en inglés', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' })));
    await abrirCartera(page);
    await page.getByLabel('Saved selection').selectOption({ label: 'Preventiva top 500' });

    await expect(usarEn(page).getByText('Use this selection in:')).toBeVisible();
    await page.getByLabel('Count (first n)').fill('250');
    await expect(usarEn(page)).toContainText('Save your changes to use this selection in a load or a campaign.');
  });
});

// ---- Sábanas y textos ----------------------------------------------------------------------------------------

test.describe('Sábanas (D-1) y los textos de CG-6 y CG-10', () => {
  test('la barra dice «Sábanas» y lleva a /cargas; la portada, «Ir a Sábanas»', async ({ page }) => {
    await montarApi(page, apiBase());
    await page.goto('/');

    await expect(page.getByRole('navigation', { name: 'Secciones' }).getByRole('link', { name: 'Sábanas' })).toHaveAttribute('href', '/cargas');
    await expect(page.getByRole('link', { name: 'Ir a Sábanas' })).toBeVisible();
  });

  test('en inglés: "Sheets" y "Go to Sheets"', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' })));
    await montarApi(page, apiBase());
    await page.goto('/');

    await expect(page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Sheets' })).toHaveAttribute('href', '/cargas');
    await expect(page.getByRole('link', { name: 'Go to Sheets' })).toBeVisible();
  });

  test('el aviso de Cartera sin fechas dice «Ir a Sábanas» y el cuerpo nuevo', async ({ page }) => {
    const api = apiVacia();
    await montarApi(page, api);
    await page.goto('/cartera');

    await expect(page.getByRole('link', { name: 'Ir a Sábanas' })).toBeVisible();
    await expect(page.getByText('Sube la del día en Sábanas y vuelve aquí.')).toBeVisible();
  });

  test('la pestaña de /cargas se llama «Sábanas — auto_cusco»', async ({ page }) => {
    await montarApi(page, apiBase());
    await page.goto('/cargas');

    await expect(page).toHaveTitle('Sábanas — auto_cusco');
  });

  test('bajo cada fecha va el número de versiones, con su nombre accesible', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [
      version({ id: 3, fecha_corte: '2026-09-11', version: 1 }),
      version({ id: 2, fecha_corte: '2026-09-10', version: 2, vigente: false }),
      version({ id: 1, fecha_corte: '2026-09-10', version: 1, vigente: false, parte: 'Completa' }),
    ];
    await montarApi(page, api);
    await page.goto('/cargas');

    const una = page.locator('[data-date-node="2026-09-11"]');
    const dos = page.locator('[data-date-node="2026-09-10"]');
    await expect(una.locator('.dateNode__count')).toHaveText('1');
    await expect(dos.locator('.dateNode__count')).toHaveText('2');
    await expect(una.getByLabel('1 versión', { exact: true })).toHaveText('1');
    await expect(dos.getByLabel('2 versiones', { exact: true })).toHaveText('2');
  });

  test('en inglés el listón dice "1 version" y "2 versions"', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' })));
    const api = apiVacia();
    api.versiones = [
      version({ id: 3, fecha_corte: '2026-09-11', version: 1 }),
      version({ id: 2, fecha_corte: '2026-09-10', version: 2, vigente: false }),
      version({ id: 1, fecha_corte: '2026-09-10', version: 1, vigente: false }),
    ];
    await montarApi(page, api);
    await page.goto('/cargas');

    await expect(page.getByLabel('1 version', { exact: true })).toHaveText('1');
    await expect(page.getByLabel('2 versions', { exact: true })).toHaveText('2');
  });

  for (const [guardadas, texto] of [
    [1499, '1 fila no se guardó.'],
    [1498, '2 filas no se guardaron.'],
  ] as const) {
    test(`el aviso de filas no guardadas concuerda en número: «${texto}»`, async ({ page }) => {
      const api = apiVacia();
      api.versiones = [version({ filas_total: 1500, filas_ingestadas: guardadas })];
      await montarApi(page, api);
      await page.goto('/cargas');

      await expect(page.getByText(texto, { exact: true })).toBeVisible();
    });
  }

  test('en inglés: "1 row was not saved."', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' })));
    const api = apiVacia();
    api.versiones = [version({ filas_total: 1500, filas_ingestadas: 1499 })];
    await montarApi(page, api);
    await page.goto('/cargas');
    await expect(page.getByText('1 row was not saved.', { exact: true })).toBeVisible();
  });
});

// ---- axe (criterio 25) ---------------------------------------------------------------------------------------

for (const tema of ['light', 'dark'] as const) {
  for (const ancho of [360, 1280]) {
    test.describe(`axe, tema ${tema === 'light' ? 'claro' : 'oscuro'} a ${ancho} px`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize({ width: ancho, height: 900 });
      });

      test('Generar carga con el diálogo abierto', async ({ page }) => {
        await abrirGenerar(page, '/generar-carga', 'es', tema);
        await conDefinicion(page);
        await generar(page).click();
        await expect(dialogo(page)).toBeVisible();

        await sinViolaciones(page);
      });

      test('Cartera con la línea «Usar esta selección en»', async ({ page }) => {
        await page.addInitScript((elegido) => localStorage.setItem('app:appearance', JSON.stringify({ language: 'es', theme: elegido })), tema);
        await abrirCartera(page);
        await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 500' });
        await expect(usarEn(page).getByRole('link', { name: 'Generar carga' })).toBeVisible();
        await expect(page.locator('[data-solicitados]')).toHaveText('500');

        await sinViolaciones(page);
      });

      test('Sábanas con el listón y las versiones bajo cada fecha', async ({ page }) => {
        await page.addInitScript((elegido) => localStorage.setItem('app:appearance', JSON.stringify({ language: 'es', theme: elegido })), tema);
        const api = apiVacia();
        api.versiones = [
          version({ id: 3, fecha_corte: '2026-09-11', version: 1 }),
          version({ id: 2, fecha_corte: '2026-09-10', version: 2, vigente: false }),
          version({ id: 1, fecha_corte: '2026-09-10', version: 1 }),
        ];
        await montarApi(page, api);
        await page.goto('/cargas');
        await expect(page.locator('[data-date-node]')).toHaveCount(2);

        await sinViolaciones(page);
      });
    });
  }
}

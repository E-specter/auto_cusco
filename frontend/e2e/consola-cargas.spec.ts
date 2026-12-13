/**
 * The upload console, end to end against an intercepted API.
 *
 * These cover the paths where being wrong costs the analyst something real:
 * uploading and reading the result, and the two confirmations that stand
 * between a click and a change nobody asked for (V-4 and V-8).
 */
import { expect, test } from '@playwright/test';

import { ARCHIVO_SINTETICO, apiVacia, montarApi, version } from './api-falsa';
import { archivoIdentico, confirmarCarga, conCargaMapeada, versionIdentica } from './api-falsa-carga-mapeada';

test.describe('camino feliz: subir una sábana y leer el resumen', () => {
  test('sugiere la fecha, sigue el procesamiento y muestra las cifras', async ({ page }) => {
    const api = apiVacia();
    api.respuestasSubida = [
      {
        estado: 202,
        cuerpo: {
          id: 7,
          fecha_corte: '2026-09-10',
          version: 1,
          estado: 'en_cola',
          versiones_identicas: [],
          aviso: null,
        },
      },
    ];
    // El sondeo ve primero una versión en curso y luego la terminada.
    const enCurso = version({ id: 7, estado: 'procesando', vigente: false, filas_total: null, filas_ingestadas: null });
    const terminada = version({ id: 7, filas_total: 1500, filas_ingestadas: 1498 });
    api.seguimiento = [enCurso, terminada];
    api.incidencias = [
      { fila: 8, columna: 'pagare', codigo: 'pagare_repetido', severidad: 'error', detalle: 'Pagare ya presente', valor_original: '000000000000000006' },
      { fila: null, columna: 'bpo', codigo: 'columna_faltante', severidad: 'advertencia', detalle: 'Columna esperada ausente', valor_original: null },
    ];
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');

    // Primera ejecución: un solo bloque, no tres paneles repitiendo la ausencia.
    await expect(page.getByRole('heading', { name: 'Todavía no hay ninguna sábana cargada.' })).toBeVisible();

    await page.getByRole('button', { name: 'Subir sábana' }).click();
    await page.locator('#upload-file').setInputFiles(ARCHIVO_SINTETICO);

    await expect(page.locator('#upload-date')).toHaveValue('2026-09-10');
    await expect(page.getByText('Sugerida desde el nombre del archivo.')).toBeVisible();

    api.versiones = [terminada];
    await confirmarCarga(page);

    await expect(page.locator('[data-progress]')).toBeVisible();

    await expect(page.getByText('1,500')).toBeVisible();
    await expect(page.getByText('1,498')).toBeVisible();
    await expect(page.getByText('2 filas no se guardaron.')).toBeVisible();
    await expect(page.locator('[data-progress]')).toBeHidden();
  });

  test('a 360 px cada incidencia es una ficha con la etiqueta de cada campo y sin desborde', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version({ id: 7 })];
    api.incidencias = [
      {
        fila: 12,
        columna: 'dias_atraso',
        codigo: 'dias_atraso_no_cuadra',
        severidad: 'advertencia',
        detalle: 'dias_atraso 45; a la fecha de corte van 47 dias',
        valor_original: '45',
        parametros: { calculados: 47 },
      },
    ];
    await montarApi(page, api);
    await page.setViewportSize({ width: 360, height: 800 });

    await page.goto('/cargas');
    const detalle = page.locator('.incidencia__detail');
    await expect(detalle).toBeVisible();

    const ficha = (await page.locator('.incidencias tbody tr').boundingBox())!;
    const cajaDetalle = (await detalle.boundingBox())!;
    const etiqueta = await detalle.evaluate((el) => getComputedStyle(el, '::before').content);
    const severidad = (await page.locator('.incidencias .tag').boundingBox())!;
    const codigo = (await page.locator('.incidencia__code').boundingBox())!;

    expect(etiqueta).toContain('Detalle');
    expect(cajaDetalle.width).toBeGreaterThan(ficha.width - 2 * 24);
    expect(severidad.y + severidad.height).toBeLessThanOrEqual(codigo.y);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test('filtra las incidencias por severidad', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version({ id: 7 })];
    api.incidencias = [
      { fila: 8, columna: 'pagare', codigo: 'pagare_repetido', severidad: 'error', detalle: 'x', valor_original: null },
      { fila: null, columna: 'bpo', codigo: 'columna_faltante', severidad: 'advertencia', detalle: 'y', valor_original: null },
    ];
    await montarApi(page, api);

    await page.goto('/cargas');
    await page.getByRole('button', { name: 'Error', exact: true }).click();

    await expect(page.getByText('1 incidencia', { exact: true })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'pagare_repetido' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'columna_faltante' })).toHaveCount(0);
  });

  test('traduce el detalle de la incidencia al idioma de la interfaz', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version({ id: 7 })];
    api.incidencias = [
      {
        fila: null,
        columna: 'bpo',
        codigo: 'columna_faltante',
        severidad: 'advertencia',
        // El backend siempre responde en español; la consola traduce por código.
        detalle: 'Columna esperada ausente',
        valor_original: null,
      },
    ];
    await montarApi(page, api);

    await page.goto('/cargas');
    await expect(page.getByText('Columna esperada ausente del archivo')).toBeVisible();

    await page.getByRole('button', { name: 'EN', exact: true }).click();

    await expect(page.getByText('Expected column missing from the file')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });
});

test.describe('dias_atraso_no_cuadra: la advertencia de días de atraso', () => {
  const SERVIDOR = 'dias_atraso 45; a la fecha de corte van 47 dias';
  const advertencia = (parametros?: Record<string, number> | null) => ({
    fila: 12,
    columna: 'dias_atraso',
    codigo: 'dias_atraso_no_cuadra',
    severidad: 'advertencia' as const,
    detalle: SERVIDOR,
    valor_original: '45',
    parametros,
  });

  async function abrir(page: import('@playwright/test').Page, parametros?: Record<string, number> | null, idioma = 'es') {
    await page.addInitScript((lang) => localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: lang })), idioma);
    const api = apiVacia();
    api.versiones = [version({ id: 7, incidencias_advertencia: 1, incidencias_error: 0, incidencias_info: 0 })];
    api.incidencias = [advertencia(parametros)];
    await montarApi(page, api);
    await page.goto('/cargas');
  }

  test('la fila lleva la severidad Advertencia, el valor del archivo y los días calculados en el detalle', async ({ page }) => {
    await abrir(page, { calculados: 47 });
    const fila = page.locator('tbody tr').filter({ hasText: 'dias_atraso_no_cuadra' });

    await expect(fila.locator('.tag--advertencia')).toHaveText('Advertencia');
    await expect(fila.locator('td').filter({ hasText: /^45$/ })).toHaveCount(1);
    await expect(fila).toContainText('a la fecha de corte van 47 días. El Segmento Financiero usa el valor del archivo.');
    await expect(fila).not.toContainText('{calculados}');
  });

  test('en inglés el detalle sale de la clave, con los mismos días', async ({ page }) => {
    await abrir(page, { calculados: 47 }, 'en');

    await expect(page.locator('tbody tr').filter({ hasText: 'dias_atraso_no_cuadra' })).toContainText(
      '47 days by the cut-off date. The Financial Segment uses the value in the file.',
    );
  });

  test('negativa: los días que faltan para el vencimiento se muestran con su signo', async ({ page }) => {
    await abrir(page, { calculados: -3 });

    await expect(page.locator('tbody tr').filter({ hasText: 'dias_atraso_no_cuadra' })).toContainText('van -3 días');
  });

  test('entra en el filtro «Advertencia» y en su conteo', async ({ page }) => {
    await abrir(page, { calculados: 47 });

    await page.getByRole('button', { name: 'Advertencia', exact: true }).click();

    await expect(page.getByRole('cell', { name: 'dias_atraso_no_cuadra' })).toBeVisible();
    await expect(page.getByText('1 incidencia', { exact: true })).toBeVisible();
  });

  for (const [caso, parametros] of [
    ['sin parametros', null],
    ['con parametros sin «calculados»', { otro: 1 }],
  ] as const) {
    test(`${caso}, muestra el detalle del servidor y ningún marcador`, async ({ page }) => {
      await abrir(page, parametros);
      const fila = page.locator('tbody tr').filter({ hasText: 'dias_atraso_no_cuadra' });

      await expect(fila).toContainText(SERVIDOR);
      await expect(fila).not.toContainText('{');
    });
  }
});

test.describe('V-8: eliminar la versión vigente', () => {
  test('se niega a eliminar la vigente mientras no se confirme', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version({ id: 7, vigente: true })];
    await montarApi(page, api);

    await page.goto('/cargas');
    await page.getByRole('button', { name: 'Eliminar' }).click();

    const dialogo = page.locator('dialog[data-dialog="delete"]');
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByText('Esta es la versión vigente del 10 set. 2026.')).toBeVisible();
    await expect(dialogo.locator('[data-delete-confirm]')).not.toBeChecked();

    await dialogo.getByRole('button', { name: 'Eliminar definitivamente' }).click();

    // Sigue abierto, dice por qué, y no llegó ninguna petición de borrado.
    await expect(dialogo).toBeVisible();
    await expect(
      dialogo.getByText('Marca la casilla para confirmar que la fecha queda sin versión vigente.'),
    ).toBeVisible();
    expect(api.pedidos.filter((p) => p.metodo === 'DELETE')).toHaveLength(0);
  });

  test('elimina la vigente solo cuando se confirma que la fecha queda sin vigente', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version({ id: 7, vigente: true })];
    api.respuestasEliminar = [{ estado: 204 }];
    await montarApi(page, api);

    await page.goto('/cargas');
    await page.getByRole('button', { name: 'Eliminar' }).click();

    const dialogo = page.locator('dialog[data-dialog="delete"]');
    await dialogo.locator('[data-delete-confirm]').check();
    api.versiones = [];
    await dialogo.getByRole('button', { name: 'Eliminar definitivamente' }).click();

    await expect(dialogo).toBeHidden();

    const borrado = api.pedidos.find((p) => p.metodo === 'DELETE');
    expect(borrado?.url).toContain('dejar_fecha_sin_vigente=true');
  });

  test('no pide confirmación para una versión que no es la vigente', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [
      version({ id: 8, version: 2, vigente: false }),
      version({ id: 7, version: 1, vigente: true }),
    ];
    api.respuestasEliminar = [{ estado: 204 }];
    await montarApi(page, api);

    await page.goto('/cargas');
    await page.getByRole('button', { name: 'Eliminar' }).first().click();

    const dialogo = page.locator('dialog[data-dialog="delete"]');
    await expect(dialogo).toBeVisible();
    await expect(dialogo.locator('[data-delete-vigente]')).toBeHidden();
  });
});

test.describe('V-4: qué versión se considera', () => {
  test('pregunta al terminar y deja preseleccionado mantener la vigente', async ({ page }) => {
    const api = apiVacia();
    const vigenteActual = version({ id: 7, version: 1, vigente: true });
    const nueva = version({ id: 8, version: 2, vigente: false, filas_ingestadas: 1520 });
    api.versiones = [vigenteActual];
    api.respuestasSubida = [
      {
        estado: 202,
        cuerpo: {
          id: 8,
          fecha_corte: '2026-09-10',
          version: 2,
          estado: 'en_cola',
          versiones_identicas: [],
          aviso: null,
        },
      },
    ];
    api.seguimiento = [nueva];
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await page.getByRole('button', { name: 'Subir sábana' }).click();
    await page.locator('#upload-file').setInputFiles(ARCHIVO_SINTETICO);
    api.versiones = [nueva, vigenteActual];
    await confirmarCarga(page);

    const dialogo = page.locator('dialog[data-dialog="vigente"]');
    await expect(dialogo).toBeVisible();
    // Decisión C-1: nada cambia sin confirmación explícita.
    await expect(dialogo.locator('input[value="keep"]')).toBeChecked();
    await expect(dialogo.locator('input[value="replace"]')).not.toBeChecked();

    await dialogo.getByRole('button', { name: 'Decidir más tarde' }).click();

    // Cerrar sin decidir no cambia la vigente.
    expect(api.pedidos.filter((p) => p.url.includes('/vigente'))).toHaveLength(0);
  });

  test('un archivo idéntico confirmado registra sin aviso posterior y la pregunta abre con mantener marcada', async ({ page }) => {
    const api = apiVacia();
    const vigenteActual = version({ id: 7, version: 1, vigente: true });
    const nueva = version({ id: 8, version: 2, vigente: false });
    api.versiones = [vigenteActual];
    api.seguimiento = [nueva];
    const mapeada = conCargaMapeada(api, {
      respuestasConfirmar: [
        archivoIdentico('2026-09-10', [versionIdentica({ vigente: true })]),
        {
          estado: 202,
          cuerpo: { id: 8, fecha_corte: '2026-09-10', version: 2, estado: 'en_cola', versiones_identicas: [1], aviso: 'Este archivo es identico a la version 1' },
        },
      ],
    });
    await montarApi(page, api);

    await page.goto('/cargas');
    await page.getByRole('button', { name: 'Subir sábana' }).click();
    await page.locator('#upload-file').setInputFiles(ARCHIVO_SINTETICO);
    await confirmarCarga(page);

    const duplicado = page.locator('dialog[data-dialog="duplicate"]');
    const vigente = page.locator('dialog[data-dialog="vigente"]');
    await expect(duplicado).toBeVisible();
    expect(mapeada.confirmaciones).toHaveLength(1);

    api.versiones = [nueva, vigenteActual];
    await duplicado.getByRole('button', { name: 'Registrar de todas formas' }).click();

    // El aviso salió antes; después de registrar solo queda la pregunta de V-4.
    await expect(vigente).toBeVisible();
    await expect(vigente.locator('input[value="keep"]')).toBeChecked();
    await expect(duplicado).toBeHidden();
    expect(mapeada.confirmaciones[1]).toMatchObject({ confirmar_identico: true });
  });
});

test.describe('API inalcanzable', () => {
  test('lo dice una sola vez, desactiva subir y ofrece reintentar', async ({ page }) => {
    await page.route('**/api/**', (route) => route.abort('failed'));

    await page.goto('/cargas');

    await expect(page.getByRole('heading', { name: 'Sin conexión con la API' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Sin conexión con la API' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();
    await expect(page.locator('.ruler__action')).toBeHidden();
  });

  test('vuelve a la normalidad al reintentar, y la cabecera deja de contradecir la página', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version({ id: 7 })];

    await page.route('**/api/**', (route) => route.abort('failed'));
    await page.goto('/cargas');
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible();

    await page.unroute('**/api/**');
    await montarApi(page, api);
    await page.getByRole('button', { name: 'Reintentar' }).click();

    await expect(page.locator('[data-date-node]')).toHaveCount(1);
    await expect(page.locator('[data-health]')).toHaveAttribute('data-state', 'ok');
  });
});

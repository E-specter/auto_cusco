/**
 * The portfolio selection screen, end to end against an intercepted API.
 *
 * The paths covered are the ones where a wrong screen costs a collections
 * team real work: asking for more products than exist without noticing, a
 * date with no portfolio read as an empty one, a shared selection overwritten
 * or saved under a taken name, and amounts that lose precision on the way.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi, resumenSintetico, seleccionGuardada, version } from './api-falsa';

const pedidosDeResumen = (api: ReturnType<typeof apiVacia>) =>
  api.pedidos.filter((p) => new URL(p.url).pathname === '/api/cartera/resumen').map((p) => new URL(p.url));

test.describe('métricas lado a lado', () => {
  test('muestra universo y selección, y recalcula una sola vez al escribir la cantidad', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version()];
    await montarApi(page, api);

    await page.goto('/cartera');
    await expect(page.locator('[data-disponibles]')).toHaveText('3,200');

    await page.getByLabel('Cantidad (primeros n)').pressSequentially('500');

    await expect(page.locator('[data-solicitados]')).toHaveText('500');
    // Montos que no caben en un número de JavaScript llegan exactos a la pantalla.
    await expect(page.getByRole('cell', { name: '9,007,199,254,740,993.01' })).toBeVisible();
    await expect(page.getByRole('cell', { name: '4,812,345.67' })).toBeVisible();

    const conCantidad = pedidosDeResumen(api).filter((url) => url.searchParams.has('cantidad'));
    expect(conCantidad.map((url) => url.searchParams.get('cantidad'))).toEqual(['500']);
  });

  test('un filtro se arma con el catálogo y viaja en la sintaxis de la API', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version()];
    await montarApi(page, api);

    await page.goto('/cartera');
    await expect(page.locator('[data-disponibles]')).toHaveText('3,200');

    await page.getByRole('button', { name: 'Agregar filtro' }).click();
    const fila = page.locator('[data-filtros] > .fila').first();
    await expect(fila).toHaveAttribute('data-estado', 'incompleta');

    await fila.getByLabel('Campo').selectOption('dias_atraso');
    await fila.getByLabel('Operador').selectOption('mayor');
    await fila.getByLabel('Valor').fill('30');

    await expect(fila).toHaveAttribute('data-estado', 'ok');
    await expect
      .poll(() => pedidosDeResumen(api).some((url) => url.searchParams.getAll('filtro').includes('dias_atraso:mayor:30')))
      .toBe(true);
  });

  test('avisa de forma explícita cuando se piden más productos de los que hay (RF-08)', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version()];
    api.resumen = (url) => ({ estado: 200, cuerpo: resumenSintetico(url, 320) });
    await montarApi(page, api);

    await page.goto('/cartera');
    await page.getByLabel('Cantidad (primeros n)').fill('500');

    await expect(
      page.getByText('Pediste los primeros 500, pero solo 320 productos cumplen los filtros.'),
    ).toBeVisible();
    await expect(page.locator('[data-flujo]')).toHaveAttribute('data-suficiente', 'false');
  });
});

test.describe('fechas sin cartera', () => {
  test('una fecha sin vigente no se lee como una selección vacía', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version({ vigente: false, estado: 'fallida' })];
    api.resumen = () => ({ estado: 404, cuerpo: { detail: 'La fecha no tiene una version vigente de sabana' } });
    await montarApi(page, api);

    await page.goto('/cartera');

    await expect(page.getByRole('heading', { name: /no tiene cartera/ })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ir a Sábanas' })).toBeVisible();
    await expect(page.getByText('Ningún producto cumple los filtros.')).toBeHidden();
  });

  test('sin ninguna sábana cargada invita a subir la primera', async ({ page }) => {
    const api = apiVacia();
    await montarApi(page, api);

    await page.goto('/cartera');

    await expect(page.getByRole('heading', { name: 'Todavía no hay cartera que seleccionar.' })).toBeVisible();
    expect(pedidosDeResumen(api)).toHaveLength(0);
  });
});

test.describe('selecciones guardadas y compartidas', () => {
  test('un nombre repetido se avisa junto al nombre, y luego se guarda', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version()];
    api.respuestasCrearSeleccion = [
      { estado: 409, cuerpo: { detail: 'Ya existe una seleccion con ese nombre' } },
      { estado: 201, cuerpo: seleccionGuardada({ id: 7, nombre: 'Top 500 nueva', filtros: [], orden: null }) },
    ];
    await montarApi(page, api);

    await page.goto('/cartera');
    await page.getByLabel('Cantidad (primeros n)').fill('500');
    await page.getByRole('button', { name: 'Guardar como nueva' }).click();

    const dialogo = page.getByRole('dialog', { name: 'Guardar la selección' });
    await dialogo.getByLabel('Nombre').fill('Top 500');
    await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(dialogo.getByText('Ya existe una selección con ese nombre. Elige otro.')).toBeVisible();
    await expect(dialogo.getByLabel('Nombre')).toHaveAttribute('aria-invalid', 'true');

    await dialogo.getByLabel('Nombre').fill('Top 500 nueva');
    await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click();

    await expect(dialogo).toBeHidden();
    await expect(page.getByText('«Top 500 nueva», sin cambios.')).toBeVisible();
    const guardado = api.pedidos.filter((p) => p.metodo === 'POST' && p.url.endsWith('/api/selecciones')).at(-1);
    expect(JSON.parse(guardado?.cuerpo ?? '{}')).toMatchObject({ nombre: 'Top 500 nueva', cantidad: 500 });
  });

  test('una selección que dejó de aplicar se carga igual, marcada, y no se calcula', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version()];
    api.selecciones = [
      seleccionGuardada({
        id: 3,
        nombre: 'Vieja',
        filtros: ['campo_retirado:igual:x'],
        aplicable: false,
        problemas: [{ parte: 'filtro', expresion: 'campo_retirado:igual:x', detalle: 'El campo campo_retirado no existe' }],
      }),
    ];
    await montarApi(page, api);

    await page.goto('/cartera');
    await expect(page.locator('[data-disponibles]')).toHaveText('3,200');
    const antes = pedidosDeResumen(api).length;

    await page.getByLabel('Selección guardada').selectOption({ label: 'Vieja · no aplica' });

    await expect(page.getByRole('heading', { name: 'La selección tiene partes que no aplican.' })).toBeVisible();
    await expect(page.locator('[data-filtros] > .fila').first()).toHaveAttribute('data-estado', 'problema');
    await expect(page.locator('.fila__nota', { hasText: 'El campo campo_retirado no existe' })).toBeVisible();
    await page.waitForTimeout(600);
    expect(pedidosDeResumen(api)).toHaveLength(antes);
  });

  test('cambiar de selección con cambios sin guardar pregunta, y seguir editando es lo preseleccionado', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version()];
    api.selecciones = [seleccionGuardada({ id: 1, nombre: 'Preventiva' }), seleccionGuardada({ id: 2, nombre: 'Otra' })];
    await montarApi(page, api);

    await page.goto('/cartera');
    await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva' });
    await page.getByLabel('Cantidad (primeros n)').fill('250');
    await page.getByLabel('Selección guardada').selectOption({ label: 'Otra' });

    const dialogo = page.getByRole('dialog', { name: 'Hay cambios sin guardar' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByRole('button', { name: 'Seguir editando' })).toBeFocused();
    await dialogo.getByRole('button', { name: 'Seguir editando' }).click();

    await expect(page.getByLabel('Cantidad (primeros n)')).toHaveValue('250');
    await expect(page.getByLabel('Selección guardada')).toHaveValue('1');
  });
});

test.describe('nombres de los campos', () => {
  test('la tabla de productos y los filtros muestran la etiqueta del campo, no su nombre técnico', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version()];
    await montarApi(page, api);

    await page.goto('/cartera');
    await expect(page.locator('[data-disponibles]')).toHaveText('3,200');

    await expect(page.getByRole('columnheader', { name: 'Saldo de capital pendiente' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'saldo capital pendiente', exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: 'Agregar filtro' }).click();
    const campo = page.locator('[data-filtros] > .fila').first().getByLabel('Campo');
    await expect(campo.locator('option[value="dias_atraso"]')).toHaveText('Días de atraso');
  });
});

test.describe('segmento por días de atraso', () => {
  const FUERA = ['mas_de_120', 'sin_dato'];
  const filas = (page: import('@playwright/test').Page) => page.locator('.segmentos__tabla tbody th');

  async function abrir(page: import('@playwright/test').Page, sinFuera = false) {
    const api = apiVacia();
    api.versiones = [version()];
    if (sinFuera) {
      api.resumen = (url) => {
        const resumen = resumenSintetico(url);
        resumen.universo.segmentacion!.grupos = resumen.universo.segmentacion!.grupos.filter((g) => !FUERA.includes(String(g.valor)));
        return { estado: 200, cuerpo: resumen };
      };
    }
    await montarApi(page, api);
    await page.goto('/cartera');
    await expect(page.locator('[data-disponibles]')).toHaveText('3,200');
    return api;
  }

  test('abre con el segmento calculado, segundo en la lista y fuera de todo grupo', async ({ page }) => {
    const api = await abrir(page);
    const select = page.getByLabel('Segmentar por');

    await expect(select).toHaveValue('@segmento_calculado');
    await expect(select.locator('option').nth(0)).toHaveText('Sin segmentar');
    await expect(select.locator('option').nth(1)).toHaveText('Segmento Financiero');
    await expect(select.locator('> option[value="@segmento_calculado"]')).toHaveCount(1);
    expect(pedidosDeResumen(api).every((url) => url.searchParams.get('segmento') === '@segmento_calculado')).toBe(true);
  });

  test('muestra los seis rangos en orden, también el de cero cuentas, y las dos filas de fuera al final', async ({ page }) => {
    await abrir(page);

    await expect(filas(page)).toHaveText([
      'Preventiva',
      '1 a 8 días',
      '9 a 30 días',
      '31 a 60 días',
      '61 a 90 días',
      '91 a 120 días',
      'Más de 120 días',
      'Sin dato de días de atraso',
    ]);
    await expect(page.locator('.segmentos__tabla tbody tr').nth(3).locator('td').first()).toHaveText('0');
  });

  test('sin productos fuera de rango, esas dos filas no aparecen', async ({ page }) => {
    await abrir(page, true);

    await expect(filas(page)).toHaveCount(6);
    await expect(page.getByRole('rowheader', { name: 'Más de 120 días' })).toHaveCount(0);
    await expect(page.getByRole('rowheader', { name: 'Sin dato de días de atraso' })).toHaveCount(0);
  });

  test('la pista se ve y se lee con el select solo con el segmento calculado', async ({ page }) => {
    await abrir(page);
    const select = page.getByLabel('Segmentar por');
    const pista = page.locator('#segmento-hint');

    await expect(pista).toBeVisible();
    await expect(select).toHaveAttribute('aria-describedby', 'segmento-hint');

    await select.selectOption('region');
    await expect(pista).toBeHidden();
    await expect(select).not.toHaveAttribute('aria-describedby', /.+/);

    await select.selectOption('');
    await expect(pista).toBeHidden();
    await expect(select).not.toHaveAttribute('aria-describedby', /.+/);

    await select.selectOption('@segmento_calculado');
    await expect(pista).toBeVisible();
    await expect(select).toHaveAttribute('aria-describedby', 'segmento-hint');
  });

  test('segmento_financiero sigue agrupando por su campo, y volver a la opción calculada vuelve a los rangos', async ({ page }) => {
    const api = await abrir(page);
    const select = page.getByLabel('Segmentar por');

    await select.selectOption('segmento_financiero');
    await expect(filas(page)).toHaveText(['1. Preventiva', '(sin valor)']);
    expect(pedidosDeResumen(api).at(-1)!.searchParams.get('segmento')).toBe('segmento_financiero');

    await select.selectOption('@segmento_calculado');
    await expect(filas(page).first()).toHaveText('Preventiva');
    await expect(filas(page)).toHaveCount(8);
  });

  test('sin segmentar muestra el texto nuevo', async ({ page }) => {
    await abrir(page);

    await page.getByLabel('Segmentar por').selectOption('');
    await expect(page.getByText('Elige un segmento o un campo para ver cuentas y capital por cada valor.')).toBeVisible();
  });

  test('las etiquetas salen por clave también en inglés', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: 'en' })));
    await abrir(page);

    await expect(page.getByLabel('Segment by', { exact: true })).toHaveValue('@segmento_calculado');
    await expect(page.getByLabel('Segment by', { exact: true }).locator('option').nth(1)).toHaveText('Financial Segment');
    await expect(filas(page)).toHaveText([
      'Preventive',
      '1 to 8 days',
      '9 to 30 days',
      '31 to 60 days',
      '61 to 90 days',
      '91 to 120 days',
      'More than 120 days',
      'Days overdue missing',
    ]);
    await expect(page.locator('#segmento-hint')).toContainText('Calculated from the days overdue in the source file');
  });

  test('el control Segmentar por va bajo el título a menos de 48rem y a su derecha desde 48rem', async ({ page }) => {
    await abrir(page);
    const titulo = page.locator('#segmentos-title');
    const select = page.locator('#segmento');
    const cuerpo = page.locator('[data-segmentos-cuerpo]');

    await page.setViewportSize({ width: 360, height: 800 });
    const t360 = (await titulo.boundingBox())!;
    const s360 = (await select.boundingBox())!;
    const c360 = (await cuerpo.boundingBox())!;
    expect(s360.y).toBeGreaterThanOrEqual(t360.y + t360.height);
    // A todo el ancho del cuerpo del panel, descontado el padding del encabezado.
    expect(s360.width).toBeGreaterThan(c360.width - 2 * 24);
    expect((await page.getByText('Segmentar por', { exact: true }).boundingBox())!.y).toBeLessThan(s360.y);

    await page.setViewportSize({ width: 1280, height: 800 });
    const t1280 = (await titulo.boundingBox())!;
    const s1280 = (await select.boundingBox())!;
    expect(s1280.x).toBeGreaterThanOrEqual(t1280.x + t1280.width);
    expect(Math.abs(s1280.y + s1280.height / 2 - (t1280.y + t1280.height / 2))).toBeLessThan(t1280.height);
  });

  test('«Columnas» abre a 360 px dentro de la pantalla, desde el borde del panel', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version()];
    await montarApi(page, api);
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/cartera');
    await page.locator('[data-columnas] summary').click();

    const lista = (await page.locator('[data-columnas-lista]').boundingBox())!;
    const panel = (await page.locator('[data-productos]').boundingBox())!;

    expect(lista.x).toBeGreaterThanOrEqual(0);
    expect(lista.x + lista.width).toBeLessThanOrEqual(360);
    expect(Math.abs(lista.x - panel.x)).toBeLessThan(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });

  test('la pista queda alineada a la izquierda con el título y con la tabla, a 1280 y a 360', async ({ page }) => {
    await abrir(page);
    // El borde izquierdo del contenido: la caja más su padding.
    const izquierda = (selector: string) =>
      page.locator(selector).first().evaluate((el) => {
        const estilo = getComputedStyle(el);
        return el.getBoundingClientRect().left + parseFloat(estilo.paddingLeft) + parseFloat(estilo.borderLeftWidth);
      });

    for (const ancho of [1280, 360]) {
      await page.setViewportSize({ width: ancho, height: 800 });
      const pista = await izquierda('#segmento-hint');
      expect(Math.abs(pista - (await izquierda('#segmentos-title')))).toBeLessThanOrEqual(1);
      expect(Math.abs(pista - (await izquierda('.segmentos__tabla tbody th')))).toBeLessThanOrEqual(1);
    }

    // Con aire respecto al encabezado.
    const encabezado = (await page.locator('.segmentos .panel__head').boundingBox())!;
    const texto = await page.locator('#segmento-hint').evaluate((el) => {
      const rango = document.createRange();
      rango.selectNodeContents(el);
      return rango.getBoundingClientRect().top;
    });
    expect(texto).toBeGreaterThan(encabezado.y + encabezado.height + 2);
  });
});

test.describe('el segmento calculado en la tabla de productos (T-NUC-F5)', () => {
  const cabeceras = (page: import('@playwright/test').Page) => page.locator('.productos__tabla thead th');
  const casillas = (page: import('@playwright/test').Page) => page.locator('[data-columnas-lista] .columnas__opcion');

  async function abrir(page: import('@playwright/test').Page) {
    const api = apiVacia();
    api.versiones = [version()];
    await montarApi(page, api);
    await page.goto('/cartera');
    await expect(page.locator('.productos__tabla')).toBeVisible();
    return api;
  }

  test('sin elección guardada, abre con el segmento calculado en el lugar de segmento_financiero', async ({ page }) => {
    await abrir(page);

    await expect(cabeceras(page)).toHaveText([
      'Pagaré',
      'Segmento Financiero',
      'Días de atraso',
      'Saldo de capital pendiente',
      'Monto de la cuota',
    ]);
  });

  test('cada celda sale de la clave de su fila, también en los bordes, y va a la izquierda', async ({ page }) => {
    await abrir(page);

    // The first seven fake products: 0, -1, 8, 9, 120, 121 and no value.
    const celdas = page.locator('.productos__tabla tbody tr td:nth-child(2)');
    await expect(celdas.nth(0)).toHaveText('Preventiva');
    await expect(celdas.nth(1)).toHaveText('Preventiva');
    await expect(celdas.nth(2)).toHaveText('1 a 8 días');
    await expect(celdas.nth(3)).toHaveText('9 a 30 días');
    await expect(celdas.nth(4)).toHaveText('91 a 120 días');
    await expect(celdas.nth(5)).toHaveText('Más de 120 días');
    await expect(celdas.nth(6)).toHaveText('Sin dato de días de atraso');
    await expect(celdas.first()).not.toHaveClass(/num/);
    await expect(cabeceras(page).nth(1)).not.toHaveClass(/num/);
  });

  test('los valores salen por clave también en inglés', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: 'en' })));
    await abrir(page);

    await expect(cabeceras(page).nth(1)).toHaveText('Financial Segment');
    const celdas = page.locator('.productos__tabla tbody tr td:nth-child(2)');
    await expect(celdas.nth(2)).toHaveText('1 to 8 days');
    await expect(celdas.nth(5)).toHaveText('More than 120 days');
    await expect(celdas.nth(6)).toHaveText('Days overdue missing');
  });

  test('una elección guardada con segmento_financiero se respeta tal cual', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cartera:columnas', JSON.stringify(['pagare', 'segmento_financiero', 'dias_atraso'])));
    await abrir(page);

    await expect(cabeceras(page)).toHaveText(['Pagaré', 'Segmento financiero de la sábana', 'Días de atraso']);
  });

  test('en «Columnas» es la segunda, marcada y sin marca; segmento_financiero va sin marcar y se puede marcar', async ({ page }) => {
    await abrir(page);
    await page.locator('[data-columnas] summary').click();

    await expect(casillas(page).nth(0)).toContainText('Pagaré');
    const segundo = casillas(page).nth(1);
    await expect(segundo).toHaveText('Segmento Financiero');
    await expect(segundo.getByRole('checkbox')).toBeChecked();
    await expect(segundo.getByRole('checkbox')).toHaveAttribute('value', '@segmento_calculado');
    await expect(segundo.locator('.tag')).toHaveCount(0);
    const financiero = casillas(page).filter({ hasText: 'Segmento financiero de la sábana' }).getByRole('checkbox');
    await expect(financiero).not.toBeChecked();

    await financiero.check();
    await expect(cabeceras(page).filter({ hasText: 'Segmento financiero de la sábana' })).toHaveCount(1);
  });

  test('desmarcarlo lo quita y se recuerda al recargar; volver a marcarlo lo pone segundo', async ({ page }) => {
    await abrir(page);
    await page.locator('[data-columnas] summary').click();
    const casilla = casillas(page).nth(1).getByRole('checkbox');

    await casilla.uncheck();
    await expect(cabeceras(page).filter({ hasText: /^Segmento Financiero$/ })).toHaveCount(0);

    await page.reload();
    await expect(page.locator('.productos__tabla')).toBeVisible();
    await expect(cabeceras(page).filter({ hasText: /^Segmento Financiero$/ })).toHaveCount(0);

    await page.locator('[data-columnas] summary').click();
    await casillas(page).nth(1).getByRole('checkbox').check();
    await expect(cabeceras(page).nth(1)).toHaveText('Segmento Financiero');
  });

  test('el calculado y el campo de la sábana se leen distintos, en «Segmentar por», «Ordenar por» y «Columnas»', async ({ page }) => {
    await abrir(page);
    const segmentar = page.getByLabel('Segmentar por').locator('option');

    await expect(segmentar.nth(1)).toHaveText('Segmento Financiero');
    await expect(segmentar.filter({ hasText: /^Segmento financiero de la sábana$/ })).toHaveCount(1);
    await expect(page.getByLabel('Ordenar por').locator('option[value="segmento_financiero"]')).toHaveText('Segmento financiero de la sábana');
    await expect(page.locator('#segmento-hint')).toContainText('no es el campo «Segmento financiero de la sábana»');

    await page.locator('[data-columnas] summary').click();
    const casillas = page.locator('[data-columnas-lista] .columnas__opcion');
    await expect(casillas.nth(1)).toHaveText('Segmento Financiero');
    await expect(casillas.filter({ hasText: /^Segmento financiero de la sábana$/ })).toHaveCount(1);
  });

  test('en inglés, «Financial Segment» y «Financial segment from the source file»', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: 'en' })));
    await abrir(page);
    const segmentar = page.getByLabel('Segment by', { exact: true }).locator('option');

    await expect(segmentar.nth(1)).toHaveText('Financial Segment');
    await expect(segmentar.filter({ hasText: /^Financial segment from the source file$/ })).toHaveCount(1);
    await expect(page.locator('#segmento-hint')).toContainText('it is not the "Financial segment from the source file" field');
  });

  test('«Ordenar por» no ofrece el segmento calculado', async ({ page }) => {
    await abrir(page);

    await expect(page.locator('select option[value="@segmento_calculado"]')).toHaveCount(1); // only «Segmentar por»
    await expect(page.getByLabel('Ordenar por').locator('option[value$="@segmento_calculado"]')).toHaveCount(0);
  });
});

test.describe('encabezado y barra del resultado (P-5-6)', () => {
  const barra = (page: Page) => page.locator('[data-resultado-barra]');

  async function abrir(page: Page, ancho: number, alto = 700) {
    const api = apiVacia();
    api.versiones = [version()];
    await montarApi(page, api);
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto('/cartera');
    await expect(page.locator('[data-disponibles]')).toHaveText('3,200');
    return api;
  }

  test('el único h1 es «Cartera» y la pestaña también', async ({ page }) => {
    await abrir(page, 1280);

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cartera');
    await expect(page).toHaveTitle('Cartera — auto_cusco');
  });

  test('a 1000 la barra está pegada al pie y dice los dos números, también sin cantidad y con una cantidad mayor', async ({ page }) => {
    await abrir(page, 1000);

    await expect(barra(page)).toBeVisible();
    await expect(barra(page)).toHaveText('3,200 cumplen · 3,200 van');
    const caja = (await barra(page).boundingBox())!;
    expect(caja.y + caja.height).toBeGreaterThan(699);
    // The page keeps its height free at the foot, so a focused control is not left under it.
    const reserva = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom));
    expect(reserva).toBeGreaterThanOrEqual(caja.height);

    await page.getByLabel('Cantidad (primeros n)').fill('2');
    await expect(barra(page)).toHaveText('3,200 cumplen · 2 van');
    await page.getByLabel('Cantidad (primeros n)').fill('9000');
    await expect(barra(page)).toHaveText('3,200 cumplen · 3,200 van');
  });

  test('a 1280 no se ve', async ({ page }) => {
    await abrir(page, 1280);

    await expect(barra(page)).toBeHidden();
  });

  test('con las cifras de «Métricas» a la vista se va, y al volver arriba vuelve, sin mover la página', async ({ page }) => {
    await abrir(page, 360, 700);
    await expect(barra(page)).toBeVisible();

    await page.locator('[data-flujo]').scrollIntoViewIfNeeded();
    await expect(barra(page)).toBeHidden();
    const y = await page.evaluate(() => scrollY);
    const flujoY = (await page.locator('[data-flujo]').boundingBox())!.y;
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => scrollY)).toBe(y);
    expect((await page.locator('[data-flujo]').boundingBox())!.y).toBe(flujoY);

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(barra(page)).toBeVisible();
  });

  test('un filtro nuevo la actualiza sin desplazar la página', async ({ page }) => {
    await abrir(page, 360, 700);
    await page.getByLabel('Cantidad (primeros n)').scrollIntoViewIfNeeded();
    const y = await page.evaluate(() => scrollY);

    await page.getByLabel('Cantidad (primeros n)').fill('5');

    await expect(barra(page)).toHaveText('3,200 cumplen · 5 van');
    expect(await page.evaluate(() => scrollY)).toBe(y);
  });

  test('sin fechas, sin vigente y sin conexión no se ve', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version({ vigente: false, estado: 'fallida' })];
    api.resumen = () => ({ estado: 404, cuerpo: { detail: 'La fecha no tiene una version vigente de sabana' } });
    await montarApi(page, api);
    await page.setViewportSize({ width: 360, height: 700 });
    await page.goto('/cartera');
    await expect(page.getByRole('heading', { name: /no tiene cartera/ })).toBeVisible();
    await expect(barra(page)).toBeHidden();

    const sinFechas = apiVacia();
    await page.unroute('**/api/**');
    await montarApi(page, sinFechas);
    await page.goto('/cartera');
    await expect(page.getByRole('heading', { name: 'Todavía no hay cartera que seleccionar.' })).toBeVisible();
    await expect(barra(page)).toBeHidden();

    await page.unroute('**/api/**');
    await page.route('**/api/**', (ruta) => ruta.abort('connectionrefused'));
    await page.goto('/cartera');
    await expect(page.getByRole('heading', { name: 'Sin conexión con la API' })).toBeVisible();
    await expect(barra(page)).toBeHidden();
  });

  test('ningún elemento enfocado queda tapado por la barra', async ({ page }) => {
    await abrir(page, 360, 700);

    await page.getByRole('button', { name: 'Agregar filtro' }).focus();
    await page.keyboard.press('Tab');
    // Until the end of the page (the body takes the focus after the last control).
    for (let i = 0; i < 60; i += 1) {
      const enfocado = (await page.evaluate(() => {
        const nodo = document.activeElement!;
        const caja = nodo.getBoundingClientRect();
        return nodo === document.body ? null : { arriba: caja.top, abajo: caja.bottom };
      }))!;
      if (enfocado === null) break;
      const barraCaja = await barra(page).boundingBox();
      if (barraCaja) {
        const tapado = enfocado.abajo > barraCaja.y + 1 && enfocado.arriba < barraCaja.y + barraCaja.height - 1;
        expect(tapado).toBe(false);
      }
      await page.keyboard.press('Tab');
    }
  });

  for (const ancho of [360, 1024, 1280]) {
    test(`«Ordenar por» se lee entero a ${ancho} px`, async ({ page }) => {
      await abrir(page, ancho, 900);

      const orden = page.getByLabel('Ordenar por');
      const caja = (await orden.boundingBox())!;
      const grupo = (await orden.locator('xpath=ancestor::fieldset[1]').boundingBox())!;
      expect(caja.width).toBeGreaterThan(grupo.width * 0.9 - 32);
      const ancho_opcion = await orden.evaluate((select) => {
        const lienzo = document.createElement('canvas').getContext('2d')!;
        lienzo.font = getComputedStyle(select).font;
        const opcion = [...(select as HTMLSelectElement).options].find((o) => o.value === 'segmento_financiero')!;
        return lienzo.measureText(opcion.text).width;
      });
      expect(caja.width).toBeGreaterThan(ancho_opcion);
    });
  }

  test('sin conexión sale el bloque y «Reintentar» deja la pantalla', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [version()];
    let caida = true;
    await montarApi(page, api);
    await page.route('**/api/**', (ruta) => (caida ? ruta.abort('connectionrefused') : ruta.fallback()));
    await page.goto('/cartera');
    await expect(page.getByRole('heading', { name: 'Sin conexión con la API' })).toBeVisible();

    caida = false;
    await page.getByRole('button', { name: 'Reintentar' }).click();

    await expect(page.locator('[data-disponibles]')).toHaveText('3,200');
    await expect(page.getByRole('heading', { name: 'Sin conexión con la API' })).toBeHidden();
  });
});

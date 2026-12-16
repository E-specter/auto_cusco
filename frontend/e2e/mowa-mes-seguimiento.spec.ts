/**
 * MOWA MES follow-up, end to end against an intercepted API (scenarios S1 to
 * S7 agreed with dev_backend in T-MM-B7).
 *
 * What a wrong screen costs here is a campaign read as sent when it was not:
 * so "sent" is checked apart from the rows that merely match the campaign, and
 * a MES id imported twice never overwrites without asking. Every value is
 * synthetic: 900000xxx phones, 99xxxxxxx MES ids.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  MES_ACTUAL,
  apiMowaMes,
  campanaSintetica,
  conciliacionSintetica,
  consumoSintetico,
  exclusionesSinteticas,
  montarApiMowaMes,
  SIN_TARIFA_GUARDADA,
  type ApiFalsaMowaMes,
} from './api-falsa-mowa-mes';

const RUTA = '/mowa-mes/seguimiento';

// The API sends timestamps in UTC; the screen shows them in the analyst's time,
// which is Lima's. Pinning the zone makes that conversion part of the scenario.
test.use({ timezoneId: 'America/Lima' });

const REPORTE = {
  name: 'REPORTE_SINTETICO.xlsx',
  mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  buffer: Buffer.from('reporte sintetico de prueba'),
};

/**
 * The month `delta` months from the fixed one (`MES_ACTUAL`), never from Node's clock. It is not `moverMes` of
 * `src/lib/mowa-mes-seguimiento.ts`: that module reaches `i18n`, whose JSON the specs' loader cannot import.
 */
function mesRelativo(delta: number): string {
  const [anio, mes] = MES_ACTUAL.split('-').map(Number);
  const indice = anio * 12 + (mes - 1) + delta;
  return `${Math.floor(indice / 12)}-${String((indice % 12) + 1).padStart(2, '0')}`;
}

/** Requests to exactly `ruta` (query ignored). */
const pedidosA = (api: ApiFalsaMowaMes, metodo: string, ruta: string) =>
  api.pedidos.filter((p) => p.metodo === metodo && p.ruta.split('?')[0] === ruta);

const parametro = (ruta: string, nombre: string) => new URL(ruta, 'http://x').searchParams.get(nombre);

const cifra = (page: Page, host: string, etiqueta: string) =>
  page.locator(host).locator('.stat', { hasText: etiqueta }).locator('.stat__value');

async function abrir(page: Page, api: ApiFalsaMowaMes): Promise<void> {
  await montarApiMowaMes(page, api);
  await page.goto(RUTA);
  await expect(page.getByRole('heading', { name: 'Seguimiento de MOWA MES', level: 1 })).toBeVisible();
}

async function importarReporte(page: Page): Promise<void> {
  await page.getByLabel('Archivo del reporte').setInputFiles(REPORTE);
  await page.getByRole('button', { name: 'Importar reporte' }).click();
}

test.describe('S1: listado de campañas', () => {
  test('lista las más recientes primero, pagina de a 20 y separa productos, supervisión y total', async ({ page }) => {
    const api = apiMowaMes();
    api.campanas = Array.from({ length: 25 }, (_, i) =>
      campanaSintetica({ id: 25 - i, descripcion: `Campaña sintética ${25 - i}` }),
    );
    await abrir(page, api);

    const filas = page.locator('.mm-campanas__tabla tbody tr');
    await expect(filas).toHaveCount(20);
    await expect(filas.first()).toContainText('Campaña sintética 25');
    // creado_en 02:00 UTC on the 15th crosses midnight: in Lima it is still the 14th.
    await expect(filas.first().getByRole('cell', { name: '14.09 · 21:00' })).toBeVisible();
    await expect(page.locator('[data-campanas-cuenta]')).toHaveText('25 campañas');
    const paginador = page.locator('[data-campanas-pager]');
    await expect(paginador.locator('[data-page-range]')).toHaveText('1–20 de 25');

    // RF-41: the detail never folds supervision into the products.
    await expect(page.getByRole('heading', { name: 'Campaña 25' })).toBeVisible();
    await expect(cifra(page, '[data-detalle-cifras]', 'Productos cargados')).toHaveText('980');
    await expect(cifra(page, '[data-detalle-cifras]', 'Supervisión')).toHaveText('2');
    await expect(cifra(page, '[data-detalle-cifras]', 'Total cargados')).toHaveText('982');

    await paginador.getByRole('button', { name: 'Siguientes' }).click();

    await expect(filas).toHaveCount(5);
    await expect(paginador.locator('[data-page-range]')).toHaveText('21–25 de 25');
    expect(pedidosA(api, 'GET', '/mowa-mes/campanas').map((p) => parametro(p.ruta, 'desplazamiento'))).toEqual([
      '0',
      '20',
    ]);
  });

  test('el detalle trae los datos del formulario de MES, con «Copiar» en cada uno', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const api = apiMowaMes();
    api.campanas = [
      campanaSintetica({ id: 2, descripcion: 'Segunda sintética', envios: ['2026-09-16T10:00:00-05:00'] }),
      campanaSintetica({ id: 1, descripcion: 'Primera sintética' }),
    ];
    await abrir(page, api);

    const bloque = page.locator('[data-detalle-formulario]');
    await expect(bloque.getByRole('heading', { name: 'Datos del formulario de MES' })).toBeVisible();
    const filas = bloque.locator('dl > div');
    await expect(filas.locator('dt')).toHaveText([
      'Tipo de carga',
      'Descripción de la campaña',
      'Salida',
      'Herramientas',
      'Programación del envío',
    ]);
    await expect(filas.nth(1).locator('.mm-subir__valor')).toHaveText('Segunda sintética');
    await expect(filas.nth(3).locator('.mm-subir__valor')).toHaveText('Blacklist Indecopi');

    // Between «Archivos de carga» and «Reporte de enviados».
    const orden = (await page.locator('[data-detalle-cuerpo] h3').allTextContents()).map((h) => h.trim());
    expect(orden.indexOf('Datos del formulario de MES')).toBe(orden.indexOf('Archivos de carga') + 1);
    expect(orden.indexOf('Reporte de enviados')).toBe(orden.indexOf('Datos del formulario de MES') + 1);

    await bloque.getByRole('button', { name: 'Copiar Salida', exact: true }).click();
    await expect(bloque.getByRole('status')).toHaveText('Copiado: Salida');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Número largo');

    // Another campaign: its data, no row of the previous one.
    await page.getByRole('button', { name: 'Ver la campaña 1' }).click();
    await expect(filas).toHaveCount(5);
    await expect(filas.nth(1).locator('.mm-subir__valor')).toHaveText('Primera sintética');
  });

  test('sin campañas lo dice en vez de mostrar una tabla vacía', async ({ page }) => {
    const api = apiMowaMes();
    api.campanas = [];
    await abrir(page, api);

    await expect(page.getByText('Todavía no hay campañas generadas.')).toBeVisible();
    await expect(page.getByText('Elige una campaña para ver su detalle.')).toBeVisible();
  });
});

test.describe('S2: consumo del límite mensual', () => {
  test('cambia de mes, pide ese mes y marca el exceso', async ({ page }) => {
    const anterior = mesRelativo(-1);
    const api = apiMowaMes();
    api.consumo = (mes) =>
      mes === anterior
        ? consumoSintetico(mes, { cargados_mes: 2_600_000, total: 2_600_000, disponible: -100_000, excedido: true })
        : consumoSintetico(mes);
    await abrir(page, api);

    const cargados = cifra(page, '[data-limite-cifras]', 'Cargados en el mes');
    await expect(cargados).toHaveText('982');
    await expect(page.locator('[data-limite-excedido]')).toBeHidden();

    await page.getByRole('button', { name: 'Mes anterior' }).click();

    await expect(cargados).toHaveText('2,600,000');
    await expect(cifra(page, '[data-limite-cifras]', 'Disponible')).toHaveText('-100,000');
    await expect(page.getByText('El mes superó el límite: 2,600,000 cargados de 2,500,000.')).toBeVisible();
    expect(pedidosA(api, 'GET', '/mowa-mes/limite-mensual').map((p) => parametro(p.ruta, 'mes'))).toEqual([
      mesRelativo(0),
      anterior,
    ]);
  });
});

test.describe('archivos de carga', () => {
  test('descarga con el nombre y el resumen que manda el servidor', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    const descarga = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Descargar el archivo 1' }).click();

    expect((await descarga).suggestedFilename()).toBe('mowa_mes_campana_1_1_de_1.xlsx');
    await expect(page.getByText('Archivo 1 de 1 descargado: 982 filas, 2 de supervisión.')).toBeVisible();
  });
});

test.describe('S3: importar y conciliar', () => {
  test('enviados cuenta solo el estado «enviado» y lo que coincide por id no se rotula como enviado', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);
    await expect(
      page.getByText('Todavía no se importó ningún reporte de enviados para esta campaña.'),
    ).toBeVisible();

    await importarReporte(page);

    await expect(page.getByText('Reporte importado.')).toBeVisible();
    const total = page.locator('.mm-conciliacion__tabla tr[data-grupo="total"]');
    await expect(total.getByRole('cell').nth(0)).toHaveText('982');
    await expect(total.getByRole('cell').nth(1)).toHaveText('952');
    await expect(total.getByRole('cell').nth(2)).toHaveText('30');
    await expect(page.locator('.mm-conciliacion__tabla tr[data-grupo="supervision"]').getByRole('cell').nth(1)).toHaveText('2');

    const ids = page.locator('.mm-ids__tabla');
    await expect(ids.getByRole('columnheader', { name: 'Coinciden con la campaña (cualquier estado)' })).toBeVisible();
    await expect(ids.getByRole('columnheader', { name: /enviad/i })).toHaveCount(0);
    await expect(ids.getByRole('cell', { name: '977' })).toBeVisible();
    await expect(page.getByText('Filas del reporte sin correspondencia en la campaña: 8')).toBeVisible();
    // importado_en 02:30 UTC on the 16th crosses midnight: in Lima it is the 15th.
    await expect(
      page.getByText('ID campaña 990000001 · REPORTE_SINTETICO.xlsx · 985 filas · 15.09 · 21:30'),
    ).toBeVisible();

    const [envio] = pedidosA(api, 'POST', '/mowa-mes/campanas/1/reportes');
    expect(envio.cuerpo).toContain('name="archivo"');
    expect(envio.cuerpo).toMatch(/name="reemplazar"\r\n\r\nfalse/);
  });

  test('sin archivo elegido no llama a la API', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await page.getByRole('button', { name: 'Importar reporte' }).click();

    await expect(page.locator('[data-reporte-error]')).toHaveText('Elige el archivo del reporte.');
    expect(pedidosA(api, 'POST', '/mowa-mes/campanas/1/reportes')).toEqual([]);
  });
});

test.describe('S4: reimportar un id ya importado', () => {
  test('pide confirmación con «No reemplazar» preseleccionado y reenvía con reemplazar=true', async ({ page }) => {
    const api = apiMowaMes();
    api.respuestas.importarReporte = [
      { estado: 409, cuerpo: { detail: 'Ya se importó el reporte de los ID campaña 990000001; confirma para reemplazarlo.' } },
      { estado: 201, cuerpo: conciliacionSintetica(1) },
    ];
    await abrir(page, api);

    await importarReporte(page);

    const dialogo = page.getByRole('dialog', { name: 'Este reporte ya estaba importado' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByText('Ya se importó el reporte de los ID campaña 990000001; confirma para reemplazarlo.')).toBeVisible();
    await expect(dialogo.getByRole('button', { name: 'No reemplazar' })).toBeFocused();

    await dialogo.getByRole('button', { name: 'Reemplazar', exact: true }).click();

    await expect(page.getByText('Reporte importado.')).toBeVisible();
    const envios = pedidosA(api, 'POST', '/mowa-mes/campanas/1/reportes');
    expect(envios).toHaveLength(2);
    expect(envios[1].cuerpo).toMatch(/name="reemplazar"\r\n\r\ntrue/);
  });

  test('«No reemplazar» cierra sin volver a enviar', async ({ page }) => {
    const api = apiMowaMes();
    api.respuestas.importarReporte = [{ estado: 409, cuerpo: { detail: 'Ya se importó el reporte de los ID campaña 990000001; confirma para reemplazarlo.' } }];
    await abrir(page, api);

    await importarReporte(page);
    const dialogo = page.getByRole('dialog', { name: 'Este reporte ya estaba importado' });
    await dialogo.getByRole('button', { name: 'No reemplazar' }).click();

    await expect(dialogo).toBeHidden();
    expect(pedidosA(api, 'POST', '/mowa-mes/campanas/1/reportes')).toHaveLength(1);
  });
});

test.describe('T-MM-F13: las tablas de la conciliación se apilan a 360 px', () => {
  for (const idioma of ['es', 'en'] as const) {
    test(`en ${idioma === 'es' ? 'español' : 'inglés'} nada se sale de su caja ni de la página, y cada celda lleva el texto de su cabecera`, async ({ page }) => {
      await page.addInitScript((elegido) => {
        localStorage.setItem('app:appearance', JSON.stringify({ language: elegido }));
      }, idioma);
      await page.setViewportSize({ width: 360, height: 780 });
      const api = apiMowaMes();
      api.conciliaciones.set(
        1,
        conciliacionSintetica(1, {
          por_id: [
            { mes_id: 990000001, filas: 985, con_correspondencia: 977 },
            { mes_id: 990000777, filas: 12, con_correspondencia: 0 },
          ],
        }),
      );
      await montarApiMowaMes(page, api);
      await page.goto(RUTA);
      await expect(page.locator('.mm-ids__tabla tbody tr')).toHaveCount(2);

      const geometria = await page.evaluate(() => {
        const tablas = [...document.querySelectorAll<HTMLTableElement>('.mm-conciliacion__tabla, .mm-ids__tabla')];
        const fuera = tablas.flatMap((tabla) => {
          const caja = tabla.closest('.table-scroll')!.getBoundingClientRect();
          return [...tabla.querySelectorAll('th, td')].filter((n) => {
            const r = n.getBoundingClientRect();
            return r.width > 0 && (r.left < caja.left - 0.5 || r.right > caja.right + 0.5);
          });
        });
        // The text of a column's header, by position: what each cell of that column must carry as its label.
        const cabeceras = (tabla: HTMLTableElement) => [...tabla.querySelectorAll('thead th')].map((th) => th.textContent);
        const celdas = tablas.flatMap((tabla) =>
          [...tabla.querySelectorAll('tbody tr')].flatMap((fila) =>
            [...fila.children].map((celda, i) => ({ etiqueta: (celda as HTMLElement).dataset.etiqueta ?? null, cabecera: cabeceras(tabla)[i] })),
          ),
        );
        const coinciden = document.querySelector<HTMLElement>('.mm-ids__tabla td:nth-child(3)')!;
        const cajaCoinciden = coinciden.closest('.table-scroll')!;
        return {
          pagina: document.documentElement.scrollWidth,
          vista: window.innerWidth,
          tablas: tablas.length,
          fuera: fuera.length,
          celdas: celdas.length,
          sinEtiqueta: celdas.filter((c) => c.etiqueta === null || c.etiqueta !== c.cabecera).length,
          // The label is drawn (the `::before` of the cell), not only an attribute.
          etiquetaDibujada: getComputedStyle(coinciden, '::before').content,
          cabeceraCoinciden: cabeceras(coinciden.closest('table') as HTMLTableElement)[2],
          sinDesplazar: cajaCoinciden.scrollWidth <= cajaCoinciden.clientWidth,
        };
      });

      expect(geometria.pagina).toBeLessThanOrEqual(geometria.vista);
      expect(geometria.tablas).toBe(2);
      expect(geometria.fuera).toBe(0);
      expect(geometria.celdas).toBeGreaterThan(0);
      expect(geometria.sinEtiqueta).toBe(0);
      expect(geometria.etiquetaDibujada).toBe(`"${geometria.cabeceraCoinciden}"`);
      expect(geometria.cabeceraCoinciden).toBe(idioma === 'es' ? 'Coinciden con la campaña (cualquier estado)' : 'Match the campaign (any status)');
      expect(geometria.sinDesplazar).toBe(true);
    });
  }
});

test.describe('S5: id sin correspondencia', () => {
  test('advierte con el ID campaña que no es de esta campaña', async ({ page }) => {
    const api = apiMowaMes();
    api.respuestas.importarReporte = [
      {
        estado: 201,
        cuerpo: conciliacionSintetica(1, {
          por_id: [
            { mes_id: 990000001, filas: 985, con_correspondencia: 977 },
            { mes_id: 990000777, filas: 12, con_correspondencia: 0 },
          ],
          advertencias: [
            { codigo: 'id_sin_correspondencia', tipo: 'advertencia', mes_id: 990000777, detalle: 'detalle del servidor' },
          ],
        }),
      },
    ];
    await abrir(page, api);

    await importarReporte(page);

    await expect(
      page.getByText(
        'Un ID campaña del reporte no coincide con ninguna fila cargada de esta campaña: probablemente es de otra. ID campaña: 990000777.',
      ),
    ).toBeVisible();
  });
});

test.describe('RF-MM-34: el id de MES se llama «ID campaña», como en MES', () => {
  const TEXTOS = {
    es: {
      intro: 'Sube el reporte de enviados que descargas de MES para esta campaña. Cada ID campaña del archivo (la columna «id») queda asociado a ella.',
      reemplazo: 'Si reemplazas, las filas de ese ID campaña se sustituyen por las del archivo nuevo y la conciliación se recalcula.',
      titulo: 'Por ID campaña',
      columna: 'ID campaña',
      reporte: 'ID campaña 990000001 · REPORTE_SINTETICO.xlsx · 985 filas ·',
      nota: 'Dice si el ID campaña es de esta campaña, no cuánto se envió.',
      advertencia: 'Un ID campaña del reporte no coincide con ninguna fila cargada de esta campaña: probablemente es de otra. ID campaña: 990000777.',
    },
    en: {
      intro: 'Upload the sent report you download from MES for this campaign. Every MES campaign ID in the file (“ID campaña” in MES, the “id” column) is linked to it.',
      reemplazo: 'If you replace it, the rows of that MES campaign ID are replaced by those of the new file and the reconciliation is recalculated.',
      titulo: 'By MES campaign ID',
      columna: 'Campaign ID',
      reporte: 'Campaign ID 990000001 · REPORTE_SINTETICO.xlsx · 985 rows ·',
      nota: 'It tells whether the campaign ID belongs to this campaign, not how much was sent.',
      advertencia: 'A campaign ID in the report matches no loaded row of this campaign: it probably belongs to another one. Campaign ID: 990000777.',
    },
  } as const;

  for (const idioma of ['es', 'en'] as const) {
    test(`en ${idioma === 'es' ? 'español' : 'inglés'} la importación, el reemplazo, la conciliación y la advertencia lo nombran así`, async ({ page }) => {
      await page.addInitScript((elegido) => {
        localStorage.setItem('app:appearance', JSON.stringify({ language: elegido }));
      }, idioma);
      const t = TEXTOS[idioma];
      const api = apiMowaMes();
      api.respuestas.importarReporte = [
        { estado: 409, cuerpo: { detail: 'Ya se importó el reporte de los ID campaña 990000001; confirma para reemplazarlo.' } },
        {
          estado: 201,
          cuerpo: conciliacionSintetica(1, {
            por_id: [
              { mes_id: 990000001, filas: 985, con_correspondencia: 977 },
              { mes_id: 990000777, filas: 12, con_correspondencia: 0 },
            ],
            advertencias: [{ codigo: 'id_sin_correspondencia', tipo: 'advertencia', mes_id: 990000777, detalle: 'detalle del servidor' }],
          }),
        },
      ];
      await montarApiMowaMes(page, api);
      await page.goto(RUTA);

      // The intro of the import (its text is in the markup too, as the fallback of the key).
      const intro = page.locator('[data-i18n="mowaMes.seguimiento.reporte.intro"]');
      await expect(intro).toBeVisible();
      await expect(intro).toHaveText(t.intro);

      await page.getByLabel(idioma === 'es' ? 'Archivo del reporte' : 'Report file').setInputFiles(REPORTE);
      await page.getByRole('button', { name: idioma === 'es' ? 'Importar reporte' : 'Import report' }).click();

      const dialogo = page.getByRole('dialog');
      await expect(dialogo).toBeVisible();
      const cuerpo = dialogo.locator('[data-i18n="mowaMes.seguimiento.reemplazar.body"]');
      await expect(cuerpo).toBeVisible();
      await expect(cuerpo).toHaveText(t.reemplazo);
      await dialogo.getByRole('button', { name: idioma === 'es' ? 'Reemplazar' : 'Replace', exact: true }).click();

      await expect(page.getByText(t.titulo, { exact: true })).toBeVisible();
      await expect(page.locator('.mm-ids__tabla').getByRole('columnheader', { name: t.columna, exact: true })).toBeVisible();
      await expect(page.getByText(t.nota, { exact: true })).toBeVisible();
      await expect(page.getByText(t.reporte)).toBeVisible();
      await expect(page.getByText(t.advertencia)).toBeVisible();
    });
  }
});

test.describe('RF-57: el reporte llega en cualquiera de los formatos de la sábana', () => {
  const ACCEPT = '.xlsx,.xlsb,.xls,.ods,.csv,.tsv,.txt,.json';
  const CSV = {
    name: 'REPORTE_SINTETICO.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('id;estado;numero\n990000001;enviado;900000001\n'),
  };

  test('el campo ofrece los ocho formatos y el hint los nombra', async ({ page }) => {
    await abrir(page, apiMowaMes());

    await expect(page.getByLabel('Archivo del reporte')).toHaveAttribute('accept', ACCEPT);
    await expect(page.locator('#mm-reporte-hint')).toHaveText(
      'El reporte que descargas de MES, en Excel (.xlsx, .xlsb, .xls, .ods), CSV (.csv, .tsv, .txt) o JSON, hasta 32 MB.',
    );
  });

  test('en inglés el hint también nombra los ocho formatos', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' }));
    });
    await montarApiMowaMes(page, apiMowaMes());
    await page.goto(RUTA);

    await expect(page.locator('#mm-reporte-hint')).toHaveText(
      'The report you download from MES, as Excel (.xlsx, .xlsb, .xls, .ods), CSV (.csv, .tsv, .txt) or JSON, up to 32 MB.',
    );
  });

  test('importar un .csv: se muestra su nombre, viaja tal cual y la conciliación se pinta', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await page.getByLabel('Archivo del reporte').setInputFiles(CSV);
    await expect(page.locator('[data-reporte-nombre]')).toHaveText('REPORTE_SINTETICO.csv');
    await page.getByRole('button', { name: 'Importar reporte' }).click();

    await expect(page.getByText('Reporte importado.')).toBeVisible();
    await expect(page.locator('[data-reporte-error]')).toBeEmpty();
    const subida = pedidosA(api, 'POST', '/mowa-mes/campanas/1/reportes');
    expect(subida).toHaveLength(1);
    expect(String(subida[0].cuerpo)).toContain('filename="REPORTE_SINTETICO.csv"');
    await expect(page.locator('.mm-conciliacion__tabla tr[data-grupo="total"]').getByRole('cell').nth(1)).toHaveText('952');
  });

  for (const extension of ['.xlsx', '.xlsb', '.xls', '.ods', '.csv', '.tsv', '.txt', '.json']) {
    test(`la API falsa acepta ${extension}`, async ({ page }) => {
      const api = apiMowaMes();
      await abrir(page, api);

      await page.getByLabel('Archivo del reporte').setInputFiles({
        name: `REPORTE_SINTETICO${extension}`,
        mimeType: 'application/octet-stream',
        buffer: Buffer.from('reporte sintetico de prueba'),
      });
      await page.getByRole('button', { name: 'Importar reporte' }).click();

      await expect(page.getByText('Reporte importado.')).toBeVisible();
    });
  }

  test('un formato fuera de la lista lo rechaza la API y el motivo sale junto al archivo', async ({ page }) => {
    await abrir(page, apiMowaMes());

    await page.getByLabel('Archivo del reporte').setInputFiles({
      name: 'REPORTE_SINTETICO.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('no es un reporte'),
    });
    await page.getByRole('button', { name: 'Importar reporte' }).click();

    await expect(page.locator('[data-reporte-error]')).toContainText('El formato de REPORTE_SINTETICO.pdf no es reconocido');
    await expect(page.getByLabel('Archivo del reporte')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Reporte importado.')).toBeHidden();
  });
});

test.describe('S6: reportes rechazados', () => {
  test('un 400 muestra el motivo del servidor junto al archivo', async ({ page }) => {
    const api = apiMowaMes();
    api.respuestas.importarReporte = [{ estado: 400, cuerpo: { detail: 'Faltan columnas en el reporte: estado' } }];
    await abrir(page, api);

    await importarReporte(page);

    await expect(page.locator('[data-reporte-error]')).toHaveText('Faltan columnas en el reporte: estado');
    await expect(page.getByLabel('Archivo del reporte')).toHaveAttribute('aria-invalid', 'true');
  });

  test('un 413 muestra un mensaje propio y traducido, no el detalle crudo', async ({ page }) => {
    const api = apiMowaMes();
    api.respuestas.importarReporte = [{ estado: 413, cuerpo: { detail: 'Request Entity Too Large' } }];
    await abrir(page, api);

    await importarReporte(page);

    await expect(page.locator('[data-reporte-error]')).toHaveText('El archivo supera el máximo de 32 MB.');
  });
});

test.describe('S7: exclusiones', () => {
  test('se filtran por motivo y se paginan de a 50', async ({ page }) => {
    const api = apiMowaMes();
    api.exclusiones.set(1, exclusionesSinteticas(120));
    await abrir(page, api);

    const filas = page.locator('.mm-exclusiones__tabla tbody tr');
    await expect(page.locator('[data-exclusiones-cuenta]')).toHaveText('120 exclusiones');
    await expect(filas).toHaveCount(50);

    const paginador = page.locator('[data-exclusiones-pager]');
    await paginador.getByRole('button', { name: 'Siguientes' }).click();
    await expect(paginador.locator('[data-page-range]')).toHaveText('51–100 de 120');

    await page.getByLabel('Motivo', { exact: true }).selectOption('telefono_invalido');

    await expect(page.locator('[data-exclusiones-cuenta]')).toHaveText('20 exclusiones');
    await expect(filas).toHaveCount(20);
    await expect(filas.first()).toContainText('Teléfono inválido');
    const ultimo = pedidosA(api, 'GET', '/mowa-mes/campanas/1/exclusiones').at(-1)!;
    expect(parametro(ultimo.ruta, 'codigo')).toBe('telefono_invalido');
    // Changing the filter starts again from the first page.
    expect(parametro(ultimo.ruta, 'desplazamiento')).toBe('0');
  });
});

test.describe('idioma y conexión', () => {
  test('en inglés rotula enviados aparte de lo que coincide por id', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' }));
    });
    const api = apiMowaMes();
    api.conciliaciones.set(1, conciliacionSintetica(1));
    await montarApiMowaMes(page, api);
    await page.goto(RUTA);

    await expect(page.getByRole('heading', { name: 'MOWA MES follow-up', level: 1 })).toBeVisible();
    await expect(page.locator('.mm-conciliacion__tabla').getByRole('columnheader', { name: 'Sent', exact: true })).toBeVisible();
    await expect(
      page.locator('.mm-ids__tabla').getByRole('columnheader', { name: 'Match the campaign (any status)' }),
    ).toBeVisible();
  });

  test('sin conexión con la API muestra el aviso en vez de paneles vacíos', async ({ page }) => {
    const api = apiMowaMes();
    api.sinRed = true;
    await montarApiMowaMes(page, api);
    await page.goto(RUTA);

    await expect(page.getByRole('heading', { name: 'Sin conexión con la API' })).toBeVisible();
    await expect(page.locator('[data-contenido]')).toBeHidden();
  });
});

test.describe('F6-B: costos (RF-MM-24)', () => {
  const fila = (page: Page, id: number) =>
    page.locator('.mm-campanas__tabla tbody tr').filter({ hasText: `Campaña sintética ${id}` });
  // After `total`: estimated, then real.
  const COSTO_ESTIMADO = 7;
  const COSTO_REAL = 8;
  const AYUDA = 'Campaña creada antes de guardar la tarifa';

  function tresCampanas(api: ApiFalsaMowaMes): void {
    api.campanas = [
      // Calculated estimate, no report yet: real cost pending.
      campanaSintetica({ id: 3, descripcion: 'Campaña sintética 3' }),
      // A report with zero sent: a real cost of 0.0000 that IS an amount.
      campanaSintetica({ id: 2, descripcion: 'Campaña sintética 2', costo_real: '0.0000', costo_real_estado: 'calculado' }),
      // Created before the rate was stored: neither cost is known.
      campanaSintetica({ id: 1, descripcion: 'Campaña sintética 1', ...SIN_TARIFA_GUARDADA }),
    ];
  }

  test('la tabla trae el costo estimado y el real en columnas propias, y el estado decide qué se lee', async ({
    page,
  }) => {
    const api = apiMowaMes();
    tresCampanas(api);
    await abrir(page, api);

    const cabeceras = page.locator('.mm-campanas__tabla thead th');
    await expect(cabeceras.nth(COSTO_ESTIMADO)).toHaveText('Costo estimado');
    await expect(cabeceras.nth(COSTO_REAL)).toHaveText('Costo real');

    // An amount sits in the numeric column, formatted, never as a float.
    const conMonto = fila(page, 3).locator('td').nth(COSTO_ESTIMADO);
    await expect(conMonto).toHaveText('S/ 19.64');
    await expect(conMonto).toHaveClass(/num/);

    // No report yet: words, muted, not a number and not a zero.
    const pendiente = fila(page, 3).locator('td').nth(COSTO_REAL);
    await expect(pendiente).toHaveText('Pendiente del reporte');
    await expect(pendiente).toHaveClass(/muted/);
    await expect(pendiente).not.toHaveClass(/num/);
    await expect(pendiente).not.toHaveAttribute('title', /.+/);

    // Zero sent with a report: an amount, S/ 0.00, not "pending" and not "not available".
    const cero = fila(page, 2).locator('td').nth(COSTO_REAL);
    await expect(cero).toHaveText('S/ 0.00');
    await expect(cero).toHaveClass(/num/);

    // No stored rate: not available, with the reason for whoever asks for it.
    for (const columna of [COSTO_ESTIMADO, COSTO_REAL]) {
      const sinTarifa = fila(page, 1).locator('td').nth(columna);
      await expect(sinTarifa).toHaveText('No disponible');
      await expect(sinTarifa).toHaveClass(/muted/);
      await expect(sinTarifa).toHaveAttribute('title', AYUDA);
      await expect(sinTarifa).toHaveAttribute('aria-description', AYUDA);
    }
  });

  test('el detalle da el costo estimado con su tarifa y el real según el estado', async ({ page }) => {
    const api = apiMowaMes();
    tresCampanas(api);
    await abrir(page, api);

    await expect(cifra(page, '[data-detalle-cifras]', 'Costo estimado')).toHaveText('S/ 19.64');
    await expect(page.locator('[data-detalle-cifras] .stat', { hasText: 'Costo estimado' })).toContainText('Tarifa S/ 0.02');
    await expect(cifra(page, '[data-detalle-cifras]', 'Costo real')).toHaveText('Pendiente del reporte');

    await page.getByRole('button', { name: 'Ver la campaña 1' }).click();
    await expect(page.getByRole('heading', { name: 'Campaña 1' })).toBeVisible();
    await expect(cifra(page, '[data-detalle-cifras]', 'Costo estimado')).toHaveText('No disponible');
    await expect(cifra(page, '[data-detalle-cifras]', 'Costo real')).toHaveText('No disponible');
    await expect(page.locator('[data-detalle-cifras] .stat', { hasText: 'Costo real' })).toContainText(AYUDA);
  });

  test('importar el reporte trae el costo real al detalle, a la conciliación y a la fila de la lista', async ({
    page,
  }) => {
    const api = apiMowaMes();
    await abrir(page, api);
    await expect(cifra(page, '[data-detalle-cifras]', 'Costo real')).toHaveText('Pendiente del reporte');

    await importarReporte(page);

    await expect(page.getByText('Reporte importado.')).toBeVisible();
    // The reconciliation's own figures: 952 sent × S/ 0.02.
    await expect(page.locator('.mm-conciliacion__costo')).toHaveText('Costo real: S/ 19.04 (952 enviados × S/ 0.02)');
    await expect(cifra(page, '[data-detalle-cifras]', 'Costo real')).toHaveText('S/ 19.04');
  });

  test('sin tarifa guardada, la conciliación dice que el costo real no está disponible', async ({ page }) => {
    const api = apiMowaMes();
    api.campanas = [campanaSintetica({ ...SIN_TARIFA_GUARDADA })];
    api.conciliaciones.set(1, conciliacionSintetica(1, { tarifa_sms: null, costo_real: null, costo_real_estado: 'no_disponible' }));
    await abrir(page, api);

    await expect(page.locator('.mm-conciliacion__costo')).toHaveText('Costo real: No disponible');
  });

  test('el costo del mes va junto al límite, y dice cuántas campañas deja fuera por no tener tarifa', async ({ page }) => {
    const api = apiMowaMes();
    api.consumo = (mes) => consumoSintetico(mes, { costo_mes: '1234.5000', costo_total: '1234.5000', campanas_sin_tarifa: 2 });
    await abrir(page, api);

    await expect(page.locator('[data-costo-mes]')).toHaveText('Costo del mes: S/ 1,234.50 · no incluye 2 campañas sin tarifa');
    // Its own line right under the limit's figures: only the usage bar (M-F7a) sits between them, and nothing else.
    await expect(page.locator('[data-limite-cifras] + .mm-uso + [data-costo-mes]')).toHaveCount(1);
    // The amount in the numeral scale of the limit's figures; the note muted.
    const fuente = (selector: string) =>
      page.locator(selector).first().evaluate((el) => {
        const estilo = getComputedStyle(el);
        return { familia: estilo.fontFamily, tamano: estilo.fontSize, peso: estilo.fontWeight };
      });
    expect(await fuente('[data-costo-mes-valor]')).toEqual(await fuente('[data-limite-cifras] .stat__value'));
    await expect(page.locator('[data-costo-mes-nota]')).toHaveClass(/muted/);
  });

  test('con una sola campaña sin tarifa lo dice en singular, y con ninguna no agrega nada', async ({ page }) => {
    const api = apiMowaMes();
    const anterior = mesRelativo(-1);
    api.consumo = (mes) =>
      mes === anterior ? consumoSintetico(mes, { campanas_sin_tarifa: 1 }) : consumoSintetico(mes);
    await abrir(page, api);

    await expect(page.locator('[data-costo-mes]')).toHaveText('Costo del mes: S/ 19.64');
    // No campaign without a rate: no note at all, not even an empty muted element.
    await expect(page.locator('[data-costo-mes-nota]')).toBeHidden();

    await page.getByRole('button', { name: 'Mes anterior' }).click();
    await expect(page.locator('[data-costo-mes]')).toHaveText('Costo del mes: S/ 19.64 · no incluye 1 campaña sin tarifa');
  });

  test('la tabla de archivos da el nombre real de cada archivo, con su .xlsx', async ({ page }) => {
    const api = apiMowaMes();
    api.campanas = [
      campanaSintetica({
        archivos: [
          { numero: 1, filas: 500, supervision: 2, bytes: 30_000, nombre: 'carga_mayo_1de2.xlsx' },
          { numero: 2, filas: 482, supervision: 0, bytes: 29_000, nombre: 'carga_mayo_2de2.xlsx' },
        ],
      }),
    ];
    await abrir(page, api);

    await expect(page.locator('.mm-archivos__tabla thead th').nth(1)).toHaveText('Nombre');
    await expect(page.locator('.mm-archivos__tabla tbody tr').nth(0).getByRole('cell', { name: 'carga_mayo_1de2.xlsx' })).toBeVisible();
    await expect(page.locator('.mm-archivos__tabla tbody tr').nth(1).getByRole('cell', { name: 'carga_mayo_2de2.xlsx' })).toBeVisible();
  });

  test('en inglés traduce los estados y el costo del mes', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' }));
    });
    const api = apiMowaMes();
    api.campanas = [campanaSintetica({ ...SIN_TARIFA_GUARDADA })];
    api.consumo = (mes) => consumoSintetico(mes, { campanas_sin_tarifa: 3 });
    await montarApiMowaMes(page, api);
    await page.goto(RUTA);

    await expect(page.locator('[data-costo-mes]')).toHaveText('Cost of the month: S/ 19.64 · leaves out 3 campaigns without a rate');
    const sin = page.locator('.mm-campanas__tabla tbody tr').first().locator('td').nth(COSTO_ESTIMADO);
    await expect(sin).toHaveText('Not available');
    await expect(sin).toHaveAttribute('title', 'Campaign created before the rate was stored');
  });
});

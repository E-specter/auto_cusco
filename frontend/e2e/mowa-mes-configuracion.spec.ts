/**
 * MOWA MES configuration, end to end against an intercepted API.
 *
 * The paths covered are the ones where a wrong screen costs a campaign: the
 * original speech saved over itself, a speech that cannot be generated because
 * the shared WhatsApp is missing, supervisors saved with the wrong shape, and a law
 * holiday deleted instead of withdrawn. Every number is synthetic (900000xxx).
 */
import { expect, test, type Page } from '@playwright/test';

import { apiMowaMes, montarApiMowaMes, type ApiFalsaMowaMes } from './api-falsa-mowa-mes';
import { montarConfiguracion } from './api-falsa-speech-v2';
import { abrir as abrirConIdioma, botonDescartar, botonGuardar, escribirEnSegmento } from './mowa-mes-m3-apoyo';

const RUTA = '/mowa-mes/configuracion';

/** Requests to exactly `ruta` (query ignored); a trailing `/` matches any id under it. */
const pedidosA = (api: ApiFalsaMowaMes, metodo: string, ruta: string) =>
  api.pedidos.filter((p) => {
    const camino = p.ruta.split('?')[0];
    return p.metodo === metodo && (ruta.endsWith('/') ? camino.startsWith(ruta) : camino === ruta);
  });

/** The screen with its whole API (the speech is always the v2 editor since M-B3) and the editor ready. */
async function abrir(page: Page, api: ApiFalsaMowaMes): Promise<void> {
  await montarConfiguracion(page, api);
  await page.goto(RUTA);
  await expect(page.getByRole('heading', { name: 'Configuración de MOWA MES' })).toBeVisible();
  await expect(segmentos(page)).toHaveCount(6);
}

const segmentos = (page: Page) => page.locator('#mm-speech-v2 [data-segmento-botones] button');

test.describe('carga inicial', () => {
  test('muestra plataforma y speech, sin los supervisores ni el calendario', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await expect(page.getByLabel('Límite mensual de SMS')).toHaveValue('2500000');
    // The number is no longer set here: it is Datos de contacto's (T-MM-F20).
    await expect(page.getByLabel('WhatsApp de contacto')).toHaveCount(0);

    await expect(page.getByLabel('Número del supervisor 1')).toHaveCount(0);
    await expect(page.locator('[data-calendario]')).toHaveCount(0);

    // RF-MM-19 corregido: con el Speech original, 9 a 30 mide 156 y se advierte (el nivel junto al segmento, que sale del backend).
    await expect(segmentos(page).nth(2)).toContainText('Más de 150 · 156');
    await expect(segmentos(page).nth(0)).toContainText('Cabe');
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

test.describe('speech (RF-MM-17)', () => {
  test('el Speech original se abre en el editor y solo se guarda como una versión nueva: abrirlo no guarda nada', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await expect(page.locator('#mm-speech-v2')).toBeVisible();
    await expect(page.locator('[data-speech-inmutable]')).toBeVisible();
    await expect(page.locator('[data-speech-inmutable]')).toContainText('Este es el Speech original: no se modifica.');
    // Nothing to save until something is written: the original is read.
    await expect(page.locator('[data-speech-guardar]')).toBeDisabled();
    expect(pedidosA(api, 'PUT', '/mowa-mes/speech/')).toEqual([]);
    expect(pedidosA(api, 'POST', '/mowa-mes/speech')).toEqual([]);
  });

  test('sin WhatsApp compartido los segmentos que lo usan no se generan, y el aviso lleva a Datos de contacto', async ({ page }) => {
    const api = apiMowaMes();
    api.contacto.whatsapp = null;
    await abrir(page, api);

    const aviso = page.locator('[data-speech-falta-whatsapp]');
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText('no se pueden generar hasta que lo agregues en Datos de contacto.');
    await expect(aviso.getByRole('link', { name: 'Datos de contacto' })).toHaveAttribute(
      'href',
      '/contacto?volver=%2Fmowa-mes%2Fconfiguracion',
    );
    // The segments that use it say so beside their name (31 a 60, 61 a 90 and 91 a 120 do).
    await expect(segmentos(page).nth(3)).toContainText('Falta WhatsApp');
  });

  test('el aviso de la plataforma vive en el panel del speech, trae su enlace y sigue al idioma sin duplicarlo', async ({ page }) => {
    const api = apiMowaMes();
    api.contacto.whatsapp = null;
    await abrir(page, api);

    const aviso = page.locator('[data-sin-whatsapp]');
    await expect(page.locator('section.mm-speech [data-sin-whatsapp]')).toBeVisible();
    await expect(aviso).toContainText('los segmentos del speech que lo usan no se pueden generar. Agrégalo en Datos de contacto.');
    await expect(aviso).not.toContainText('{enlace}');
    await expect(aviso.getByRole('link')).toHaveCount(1);

    await page.locator('[data-lang="en"]').click();
    await expect(aviso).toContainText('Add it in Contact details.');
    await expect(aviso.getByRole('link')).toHaveCount(1);
    await expect(aviso.getByRole('link')).toHaveAttribute('href', '/contacto?volver=%2Fmowa-mes%2Fconfiguracion');
  });

  test('con número compartido, o sin ningún speech habilitado que lleve el enlace, no hay aviso', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);
    await expect(page.locator('[data-sin-whatsapp]')).toBeHidden();
    await expect(page.locator('[data-speech-falta-whatsapp]')).toBeHidden();

    const sinEnlace = apiMowaMes();
    sinEnlace.contacto.whatsapp = null;
    sinEnlace.versiones[0].expresiones = sinEnlace.versiones[0].expresiones.map((e) => ({ ...e, usa_whatsapp: false }));
    await abrir(page, sinEnlace);
    await expect(page.locator('[data-sin-whatsapp]')).toBeHidden();
  });

  test('con ?volver=/contacto se ve el aviso de vuelta; sin él, con uno inválido o de un canal, no', async ({ page }) => {
    await abrir(page, apiMowaMes());
    await expect(page.locator('[data-volver]')).toBeHidden();

    for (const volver of ['/contacto', '/otra', '//evil.example/contacto']) {
      await page.goto(`${RUTA}?volver=${encodeURIComponent(volver)}`);
      await expect(page.getByRole('heading', { name: 'Configuración de MOWA MES' })).toBeVisible();
      if (volver === '/contacto') {
        await expect(page.locator('[data-volver]')).toBeVisible();
        await expect(page.locator('[data-volver-enlace]')).toHaveAttribute('href', '/contacto');
      } else {
        await expect(page.locator('[data-volver]')).toBeHidden();
      }
    }
    await page.goto(`${RUTA}?volver=${encodeURIComponent('/whatsmkt/configuracion')}`);
    await expect(page.locator('[data-volver]')).toBeHidden();
  });

  // Interfaz-comun 3.2: a 360 los botones del pie van en una fila y del mismo alto; el texto largo se parte dentro del botón.
  for (const idioma of ['es', 'en'] as const) {
    test(`a 360 px, con cambios, Guardar y Descartar del pie del speech comparten fila y alto (${idioma})`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 400 });
      await abrirConIdioma(page, { idioma });
      await escribirEnSegmento(page);

      const guardar = await botonGuardar(page, 'speech').boundingBox();
      const descartar = await botonDescartar(page, 'speech').boundingBox();

      expect(guardar && descartar).toBeTruthy();
      expect(guardar!.y).toBeCloseTo(descartar!.y, 0);
      expect(guardar!.height).toBeCloseTo(descartar!.height, 0);
    });
  }
});

const HORA_GUARDADA = /^Guardado \d{1,2}:\d{2}$/;

test.describe('límites y costo', () => {
  test('guardar los límites no envía whatsapp_contacto ni la plantilla: cada panel guarda lo suyo', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await page.getByLabel('Límite mensual de SMS').fill('2500001');
    await page.locator('[data-limites-guardar]').click();

    await expect(page.locator('[data-limites-pie] [role="status"]')).toHaveText(HORA_GUARDADA);
    const [guardado] = pedidosA(api, 'PUT', '/mowa-mes/configuracion');
    expect(guardado.cuerpo).not.toHaveProperty('whatsapp_contacto');
    expect(guardado.cuerpo).not.toHaveProperty('plantilla_nombre_archivo');
    expect(guardado.cuerpo).toMatchObject({ limite_mensual: 2500001, bytes_por_archivo: 2000000 });
  });

  test('guardar el nombre de los archivos manda el límite mensual guardado, no el escrito en los límites', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await page.getByLabel('Límite mensual de SMS').fill('7');
    await page.locator('#mm-plantilla').fill('carga_{campana}');
    await page.locator('[data-plantilla-guardar]').click();

    await expect(page.locator('[data-plantilla-pie] [role="status"]')).toHaveText(HORA_GUARDADA);
    const [guardado] = pedidosA(api, 'PUT', '/mowa-mes/configuracion');
    expect(guardado.cuerpo).toEqual({ limite_mensual: 2500000, plantilla_nombre_archivo: 'carga_{campana}' });
    // What was typed in the limits stays there, as a change not saved.
    await expect(page.getByLabel('Límite mensual de SMS')).toHaveValue('7');
    await expect(page.locator('[data-limites-pie] [role="status"]')).toHaveText('Cambios sin guardar');
    expect(api.configuracion.limite_mensual).toBe(2500000);
  });

  test('el tamaño por archivo se escribe en MB y 1999999 bytes vuelve a 1999999', async ({ page }) => {
    const api = apiMowaMes();
    api.configuracion.bytes_por_archivo = 1_999_999;
    await abrir(page, api);

    await expect(page.locator('#mm-bytes')).toHaveValue('1.999999');
    await page.getByLabel('Límite mensual de SMS').fill('2500001');
    await page.locator('[data-limites-guardar]').click();

    await expect(page.locator('[data-limites-pie] [role="status"]')).toHaveText(HORA_GUARDADA);
    expect(pedidosA(api, 'PUT', '/mowa-mes/configuracion')[0].cuerpo).toMatchObject({ bytes_por_archivo: 1999999 });
  });

  test('un límite que no es un entero positivo no viaja', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await page.getByLabel('Límite mensual de SMS').fill('0');
    await page.locator('[data-limites-guardar]').click();

    await expect(page.locator('[data-limites-error]')).toHaveText('Escribe un número entero entre 1 y 1,000,000,000.');
    expect(pedidosA(api, 'PUT', '/mowa-mes/configuracion')).toEqual([]);
  });

  test('el aviso de rango del límite, mientras se escribe, también sale con el número formateado', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await page.getByLabel('Límite mensual de SMS').fill('0');

    await expect(page.locator('[data-limite-hint]')).toHaveText('Escribe un número entero entre 1 y 1,000,000,000.');
  });

  test('en inglés, los tres errores de rango dicen los mismos límites, formateados', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' }));
    });
    const api = apiMowaMes();
    await montarConfiguracion(page, api);
    await page.goto(RUTA);
    await expect(page.getByRole('heading', { name: 'MOWA MES settings' })).toBeVisible();

    await page.getByLabel('Monthly SMS limit').fill('0');
    await page.getByLabel('Rows per file').fill('50001');
    await page.getByLabel('Maximum size per file (MB)').fill('2.000001');
    await page.locator('[data-limites-guardar]').click();

    await expect(page.locator('[data-limites-error]')).toHaveText(
      'Enter a whole number between 1 and 1,000,000,000. Rows per file range from 1 to 50,000. Size per file ranges from 0.1 to 2 MB.',
    );
    expect(pedidosA(api, 'PUT', '/mowa-mes/configuracion')).toEqual([]);
  });
});

test.describe('límites y costo: la tarjeta ocupa todo el ancho y sus campos van en una rejilla', () => {
  const caja = async (locator: ReturnType<Page['locator']>) => (await locator.boundingBox())!;

  test('a 1280 px: tres columnas, la tarifa debajo y el guardado en su propia fila', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await abrir(page, apiMowaMes());

    const panel = await caja(page.locator('section[aria-labelledby="mm-limites-title"]'));
    const contenido = await caja(page.locator('[data-contenido]'));
    expect(Math.abs(panel.width - contenido.width)).toBeLessThanOrEqual(1);

    const [limite, registros, bytes, tarifa] = await Promise.all(
      ['#mm-limite', '#mm-registros', '#mm-bytes', '#mm-tarifa'].map((id) => caja(page.locator(id))),
    );
    // Three columns: the first three share a row, the rate starts the second one.
    expect(Math.abs(limite.y - registros.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(limite.y - bytes.y)).toBeLessThanOrEqual(1);
    expect(registros.x).toBeGreaterThan(limite.x + limite.width - 1);
    expect(bytes.x).toBeGreaterThan(registros.x + registros.width - 1);
    expect(tarifa.y).toBeGreaterThan(limite.y + limite.height);

    // The save footer goes under everything, on its own row.
    const guardar = await caja(page.locator('[data-limites-guardar]'));
    expect(guardar.y).toBeGreaterThan(tarifa.y + tarifa.height - 1);
  });

  test('a 360 px: una columna y sin desbordar la página', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 900 });
    await abrir(page, apiMowaMes());

    const limite = await caja(page.locator('#mm-limite'));
    const registros = await caja(page.locator('#mm-registros'));
    expect(registros.y).toBeGreaterThan(limite.y + limite.height);
    expect(Math.abs(registros.x - limite.x)).toBeLessThanOrEqual(1);
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(desborde).toBeLessThanOrEqual(0);
  });
});

test.describe('límites por archivo (C1b, RF-MM-11)', () => {
  test('se muestran y guardan bajando los límites de la plataforma', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await expect(page.getByLabel('Filas por archivo')).toHaveValue('50000');
    await expect(page.getByLabel('Tamaño máximo por archivo (MB)')).toHaveValue('2');

    await page.getByLabel('Filas por archivo').fill('40000');
    await page.getByLabel('Tamaño máximo por archivo (MB)').fill('1,5');
    await page.locator('[data-limites-guardar]').click();

    await expect(page.locator('[data-limites-pie] [role="status"]')).toHaveText(HORA_GUARDADA);
    expect(pedidosA(api, 'PUT', '/mowa-mes/configuracion')[0].cuerpo).toMatchObject({
      registros_por_archivo: 40000,
      bytes_por_archivo: 1500000,
    });
  });

  test('por encima del máximo de la plataforma no viaja y se señala cada campo', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await page.getByLabel('Filas por archivo').fill('50001');
    await page.getByLabel('Tamaño máximo por archivo (MB)').fill('2.000001');
    await page.locator('[data-limites-guardar]').click();

    await expect(page.locator('[data-limites-error]')).toHaveText(
      'Las filas por archivo van de 1 a 50,000. El tamaño por archivo va de 0.1 a 2 MB.',
    );
    await expect(page.getByLabel('Filas por archivo')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Tamaño máximo por archivo (MB)')).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByLabel('Filas por archivo')).toBeFocused();
    expect(pedidosA(api, 'PUT', '/mowa-mes/configuracion')).toEqual([]);
  });
});

test.describe('anchos (T-MM-F5, hallazgos 1 y 2)', () => {
  test('a 360 px, la página no desborda', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 900 });
    const api = apiMowaMes();
    await abrir(page, api);

    const desborda = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    expect(desborda).toBe(false);

  });
});

test.describe('idioma', () => {
  test('en inglés traduce lo que dibuja el script, incluidos los códigos', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' }));
    });
    await montarConfiguracion(page, apiMowaMes());
    await page.goto(RUTA);

    await expect(page.getByRole('heading', { name: 'MOWA MES settings' })).toBeVisible();
    await expect(segmentos(page)).toHaveCount(6);
    await expect(segmentos(page).nth(2)).toContainText('Over 150');
  });
});

// Accessibility (axe) for this screen lives in e2e/accesibilidad.spec.ts,
// alongside the other MOWA MES screens (T-MM-F5).

test.describe('F6-B: tarifa y nombre de los archivos (RF-MM-23, RF-MM-25)', () => {
  const plantilla = (page: Page) => page.locator('#mm-plantilla');
  const tarifa = (page: Page) => page.getByLabel('Tarifa por SMS (S/)');
  const ejemplo = (page: Page) => page.locator('[data-plantilla-ejemplo]');
  const errorPlantilla = (page: Page) => page.locator('[data-plantilla-error]');
  const variables = (page: Page) => page.getByRole('group', { name: 'Variables de la plantilla' });
  const putsDeConfiguracion = (api: ApiFalsaMowaMes) => pedidosA(api, 'PUT', '/mowa-mes/configuracion');
  const revisionesDePlantilla = (api: ApiFalsaMowaMes) =>
    pedidosA(api, 'POST', '/mowa-mes/plantilla-nombre-archivo/previsualizacion');

  test('muestra la tarifa sin ceros de más, la plantilla, las 7 variables de la API y el nombre que ella devuelve', async ({
    page,
  }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await expect(tarifa(page)).toHaveValue('0.02');
    await expect(tarifa(page)).toHaveAttribute('inputmode', 'decimal');
    await expect(tarifa(page)).not.toHaveAttribute('type', 'number');
    await expect(plantilla(page)).toHaveValue('mowa_mes_campana_{campana}_{archivo}_de_{total}');
    // The list is the API's, in its order: nothing is spelled out in the screen.
    await expect(variables(page).getByRole('button')).toHaveText([
      '{campana}',
      '{descripcion}',
      '{fecha_envio}',
      '{fecha_corte}',
      '{archivo}',
      '{total}',
      '{cantidad}',
    ]);
    // The buttons are a labelled group that follows the field in the DOM, right after it.
    await expect(page.locator('#mm-plantilla + [data-plantilla-variables]')).toHaveCount(1);
    await expect(variables(page)).toHaveAttribute('role', 'group');
    await expect(variables(page).getByRole('button', { name: '{total}' })).toHaveAttribute(
      'title',
      'Cantidad de archivos de la campana',
    );
    // The name is worked out by the API with sample data; the screen only shows it.
    await expect(ejemplo(page)).toContainText('Nombre del primer archivo: mowa_mes_campana_1234_1_de_2.xlsx');
    await expect(ejemplo(page)).toContainText('Nombre del archivo 2: mowa_mes_campana_1234_2_de_2.xlsx');
  });

  test('un botón inserta la variable donde está el cursor, reemplaza la selección y deja el foco en el campo', async ({
    page,
  }) => {
    const api = apiMowaMes();
    await abrir(page, api);
    const campo = plantilla(page);

    await campo.fill('carga_.final');
    await campo.evaluate((el: HTMLInputElement) => el.setSelectionRange(6, 6));
    await variables(page).getByRole('button', { name: '{campana}' }).click();
    await expect(campo).toHaveValue('carga_{campana}.final');
    await expect(campo).toBeFocused();
    expect(await campo.evaluate((el: HTMLInputElement) => el.selectionStart)).toBe(15);

    // A selection is replaced.
    await campo.evaluate((el: HTMLInputElement) => el.setSelectionRange(6, 15));
    await variables(page).getByRole('button', { name: '{fecha_corte}' }).click();
    await expect(campo).toHaveValue('carga_{fecha_corte}.final');
    // Inserting is typing: the API is asked for the new name.
    await expect(ejemplo(page)).toContainText('carga_2026-09-30.final_1de2.xlsx');
  });

  test('una variable desconocida se marca en vivo con la lista de la API y no se pide el nombre', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);
    const antes = revisionesDePlantilla(api).length;

    await plantilla(page).fill('carga_{banco}_{campana}');

    await expect(errorPlantilla(page)).toHaveText('No es una variable de la plantilla: {banco}. Usa las de los botones.');
    await expect(plantilla(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(plantilla(page)).toHaveAccessibleDescription(/No es una variable de la plantilla: \{banco\}/);
    await expect(ejemplo(page)).toBeEmpty();
    // Waits past the typing delay: no request goes out for a template already known to be wrong.
    await page.waitForTimeout(700);
    expect(revisionesDePlantilla(api)).toHaveLength(antes);

    // And it cannot be saved.
    await page.locator('[data-plantilla-guardar]').click();
    expect(putsDeConfiguracion(api)).toEqual([]);
    await expect(plantilla(page)).toBeFocused();

    // Fixing it clears the mark and brings the name back.
    await plantilla(page).fill('carga_{campana}');
    await expect(errorPlantilla(page)).toHaveText('');
    await expect(plantilla(page)).toHaveAttribute('aria-invalid', 'false');
    await expect(ejemplo(page)).toContainText('carga_1234_1de2.xlsx');
  });

  test('una llave sin cerrar la dice el 400 de la API, junto al campo', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await plantilla(page).fill('carga_{campana');

    await expect(errorPlantilla(page)).toHaveText('La plantilla tiene una llave { sin cerrar');
    await expect(plantilla(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(ejemplo(page)).toBeEmpty();
  });

  test('guardar manda la tarifa, acepta la coma y muestra lo que la API guardó', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await tarifa(page).fill('0,025');
    await page.locator('[data-limites-guardar]').click();

    await expect(page.locator('[data-limites-pie] [role="status"]')).toHaveText(HORA_GUARDADA);
    expect(putsDeConfiguracion(api)[0].cuerpo).toMatchObject({ tarifa_sms: '0.025' });
    // The API keeps four decimals; the field reads them without the extra zero.
    await expect(tarifa(page)).toHaveValue('0.025');
    expect(api.configuracion.tarifa_sms).toBe('0.0250');
  });

  test('guardar manda la plantilla y la muestra como la guardó la API', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await plantilla(page).fill('carga_{fecha_envio}_{archivo}');
    await page.locator('[data-plantilla-guardar]').click();

    await expect(page.locator('[data-plantilla-pie] [role="status"]')).toHaveText(HORA_GUARDADA);
    expect(putsDeConfiguracion(api)[0].cuerpo).toMatchObject({ plantilla_nombre_archivo: 'carga_{fecha_envio}_{archivo}' });
    await expect(plantilla(page)).toHaveValue('carga_{fecha_envio}_{archivo}');
  });

  test.describe('una tarifa inválida no viaja', () => {
    for (const escrita of ['abc', '', '-0.02', '0.02345', '0.0.2', 'S/ 0.02']) {
      test(`la tarifa ${JSON.stringify(escrita)} se señala junto al campo, anclada con aria-describedby`, async ({
        page,
      }) => {
        const api = apiMowaMes();
        await abrir(page, api);

        await tarifa(page).fill(escrita);
        await page.locator('[data-limites-guardar]').click();

        const mensaje = page.locator('[data-tarifa-error]');
        await expect(mensaje).toHaveText(
          'La tarifa debe ser un decimal de 0 en adelante, con hasta 4 decimales (por ejemplo 0.02).',
        );
        await expect(tarifa(page)).toHaveAttribute('aria-invalid', 'true');
        await expect(tarifa(page)).toHaveAttribute('aria-describedby', 'mm-tarifa-hint mm-tarifa-error');
        await expect(tarifa(page)).toHaveAccessibleDescription(/con hasta 4 decimales \(por ejemplo 0\.02\)/);
        await expect(tarifa(page)).toBeFocused();
        expect(putsDeConfiguracion(api)).toEqual([]);

        // Typing clears the mark.
        await tarifa(page).fill('0.03');
        await expect(mensaje).toHaveText('');
        await expect(tarifa(page)).not.toHaveAttribute('aria-invalid', 'true');
      });
    }
  });

  test('un 400 de la API sobre la tarifa se muestra bajo la tarifa', async ({ page }) => {
    const api = apiMowaMes();
    api.respuestas.guardarConfiguracion = [
      {
        estado: 400,
        cuerpo: {
          detail: 'La tarifa debe ser un numero decimal mayor o igual a 0, con hasta 4 decimales (por ejemplo 0.02)',
          campo: 'tarifa_sms',
        },
      },
    ];
    await abrir(page, api);

    await tarifa(page).fill('0.03');
    await page.locator('[data-limites-guardar]').click();

    await expect(page.locator('[data-tarifa-error]')).toHaveText(
      'La tarifa debe ser un numero decimal mayor o igual a 0, con hasta 4 decimales (por ejemplo 0.02)',
    );
    await expect(tarifa(page)).toBeFocused();
    await expect(page.locator('[data-limites-error]')).toHaveText('');
    // What was typed stays, and the panel still has changes.
    await expect(tarifa(page)).toHaveValue('0.03');
    await expect(page.locator('[data-limites-pie] [role="status"]')).toHaveText('Cambios sin guardar');
  });

  test('un 400 de la API sobre la plantilla nombra la variable, bajo el campo de la plantilla', async ({ page }) => {
    const api = apiMowaMes();
    api.respuestas.guardarConfiguracion = [
      {
        estado: 400,
        cuerpo: {
          detail: '{banco} no es una variable de la plantilla. Variables validas: {campana}',
          campo: 'plantilla_nombre_archivo',
        },
      },
    ];
    await abrir(page, api);

    await plantilla(page).fill('carga_{campana}');
    await page.locator('[data-plantilla-guardar]').click();

    await expect(errorPlantilla(page)).toHaveText(/^\{banco\} no es una variable de la plantilla/);
    await expect(plantilla(page)).toBeFocused();
    await expect(plantilla(page)).toHaveAttribute('aria-invalid', 'true');
  });

  test.describe('el campo del 400 decide dónde va el error, no las palabras del texto', () => {
    const general = (page: Page) => page.locator('[data-limites-error]');
    const sinMarcas = async (page: Page) => {
      for (const campo of [tarifa(page), plantilla(page)]) {
        await expect(campo).not.toHaveAttribute('aria-invalid', 'true');
      }
      await expect(page.locator('[data-tarifa-error]')).toHaveText('');
      await expect(errorPlantilla(page)).toHaveText('');
    };

    test('sin campo el texto va al aviso general y no se marca ni se enfoca ningún campo', async ({ page }) => {
      const api = apiMowaMes();
      // The sentence talks about the rate, but names no field: it must not be placed by its words.
      api.respuestas.guardarConfiguracion = [{ estado: 400, cuerpo: { detail: 'La tarifa no es válida por una razón nueva' } }];
      await abrir(page, api);

      await tarifa(page).fill('0.03');
      await page.locator('[data-limites-guardar]').click();

      await expect(general(page)).toHaveText('La tarifa no es válida por una razón nueva');
      await sinMarcas(page);
      await expect(tarifa(page)).not.toBeFocused();
    });

    test('un campo que el cliente no conoce se trata como si no hubiera campo', async ({ page }) => {
      const api = apiMowaMes();
      api.respuestas.guardarConfiguracion = [
        { estado: 400, cuerpo: { detail: 'Algo de un ajuste nuevo', campo: 'ajuste_nuevo' } },
      ];
      await abrir(page, api);

      await tarifa(page).fill('0.03');
      await page.locator('[data-limites-guardar]').click();

      await expect(general(page)).toHaveText('Algo de un ajuste nuevo');
      await sinMarcas(page);
    });

    test('el campo manda aunque el texto hable de otra cosa', async ({ page }) => {
      const api = apiMowaMes();
      api.respuestas.guardarConfiguracion = [
        { estado: 400, cuerpo: { detail: 'La tarifa y la plantilla no tienen nada que ver', campo: 'limite_mensual' } },
      ];
      await abrir(page, api);

      await tarifa(page).fill('0.03');
      await page.locator('[data-limites-guardar]').click();

      await expect(general(page)).toHaveText('La tarifa y la plantilla no tienen nada que ver');
      await expect(page.getByLabel('Límite mensual de SMS')).toHaveAttribute('aria-invalid', 'true');
      await expect(page.getByLabel('Límite mensual de SMS')).toBeFocused();
      await expect(tarifa(page)).not.toHaveAttribute('aria-invalid', 'true');
      await expect(plantilla(page)).not.toHaveAttribute('aria-invalid', 'true');
    });

    for (const [campo, etiqueta] of [
      ['registros_por_archivo', 'Filas por archivo'],
      ['bytes_por_archivo', 'Tamaño máximo por archivo (MB)'],
      ['limite_mensual', 'Límite mensual de SMS'],
    ] as const) {
      test(`${campo}: el texto va al aviso general y se marca y enfoca ese campo`, async ({ page }) => {
        const api = apiMowaMes();
        api.respuestas.guardarConfiguracion = [{ estado: 400, cuerpo: { detail: `Motivo de ${campo}`, campo } }];
        await abrir(page, api);

        await tarifa(page).fill('0.03');
        await page.locator('[data-limites-guardar]').click();

        await expect(general(page)).toHaveText(`Motivo de ${campo}`);
        await expect(page.getByLabel(etiqueta)).toHaveAttribute('aria-invalid', 'true');
        await expect(page.getByLabel(etiqueta)).toBeFocused();
      });
    }

    test('el 400 real de una tarifa o una plantilla que no aceptó la API trae su campo', async ({ page }) => {
      const api = apiMowaMes();
      await abrir(page, api);
      // Past the local checks (a template that is well formed here) but over the API's own limit of 300 characters.
      await plantilla(page).fill(`{campana}${'x'.repeat(300)}`);
      await page.locator('[data-plantilla-guardar]').click();

      await expect(errorPlantilla(page)).toHaveText('La plantilla no puede pasar de 300 caracteres');
      await expect(plantilla(page)).toBeFocused();
      await expect(plantilla(page)).toHaveAttribute('aria-invalid', 'true');
    });
  });

  test('una plantilla vacía queda como la de por defecto, la que devuelve la API', async ({ page }) => {
    const api = apiMowaMes();
    await abrir(page, api);

    await plantilla(page).fill('');
    await expect(ejemplo(page)).toContainText('mowa_mes_campana_1234_1_de_2.xlsx');
    await page.locator('[data-plantilla-guardar]').click();

    await expect(page.locator('[data-plantilla-pie] [role="status"]')).toHaveText(HORA_GUARDADA);
    await expect(plantilla(page)).toHaveValue('mowa_mes_campana_{campana}_{archivo}_de_{total}');
  });

  test('en inglés traduce los rótulos y la nota de variables', async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('app:appearance', JSON.stringify({ language: 'en' }));
    });
    const api = apiMowaMes();
    await montarConfiguracion(page, api);
    await page.goto(RUTA);

    await expect(page.getByLabel('Rate per SMS (S/)')).toHaveValue('0.02');
    await expect(page.locator('#mm-plantilla')).toHaveValue('mowa_mes_campana_{campana}_{archivo}_de_{total}');
    await expect(page.locator('[data-plantilla-ejemplo]')).toContainText('Name of the first file:');
    await expect(page.getByRole('group', { name: 'Template variables' })).toBeVisible();

    await page.locator('#mm-plantilla').fill('{banco}');
    await expect(page.locator('[data-plantilla-error]')).toHaveText(
      'Not a template variable: {banco}. Use the ones on the buttons.',
    );
  });
});

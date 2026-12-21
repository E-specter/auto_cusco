/**
 * Columnas de carga con la versión base y el origen de cada columna (T-HI-B10; docs/motor-texto-enriquecido-interfaz.md
 * §5.1 y §17), el lado del dev. Cubre lo que las specs de aceptación del audit dejan de lado: el pie que reintenta, el
 * aviso que se va por todos sus caminos, el 409 con `?volver=` de un canal que sí existe, el texto del veto con su
 * plataforma y sus parámetros, y el aviso a 360 px en inglés. La API es la falsa de definiciones, con sus respuestas
 * guionadas. Todos los nombres son inventados.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import {
  apiDefiniciones,
  contenidoSintetico,
  definicionFalsa,
  manejadorDefiniciones,
  plataformaSintetica,
  type ApiFalsaDefiniciones,
  type DefinicionFalsa,
} from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

const RUTA_VERSIONES = '/definiciones-columnas/1/versiones';
const AVISO = '[data-desactualizada]';
/** The base the screen saved from and the latest the 409 names, for the select's test. */
const BASE_DEL_409 = 2;
const VIGENTE_DEL_409 = 3;

const conflicto = (versionBase: number, vigente: number) => ({
  estado: 409,
  cuerpo: { detail: 'La versión cambió', codigo: 'version_desactualizada', version_base: versionBase, vigente },
});

const veto = (columna: number | null, codigoContexto: string | null, detalle: string, parametros: Record<string, string | number> | null = null) => ({
  estado: 400,
  cuerpo: {
    detail: 'La definición no se puede guardar',
    codigo: 'definicion_invalida',
    problemas: [
      { codigo: 'regla_de_la_plataforma', detalle, codigo_contexto: codigoContexto, columna, segmento: null, campo: null, ubicacion: null, nombre: null, parametros },
    ],
  },
});

function definicionCon(nombres: string[], versiones: number, plataforma: string | null = null): DefinicionFalsa {
  const definicion = definicionFalsa({ id: 1, nombre: 'SMS B10', versiones, plataforma });
  const [modelo] = contenidoSintetico().columnas;
  definicion.versiones.forEach((version) => {
    version.contenido.columnas = nombres.map((nombre, orden) => ({ ...modelo, nombre, orden }));
  });
  return definicion;
}

async function abrir(page: Page, api: ApiFalsaDefiniciones, consulta = ''): Promise<void> {
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(api)];
  // The channel's screen is not here: any page of it answers, so a test sees where the analyst went.
  await page.route(/\/whatsmkt\/campana/, (ruta) =>
    ruta.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>canal</title><p>canal</p>' }),
  );
  await montarApi(page, base);
  await page.goto(`/columnas${consulta}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByLabel(/^(Definición guardada|Saved definition)$/).selectOption('1');
  await expect(nombreDe(page, 1)).not.toHaveValue('');
}

const nombreDe = (page: Page, numero: number) => page.locator('[data-filas] > tr[data-columna]').nth(numero - 1).locator('input[data-campo="nombre"]');
const guardarDelPie = (page: Page) => page.locator('[data-guardar]');
const pedidos = (api: ApiFalsaDefiniciones) => api.pedidos.filter((p) => p.metodo === 'POST' && p.ruta.split('?')[0] === RUTA_VERSIONES);
const cuerpo = (api: ApiFalsaDefiniciones, n: number) =>
  pedidos(api)[n].cuerpo as { version_base: number; columnas: Array<{ origen: number | null }> };

async function conUn409(page: Page, api: ApiFalsaDefiniciones, consulta = ''): Promise<void> {
  await abrir(page, api, consulta);
  await nombreDe(page, 1).fill('a editada');
  await guardarDelPie(page).click();
  await expect(page.locator(AVISO)).toBeVisible();
}

test.describe('el 409 version_desactualizada', () => {
  test('«Guardar» del pie hace lo mismo que la primera acción del aviso: la vigente nueva y ningún origen', async ({ page }) => {
    const api = apiDefiniciones();
    api.definiciones.push(definicionCon(['a', 'b'], 2));
    api.respuestas.guardarVersion = [conflicto(2, 3), { estado: 500, cuerpo: {} }];
    await conUn409(page, api);
    await expect(page.locator('[data-guardar-hint]')).toHaveText('Al guardar se crea la versión 4; la 3 no cambia.');

    expect(cuerpo(api, 0)).toMatchObject({ version_base: 2 });
    expect(cuerpo(api, 0).columnas.map((c) => c.origen)).toEqual([0, 1]);

    await guardarDelPie(page).click();
    await expect.poll(() => pedidos(api).length).toBe(2);

    expect(cuerpo(api, 1)).toMatchObject({ version_base: 3 });
    expect(cuerpo(api, 1).columnas.map((c) => c.origen)).toEqual([null, null]);
  });

  test('con otro error el aviso se queda y lo editado también', async ({ page }) => {
    const api = apiDefiniciones();
    api.definiciones.push(definicionCon(['a', 'b'], 2));
    api.respuestas.guardarVersion = [conflicto(2, 3), { estado: 500, cuerpo: { detail: 'Falló algo' } }];
    await conUn409(page, api);

    await page.locator('[data-desactualizada-guardar]').click();

    await expect(page.locator('[data-dialog="error"]')).toBeVisible();
    await page.locator('[data-dialog="error"] [data-close]').click();
    await expect(page.locator(AVISO)).toBeVisible();
    await expect(nombreDe(page, 1)).toHaveValue('a editada');
  });

  test('guardar bien con un ?volver= de un canal vuelve a él; con el 409 no se había ido', async ({ page }) => {
    const api = apiDefiniciones();
    api.definiciones.push(definicionCon(['a', 'b'], 2));
    api.respuestas.guardarVersion = [conflicto(2, 3)];
    await conUn409(page, api, `?volver=${encodeURIComponent('/whatsmkt/campana?x=1')}`);
    expect(new URL(page.url()).pathname).toBe('/columnas');

    api.respuestas.guardarVersion = [];
    await page.locator('[data-desactualizada-guardar]').click();

    await page.waitForURL(/\/whatsmkt\/campana\?/);
    expect(new URL(page.url()).searchParams.get('definicion')).toBe('1');
    expect(cuerpo(api, 1).version_base).toBe(3);
  });

  test('el aviso se va al elegir otra versión (con su confirmación) y al descartar los cambios del pie', async ({ page }) => {
    const api = apiDefiniciones();
    api.definiciones.push(definicionCon(['a', 'b'], 2));
    api.respuestas.guardarVersion = [conflicto(2, 3)];
    await conUn409(page, api);

    // Elegir otra versión pasa por la confirmación; al confirmar la abre y el aviso se va.
    await page.locator('[data-version]').selectOption('1');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Volver a la definición' }).click();
    await expect(page.locator(AVISO)).toBeVisible();
    await page.locator('[data-version]').selectOption('1');
    await page.getByRole('dialog').getByRole('button', { name: 'Descartar y seguir' }).click();
    await expect(page.locator(AVISO)).toBeHidden();

    // De nuevo, ahora con el pie: «Descartar cambios» quita el aviso y la base vuelve a ser la abierta.
    await page.locator('[data-ir-vigente]').click();
    await expect(nombreDe(page, 1)).not.toHaveValue('');
    api.respuestas.guardarVersion = [conflicto(2, 3)];
    await nombreDe(page, 1).fill('otra vez');
    await guardarDelPie(page).click();
    await expect(page.locator(AVISO)).toBeVisible();
    await page.locator('[data-descartar]').click();
    await expect(page.locator(AVISO)).toBeHidden();
    await expect(page.locator('[data-guardar-hint]')).toHaveText('Al guardar se crea la versión 3; la 2 no cambia.');
  });

  test('con una vigente más nueva, el selector de versión no llama «vigente» a la base, tampoco tras un veto; al descartar, sí', async ({ page }) => {
    const elegida = page.locator('[data-version] option:checked');
    const api = apiDefiniciones();
    api.definiciones.push(definicionCon(['a', 'b'], BASE_DEL_409));
    api.respuestas.guardarVersion = [conflicto(BASE_DEL_409, VIGENTE_DEL_409), veto(0, 'x', 'Veto de prueba')];
    await conUn409(page, api);
    await expect(elegida).toHaveText('Versión 2');

    // A veto takes the notice's place, but the latest is still the 3: the select does not go back to «(vigente)».
    await page.locator('[data-desactualizada-guardar]').click();
    await expect(page.getByRole('alert')).toContainText('Veto de prueba');
    await expect(elegida).toHaveText('Versión 2');

    await page.locator('[data-descartar]').click();
    await expect(elegida).toHaveText('Versión 2 (vigente)');
  });

  test('«Usar como base» y luego un 409: el reintento va con la vigente que dijo y ningún origen', async ({ page }) => {
    const api = apiDefiniciones();
    api.definiciones.push(definicionCon(['a', 'b'], 3));
    api.respuestas.guardarVersion = [conflicto(3, 4)];
    await abrir(page, api);
    await page.locator('[data-version]').selectOption('1');
    await page.locator('[data-usar-base]').click();
    await guardarDelPie(page).click();
    await expect(page.locator(AVISO)).toBeVisible();

    await page.locator('[data-desactualizada-guardar]').click();

    await expect.poll(() => pedidos(api).length).toBe(2);
    expect(cuerpo(api, 0)).toMatchObject({ version_base: 3 });
    expect(cuerpo(api, 1)).toMatchObject({ version_base: 4 });
    expect(cuerpo(api, 1).columnas.map((c) => c.origen)).toEqual([null, null]);
  });

  test('a 360 px y en inglés, las dos acciones van una bajo la otra y el aviso dice lo que debe', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.addInitScript(() => localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: 'en' })));
    const api = apiDefiniciones();
    api.definiciones.push(definicionCon(['a', 'b'], 2));
    api.respuestas.guardarVersion = [conflicto(2, 3)];
    await conUn409(page, api);

    const aviso = page.locator(AVISO);
    await expect(aviso).toContainText('Someone saved another version while you were editing');
    await expect(aviso).toContainText('The current one is now version 3');
    const primera = aviso.getByRole('button', { name: 'Save mine as version 4' });
    const segunda = aviso.getByRole('button', { name: 'Discard mine and open version 3' });
    await expect(segunda).toBeVisible();
    const [a, b] = [await primera.boundingBox(), await segunda.boundingBox()];
    expect(a && b && a.y + a.height <= b.y).toBe(true);
    expect(page.url()).toContain('/columnas');
    // The page does not scroll sideways.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
});

test.describe('el veto de una plataforma', () => {
  const conPlataforma = (clave: string): ApiFalsaDefiniciones => {
    const api = apiDefiniciones();
    api.plataformas = [plataformaSintetica({ clave, etiqueta: 'Plataforma de prueba' })];
    api.definiciones.push(definicionCon(['a', 'b'], 1, clave));
    return api;
  };

  test('lleva el texto de la plataforma de la definición con sus parámetros, en el resumen y en la fila', async ({ page }) => {
    const api = conPlataforma('whatsmkt');
    // `whatsmkt.codigo.mensaje_largo` existe en el diccionario: la prueba es del orden del texto, no de lo que dice.
    api.respuestas.guardarVersion = [veto(1, 'mensaje_largo', 'Detalle del servidor', { largo: 20, maximo: 10 })];
    await abrir(page, api);
    await nombreDe(page, 1).fill('a2');

    await guardarDelPie(page).click();

    const resumen = page.getByRole('alert');
    await expect(resumen).toContainText('Columna 2 (b)');
    await expect(resumen).toContainText('El mensaje tiene 20 caracteres: el máximo es 10.');
    await expect(resumen).not.toContainText('Detalle del servidor');
    await expect(page.locator('[data-filas] p.field__error:not(:empty)')).toHaveText('El mensaje tiene 20 caracteres: el máximo es 10.');
  });

  test('con codigo_contexto y parametros ausentes, sale el detalle', async ({ page }) => {
    const api = conPlataforma('whatsmkt');
    api.respuestas.guardarVersion = [
      {
        estado: 400,
        cuerpo: {
          detail: 'La definición no se puede guardar',
          codigo: 'definicion_invalida',
          problemas: [{ codigo: 'regla_de_la_plataforma', detalle: 'Detalle del servidor', columna: null, segmento: null, campo: null, ubicacion: null, nombre: null }],
        },
      },
    ];
    await abrir(page, api);
    await nombreDe(page, 1).fill('a2');

    await guardarDelPie(page).click();

    await expect(page.getByRole('alert')).toContainText('En la definición');
    await expect(page.getByRole('alert')).toContainText('Detalle del servidor');
  });

  test('el veto de la definición lleva «Ir al problema» al nombre y lo editado sigue en pantalla', async ({ page }) => {
    const api = conPlataforma('sintetica');
    api.respuestas.guardarVersion = [veto(null, null, '')];
    await abrir(page, api);
    await nombreDe(page, 2).fill('b2');

    await guardarDelPie(page).click();
    await page.getByRole('alert').getByRole('button', { name: 'Ir al problema' }).click();

    await expect(page.getByRole('alert')).toContainText('La plataforma de esta definición no permite este cambio.');
    await expect(page.locator('#cl-nombre')).toBeFocused();
    await expect(nombreDe(page, 2)).toHaveValue('b2');
  });

  test('el veto que llega con un 409 antes: un solo role="alert" a cada paso', async ({ page }) => {
    const api = conPlataforma('sintetica');
    api.respuestas.guardarVersion = [conflicto(1, 2), veto(0, 'x', 'Veto de prueba')];
    await abrir(page, api);
    await nombreDe(page, 1).fill('a2');
    await guardarDelPie(page).click();
    await expect(page.locator('[role="alert"]:visible')).toHaveCount(1);
    await expect(page.locator(AVISO)).toBeVisible();

    await page.locator('[data-desactualizada-guardar]').click();

    await expect(page.locator(AVISO)).toBeHidden();
    await expect(page.locator('[role="alert"]:visible')).toHaveCount(1);
    await expect(page.getByRole('alert')).toContainText('Veto de prueba');
    // Fixed the veto, the next save goes with the latest the 409 named.
    api.respuestas.guardarVersion = [];
    await guardarDelPie(page).click();
    await expect.poll(() => pedidos(api).length).toBe(3);
    expect(cuerpo(api, 2)).toMatchObject({ version_base: 2 });
  });
});

// §17.4: axe with the notice on screen and then with a veto in the summary, in both themes and at both widths.
const REGLAS_WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
for (const tema of ['light', 'dark'] as const) {
  for (const ancho of [360, 1280]) {
    test(`axe: sin violaciones con el aviso del 409 y con un veto, ${tema} a ${ancho} px`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: tema });
      await page.setViewportSize({ width: ancho, height: 800 });
      const api = apiDefiniciones();
      api.definiciones.push(definicionCon(['a', 'b'], 2));
      api.respuestas.guardarVersion = [conflicto(2, 3), veto(0, 'veto_de_prueba', 'Veto de prueba para axe')];
      await abrir(page, api);
      await nombreDe(page, 1).fill('a editada');

      await guardarDelPie(page).click();
      await expect(page.locator(AVISO)).toBeVisible();
      const alAviso = await new AxeBuilder({ page }).withTags(REGLAS_WCAG).analyze();
      expect(alAviso.violations.map((v) => v.id)).toEqual([]);

      await page.locator('[data-desactualizada-guardar]').click();
      await expect(page.getByRole('alert')).toContainText('Veto de prueba para axe');
      const alVeto = await new AxeBuilder({ page }).withTags(REGLAS_WCAG).analyze();
      expect(alVeto.violations.map((v) => v.id)).toEqual([]);
    });
  }
}

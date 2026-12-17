/**
 * Volver a «Datos de contacto» (T-HI-F28, docs/interfaz-comun.md §3.8, docs/motor-texto-enriquecido-interfaz.md §12): la configuración
 * de un canal con `?volver=/contacto` muestra el aviso de Datos de contacto; `/contacto` con `?volver=` de un canal muestra el suyo,
 * con la confirmación de descartar; Cartera, Columnas, Supervisores y Calendario no tratan `/contacto` como un canal. Todo contra APIs
 * falsas; los números son sintéticos (900000xxx).
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiSupervisionCalendario, apiVacia, montarApi, montarApiSupervisionCalendario } from './api-falsa';
import { apiContacto, montarApiContacto, type ApiFalsaContacto } from './api-falsa-contacto-hi-f27';
import { apiDefiniciones, definicionFalsa, manejadorDefiniciones } from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';
import { apiWhatsmkt, montarApiWhatsmkt } from './api-falsa-whatsmkt';
import { mensajesFalsos, montarMensajesWhatsmkt } from './api-falsa-whatsmkt-mensajes';

const NUMERO = '900000123';
const AVISO_CONTACTO = {
  es: {
    linea: 'Llegaste desde Datos de contacto. Guarda lo que cambies antes de volver: lo que no guardes se pierde.',
    enlace: 'Volver a Datos de contacto',
  },
  en: {
    linea: "You came from Contact details. Save what you change before going back: anything you don't save is lost.",
    enlace: 'Back to Contact details',
  },
};
const EN_CONTACTO = {
  es: (canal: string) => ({
    linea: `Llegaste desde ${canal}. Guarda el WhatsApp de contacto antes de volver: lo que no guardes se pierde.`,
    enlace: `Volver a ${canal}`,
  }),
  en: (canal: string) => ({
    linea: `You came from ${canal}. Save the contact WhatsApp before going back: anything you do not save is lost.`,
    enlace: `Back to ${canal}`,
  }),
};
const CONFIG_WM = '/whatsmkt/configuracion';
const CONFIG_MM = '/mowa-mes/configuracion';

const aviso = (page: Page) => page.locator('[data-volver]');
const linea = (page: Page) => page.locator('[data-volver-linea]');
const enlace = (page: Page) => page.locator('[data-volver-enlace]');
const volverA = (ruta: string) => `volver=${encodeURIComponent(ruta)}`;

async function preparar(page: Page, idioma: 'es' | 'en' = 'es', tema = 'light'): Promise<void> {
  await page.addInitScript(
    (valores) => localStorage.setItem('app:appearance', JSON.stringify(valores)),
    { theme: tema, language: idioma },
  );
}

/** Las pantallas de configuración de los canales no son de esta prueba: cualquiera responde y se ve adónde se fue. */
async function configuracionesDeMentira(page: Page): Promise<void> {
  await page.route(
    (url) => url.pathname === CONFIG_WM || url.pathname === CONFIG_MM,
    (ruta) => ruta.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>canal</title><p>canal</p>' }),
  );
}

async function abrirContacto(page: Page, consulta: string, parcial: Partial<ApiFalsaContacto> = {}): Promise<ApiFalsaContacto> {
  const api = apiContacto(parcial);
  await configuracionesDeMentira(page);
  await montarApiContacto(page, api);
  await page.goto(`/contacto${consulta}`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByLabel('Número', { exact: true }).or(page.getByLabel('Number', { exact: true }))).toBeEnabled();
  return api;
}

const campo = (page: Page) => page.locator('[data-numero]');

async function abrirConfiguracionWm(page: Page, consulta: string): Promise<void> {
  const api = apiWhatsmkt();
  await montarApiWhatsmkt(page, api);
  await montarMensajesWhatsmkt(page, mensajesFalsos(), api);
  await page.goto(`${CONFIG_WM}${consulta}`);
  await expect(page.locator('#wm-definicion')).toBeEnabled();
}

test.describe('la configuración de WhatsMKT con ?volver=/contacto', () => {
  test('muestra el aviso de Datos de contacto, sin nombrar un canal ni la campaña, y el enlace lleva a /contacto', async ({ page }) => {
    await abrirConfiguracionWm(page, `?${volverA('/contacto')}`);

    await expect(aviso(page)).toBeVisible();
    await expect(linea(page)).toHaveText(AVISO_CONTACTO.es.linea);
    await expect(enlace(page)).toHaveText(AVISO_CONTACTO.es.enlace);
    await expect(enlace(page)).toHaveAttribute('href', '/contacto');
    await expect(aviso(page)).not.toContainText(/WhatsMKT|MOWA MES|campaña/);
  });

  test('en inglés dice lo mismo con sus palabras, y cambiar de idioma lo repinta sin recargar', async ({ page }) => {
    await abrirConfiguracionWm(page, `?${volverA('/contacto')}`);
    await expect(enlace(page)).toHaveText(AVISO_CONTACTO.es.enlace);

    await page.locator('[data-lang="en"]').click();

    await expect(linea(page)).toHaveText(AVISO_CONTACTO.en.linea);
    await expect(enlace(page)).toHaveText(AVISO_CONTACTO.en.enlace);
    await expect(aviso(page)).not.toContainText('{canal}');
  });

  test('desde la campaña sigue mostrando lo de hoy', async ({ page }) => {
    await abrirConfiguracionWm(page, `?${volverA('/whatsmkt/campana')}`);

    await expect(linea(page)).toHaveText(
      'Llegaste desde la campaña. Guarda cada bloque que cambies antes de volver: lo que no guardes se pierde.',
    );
    await expect(enlace(page)).toHaveText('Volver a la campaña');
  });
});

test.describe('Columnas, Supervisores y Calendario no tratan /contacto como un canal', () => {
  test('Columnas con ?volver=/contacto abre normal, y guardar no sale de la página', async ({ page }) => {
    const api = apiDefiniciones();
    api.definiciones.push(definicionFalsa({ id: 1, nombre: 'Envío de prueba' }));
    const base = apiVacia();
    base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(api)];
    await montarApi(page, base);
    await page.goto(`/columnas?definicion=1&${volverA('/contacto')}`);
    await expect(page.getByLabel('Definición guardada')).toHaveValue('1');

    await expect(aviso(page)).toBeHidden();
    await page.getByLabel('Nombre de la columna 1').fill('telefono_2');
    await page.getByRole('button', { name: 'Guardar' }).click();
    await expect(page.getByText('Guardada como versión 2.')).toBeVisible();
    await expect(page).toHaveURL(/\/columnas\?definicion=1&volver=/);
  });

  for (const ruta of ['/supervisores', '/calendario']) {
    test(`${ruta} con ?volver=/contacto no muestra un texto de canal ni un {canal} sin reemplazar`, async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-10-15T12:00:00-05:00'));
      await montarApiSupervisionCalendario(page, apiSupervisionCalendario());
      await page.goto(`${ruta}?${volverA('/contacto')}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

      await expect(aviso(page)).not.toContainText('{canal}');
      await expect(aviso(page)).not.toContainText(/WhatsMKT|MOWA MES/);
    });
  }
});

test.describe('/contacto con ?volver= de la configuración de un canal', () => {
  const casos = [
    { ruta: CONFIG_MM, canal: 'MOWA MES' },
    { ruta: CONFIG_WM, canal: 'WhatsMKT' },
  ];
  for (const idioma of ['es', 'en'] as const) {
    for (const { ruta, canal } of casos) {
      test(`desde ${ruta} dice el canal, en ${idioma}, y el enlace lleva a esa ruta`, async ({ page }) => {
        await preparar(page, idioma);
        await abrirContacto(page, `?${volverA(ruta)}`);

        const texto = EN_CONTACTO[idioma](canal);
        await expect(aviso(page)).toBeVisible();
        await expect(linea(page)).toHaveText(texto.linea);
        await expect(enlace(page)).toHaveText(texto.enlace);
        await expect(enlace(page)).toHaveAttribute('href', ruta);
        await enlace(page).click();
        await page.waitForURL((url) => url.pathname === ruta);
      });
    }
  }

  test('conserva la consulta de la ruta de vuelta y repinta al cambiar de idioma', async ({ page }) => {
    await abrirContacto(page, `?${volverA(`${CONFIG_WM}?x=1`)}`);
    await expect(enlace(page)).toHaveAttribute('href', `${CONFIG_WM}?x=1`);

    await page.locator('[data-lang="en"]').click();

    await expect(linea(page)).toHaveText(EN_CONTACTO.en('WhatsMKT').linea);
    await expect(enlace(page)).toHaveText('Back to WhatsMKT');
  });

  for (const ajeno of ['', 'https://evil.example/whatsmkt/', '//evil.example/whatsmkt/', '/cartera', '/contacto', '/contacto?x=1', 'javascript:alert(1)']) {
    test(`un volver ${ajeno === '' ? 'vacío' : `ajeno (${ajeno})`} no muestra el aviso`, async ({ page }) => {
      await abrirContacto(page, `?${volverA(ajeno)}`);
      await expect(aviso(page)).toBeHidden();
    });
  }

  test('sin volver no muestra el aviso', async ({ page }) => {
    await abrirContacto(page, '');
    await expect(aviso(page)).toBeHidden();
  });
});

test.describe('salir de /contacto con el enlace', () => {
  test('sin cambios sale directo, sin preguntar', async ({ page }) => {
    await abrirContacto(page, `?${volverA(CONFIG_MM)}`, { whatsapp: NUMERO });

    await enlace(page).click();

    await page.waitForURL((url) => url.pathname === CONFIG_MM);
  });

  test('con un número sin guardar pide confirmar: «Seguir editando» deja todo igual y confirmar sale sin otra pregunta del navegador', async ({ page }) => {
    let preguntasDelNavegador = 0;
    page.on('dialog', (dialogo) => {
      if (dialogo.type() === 'beforeunload') preguntasDelNavegador += 1;
      void dialogo.accept();
    });
    await abrirContacto(page, `?${volverA(CONFIG_MM)}`, { whatsapp: NUMERO });
    await campo(page).fill('900000124');

    await enlace(page).click();
    const dialogo = page.getByRole('dialog', { name: 'Hay cambios sin guardar' });
    await expect(dialogo).toBeVisible();
    await expect(dialogo.getByText('Los cambios que no guardaste se pierden.')).toBeVisible();
    await dialogo.getByRole('button', { name: 'Seguir editando' }).click();
    await expect(dialogo).toBeHidden();
    await expect(page).toHaveURL(/\/contacto\?/);
    await expect(campo(page)).toHaveValue('900000124');

    await enlace(page).click();
    await dialogo.getByRole('button', { name: 'Descartar cambios' }).click();
    await page.waitForURL((url) => url.pathname === CONFIG_MM);
    expect(preguntasDelNavegador, 'preguntas de beforeunload').toBe(0);
  });

  test('guardar no vuelve solo: el número queda guardado y la página sigue en /contacto', async ({ page }) => {
    const api = await abrirContacto(page, `?${volverA(CONFIG_MM)}`);
    await campo(page).fill(NUMERO);

    await page.getByRole('button', { name: 'Guardar' }).click();

    await expect(page.getByText(/^Guardado /)).toBeVisible();
    expect(api.whatsapp).toBe(NUMERO);
    await expect(page).toHaveURL(/\/contacto\?/);
    await expect(aviso(page)).toBeVisible();
  });
});

test.describe('axe en /contacto con el aviso', () => {
  for (const tema of ['light', 'dark']) {
    for (const ancho of [360, 1280]) {
      test(`tema ${tema === 'light' ? 'claro' : 'oscuro'}, ${ancho} px: sin violaciones`, async ({ page }) => {
        await page.setViewportSize({ width: ancho, height: 900 });
        await preparar(page, 'es', tema);
        await abrirContacto(page, `?${volverA(CONFIG_MM)}`, { whatsapp: NUMERO });
        await expect(aviso(page)).toBeVisible();

        const resultado = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();

        expect(resultado.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
      });
    }
  }
});

/**
 * Criterios 16, 20 y 21 de P-1 (Marco): `/contacto` sin API (el bloque de hoy y Reintentar), la ida de Generar carga a
 * Cartera y la vuelta (su aviso, el enlace sin guardar y el guardado que llega a Generar carga con la selección), y los
 * avisos de vuelta de Columnas, Supervisores, Calendario y Contacto con `?volver=/generar-carga`. El repintado del
 * aviso al cambiar de idioma (criterio 23) va en el de la vuelta. Contra las API falsas de cada pantalla.
 * Datos sintéticos: los teléfonos son 900000xxx.
 */
import { expect, test, type Page } from '@playwright/test';

import { apiSupervisionCalendario, apiVacia, montarApi, montarApiSupervisionCalendario } from './api-falsa';
import { manejadorDefiniciones, apiDefiniciones } from './api-falsa-definiciones';
import { apiContacto, montarApiContacto } from './api-falsa-contacto-hi-f27';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';
import { cambiarIdioma, textoDe } from './p1-apoyo';
import {
  ID_SELECCION,
  NOMBRE_SELECCION,
  RUTA_GENERAR,
  TEXTOS,
  abrirGenerar,
  fakeGenerar,
  fijarApariencia,
  selectorDeSeleccion,
  type Idioma,
} from './ux2-apoyo';

const RUTA_CONTACTO = '/contacto';
const RUTA_COLUMNAS = '/columnas';
const RUTA_SUPERVISORES = '/supervisores';
const RUTA_CALENDARIO = '/calendario';
const RUTA_CARTERA = '/cartera';
const CANTIDAD_CAMBIADA = 250;
const NUMERO = '900000123';
const FECHA_FIJA = '2026-10-15T12:00:00-05:00';
const RUTAS_DE_VUELTA = [RUTA_COLUMNAS, RUTA_SUPERVISORES, RUTA_CALENDARIO, RUTA_CONTACTO];

const bloqueSinConexion = (page: Page) => page.locator('[data-offline]');
const campoDelNumero = (page: Page, idioma: Idioma) =>
  page.getByLabel(textoDe(idioma, 'contacto.whatsapp.numero'), { exact: true });
const avisoDeVuelta = (page: Page) => page.locator('[data-volver]');

/** «Volver a Generar carga sin guardar», armado con la plantilla de la clave y el nombre de la barra. */
const enlaceVolverSinGuardar = (idioma: Idioma): string =>
  textoDe(idioma, 'herramientas.volver.sinGuardar').replace('{canal}', textoDe(idioma, 'nav.generarCarga'));

/**
 * Un cambio que se puede guardar en Cartera: la cantidad (el mismo cambio que usa herramientas-ux2), y «Guardar cambios»
 * cuando está habilitado. Un filtro nuevo, en la selección de la API falsa de Generar carga, deja el botón deshabilitado.
 */
async function guardarUnCambioEnCartera(page: Page): Promise<void> {
  await expect(page.locator('[data-selector-guardada]')).toBeVisible();
  await page.getByLabel('Cantidad (primeros n)').fill(String(CANTIDAD_CAMBIADA));
  const guardar = page.getByRole('button', { name: 'Guardar cambios' });
  await expect(guardar).toBeEnabled();
  await guardar.click();
}

/** Desde Generar carga, con su selección elegida, pulsa «Editar en Cartera» y espera a llegar a Cartera. */
async function irDeGenerarACartera(page: Page, idioma: Idioma): Promise<void> {
  await fijarApariencia(page, { language: idioma });
  await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);
  const editar = idioma === 'es' ? TEXTOS.generar.editarEs : TEXTOS.generar.editarEn;
  await page.getByRole('link', { name: editar, exact: true }).click();
  await page.waitForURL((url) => url.pathname === RUTA_CARTERA);
  await expect(avisoDeVuelta(page)).toBeVisible();
}

/** Monta la API de la pantalla que se va a abrir. */
async function montarPantalla(page: Page, ruta: string): Promise<void> {
  if (ruta === RUTA_COLUMNAS) {
    const base = apiVacia();
    base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(apiDefiniciones())];
    await montarApi(page, base);
    return;
  }
  if (ruta === RUTA_CONTACTO) {
    await montarApiContacto(page, apiContacto({ whatsapp: NUMERO }));
    return;
  }
  // Supervisores y Calendario: el mismo reloj fijo que su propia prueba, para que el año no dependa de la máquina.
  await page.clock.setFixedTime(new Date(FECHA_FIJA));
  await montarApiSupervisionCalendario(page, apiSupervisionCalendario());
}

test.describe('criterio 16: /contacto sin API', () => {
  (['es', 'en'] as const).forEach((idioma) => {
    test(`muestra el bloque de hoy con sus textos en ${idioma}`, async ({ page }) => {
      await fijarApariencia(page, { language: idioma });
      await montarApiContacto(page, apiContacto({ sinRed: true }));
      await page.goto(RUTA_CONTACTO);

      await expect(bloqueSinConexion(page)).toBeVisible();
      await expect(bloqueSinConexion(page).getByRole('heading', { name: textoDe(idioma, 'console.offline.title') })).toBeVisible();
      await expect(bloqueSinConexion(page)).toContainText(textoDe(idioma, 'console.offline.body'));
      await expect(bloqueSinConexion(page).getByRole('button', { name: textoDe(idioma, 'console.offline.retry') })).toBeVisible();
      await expect(campoDelNumero(page, idioma)).toBeHidden();
    });
  });

  test('Reintentar vuelve a pedir y, si la API responde, deja el formulario', async ({ page }) => {
    await fijarApariencia(page, { language: 'es' });
    const api = apiContacto({ sinRed: true });
    await montarApiContacto(page, api);
    await page.goto(RUTA_CONTACTO);
    await expect(bloqueSinConexion(page)).toBeVisible();
    const pedidosAntes = api.pedidos.filter((pedido) => pedido.metodo === 'GET').length;

    api.sinRed = false;
    await bloqueSinConexion(page).getByRole('button', { name: textoDe('es', 'console.offline.retry') }).click();

    await expect(campoDelNumero(page, 'es')).toBeVisible();
    await expect(bloqueSinConexion(page)).toBeHidden();
    expect(api.pedidos.filter((pedido) => pedido.metodo === 'GET').length).toBeGreaterThan(pedidosAntes);
  });
});

test.describe('criterio 20: ir y volver desde Generar carga', () => {
  test('«Editar en Cartera» abre Cartera con su aviso, y la vuelta sin guardar lleva a /generar-carga', async ({ page }) => {
    await irDeGenerarACartera(page, 'es');

    await expect(avisoDeVuelta(page)).toContainText(textoDe('es', 'cartera.volver.avisoGenerar'));
    await expect(avisoDeVuelta(page)).not.toContainText('{canal}');
    await expect(avisoDeVuelta(page)).not.toContainText(/campaña/i);
    const enlace = avisoDeVuelta(page).getByRole('link', { name: enlaceVolverSinGuardar('es'), exact: true });
    await expect(enlace).toBeVisible();

    await enlace.click();
    await page.waitForURL((url) => url.pathname === RUTA_GENERAR);
  });

  test('en inglés, el aviso y el enlace de vuelta dicen lo mismo que en es, traducido', async ({ page }) => {
    await irDeGenerarACartera(page, 'en');

    await expect(avisoDeVuelta(page)).toContainText(textoDe('en', 'cartera.volver.avisoGenerar'));
    await expect(avisoDeVuelta(page)).not.toContainText(/campaign/i);
    await expect(avisoDeVuelta(page).getByRole('link', { name: enlaceVolverSinGuardar('en'), exact: true })).toBeVisible();
  });

  test('«Guardar» en Cartera vuelve a /generar-carga?seleccion=<id>, con esa selección elegida', async ({ page }) => {
    await irDeGenerarACartera(page, 'es');
    await guardarUnCambioEnCartera(page);

    await page.waitForURL(
      (url) => url.pathname === RUTA_GENERAR && url.searchParams.get('seleccion') === String(ID_SELECCION),
    );
    await expect(selectorDeSeleccion(page).locator('option:checked')).toHaveText(NOMBRE_SELECCION);
  });

  test('criterio 23: cambiar de idioma en Cartera repinta el aviso y su enlace de vuelta', async ({ page }) => {
    await irDeGenerarACartera(page, 'es');
    await expect(avisoDeVuelta(page)).toContainText(textoDe('es', 'cartera.volver.avisoGenerar'));

    await cambiarIdioma(page, 'en');

    await expect(avisoDeVuelta(page)).toContainText(textoDe('en', 'cartera.volver.avisoGenerar'));
    await expect(avisoDeVuelta(page).getByRole('link', { name: enlaceVolverSinGuardar('en'), exact: true })).toBeVisible();
  });
});

test.describe('criterio 21: los avisos de vuelta a Generar carga', () => {
  RUTAS_DE_VUELTA.forEach((ruta) => {
    test(`${ruta}?volver=/generar-carga muestra su aviso con «Generar carga», sin un {canal} sin reemplazar`, async ({
      page,
    }) => {
      await fijarApariencia(page, { language: 'es' });
      await montarPantalla(page, ruta);
      await page.goto(`${ruta}?volver=${RUTA_GENERAR}`);

      await expect(avisoDeVuelta(page)).toBeVisible();
      await expect(avisoDeVuelta(page)).toContainText(textoDe('es', 'nav.generarCarga'));
      await expect(avisoDeVuelta(page)).not.toContainText('{canal}');
    });
  });
});

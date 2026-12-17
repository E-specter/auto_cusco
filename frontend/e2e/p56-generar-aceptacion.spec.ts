/**
 * Criterios 9 a 20 de P-5-6 (Generar carga): sin definiciones guardadas, la vuelta desde Columnas, «Editar en Columnas
 * de carga», la línea de la fecha de envío, la barra de acción (a la vista, sin tapar, baja), «Generar y descargar»
 * inactivo con su motivo, la generación en curso, el éxito con la versión usada, la pantalla sin conexión y la línea del
 * selector compacto. Contra la API falsa; datos sintéticos.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { montarApi, version } from './api-falsa';
import { crearCompuerta, manejadorArchivosCarga } from './api-falsa-archivos-carga';
import { apiDefiniciones, manejadorDefiniciones } from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';
import { cambiarIdioma, enSecuencia, recorrerSinTapar, solapan, textoDe, ANCHO_TABLET } from './p1-apoyo';
import {
  FECHA_CORTE,
  ALTO_VENTANA,
  ANCHO_ESCRITORIO,
  ANCHO_MOVIL,
  ID_DEFINICION,
  ID_INEXISTENTE,
  ID_SELECCION,
  NOMBRE_DEFINICION,
  NOMBRE_SELECCION,
  RUTA_GENERAR,
  TOLERANCIA_PX,
  abrirGenerar,
  caja,
  conPreviaLista,
  destino,
  elegirDefinicion,
  fakeGenerar,
  fijarApariencia,
  selectorDeSeleccion,
} from './ux2-apoyo';
import {
  CANTIDAD_TEXTO,
  ESPERA_SIN_PEDIDO_MS,
  ALTO_BAJO,
  FECHA_CORTE_CAMBIADA,
  FECHA_ENVIO_ANTERIOR,
  FECHA_ENVIO_MISMO_DIA,
  FECHA_ENVIO_UN_DIA,
  FECHA_ENVIO_VALIDA,
  FECHA_ENVIO_VARIOS,
  FRACCION_DEL_ALTO,
  ID_DEFINICION_NUEVA,
  NOMBRE_ARCHIVO_JSON,
  NOMBRE_ARCHIVO_XLSX,
  NOMBRE_SELECCION_ROTA,
  PASOS_EDITOR,
  PREVIA_RUTA,
  SELECTOR_BARRA_GENERAR,
  VERSIONES_USADA,
  abrirListo,
  altoDe,
  barraDeGenerar,
  botonCancelar,
  botonDeFormato,
  botonGenerar,
  campoCorte,
  campoEnvio,
  cantidadDeGenerar,
  errorDeGenerar,
  fakeConDosVersiones,
  fakeParaMotivos,
  fakeSinDefiniciones,
  lineaDeEnvio,
  lineaGenerar,
  pedidosA,
  resultadoDeGenerar,
} from './p56-apoyo';

const NOMBRE_DEFINICION_NUEVA = 'Definición nueva';
const VERSION_NUEVA = 1;
/** La versión que la definición tiene al elegirla, y la segunda fecha de corte vigente para el criterio 12. */
const VERSION_ELEGIDA = 2;
const DIAS_DESDE_EL_CORTE_CAMBIADO = '3 días después del corte.';
const ESTADO_ERROR = 500;
const IDIOMAS = ['es', 'en'] as const;

const vista = (page: Page, ancho: number, alto: number = ALTO_VENTANA) => page.setViewportSize({ width: ancho, height: alto });

/** El texto de la descripción accesible del campo: lo que `aria-describedby` apunta, uniendo sus textos. */
const descripcionDe = (loc: Locator): Promise<string> =>
  loc.evaluate((el) =>
    (el.getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' '),
  );

// ---- Criterio 9: sin definiciones guardadas -------------------------------------------------------------------

test.describe('criterio 9: sin definiciones guardadas', () => {
  test('se ven los paneles, un solo enlace a Columnas en main con su vuelta, y no se pide ninguna vista previa', async ({ page }) => {
    const fake = fakeSinDefiniciones();
    await abrirGenerar(page, fake);

    const principal = page.getByRole('main');
    await expect(principal.getByText(textoDe('es', 'generar.definicion.title'), { exact: true })).toBeVisible();
    // «Editar en Columnas de carga» sigue en el DOM oculto: se cuentan solo los visibles.
    await expect(principal.locator('a[href^="/columnas"]').filter({ visible: true })).toHaveCount(1);
    await expect(principal.getByRole('link', { name: 'Ir a Columnas de carga', exact: true })).toHaveAttribute(
      'href',
      '/columnas?volver=%2Fgenerar-carga',
    );
    await expect(page.getByText(textoDe('es', 'generar.definicion.editar'), { exact: true })).toBeHidden();
    await expect(page.getByText(textoDe('es', 'generar.previa.title'), { exact: true })).toBeHidden();
    await expect(barraDeGenerar(page)).toBeHidden();
    expect(pedidosA(fake, PREVIA_RUTA)).toHaveLength(0);
  });

  test('con definiciones guardadas se ve todo como hoy: el archivo y la barra', async ({ page }) => {
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }));

    await expect(cantidadDeGenerar(page)).toBeVisible();
    await expect(botonGenerar(page)).toBeVisible();
  });
});

// ---- Criterio 10: la vuelta desde Columnas, y la URL ----------------------------------------------------------

test.describe('criterio 10: la vuelta desde Columnas', () => {
  test('guardar la primera definición llegando por el enlace vuelve con ella y su versión elegidas, y la URL queda sin definicion ni version', async ({
    page,
  }) => {
    const fake = fakeGenerar({ conSeleccion: true });
    fake.base.manejadores = [
      manejadorDefiniciones(apiDefiniciones()),
      manejadorArchivosCarga(fake.cargas),
      manejarTextoEnriquecido(apiTextoEnriquecidoVacia()),
    ];
    await montarApi(page, fake.base);
    await page.goto(RUTA_GENERAR);

    await page.getByRole('link', { name: 'Ir a Columnas de carga', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/columnas');
    await page.getByLabel('Nombre', { exact: true }).fill(NOMBRE_DEFINICION_NUEVA);
    // Sin una columna con nombre, Columnas no deja guardar («La columna está mal armada»).
    await page.getByLabel('Nombre de la columna 1').fill('telefono');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();

    await page.waitForURL((url) => url.pathname === RUTA_GENERAR);
    await expect(page.getByLabel('Definición guardada')).toHaveValue(String(ID_DEFINICION_NUEVA));
    await expect(page.getByLabel('Versión', { exact: true })).toHaveValue(String(VERSION_NUEVA));
    await expect.poll(() => new URL(page.url()).searchParams.has('definicion')).toBe(false);
    expect(new URL(page.url()).searchParams.has('version')).toBe(false);
  });

  test('con seleccion en la URL, ese parámetro se queda al quitar definicion y version', async ({ page }) => {
    await abrirGenerar(
      page,
      fakeGenerar({ conSeleccion: true }),
      `${RUTA_GENERAR}?seleccion=${ID_SELECCION}&definicion=${ID_DEFINICION}&version=${VERSION_ELEGIDA}`,
    );

    await expect(selectorDeSeleccion(page).locator('option:checked')).toHaveText(NOMBRE_SELECCION);
    await expect(page.getByLabel('Definición guardada')).toHaveValue(String(ID_DEFINICION));
    await expect(page.getByLabel('Versión', { exact: true })).toHaveValue(String(VERSION_ELEGIDA));
    await expect.poll(() => new URL(page.url()).searchParams.has('definicion')).toBe(false);
    const url = new URL(page.url());
    expect(url.searchParams.get('seleccion')).toBe(String(ID_SELECCION));
    expect(url.searchParams.has('version')).toBe(false);
  });

  test('un definicion que no existe deja la pantalla sin definición elegida y sin error', async ({ page }) => {
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), `${RUTA_GENERAR}?definicion=${ID_INEXISTENTE}&version=${VERSION_NUEVA}`);

    await expect(page.getByLabel('Definición guardada')).toHaveValue('');
    // Los avisos de error ocultos siguen en el DOM: sin error significa que ninguno visible.
    await expect(page.getByRole('main').locator('.notice--danger').filter({ visible: true })).toHaveCount(0);
    await expect.poll(() => new URL(page.url()).searchParams.has('definicion')).toBe(false);
  });
});

// ---- Criterio 11: «Editar en Columnas de carga» ---------------------------------------------------------------

test('criterio 11: «Editar en Columnas de carga» lleva la definición elegida y la vuelta', async ({ page }) => {
  await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);
  await elegirDefinicion(page);

  const enlace = page.getByRole('link', { name: textoDe('es', 'generar.definicion.editar'), exact: true });
  await expect(enlace).toBeVisible();
  const llegada = destino(await enlace.getAttribute('href'));
  expect(llegada.pathname).toBe('/columnas');
  expect(llegada.searchParams.get('definicion')).toBe(String(ID_DEFINICION));
  expect(llegada.searchParams.get('volver')?.startsWith(RUTA_GENERAR)).toBe(true);
});

// ---- Criterio 12: la línea de la fecha de envío ---------------------------------------------------------------

test.describe('criterio 12: la línea de la fecha de envío', () => {
  test('está bajo el campo y fuera de la vista previa, sin definición elegida', async ({ page }) => {
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }));
    await campoEnvio(page).fill(FECHA_ENVIO_VALIDA);

    const linea = lineaDeEnvio(page);
    await expect(linea).toContainText('2 días después del corte.');
    expect(await linea.evaluate((el) => el.closest('[data-previa-contenido]') === null)).toBe(true);
    const cajaLinea = await caja(linea);
    const cajaCampo = await caja(campoEnvio(page));
    expect(cajaLinea.y).toBeGreaterThanOrEqual(cajaCampo.y + cajaCampo.alto - TOLERANCIA_PX);
  });

  test('cambia con la fecha de envío (el mismo día, 1 día y varios) y con la de corte', async ({ page }) => {
    const fake = fakeGenerar({ conSeleccion: true });
    fake.base.versiones.push(version({ id: VERSION_ELEGIDA, version: VERSION_ELEGIDA, fecha_corte: FECHA_CORTE_CAMBIADA, vigente: true }));
    await abrirGenerar(page, fake);
    // Con dos fechas vigentes la pantalla elige la más nueva: se parte del corte de siempre, y luego se cambia.
    await campoCorte(page).selectOption(FECHA_CORTE);
    const casos = [
      { fecha: FECHA_ENVIO_MISMO_DIA, texto: 'el mismo día del corte.' },
      { fecha: FECHA_ENVIO_UN_DIA, texto: '1 día después del corte.' },
      { fecha: FECHA_ENVIO_VARIOS, texto: '5 días después del corte.' },
    ];

    await enSecuencia(casos, async ({ fecha, texto }) => {
      await campoEnvio(page).fill(fecha);
      await expect(lineaDeEnvio(page)).toContainText(texto);
    });
    await campoCorte(page).selectOption(FECHA_CORTE_CAMBIADA);
    await expect(lineaDeEnvio(page)).toContainText(DIAS_DESDE_EL_CORTE_CAMBIADO);
  });

  test('es parte de la descripción accesible del campo', async ({ page }) => {
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }));
    await campoEnvio(page).fill(FECHA_ENVIO_VALIDA);
    await expect(lineaDeEnvio(page)).toContainText('2 días después del corte.');

    expect(await descripcionDe(campoEnvio(page))).toContain(await lineaDeEnvio(page).textContent());
  });

  test('sale en el idioma elegido y cambia con él', async ({ page }) => {
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }));
    await campoEnvio(page).fill(FECHA_ENVIO_VALIDA);
    await expect(lineaDeEnvio(page)).toContainText('Fecha de envío:');

    await cambiarIdioma(page, 'en');

    await expect(lineaDeEnvio(page)).toContainText('Send date:');
    await expect(lineaDeEnvio(page)).toContainText('2 days after the cut-off.');
  });

  test('está vacía sin fecha de envío y con una anterior al corte', async ({ page }) => {
    await abrirGenerar(page, fakeGenerar({ conSeleccion: true }));

    await campoEnvio(page).fill('');
    await expect(lineaDeEnvio(page)).toBeEmpty();
    await campoEnvio(page).fill(FECHA_ENVIO_ANTERIOR);
    await expect(lineaDeEnvio(page)).toBeEmpty();
  });
});

// ---- Criterios 13 a 15: la barra de acción --------------------------------------------------------------------

[ANCHO_TABLET, ANCHO_ESCRITORIO].forEach((ancho) => {
  test(`criterio 13, a ${ancho} px: arriba del todo, la línea y el botón se ven; al final, la barra no tapa lo anterior`, async ({
    page,
  }) => {
    await vista(page, ancho);
    await abrirListo(page, fakeGenerar({ conSeleccion: true }));
    await expect(lineaGenerar(page)).toBeInViewport();
    await expect(botonGenerar(page)).toBeInViewport();

    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    const barra = barraDeGenerar(page);
    await expect(barra).toBeInViewport();
    const anterior = barra.locator('xpath=preceding-sibling::*[1]');
    expect(solapan(await caja(barra), await caja(anterior))).toBe(false);
  });
});

test('criterio 13, a 360 px: la barra no es fija', async ({ page }) => {
  await vista(page, ANCHO_MOVIL);
  await abrirListo(page, fakeGenerar({ conSeleccion: true }));

  expect(await barraDeGenerar(page).evaluate((el) => getComputedStyle(el).position)).not.toBe('fixed');
});

[
  { nombre: 'con un resultado de éxito', error: false },
  { nombre: 'con un resultado de error', error: true },
].forEach(({ nombre, error }) => {
  [ANCHO_TABLET, ANCHO_ESCRITORIO].forEach((ancho) => {
    test(`criterio 14, a ${ancho} px, ${nombre}: recorrer con Tab no deja ningún foco tapado por la barra`, async ({ page }) => {
      await vista(page, ancho);
      const fake = fakeGenerar({ conSeleccion: true });
      if (error) fake.cargas.respuestas.generar = [{ estado: ESTADO_ERROR, cuerpo: { detail: 'Error de prueba' } }];
      await abrirListo(page, fake);
      await botonGenerar(page).click();
      await expect(error ? errorDeGenerar(page) : resultadoDeGenerar(page)).toBeVisible();
      await botonGenerar(page).focus();

      const medidos = await recorrerSinTapar(page, 'Tab', PASOS_EDITOR, barraDeGenerar(page), SELECTOR_BARRA_GENERAR);

      expect(medidos).toBeGreaterThan(0);
    });
  });
});

test('criterio 15, con 1280 × 400: el resultado sale dentro de la barra, encima de la línea, con foco; la barra no pasa de 40vh', async ({
  page,
}) => {
  await vista(page, ANCHO_ESCRITORIO, ALTO_BAJO);
  await abrirListo(page, fakeGenerar({ conSeleccion: true }));
  await Promise.all([page.waitForEvent('download'), botonGenerar(page).click()]);
  const resultado = resultadoDeGenerar(page);

  await expect(resultado).toBeVisible();
  await expect(resultado).toBeFocused();
  // El selector entra como argumento: la función de `evaluate` se serializa y no ve las constantes del spec.
  expect(await resultado.evaluate((el, selector) => el.closest(selector) !== null, SELECTOR_BARRA_GENERAR)).toBe(true);
  expect((await caja(resultado)).y).toBeLessThan((await caja(lineaGenerar(page))).y);
  expect(await altoDe(barraDeGenerar(page))).toBeLessThanOrEqual(ALTO_BAJO * FRACCION_DEL_ALTO + TOLERANCIA_PX);
  await botonGenerar(page).scrollIntoViewIfNeeded();
  await expect(botonGenerar(page)).toBeInViewport();
});

// ---- Criterio 16: «Generar y descargar» inactivo, con su motivo -----------------------------------------------

interface Motivo {
  nombre: string;
  texto: string;
  archivo: string;
  provocar: (page: Page) => Promise<void>;
  corregir: (page: Page) => Promise<void>;
}

/** Cada motivo de `generar.motivo.*`, con lo que lo provoca y lo que lo quita. El texto sale del catálogo, por clave. */
const MOTIVOS: Motivo[] = [
  {
    nombre: 'sin_definicion',
    texto: textoDe('es', 'generar.motivo.sin_definicion'),
    archivo: NOMBRE_ARCHIVO_XLSX,
    provocar: async (page) => {
      await page.getByLabel('Definición guardada').selectOption('');
    },
    corregir: async (page) => {
      await page.getByLabel('Definición guardada').selectOption({ label: NOMBRE_DEFINICION });
    },
  },
  {
    nombre: 'sin_fecha_envio',
    texto: textoDe('es', 'generar.motivo.sin_fecha_envio'),
    archivo: NOMBRE_ARCHIVO_XLSX,
    provocar: async (page) => {
      await campoEnvio(page).fill('');
    },
    corregir: async (page) => {
      await campoEnvio(page).fill(FECHA_ENVIO_VALIDA);
    },
  },
  {
    nombre: 'cantidad_invalida',
    texto: textoDe('es', 'generar.motivo.cantidad_invalida'),
    archivo: NOMBRE_ARCHIVO_XLSX,
    provocar: async (page) => {
      await cantidadDeGenerar(page).fill('0');
    },
    corregir: async (page) => {
      await cantidadDeGenerar(page).fill(CANTIDAD_TEXTO);
    },
  },
  {
    nombre: 'opcion_invalida',
    texto: textoDe('es', 'generar.motivo.opcion_invalida').replace('{opcion}', 'Sangría'),
    archivo: NOMBRE_ARCHIVO_JSON,
    provocar: async (page) => {
      await botonDeFormato(page, 'JSON').click();
      await page.getByLabel('Sangría').fill('cuatro');
    },
    corregir: async (page) => {
      await page.getByLabel('Sangría').fill('4');
    },
  },
  {
    nombre: 'seleccion_no_aplica',
    texto: textoDe('es', 'generar.motivo.seleccion_no_aplica'),
    archivo: NOMBRE_ARCHIVO_XLSX,
    provocar: async (page) => {
      await selectorDeSeleccion(page).selectOption({ label: `${NOMBRE_SELECCION_ROTA} · no aplica` });
    },
    corregir: async (page) => {
      await selectorDeSeleccion(page).selectOption({ label: NOMBRE_SELECCION });
    },
  },
  {
    nombre: 'fecha_envio_rechazada',
    texto: textoDe('es', 'generar.motivo.fecha_envio_rechazada'),
    archivo: NOMBRE_ARCHIVO_XLSX,
    provocar: async (page) => {
      await campoEnvio(page).fill(FECHA_ENVIO_ANTERIOR);
    },
    corregir: async (page) => {
      await campoEnvio(page).fill(FECHA_ENVIO_VALIDA);
    },
  },
];

MOTIVOS.forEach(({ nombre, texto, archivo, provocar, corregir }) => {
  test(`criterio 16, motivo «${nombre}»: inactivo con su motivo, no pide nada con teclado ni con clic, y al corregirlo genera`, async ({
    page,
  }) => {
    const fake = fakeParaMotivos();
    await abrirListo(page, fake);
    await provocar(page);
    const boton = botonGenerar(page);

    await expect(boton).toHaveAttribute('aria-disabled', 'true');
    await expect(boton).not.toHaveAttribute('disabled');
    await expect(boton).not.toHaveAttribute('tabindex', '-1');
    await expect(boton).toHaveAccessibleDescription(texto);
    await expect(lineaGenerar(page)).toHaveText(texto);
    expect(await lineaGenerar(page).getAttribute('class')).toContain('field__hint');
    await boton.focus();
    await expect(boton).toBeFocused();

    const antes = fake.cargas.pedidos.length;
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    await boton.evaluate((el) => (el as HTMLElement).click());
    await page.waitForTimeout(ESPERA_SIN_PEDIDO_MS);
    expect(fake.cargas.pedidos.length).toBe(antes);
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await corregir(page);
    await expect(boton).not.toHaveAttribute('aria-disabled', 'true');
    const [descarga] = await Promise.all([page.waitForEvent('download'), boton.click()]);
    expect(descarga.suggestedFilename()).toBe(archivo);
  });
});

// Sin fecha de corte no hay versiones que elegir: el selector queda deshabilitado y el motivo es el único camino. Se
// corrige como en la vida real, cargando una sábana y volviendo a la pantalla (la API falsa lee su estado en cada pedido).
test('criterio 16, motivo «sin_fecha»: sin sábanas, inactivo con su motivo y sin pedidos; al cargar una versión y volver, genera', async ({
  page,
}) => {
  const fake = fakeParaMotivos();
  fake.base.versiones = [];
  await abrirGenerar(page, fake, `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);
  await elegirDefinicion(page);
  const boton = botonGenerar(page);

  await expect(boton).toHaveAttribute('aria-disabled', 'true');
  await expect(boton).not.toHaveAttribute('disabled');
  await expect(boton).toHaveAccessibleDescription(textoDe('es', 'generar.motivo.sin_fecha'));
  await expect(lineaGenerar(page)).toHaveText(textoDe('es', 'generar.motivo.sin_fecha'));
  await boton.focus();
  await expect(boton).toBeFocused();

  const antes = fake.cargas.pedidos.length;
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await boton.evaluate((el) => (el as HTMLElement).click());
  await page.waitForTimeout(ESPERA_SIN_PEDIDO_MS);
  expect(fake.cargas.pedidos.length).toBe(antes);

  fake.base.versiones = [version({ fecha_corte: FECHA_CORTE, vigente: true })];
  await page.reload();
  await elegirDefinicion(page);
  await conPreviaLista(page);
  await expect(boton).not.toHaveAttribute('aria-disabled', 'true');
  const [descarga] = await Promise.all([page.waitForEvent('download'), boton.click()]);
  expect(descarga.suggestedFilename()).toBe(NOMBRE_ARCHIVO_XLSX);
});

// Sin motivo, la línea dice lo que se generará y no es una pista del campo: la clase `field__hint` solo va con un motivo.
test('criterio 16, sin motivo: la línea dice lo que se generará y no lleva field__hint', async ({ page }) => {
  await abrirListo(page, fakeGenerar({ conSeleccion: true }));

  const linea = lineaGenerar(page);
  await expect(linea).toContainText('Se generarán');
  await expect(linea).toContainText(`«${NOMBRE_DEFINICION}»`);
  expect(await linea.getAttribute('class')).not.toContain('field__hint');
});

// ---- Criterio 17: mientras genera -----------------------------------------------------------------------------

test('criterio 17: mientras genera no se lanza otra generación, y Cancelar tiene el foco', async ({ page }) => {
  const fake = fakeGenerar({ conSeleccion: true });
  const { compuerta, liberar } = crearCompuerta();
  fake.cargas.compuerta = compuerta;
  await abrirListo(page, fake);
  // Mientras genera, el nombre del botón pasa a «Generando…»: se localiza por su atributo, no por el nombre.
  const boton = page.locator('[data-generar]');

  await boton.click();
  await expect(botonCancelar(page)).toBeFocused();
  expect(pedidosA(fake, '/archivos-carga')).toHaveLength(1);

  await boton.evaluate((el) => (el as HTMLElement).click());
  await page.waitForTimeout(ESPERA_SIN_PEDIDO_MS);
  expect(pedidosA(fake, '/archivos-carga')).toHaveLength(1);

  liberar();
  await expect(resultadoDeGenerar(page)).toBeVisible();
});

// ---- Criterio 18: el éxito con la versión usada ---------------------------------------------------------------

test('criterio 18, en es: el éxito dice «La versión 2 de «SMS preventivo» queda marcada como usada.»', async ({ page }) => {
  await abrirListo(page, fakeConDosVersiones());

  await Promise.all([page.waitForEvent('download'), botonGenerar(page).click()]);

  await expect(resultadoDeGenerar(page)).toContainText(`La versión ${VERSIONES_USADA} de «${NOMBRE_DEFINICION}» queda marcada como usada.`);
});

test('criterio 18, en en: el éxito dice “SMS preventivo” entre comillas curvas', async ({ page }) => {
  await fijarApariencia(page, { language: 'en' });
  await abrirGenerar(page, fakeConDosVersiones(), `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);
  await elegirDefinicion(page, 'en');

  const botonEn = page.getByRole('button', { name: textoDe('en', 'generar.generar'), exact: true });
  await Promise.all([page.waitForEvent('download'), botonEn.click()]);

  await expect(resultadoDeGenerar(page)).toContainText(`Version ${VERSIONES_USADA} of “${NOMBRE_DEFINICION}” is now marked as used.`);
});

// ---- Criterio 19: sin conexión --------------------------------------------------------------------------------

IDIOMAS.forEach((idioma) => {
  test(`criterio 19, en ${idioma}: sin API sale el bloque de «Sin conexión», y «Reintentar» deja la pantalla`, async ({ page }) => {
    await fijarApariencia(page, { language: idioma });
    const fake = fakeGenerar({ conSeleccion: true });
    let caida = true;
    await montarApi(page, fake.base);
    await page.route('**/api/**', (ruta) => (caida ? ruta.abort('connectionrefused') : ruta.fallback()));
    await page.goto(RUTA_GENERAR);

    await expect(page.getByRole('heading', { name: textoDe(idioma, 'console.offline.title') })).toBeVisible();
    await expect(page.locator('[data-contenido]')).toBeHidden();

    caida = false;
    await page.getByRole('button', { name: textoDe(idioma, 'console.offline.retry'), exact: true }).click();

    await expect(page.locator('[data-contenido]')).toBeVisible();
    await expect(page.getByRole('heading', { name: textoDe(idioma, 'console.offline.title') })).toBeHidden();
  });
});

// ---- Criterio 20: la línea del selector compacto --------------------------------------------------------------

test('criterio 20: el selector compacto dice lo que trae la selección, con sus filtros, sus productos y su orden', async ({ page }) => {
  await abrirGenerar(page, fakeGenerar({ conSeleccion: true }), `${RUTA_GENERAR}?seleccion=${ID_SELECCION}`);

  const linea = page.getByText('1 filtro · primeros 500 por');
  await expect(linea).toBeVisible();
  await expect(linea).toContainText(', de mayor a menor');
});

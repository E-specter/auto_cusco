/**
 * T-MM-F17, T-MM-F18 y T-MM-F19 (docs/modulos/mowa_mes/cortes/T-MM-F17.md), criterios 1 a 12: las opciones de MES en la
 * campaña, la guardia neutra sin cantidad, y «Datos del formulario de MES» en el seguimiento, contra la API falsa de
 * MOWA MES. Los datos son sintéticos: teléfonos 900000xxx e ids de MES 990000xxx. El criterio 13 (claves y textos) es
 * tests/nucleo/mowa-mes-ux2.test.ts.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import type { Campana, CreacionCampanaEntrada } from '../src/lib/api-mowa-mes';
import {
  DESCARTADA_EN,
  apiMowaMes,
  campanaDesdeEntrada,
  campanaSintetica,
  montarApiMowaMes,
  previsualizacionCampanaSintetica,
  type ApiFalsaMowaMes,
} from './api-falsa-mowa-mes';
import { seleccionGuardada } from './api-falsa';
import { montarSeleccion, seleccionFalsa, type SeleccionFalsa } from './apoyo-seleccion';

test.use({ timezoneId: 'America/Lima', reducedMotion: 'reduce' });

const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const ANCHO_MOVIL = 360;
const ALTO = 900;
const SIN_DESBORDE = 0;
const SIN_COINCIDENCIAS = 0;
const TOLERANCIA_PX = 1;
const NIVEL_TITULO = 3;

const ID_UNA = 1;
const ID_DOS = 2;
const ID_CREADA = 9;
const ID_SIN_CANTIDAD = 2;
const CANTIDAD_PREVENTIVA = 1000;
const PREVENTIVA = 'Preventiva top 1000';
const SIN_CANTIDAD_NOMBRE = 'Sin cantidad';

const ENVIO_UNO = '2026-09-14T09:00:00-05:00';
const ENVIO_DOS = '2026-09-14T15:30:00-05:00';

const DESCRIPCION_MES = 'CajaCusco sintética para MES';
const DESCRIPCION_OTRA = 'CajaCusco sintética 2 para MES';
const HERRAMIENTAS_MES = { keyword: true, respuesta_automatica: false, blacklist_indecopi: true, speech_optimizado: false };
const HERRAMIENTAS_NINGUNA = { keyword: false, respuesta_automatica: false, blacklist_indecopi: false, speech_optimizado: false };

// Posición de cada dato en la lista, en el orden del formulario de MES.
const INDICE_DESCRIPCION = 1;
const INDICE_HERRAMIENTAS = 3;
const INDICE_PROGRAMACION = 4;
const CANTIDAD_DATOS = 5;

type Idioma = 'es' | 'en';
type Tema = 'light' | 'dark';
const IDIOMAS: Idioma[] = ['es', 'en'];
const TEMAS: Tema[] = ['light', 'dark'];
const nombreDelTema = (tema: Tema) => (tema === 'light' ? 'claro' : 'oscuro');

const ETIQUETA_SELECCION: Record<Idioma, string> = { es: 'Selección guardada', en: 'Saved selection' };

// Los textos de la guardia: el nuevo de sinCantidad (corte T-MM-F17) y los dos que no cambian (criterio 4).
const SIN_CANTIDAD: Record<Idioma, string> = {
  es: 'Elige una selección guardada que tenga cantidad. Los filtros y la cantidad se cambian en Cartera.',
  en: 'Choose a saved selection with a quantity. Filters and quantity are changed in Portfolio.',
};
const SIN_FECHA: Record<Idioma, string> = {
  es: 'Elige una fecha de corte con versión vigente en el selector para empezar.',
  en: 'Choose a cut-off date with a current version in the selector to start.',
};
const NO_APLICA: Record<Idioma, string> = {
  es: 'La selección elegida tiene partes que ya no aplican. Corrígela en la pantalla de Cartera o elige otra.',
  en: 'The chosen selection has parts that no longer apply. Fix it on the Portfolio screen or choose another.',
};

// Los datos de «Para subir a MES», en el orden del formulario. Son los mismos que el seguimiento debe mostrar.
const DATOS_ESPERADOS: Array<[string, string]> = [
  ['Tipo de carga', 'Masiva'],
  ['Descripción de la campaña', DESCRIPCION_MES],
  ['Salida', 'Número largo'],
  ['Herramientas', 'Keyword, Blacklist Indecopi'],
  ['Programación del envío', 'Enviar en hora determinada: 15/09/2026 09:00'],
];

const RUTA_CAMPANA = '/mowa-mes/campana';
const RUTA_SEGUIMIENTO = '/mowa-mes/seguimiento';

async function fijarApariencia(page: Page, idioma: Idioma, tema: Tema): Promise<void> {
  await page.addInitScript(
    ([lenguaje, elegido]) => {
      localStorage.setItem('app:appearance', JSON.stringify({ language: lenguaje, theme: elegido }));
    },
    [idioma, tema],
  );
}

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
  expect(resumen).toEqual([]);
}

// ---- Campaña -----------------------------------------------------------------------------------

interface AperturaCampana {
  idioma?: Idioma;
  tema?: Tema;
  seleccion?: SeleccionFalsa;
  /** The saved selection to choose; `null` leaves the screen in its starting state. */
  elegir?: string | null;
}

async function abrirCampana(page: Page, opciones: AperturaCampana = {}): Promise<void> {
  const { idioma = 'es', tema = 'light', seleccion = seleccionFalsa(), elegir = PREVENTIVA } = opciones;
  await fijarApariencia(page, idioma, tema);
  await montarApiMowaMes(page, apiMowaMes());
  await montarSeleccion(page, seleccion);
  await page.goto(RUTA_CAMPANA);
  await expect(page.getByLabel(ETIQUETA_SELECCION[idioma])).toBeVisible();
  if (elegir !== null) {
    await page.getByLabel(ETIQUETA_SELECCION[idioma]).selectOption({ label: elegir });
  }
}

/** The fields the page sends when it creates a campaign with the chosen tools. */
function entradaDeCreacion(herramientas: Campana['herramientas']): CreacionCampanaEntrada {
  return {
    fecha_corte: '2026-09-13',
    filtros: [],
    cantidad: CANTIDAD_PREVENTIVA,
    seleccion_id: ID_UNA,
    tipo_carga: 'masiva',
    salida: 'numero_largo',
    herramientas,
    programacion: 'hora_determinada',
    envios: [ENVIO_UNO],
    orden: null,
    descripcion: 'Preventiva 9 a 30 · septiembre',
    speech_id: null,
    whatsapp: null,
    supervisores: null,
    speech_huella: '',
    confirmar_limite: false,
  };
}

/** Creates a campaign through the screen, so «Para subir a MES» shows its data. */
async function crearCampana(page: Page, herramientas: Campana['herramientas']): Promise<void> {
  const api = apiMowaMes();
  const base = entradaDeCreacion(herramientas);
  const previa = previsualizacionCampanaSintetica(base);
  const entrada = { ...base, speech_huella: previa.speech.huella };
  api.respuestas.previsualizarCampana = [{ estado: 200, cuerpo: previa }];
  api.respuestas.crearCampana = [{ estado: 201, cuerpo: campanaDesdeEntrada(entrada, ID_CREADA) }];
  await montarApiMowaMes(page, api);
  await montarSeleccion(page);
  await page.goto(RUTA_CAMPANA);
  await page.getByLabel(ETIQUETA_SELECCION.es).selectOption({ label: PREVENTIVA });
  await page.getByRole('button', { name: 'Crear campaña' }).click();
  await expect(page.getByRole('heading', { name: 'Para subir a MES', level: 2 })).toBeVisible();
}

/** Checks the guard: its text, and the class of its notice. */
async function afirmarGuardia(page: Page, texto: string, claseEsperada: string, clasesNoEsperadas: string[]): Promise<void> {
  const guardia = page.locator('[data-guardia]');
  await expect(guardia).toBeVisible();
  await expect(guardia).toHaveText(texto);
  const clase = (await guardia.getAttribute('class')) ?? '';
  expect(clase).toContain(claseEsperada);
  clasesNoEsperadas.forEach((otra) => expect(clase).not.toContain(otra));
}

test.describe('campaña: la leyenda de las opciones de MES (criterio 1)', () => {
  test('con una selección usable, el grupo se llama «Opciones de MES» y ningún título dice «Herramientas»', async ({ page }) => {
    await abrirCampana(page);

    await expect(page.locator('[data-formulario]')).toBeVisible();
    await expect(page.locator('legend', { hasText: 'Opciones de MES' })).toBeVisible();
    await expect(page.locator('legend, h2, h3').filter({ hasText: 'Herramientas' })).toHaveCount(SIN_COINCIDENCIAS);
  });

  test('en inglés, el grupo se llama «MES options» y ningún título dice «Tools»', async ({ page }) => {
    await abrirCampana(page, { idioma: 'en' });

    await expect(page.locator('[data-formulario]')).toBeVisible();
    await expect(page.locator('legend', { hasText: 'MES options' })).toBeVisible();
    await expect(page.locator('legend, h2, h3').filter({ hasText: 'Tools' })).toHaveCount(SIN_COINCIDENCIAS);
  });
});

test.describe('«Para subir a MES» conserva el dato «Herramientas» (criterio 2)', () => {
  test('con keyword y Blacklist Indecopi, el dato se llama «Herramientas» y dice sus dos opciones', async ({ page }) => {
    await crearCampana(page, HERRAMIENTAS_MES);

    const formulario = page.locator('[data-panel-creada] dl');
    await expect(formulario.locator('dt').nth(INDICE_HERRAMIENTAS)).toHaveText('Herramientas');
    await expect(formulario.locator('.mm-subir__valor').nth(INDICE_HERRAMIENTAS)).toContainText('Keyword, Blacklist Indecopi');
  });

  test('sin herramientas, el dato sigue llamándose «Herramientas» y dice «Ninguna»', async ({ page }) => {
    await crearCampana(page, HERRAMIENTAS_NINGUNA);

    const formulario = page.locator('[data-panel-creada] dl');
    await expect(formulario.locator('dt').nth(INDICE_HERRAMIENTAS)).toHaveText('Herramientas');
    await expect(formulario.locator('.mm-subir__valor').nth(INDICE_HERRAMIENTAS)).toContainText('Ninguna');
  });
});

test.describe('la guardia con una selección sin cantidad (criterios 3 a 5)', () => {
  IDIOMAS.forEach((idioma) => {
    test(`al empezar, sin selección elegida, dice qué hacer en un aviso informativo (${idioma})`, async ({ page }) => {
      await abrirCampana(page, { idioma, elegir: null });

      await afirmarGuardia(page, SIN_CANTIDAD[idioma], 'notice--info', ['notice--danger', 'notice--warning']);
    });

    test(`con una selección guardada sin cantidad, el aviso es informativo y dice el texto nuevo (${idioma})`, async ({ page }) => {
      const seleccion = seleccionFalsa({
        selecciones: [seleccionGuardada({ id: ID_SIN_CANTIDAD, nombre: SIN_CANTIDAD_NOMBRE, cantidad: null })],
      });
      await abrirCampana(page, { idioma, seleccion, elegir: SIN_CANTIDAD_NOMBRE });

      await afirmarGuardia(page, SIN_CANTIDAD[idioma], 'notice--info', ['notice--danger', 'notice--warning']);
    });

    test(`con la selección sin fecha, la guardia conserva su texto y su aviso de advertencia (${idioma})`, async ({ page }) => {
      await abrirCampana(page, { idioma, seleccion: seleccionFalsa({ versiones: [] }) });

      await afirmarGuardia(page, SIN_FECHA[idioma], 'notice--warning', ['notice--info', 'notice--danger']);
    });

    test(`con una selección que no aplica, la guardia conserva su texto y su aviso de advertencia (${idioma})`, async ({ page }) => {
      const seleccion = seleccionFalsa({
        selecciones: [
          seleccionGuardada({
            id: ID_UNA,
            nombre: PREVENTIVA,
            cantidad: CANTIDAD_PREVENTIVA,
            aplicable: false,
            problemas: [{ parte: 'filtro', expresion: 'campo_retirado:igual:x', detalle: 'El campo no existe' }],
          }),
        ],
      });
      // Una selección que no aplica se lista como «Nombre · texto de no aplica»: se elige por su id, no por su nombre.
      await abrirCampana(page, { idioma, seleccion, elegir: null });
      await page.getByLabel(ETIQUETA_SELECCION[idioma]).selectOption(String(ID_UNA));

      await afirmarGuardia(page, NO_APLICA[idioma], 'notice--warning', ['notice--info', 'notice--danger']);
    });
  });

  test('con una selección usable, la guardia queda oculta y el formulario visible', async ({ page }) => {
    await abrirCampana(page);

    await expect(page.locator('[data-guardia]')).toBeHidden();
    await expect(page.locator('[data-formulario]')).toBeVisible();
  });
});

test.describe('campaña: contraste y accesibilidad del estado inicial (criterio 12)', () => {
  TEMAS.forEach((tema) => {
    test(`axe, tema ${nombreDelTema(tema)}: la campaña sin cantidad al empezar`, async ({ page }) => {
      await abrirCampana(page, { tema, elegir: null });

      await expect(page.locator('[data-guardia]')).toBeVisible();
      await sinViolaciones(page);
    });
  });
});

// ---- Seguimiento -------------------------------------------------------------------------------

/** A campaign that carries the MES form data; `parcial` changes what the criteria need. */
function campanaDelFormulario(parcial: Partial<Campana> = {}): Campana {
  return campanaSintetica({ descripcion: DESCRIPCION_MES, herramientas: HERRAMIENTAS_MES, ...parcial });
}

function apiCon(...campanas: Campana[]): ApiFalsaMowaMes {
  const api = apiMowaMes();
  api.campanas = campanas;
  return api;
}

interface AperturaSeguimiento {
  idioma?: Idioma;
  tema?: Tema;
  busqueda?: string;
}

async function abrirSeguimiento(page: Page, api: ApiFalsaMowaMes, opciones: AperturaSeguimiento = {}): Promise<void> {
  const { idioma = 'es', tema = 'light', busqueda = '' } = opciones;
  await fijarApariencia(page, idioma, tema);
  await montarApiMowaMes(page, api);
  await page.goto(`${RUTA_SEGUIMIENTO}${busqueda}`);
}

const bloque = (page: Page) => page.locator('[data-detalle-formulario]');
// Un valor por dato: cada fila trae además un `dd` con el botón de copiar, así que no se cuentan los `dd`.
const valores = (page: Page) => bloque(page).locator('.mm-subir__valor');
const botonCopiar = (page: Page, dato: string) => bloque(page).getByRole('button', { name: `Copiar ${dato}`, exact: true });
const estadoDeCopia = (page: Page, texto: string) => page.getByRole('status').filter({ hasText: texto });

test.describe('seguimiento: «Datos del formulario de MES» (criterio 6)', () => {
  test('el título, y en orden los cinco datos con los valores de la campaña', async ({ page }) => {
    await abrirSeguimiento(page, apiCon(campanaDelFormulario()));

    await expect(bloque(page)).toBeVisible();
    await expect(bloque(page).getByRole('heading', { level: NIVEL_TITULO, name: 'Datos del formulario de MES' })).toBeVisible();
    await expect(bloque(page).locator('dt')).toHaveText(DATOS_ESPERADOS.map(([dato]) => dato));
    await Promise.all(
      DATOS_ESPERADOS.map(([, valor], indice) => expect(valores(page).nth(indice)).toContainText(valor)),
    );
  });

  test('en inglés, el título es «MES form data»', async ({ page }) => {
    await abrirSeguimiento(page, apiCon(campanaDelFormulario()), { idioma: 'en' });

    await expect(bloque(page)).toBeVisible();
    await expect(bloque(page).getByRole('heading', { level: NIVEL_TITULO, name: 'MES form data' })).toBeVisible();
  });

  test('con varios envíos, Programación lleva todas las fechas, como en la campaña', async ({ page }) => {
    await abrirSeguimiento(page, apiCon(campanaDelFormulario({ programacion: 'diferentes_horas', envios: [ENVIO_UNO, ENVIO_DOS] })));

    await expect(bloque(page)).toBeVisible();
    await expect(valores(page).nth(INDICE_PROGRAMACION)).toContainText(
      'Enviar en diferentes horas: 14/09/2026 09:00; 14/09/2026 15:30',
    );
  });
});

test.describe('seguimiento: el lugar del bloque (criterio 7)', () => {
  test('va después de «Archivos de carga» y antes de «Reporte de enviados»', async ({ page }) => {
    await abrirSeguimiento(page, apiCon(campanaDelFormulario()));

    await expect(bloque(page)).toBeVisible();
    const archivo = await page.getByRole('button', { name: 'Descargar el archivo 1', exact: true }).boundingBox();
    const caja = await bloque(page).boundingBox();
    const reporte = await page.getByRole('heading', { name: 'Reporte de enviados', exact: true }).boundingBox();
    expect(archivo!.y + archivo!.height).toBeLessThanOrEqual(caja!.y + TOLERANCIA_PX);
    expect(caja!.y + caja!.height).toBeLessThanOrEqual(reporte!.y + TOLERANCIA_PX);
  });
});

test.describe('seguimiento: copiar cada dato (criterio 8)', () => {
  DATOS_ESPERADOS.forEach(([dato, valor]) => {
    test(`copiar «${dato}» deja su valor en el portapapeles y lo anuncia`, async ({ page, context }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      await abrirSeguimiento(page, apiCon(campanaDelFormulario()));

      await expect(bloque(page)).toBeVisible();
      await botonCopiar(page, dato).click();

      await expect(estadoDeCopia(page, `Copiado: ${dato}`)).toHaveText(`Copiado: ${dato}`);
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(valor);
    });
  });

  test('si el navegador no deja copiar, el valor queda seleccionado y se anuncia el fallo', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('negado')) } });
      document.execCommand = () => false;
    });
    await abrirSeguimiento(page, apiCon(campanaDelFormulario()));

    await botonCopiar(page, 'Descripción de la campaña').click();

    await expect(estadoDeCopia(page, 'No se pudo copiar')).toHaveText(
      'No se pudo copiar Descripción de la campaña. Quedó seleccionado: cópialo con Ctrl+C.',
    );
    expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(DESCRIPCION_MES);
  });
});

test.describe('seguimiento: el bloque sigue a la campaña elegida (criterios 9 y 10)', () => {
  test('al cambiar de campaña, muestra la nueva y no deja filas de la anterior', async ({ page }) => {
    const api = apiCon(
      campanaDelFormulario({ id: ID_UNA }),
      campanaDelFormulario({ id: ID_DOS, descripcion: DESCRIPCION_OTRA, herramientas: HERRAMIENTAS_NINGUNA }),
    );
    await abrirSeguimiento(page, api);
    await expect(valores(page).nth(INDICE_DESCRIPCION)).toContainText(DESCRIPCION_MES);

    await page.getByRole('button', { name: `Ver la campaña ${ID_DOS}`, exact: true }).click();

    await expect(valores(page).nth(INDICE_DESCRIPCION)).toContainText(DESCRIPCION_OTRA);
    await expect(valores(page).nth(INDICE_HERRAMIENTAS)).toContainText('Ninguna');
    await expect(bloque(page).locator('dt')).toHaveCount(CANTIDAD_DATOS);
    await expect(bloque(page)).not.toContainText(DESCRIPCION_MES);
    await expect(bloque(page)).not.toContainText('Keyword');
  });

  test('sin campaña elegida, el bloque no se ve y el detalle dice que elija una', async ({ page }) => {
    await abrirSeguimiento(page, apiCon());

    await expect(page.getByText('Elige una campaña para ver su detalle.')).toBeVisible();
    // El bloque sigue en el DOM, dentro del detalle oculto: lo que se pide es que no se vea.
    await expect(bloque(page)).toBeHidden();
  });

  test('una campaña descartada también muestra su bloque', async ({ page }) => {
    const api = apiCon(campanaDelFormulario({ id: ID_UNA, descartada_en: DESCARTADA_EN }));
    await abrirSeguimiento(page, api, { busqueda: `?vista=descartadas&campana=${ID_UNA}` });

    await expect(bloque(page)).toBeVisible();
    await expect(bloque(page).locator('dt')).toHaveCount(CANTIDAD_DATOS);
    await expect(valores(page).nth(INDICE_DESCRIPCION)).toContainText(DESCRIPCION_MES);
  });
});

test.describe('seguimiento: a 360 px (criterio 11)', () => {
  test('el bloque se apila como «Para subir a MES» y la página no tiene desplazamiento lateral', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO });
    await abrirSeguimiento(page, apiCon(campanaDelFormulario()));

    await expect(bloque(page)).toBeVisible();
    const apilado = await bloque(page)
      .locator('dt')
      .evaluateAll(
        (nombres, tolerancia) =>
          nombres.every((nombre) => {
            const valor = nombre.nextElementSibling;
            return valor !== null && nombre.getBoundingClientRect().bottom <= valor.getBoundingClientRect().top + tolerancia;
          }),
        TOLERANCIA_PX,
      );
    expect(apilado).toBe(true);
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(desborde).toBeLessThanOrEqual(SIN_DESBORDE);
  });
});

test.describe('seguimiento: contraste y accesibilidad con una campaña elegida (criterio 12)', () => {
  TEMAS.forEach((tema) => {
    test(`axe, tema ${nombreDelTema(tema)}: el seguimiento con una campaña elegida`, async ({ page }) => {
      await abrirSeguimiento(page, apiCon(campanaDelFormulario()), { tema });

      await expect(bloque(page)).toBeVisible();
      await sinViolaciones(page);
    });
  });
});

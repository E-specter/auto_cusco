/**
 * Accesibilidad y 360 px de las partes de la asignación (T-NUC-F8, criterios 11 y 24, y §5.9 de la regla).
 * axe en claro, en oscuro y a 360 px, en español y en inglés, en los tres estados que pide la regla: el diálogo
 * de subir con «Otra parte» abierta, el panel con dos grupos y el aviso de V-13, y el diálogo con el 409.
 * Sintético.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiVacia } from './api-falsa';
import { conCargaMapeada } from './api-falsa-carga-mapeada';
import {
  ARCHIVO,
  CONFLICTO,
  PREVENTIVA,
  VENCIDA,
  dialogoSubida,
  detalleDe,
  fijarAjuste,
  montarApiPartes,
  rechazoPagareEnOtraParte,
  texto,
  versionDe,
  type Idioma,
  type VersionPartes,
} from './api-falsa-partes-aceptacion';

type Tema = 'light' | 'dark';

const IDIOMAS: Idioma[] = ['es', 'en'];
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const ANCHO_MOVIL = 360;
// 48rem menos un píxel: el corte del estado del grupo es max-width 47.99rem, o sea 767.84 px.
const ANCHO_JUSTO_BAJO_CORTE = 767;
const ALTO_MOVIL = 800;
const ANCHO_ESCRITORIO = 1280;
const ALTO_ESCRITORIO = 900;
const NIVEL_SUBTITULO = 3;

// Ids y números de versión de la fecha de prueba.
const VERSION_UNO = 1;
const ID_VENCIDA_V2 = 2;
const ID_PREVENTIVA_V3 = 3;
const ID_VENCIDA_V4 = 4;
const ID_NUEVA = 5;
const VERSION_DOS = 2;
const VERSION_TRES = 3;
const VERSION_CUATRO = 4;
const PAGARES_DOCE = 12;
const PAGARES_CUATRO = 4;

const PARTES = [
  { parte: VENCIDA, versiones: VERSION_DOS },
  { parte: PREVENTIVA, versiones: VERSION_DOS },
];

/** Los tres casos de la regla: claro, oscuro y 360 px. */
const CASOS: Array<{ nombre: string; tema: Tema; ancho: number; alto: number }> = [
  { nombre: 'en claro', tema: 'light', ancho: ANCHO_ESCRITORIO, alto: ALTO_ESCRITORIO },
  { nombre: 'en oscuro', tema: 'dark', ancho: ANCHO_ESCRITORIO, alto: ALTO_ESCRITORIO },
  { nombre: 'a 360 px', tema: 'light', ancho: ANCHO_MOVIL, alto: ALTO_MOVIL },
];

const vigentePreventiva = versionDe({ id: ID_PREVENTIVA_V3, version: VERSION_TRES, parte: PREVENTIVA, vigente: true });

/** La consola con su API de partes, lista para el estado que prepara cada caso. */
async function consola(page: Page, idioma: Idioma, tema: Tema, versiones: VersionPartes[]) {
  await fijarAjuste(page, idioma, tema);
  const api = apiVacia();
  conCargaMapeada(api);
  const estado = await montarApiPartes(page, api, { partes: PARTES, versiones });
  await page.goto('/cargas');
  return estado;
}

/** Estado 1: el diálogo de subir con «Otra parte» abierta y el campo del nombre visible. */
async function prepararSubidaConOtraParte(page: Page, idioma: Idioma, tema: Tema): Promise<void> {
  await consola(page, idioma, tema, [vigentePreventiva]);
  await page.getByRole('button', { name: texto(idioma, 'console.upload.open') }).click();
  await page.locator('#upload-file').setInputFiles(ARCHIVO);
  await dialogoSubida(page).getByRole('radio', { name: texto(idioma, 'console.parte.nueva'), exact: true }).check();
  await expect(dialogoSubida(page).getByLabel(texto(idioma, 'console.parte.nombre'), { exact: true })).toBeVisible();
}

/** Estado 2: dos grupos, uno con vigente y otro sin vigente con el aviso de V-13 en su versión. */
async function prepararPanelConAviso(page: Page, idioma: Idioma, tema: Tema): Promise<void> {
  const bloqueada = versionDe({
    id: ID_NUEVA,
    version: VERSION_UNO,
    parte: VENCIDA,
    vigente: false,
    bloqueo: [{ parte: PREVENTIVA, pagares: PAGARES_DOCE }],
  });
  await consola(page, idioma, tema, [vigentePreventiva, bloqueada]);
  await expect(page.getByRole('heading', { level: NIVEL_SUBTITULO, name: VENCIDA, exact: true })).toBeVisible();
  await expect(page.locator('.notice--warning').first()).toBeVisible();
}

/** Estado 3: «Hacer vigente» con el 409 de V-13: el diálogo abierto, el aviso en rojo y «Cerrar». */
async function prepararDialogo409(page: Page, idioma: Idioma, tema: Tema): Promise<void> {
  const vigenteVencida = versionDe({ id: ID_VENCIDA_V4, version: VERSION_CUATRO, parte: VENCIDA, vigente: true });
  const sinVigente = versionDe({ id: ID_VENCIDA_V2, version: VERSION_DOS, parte: VENCIDA, vigente: false });
  const estado = await consola(page, idioma, tema, [vigentePreventiva, vigenteVencida, sinVigente]);
  estado.respuestasVigente = [
    { estado: CONFLICTO, cuerpo: rechazoPagareEnOtraParte([{ parte: PREVENTIVA, pagares: PAGARES_CUATRO }]) },
  ];

  await page.getByRole('button', { name: texto(idioma, 'console.day.makeVigente'), exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: texto(idioma, 'console.setVigente.confirm'), exact: true }).click();
  // El diálogo abierto, no la página: la V-4 cerrada también lleva un aviso de conflicto, vacío y oculto.
  await expect(page.getByRole('dialog').locator('.notice--danger[role="alert"]')).toBeVisible();
}

const ESTADOS = [
  { nombre: 'diálogo de subir con «Otra parte» abierta', preparar: prepararSubidaConOtraParte },
  { nombre: 'panel con dos grupos y el aviso de V-13', preparar: prepararPanelConAviso },
  { nombre: 'diálogo con el 409 de V-13', preparar: prepararDialogo409 },
];

async function expectSinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const hallazgos = resultado.violations.map(
    (violacion) => `${violacion.id} (${violacion.impact}): ${violacion.nodes.map((nodo) => nodo.target.join(' ')).join(', ')}`,
  );
  expect(hallazgos).toEqual([]);
}

async function expectSinDesborde(page: Page): Promise<void> {
  const cabe = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  expect(cabe).toBe(true);
}

IDIOMAS.forEach((idioma) => {
  ESTADOS.forEach((estado) => {
    test.describe(`axe (${idioma}): ${estado.nombre}`, () => {
      CASOS.forEach((caso) => {
        test(`${caso.nombre}, sin violaciones y sin desborde`, async ({ page }) => {
          await page.setViewportSize({ width: caso.ancho, height: caso.alto });
          await estado.preparar(page, idioma, caso.tema);
          await expectSinViolaciones(page);
          await expectSinDesborde(page);
        });
      });
    });
  });
});

/** Con el ancho dado, el estado del grupo «Sin vigente» va bajo su subtítulo, en otra línea, y la página no desborda. */
async function expectEstadoBajoSubtitulo(page: Page, ancho: number): Promise<void> {
  await page.setViewportSize({ width: ancho, height: ALTO_MOVIL });
  await prepararPanelConAviso(page, 'es', 'light');

  const subtitulo = page.getByRole('heading', { level: NIVEL_SUBTITULO, name: VENCIDA, exact: true });
  const estado = subtitulo.locator('xpath=..').getByText(texto('es', 'console.parte.sinVigente'), { exact: true });
  const cajaSubtitulo = await subtitulo.boundingBox();
  const cajaEstado = await estado.boundingBox();
  expect(cajaSubtitulo && cajaEstado && cajaEstado.y >= cajaSubtitulo.y + cajaSubtitulo.height).toBe(true);
  await expectSinDesborde(page);
}

test.describe('360 px: el estado del grupo y el aviso de V-13', () => {
  test('11: a 360 px el estado va bajo el subtítulo del grupo, en su propia línea, y no desborda', async ({ page }) => {
    await expectEstadoBajoSubtitulo(page, ANCHO_MOVIL);
  });

  test('11b: justo por debajo de 48rem (767 px) el estado también va bajo el subtítulo', async ({ page }) => {
    await expectEstadoBajoSubtitulo(page, ANCHO_JUSTO_BAJO_CORTE);
  });

  test('el aviso de V-13 a 360 px dice el detalle en plural, sin salirse de la pantalla', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    await prepararPanelConAviso(page, 'es', 'light');

    await expect(page.locator('.notice--warning').first()).toContainText(
      texto('es', 'console.parte.compartidos', {
        version: VERSION_UNO,
        detalle: detalleDe('es', { parte: PREVENTIVA, pagares: PAGARES_DOCE }),
      }),
    );
    await expectSinDesborde(page);
  });
});

/**
 * Aceptación de T-MM-F20: la configuración de MOWA MES sin WhatsApp de contacto, y el campo de WhatsApp de la campaña.
 *
 * Son los criterios 1 a 8 de `docs/modulos/mowa_mes/cortes/T-MM-F20.md`, escritos desde el corte. Corre contra la API
 * falsa del módulo (`api-falsa-mowa-mes.ts`): el número compartido es `api.contacto` y se sirve en `GET /contacto`;
 * el speech v2 va por encima (`montarConfiguracion`). Los textos van escritos aquí, tal como los fija
 * `docs/herramientas-interfaz.md` §3.3 y `docs/interfaz-comun.md` §3.8. Solo el criterio 5 mira los json.
 * Todos los teléfonos son sintéticos (900000xxx).
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { VersionSpeech } from '../src/lib/api-mowa-mes';
import {
  apiMowaMes,
  conEliminable,
  DESHABILITADA_EN,
  montarApiMowaMes,
  speechOriginal,
  type ApiFalsaMowaMes,
} from './api-falsa-mowa-mes';
import { montarConfiguracion, versionV2Sintetica } from './api-falsa-speech-v2';
import { montarSeleccion, seleccionFalsa } from './apoyo-seleccion';

type Pedido = ApiFalsaMowaMes['pedidos'][number];
type Idioma = 'es' | 'en';
type Tema = 'light' | 'dark';

const IDIOMAS: Idioma[] = ['es', 'en'];
const TEMAS: Tema[] = ['light', 'dark'];

const RUTA = '/mowa-mes/configuracion';
const RUTA_CAMPANA = '/mowa-mes/campana';
// M-3: la vuelta va codificada dentro de `volver`.
const HREF_CONTACTO = `/contacto?volver=${encodeURIComponent(RUTA)}`;
const SITIO_AJENO = 'https://evil.example';

const NUMERO_COMPARTIDO = '900000999';
const NUMERO_CAMPANA = '900000555';
const NUEVO_LIMITE = '2400000';

const NINGUNO = 0;
const UNO = 1;
const MINIMO_ARCHIVOS = 100;
const ANCHO_MOVIL = 360;
const ANCHO_ESCRITORIO = 1280;
const ALTO = 800;
const ANCHOS: number[] = [ANCHO_MOVIL, ANCHO_ESCRITORIO];

const REGLAS_AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

const RAIZ_FRONTEND = fileURLToPath(new URL('..', import.meta.url));

/** Los textos, escritos aquí: los de `herramientas-interfaz.md` §3.3 y los de `interfaz-comun.md` §3.8. */
const TEXTOS = {
  es: {
    titulo: 'Configuración de MOWA MES',
    speech: 'Speech por segmento',
    sinWhatsapp:
      'Sin WhatsApp de contacto, los segmentos del speech que lo usan no se pueden generar. Agrégalo en Datos de contacto.',
    faltaWhatsapp:
      'Falta el WhatsApp de contacto y hay segmentos que usan [whatsapp]: no se pueden generar hasta que lo agregues en Datos de contacto.',
    enlace: 'Datos de contacto',
    volverAviso:
      'Llegaste desde Datos de contacto. Guarda lo que cambies antes de volver: lo que no guardes se pierde.',
    volverEnlace: 'Volver a Datos de contacto',
    hintCampana: 'Número de 9 dígitos. Vacío: se usa el de Datos de contacto.',
  },
  en: {
    titulo: 'MOWA MES settings',
    speech: 'Speech by segment',
    sinWhatsapp:
      'Without a contact WhatsApp, the speech segments that use it cannot be generated. Add it in Contact details.',
    faltaWhatsapp:
      'The contact WhatsApp is missing and some segments use [whatsapp]: they cannot be generated until you add it in Contact details.',
    enlace: 'Contact details',
    volverAviso: "You came from Contact details. Save what you change before going back: anything you don't save is lost.",
    volverEnlace: 'Back to Contact details',
    hintCampana: 'A 9-digit number. Empty: the one in Contact details is used.',
  },
} as const;

interface Apertura {
  ruta?: string;
  idioma?: Idioma;
  tema?: Tema;
  ajustar?: (api: ApiFalsaMowaMes) => void;
}

/** La preferencia de tema e idioma, como la guarda la propia app en `app:appearance`, antes de cargar la página. */
async function apariencia(page: Page, tema: Tema, idioma: Idioma): Promise<void> {
  await page.addInitScript(
    (valor: string) => localStorage.setItem('app:appearance', valor),
    JSON.stringify({ theme: tema, language: idioma }),
  );
}

const seccionSpeech = (page: Page, idioma: Idioma = 'es') => page.getByRole('region', { name: TEXTOS[idioma].speech, exact: true });

/** Monta la API, abre la configuración y espera a que esté el panel del speech. */
async function abrir(page: Page, { ruta = RUTA, idioma = 'es', tema = 'light', ajustar }: Apertura = {}): Promise<ApiFalsaMowaMes> {
  const api = apiMowaMes();
  api.contacto = { whatsapp: NUMERO_COMPARTIDO };
  ajustar?.(api);
  await apariencia(page, tema, idioma);
  await montarConfiguracion(page, api);
  await page.goto(ruta);
  await expect(page.getByRole('heading', { name: TEXTOS[idioma].titulo })).toBeVisible();
  await expect(seccionSpeech(page, idioma)).toBeVisible();
  return api;
}

function sinNumero(api: ApiFalsaMowaMes): void {
  api.contacto = { whatsapp: null };
}

/** Una versión sin enlace de WhatsApp: cada `whatsapp_contacto` pasa a un texto fijo, y `usa_whatsapp` baja a `false` como lo daría el API. */
function sinEnlaceDeWhatsapp(version: VersionSpeech): VersionSpeech {
  return {
    ...version,
    expresiones: version.expresiones.map((e) => ({
      ...e,
      usa_whatsapp: false,
      expresion: {
        nodos: e.expresion.nodos.map((nodo) =>
          nodo.tipo === 'variable' && nodo.nombre === 'whatsapp_contacto' ? { tipo: 'texto' as const, valor: 'Gracias' } : nodo,
        ),
      },
    })),
  };
}

/** Elige la versión `Speech v2` en el selector del speech, como hacen las pruebas del speech v2. */
async function elegirSpeechV2(page: Page): Promise<void> {
  const version = page.locator('#mm-version');
  await expect(version).toBeVisible();
  await version.selectOption({ label: 'Speech v2' });
}

const previsualizaciones = (api: ApiFalsaMowaMes) =>
  api.pedidos.filter((p) => p.metodo === 'POST' && p.ruta === '/mowa-mes/campanas/previsualizacion');

const creaciones = (api: ApiFalsaMowaMes) =>
  api.pedidos.filter((p) => p.metodo === 'POST' && p.ruta === '/mowa-mes/campanas');

/** El `whatsapp` del último pedido de la lista, o `undefined` si no hay ninguno. */
function ultimoWhatsapp(lista: Pedido[]): unknown {
  const ultimo = lista[lista.length - UNO];
  return ultimo === undefined ? undefined : (ultimo.cuerpo as Record<string, unknown>).whatsapp;
}

/** Axe con las reglas WCAG 2 A y AA, como `accesibilidad.spec.ts`. Espera a que la vista previa esté al día. */
async function sinViolaciones(page: Page): Promise<void> {
  const previa = page.locator('[data-previa]');
  if ((await previa.count()) > NINGUNO) await expect(previa).toHaveAttribute('data-calculando', 'false');
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS_AXE).analyze();
  expect(resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

// ---- Criterio 1 -------------------------------------------------------------------

test.describe('criterio 1: la configuración no tiene campo de WhatsApp de contacto', () => {
  test('no hay campo de teléfono ni campo con «WhatsApp» en su nombre', async ({ page }) => {
    await abrir(page);

    await expect(page.locator('input[type="tel"]')).toHaveCount(NINGUNO);
    await expect(page.getByRole('textbox', { name: 'WhatsApp' })).toHaveCount(NINGUNO);
  });

  test('«Guardar» de Límites y costo no envía whatsapp_contacto', async ({ page }) => {
    const api = await abrir(page);
    const limites = page.locator('[data-form-limites]');
    await expect(limites).toBeVisible();

    await limites.locator('#mm-limite').fill(NUEVO_LIMITE);
    await limites.locator('[data-limites-guardar]').click();

    const guardados = () => api.pedidos.filter((p) => p.metodo === 'PUT' && p.ruta === RUTA);
    await expect.poll(() => guardados().length).toBeGreaterThan(NINGUNO);
    guardados().forEach((pedido) => expect(pedido.cuerpo).not.toHaveProperty('whatsapp_contacto'));
  });
});

// ---- Criterio 2 -------------------------------------------------------------------

test.describe('criterio 2: el aviso dentro del panel del speech', () => {
  test('sin número compartido, se ve en «Speech por segmento» con su texto y un enlace a Datos de contacto', async ({ page }) => {
    await abrir(page, { ajustar: sinNumero });

    const aviso = page.locator('[data-sin-whatsapp]');
    await expect(seccionSpeech(page).locator('[data-sin-whatsapp]')).toBeVisible();
    await expect(aviso).toHaveText(TEXTOS.es.sinWhatsapp);
    await expect(aviso.locator('a')).toHaveCount(UNO);
    await expect(aviso.getByRole('link', { name: TEXTOS.es.enlace, exact: true })).toHaveAttribute('href', HREF_CONTACTO);
  });

  test('cambiar a inglés repinta el texto y deja un solo enlace, sin {enlace} a la vista', async ({ page }) => {
    await abrir(page, { ajustar: sinNumero });

    const aviso = page.locator('[data-sin-whatsapp]');
    await expect(aviso).toBeVisible();
    await page.locator('button[data-lang="en"]').click();

    await expect(aviso).toHaveText(TEXTOS.en.sinWhatsapp);
    await expect(aviso.locator('a')).toHaveCount(UNO);
    await expect(aviso.getByRole('link', { name: TEXTOS.en.enlace, exact: true })).toHaveAttribute('href', HREF_CONTACTO);
    await expect(page.getByText('{enlace}')).toHaveCount(NINGUNO);
  });
});

// ---- Criterio 3 -------------------------------------------------------------------

test.describe('criterio 3: el aviso no se ve si no hace falta', () => {
  test('con número compartido no se ve, aunque un speech lleve el enlace', async ({ page }) => {
    await abrir(page);

    await expect(page.locator('[data-sin-whatsapp]')).toBeHidden();
  });

  test('sin número, pero ningún speech habilitado lleva el enlace, no se ve', async ({ page }) => {
    await abrir(page, {
      ajustar: (api) => {
        sinNumero(api);
        api.versiones = [sinEnlaceDeWhatsapp(speechOriginal())];
      },
    });

    await expect(page.locator('[data-sin-whatsapp]')).toBeHidden();
  });

  test('sin número, con una versión deshabilitada que sí lleva el enlace, no se ve', async ({ page }) => {
    await abrir(page, {
      ajustar: (api) => {
        sinNumero(api);
        api.versiones = [
          sinEnlaceDeWhatsapp(speechOriginal()),
          conEliminable(versionV2Sintetica(speechOriginal(), { deshabilitada_en: DESHABILITADA_EN })),
        ];
      },
    });

    await expect(page.locator('[data-sin-whatsapp]')).toBeHidden();
  });
});

// ---- Criterio 4 -------------------------------------------------------------------

test.describe('criterio 4: el aviso de vuelta desde Datos de contacto', () => {
  test('con volver=/contacto se ve AvisoVolver, y su enlace lleva a /contacto', async ({ page }) => {
    await abrir(page, { ruta: `${RUTA}?volver=/contacto` });

    await expect(page.locator('[data-volver]')).toBeVisible();
    await expect(page.locator('[data-volver]')).toContainText(TEXTOS.es.volverAviso);
    await expect(page.locator('[data-volver-enlace]')).toHaveText(TEXTOS.es.volverEnlace);
    await expect(page.locator('[data-volver-enlace]')).toHaveAttribute('href', '/contacto');
  });

  // M-3: la campaña también tiene su aviso de vuelta (criterio 27 de M-3), así que sale de estos casos.
  test('con volver=/mowa-mes/campana se ve el aviso de la campaña, y su enlace lleva a la campaña', async ({ page }) => {
    await abrir(page, { ruta: `${RUTA}?volver=/mowa-mes/campana` });

    await expect(page.locator('[data-volver]')).toContainText(
      'Llegaste desde la campaña. Guarda cada bloque que cambies antes de volver: lo que no guardes se pierde.',
    );
    await expect(page.locator('[data-volver-enlace]')).toHaveText('Volver a la campaña');
    await expect(page.locator('[data-volver-enlace]')).toHaveAttribute('href', '/mowa-mes/campana');
  });

  const CASOS_SIN_AVISO = [
    { nombre: 'sin volver', ruta: RUTA },
    { nombre: 'con un volver que no es válido', ruta: `${RUTA}?volver=${SITIO_AJENO}/contacto` },
  ];

  CASOS_SIN_AVISO.forEach(({ nombre, ruta }) => {
    test(`${nombre}: no se ve el aviso de vuelta y no sale ninguna petición al sitio ajeno`, async ({ page }) => {
      const haciaAjeno: string[] = [];
      page.on('request', (pedido) => {
        if (pedido.url().startsWith(SITIO_AJENO)) haciaAjeno.push(pedido.url());
      });

      await abrir(page, { ruta });

      await expect(page.locator('[data-volver]')).toBeHidden();
      expect(haciaAjeno).toEqual([]);
    });
  });
});

// ---- Criterio 5 -------------------------------------------------------------------

test.describe('criterio 5: las claves retiradas no están en los json ni en el código', () => {
  const ESTE_ARCHIVO = resolve(fileURLToPath(import.meta.url));

  // Las agujas van partidas: el literal no aparece en este archivo, que además queda fuera del barrido.
  const CLAVES_RETIRADAS = [
    ['mowaMes', 'plataforma', 'whatsapp'].join('.'),
    ['mowaMes', 'plataforma', 'whatsapp', 'hint'].join('.'),
  ];
  const CLAVES_NUEVAS = [
    ['canal', 'contacto', 'enlace'].join('.'),
    ['mowaMes', 'speech', 'faltaWhatsapp'].join('.'),
    ['mowaMes', 'plataforma', 'sinWhatsapp'].join('.'),
    ['mowaMes', 'campana', 'whatsapp', 'hint'].join('.'),
  ];
  const EXTENSIONES_CODIGO = ['.astro', '.ts', '.js', '.mjs'];

  function archivosBajo(dir: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entrada) => {
      const ruta = join(dir, entrada.name);
      return entrada.isDirectory() ? archivosBajo(ruta) : [ruta];
    });
  }

  IDIOMAS.forEach((idioma) => {
    test(`${idioma}.json no tiene las claves retiradas y sí tiene las nuevas`, () => {
      const diccionario = JSON.parse(
        readFileSync(join(RAIZ_FRONTEND, 'src', 'i18n', `${idioma}.json`), 'utf8'),
      ) as Record<string, string>;
      const claves = Object.keys(diccionario);

      CLAVES_RETIRADAS.forEach((clave) => expect(claves).not.toContain(clave));
      CLAVES_NUEVAS.forEach((clave) => expect(claves).toContain(clave));
    });
  });

  test('ningún archivo de src ni de e2e nombra las claves retiradas', () => {
    const archivos = [...archivosBajo(join(RAIZ_FRONTEND, 'src')), ...archivosBajo(join(RAIZ_FRONTEND, 'e2e'))].filter(
      (archivo) => EXTENSIONES_CODIGO.includes(extname(archivo)) && resolve(archivo) !== ESTE_ARCHIVO,
    );

    // Guardia de volumen: un barrido que no encontró nada no puede pasar en verde.
    expect(archivos.length).toBeGreaterThan(MINIMO_ARCHIVOS);
    archivos.forEach((archivo) => {
      const texto = readFileSync(archivo, 'utf8');
      CLAVES_RETIRADAS.forEach((clave) => expect(texto, archivo).not.toContain(clave));
    });
  });
});

// ---- Criterio 6 -------------------------------------------------------------------

test.describe('criterio 6: el aviso del editor cuando falta el número', () => {
  IDIOMAS.forEach((idioma) => {
    test(`sin número, el segmento que usa el enlace muestra el aviso del editor en ${idioma}, con su enlace`, async ({ page }) => {
      await abrir(page, {
        idioma,
        ajustar: (api) => {
          sinNumero(api);
          api.versiones.push(versionV2Sintetica(speechOriginal()));
        },
      });
      await elegirSpeechV2(page);

      const falta = page.locator('[data-speech-falta-whatsapp]');
      await expect(falta).toBeVisible();
      await expect(falta).toHaveText(TEXTOS[idioma].faltaWhatsapp);
      await expect(falta.locator('a')).toHaveCount(UNO);
      await expect(falta.getByRole('link', { name: TEXTOS[idioma].enlace, exact: true })).toHaveAttribute('href', HREF_CONTACTO);
    });
  });

  test('con número compartido, el aviso del editor no se ve', async ({ page }) => {
    await abrir(page, {
      ajustar: (api) => {
        api.versiones.push(versionV2Sintetica(speechOriginal()));
      },
    });
    await elegirSpeechV2(page);

    await expect(page.locator('[data-speech-falta-whatsapp]')).toBeHidden();
  });

  test('ningún valor de mowaMes.* que habla de WhatsApp nombra «Plataforma» ni la configuración como origen del número', () => {
    // El barrido se queda corto si no encuentra los textos del corte: por eso pide tres claves concretas.
    const CLAVES_DEL_CORTE = ['mowaMes.plataforma.sinWhatsapp', 'mowaMes.speech.faltaWhatsapp', 'mowaMes.campana.whatsapp.hint'];
    const ORIGEN_AJENO = /plataforma|platform|configuraci[oó]n|settings|configuration/i;

    IDIOMAS.forEach((idioma) => {
      const diccionario = JSON.parse(readFileSync(join(RAIZ_FRONTEND, 'src', 'i18n', `${idioma}.json`), 'utf8')) as Record<string, string>;
      // Un texto habla de WhatsApp si lo nombra o si su clave lo nombra: el hint de la campaña dice «Número», no «WhatsApp».
      const hablanDeWhatsapp = Object.entries(diccionario).filter(
        ([clave, valor]) => clave.startsWith('mowaMes.') && (/whatsapp/i.test(clave) || /whatsapp|wa\.me/i.test(valor)),
      );

      CLAVES_DEL_CORTE.forEach((clave) => expect(hablanDeWhatsapp.map(([k]) => k), idioma).toContain(clave));
      hablanDeWhatsapp.forEach(([clave, valor]) => expect(valor, `${idioma} ${clave}`).not.toMatch(ORIGEN_AJENO));
    });
  });
});

// ---- Criterio 7 -------------------------------------------------------------------

test.describe('criterio 7: el campo de WhatsApp de la campaña', () => {
  test('sigue, con el hint nuevo, y vacío viaja como whatsapp null en la vista previa y en la creación', async ({ page }) => {
    const api = apiMowaMes();
    api.contacto = { whatsapp: NUMERO_COMPARTIDO };
    await apariencia(page, 'light', 'es');
    await montarApiMowaMes(page, api);
    await montarSeleccion(page, seleccionFalsa());
    await page.goto(RUTA_CAMPANA);
    await expect(page.getByRole('heading', { name: 'Campaña de MOWA MES', level: 1 })).toBeVisible();
    await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 1000' });

    const campo = page.getByLabel('WhatsApp de la campaña', { exact: true });
    await expect(campo).toBeVisible();
    await expect(page.getByText(TEXTOS.es.hintCampana, { exact: true })).toBeVisible();

    // Primero el número, para que el `null` de la selección inicial no baste: sin esta espera la prueba pasaría sin haber visto nunca el número.
    await campo.fill(NUMERO_CAMPANA);
    await expect.poll(() => ultimoWhatsapp(previsualizaciones(api))).toBe(NUMERO_CAMPANA);
    await campo.fill('');
    await expect.poll(() => ultimoWhatsapp(previsualizaciones(api))).toBeNull();

    const crear = page.getByRole('button', { name: 'Crear campaña' });
    await expect(crear).toBeEnabled();
    await crear.click();
    await expect.poll(() => creaciones(api).length).toBe(UNO);
    expect((creaciones(api)[NINGUNO].cuerpo as Record<string, unknown>).whatsapp).toBeNull();
  });
});

// ---- Criterio 8 -------------------------------------------------------------------

test.describe('criterio 8: axe y ancho, con el aviso visible', () => {
  test.use({ reducedMotion: 'reduce' });

  TEMAS.forEach((tema) => {
    ANCHOS.forEach((ancho) => {
      test(`axe sin fallos con los dos avisos visibles, en ${tema} a ${ancho} px`, async ({ page }) => {
        await page.setViewportSize({ width: ancho, height: ALTO });
        await abrir(page, { ruta: `${RUTA}?volver=/contacto`, tema, ajustar: sinNumero });

        await expect(page.locator('[data-sin-whatsapp]')).toBeVisible();
        await expect(page.locator('[data-volver]')).toBeVisible();
        await expect(page.locator('html')).toHaveAttribute('data-theme', tema);
        await sinViolaciones(page);

        if (ancho === ANCHO_MOVIL) {
          const desborde = await page.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect(desborde).toBeLessThanOrEqual(NINGUNO);
        }
      });
    });
  });
});

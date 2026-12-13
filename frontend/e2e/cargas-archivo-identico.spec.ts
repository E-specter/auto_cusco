/**
 * V-6 en la consola de cargas: el aviso de archivo idéntico sale antes de registrar (T-NUC-F2,
 * criterios 12 a 20). Contra la API interceptada, con datos sintéticos.
 *
 * Los textos son los de docs/cargas-interfaz.md §1.5; el foco y Escape, los de §1.3.
 * El diálogo de subida es el que ya existe: aquí solo se comprueba lo que el aviso cambia.
 */
import AxeBuilder from '@axe-core/playwright';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';

import { ARCHIVO_SINTETICO, apiVacia, montarApi, version, type ApiFalsa, type Manejador } from './api-falsa';
import { codigoDeRechazo, conCargaMapeada, confirmarCarga } from './api-falsa-carga-mapeada';
import { json } from './apoyo';

const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const FECHA = '2026-09-10';
const NOMBRE_LARGO = 'SABANA_nombre_largo_sintetico_para_ver_como_se_parte_a_360_px.xlsx';
const NOMBRE_SINTETICO = 'SABANA_10.09.2026.xlsx';
// Una segunda fecha, posterior a FECHA: con ella la consola abre en otra fecha que la de la sábana.
const FECHA_POSTERIOR = '2026-09-12';
const ID_OTRA = 9;

// Estados HTTP y datos de la respuesta: el contrato, con valores sintéticos.
const ESTADO_ACEPTADO = 202;
const ESTADO_CONFLICTO = 409;
const ESTADO_ERROR = 500;
const ID_VIGENTE = 7;
const ID_NUEVA = 8;
const VERSION_NUEVA = 2;
const FILAS_NUEVA = 1498;
const DOS = 2; // dos versiones idénticas, o las dos llamadas de un registro con reintento
const TRES_PARTES = 3; // cada versión idéntica: «Versión N» con su etiqueta, el nombre y la subida
const SEPARADOR = '·'; // el punto medio que el formato anterior ponía entre las partes

// Viewports del aviso: escritorio y el mínimo de 360 px.
const ANCHO_ESCRITORIO = 1280;
const ALTO_ESCRITORIO = 900;
const ANCHO_MOVIL = 360;
const ALTO_MOVIL = 800;

interface VersionIdenticaFalsa {
  id: number;
  version: number;
  nombre_archivo: string;
  creado_en: string;
  vigente: boolean;
  estado: string;
}

interface Confirmacion {
  confirmar_identico?: boolean;
}

interface Respuesta {
  estado: number;
  cuerpo?: unknown;
}

interface Escenario {
  api: ApiFalsa;
  /** Lets a held retry answer. */
  liberar: () => void;
}

/** A version identical to the one being registered: the contract's shape, synthetic values. */
function identica(parcial: Partial<VersionIdenticaFalsa> = {}): VersionIdenticaFalsa {
  return {
    id: ID_VIGENTE,
    version: 1,
    nombre_archivo: NOMBRE_SINTETICO,
    creado_en: '2026-09-10T08:15:00-05:00',
    vigente: true,
    estado: 'terminada',
    ...parcial,
  };
}

function cuerpo409(versiones: VersionIdenticaFalsa[]) {
  return {
    detail: 'Rechazo de prueba: archivo_identico',
    codigo: 'archivo_identico',
    fecha_corte: FECHA,
    versiones_identicas: versiones,
  };
}

/** What the registration answers once it goes through, with the identical version's number. */
const REGISTRADA: Respuesta = {
  estado: ESTADO_ACEPTADO,
  cuerpo: {
    id: ID_NUEVA,
    fecha_corte: FECHA,
    version: VERSION_NUEVA,
    estado: 'en_cola',
    versiones_identicas: [1],
    aviso: 'Este archivo es identico al de las versiones [1] de la misma fecha',
  },
};

const PRIMERA_VERSION = 1;

/** What the registration answers when the date has no identical version: a first one, queued. */
const REGISTRADA_SIN_IDENTICAS: Respuesta = {
  estado: ESTADO_ACEPTADO,
  cuerpo: {
    id: ID_NUEVA,
    fecha_corte: FECHA,
    version: PRIMERA_VERSION,
    estado: 'en_cola',
    versiones_identicas: [],
    aviso: null,
  },
};

/**
 * A API where the first registration of the file answers 409 `archivo_identico`, and the one that
 * confirms answers `reintento` (held until `liberar` when `demora`). The version listing starts with
 * the vigente one, so the test can change it. Its routes run before the upload's own.
 */
function apiConDuplicado(opciones: {
  versiones: VersionIdenticaFalsa[];
  reintento?: Respuesta;
  demora?: boolean;
}): Escenario {
  const api = apiVacia();
  api.versiones = [version({ id: ID_VIGENTE, version: 1, vigente: true })];
  let liberar = () => {};
  const espera = new Promise<void>((resolver) => {
    liberar = resolver;
  });
  const manejador: Manejador = async (route, ruta, metodo) => {
    if (metodo !== 'POST' || ruta !== '/cargas/desde-borrador') return false;
    const confirmacion = JSON.parse(route.request().postData() ?? '{}') as Confirmacion;
    if (!confirmacion.confirmar_identico) {
      await json(route, ESTADO_CONFLICTO, cuerpo409(opciones.versiones));
      return true;
    }
    if (opciones.demora) await espera;
    const respuesta = opciones.reintento ?? REGISTRADA;
    await json(route, respuesta.estado, respuesta.cuerpo);
    return true;
  };
  api.manejadores = [manejador];
  return { api, liberar: () => liberar() };
}

/** The bodies `POST /cargas/desde-borrador` received, in order. */
function confirmaciones(api: ApiFalsa): Confirmacion[] {
  return api.pedidos
    .filter((p) => p.metodo === 'POST' && p.url.endsWith('/cargas/desde-borrador'))
    .map((p) => JSON.parse(p.cuerpo ?? '{}') as Confirmacion);
}

async function subirSabana(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Subir sábana' }).click();
  await page.locator('#upload-file').setInputFiles(ARCHIVO_SINTETICO);
}

const dialogoDuplicado = (page: Page): Locator => page.locator('dialog[data-dialog="duplicate"]');
const registrar = (dialogo: Locator): Locator =>
  dialogo.getByRole('button', { name: 'Registrar de todas formas', exact: true });
const noRegistrar = (dialogo: Locator): Locator =>
  dialogo.getByRole('button', { name: 'No registrar', exact: true });
/**
 * Una fila de la lista de identidad: sus tres partes son hijos directos y cada una queda debajo
 * de la anterior, sin el punto medio en medio (criterio 21).
 */
async function filaApilada(fila: Locator): Promise<void> {
  await expect(fila.locator(':scope > span')).toHaveCount(TRES_PARTES);
  const cabeza = await fila.locator(':scope > .duplicate__cabeza').boundingBox();
  const nombre = await fila.locator(':scope > .mono').boundingBox();
  const subida = await fila.locator(':scope > span').last().boundingBox();
  expect(cabeza).not.toBeNull();
  expect(nombre).not.toBeNull();
  expect(subida).not.toBeNull();
  expect(nombre!.y).toBeGreaterThanOrEqual(cabeza!.y + cabeza!.height);
  expect(subida!.y).toBeGreaterThanOrEqual(nombre!.y + nombre!.height);
  // El punto medio solo puede estar dentro de la fecha de subida (la hora va con «·»).
  await expect(fila.locator(':scope > .duplicate__cabeza')).not.toContainText(SEPARADOR);
  await expect(fila.locator(':scope > .mono')).not.toContainText(SEPARADOR);
  await expect(fila.locator(':scope > span').last()).toContainText('subida el');
}

/** La fila de la lista de versiones de la consola con ese número (solo las de la fecha activa). */
const filaDeVersion = (page: Page, numero: number): Locator =>
  page.locator('li.version').filter({ has: page.getByText(`Versión ${numero}`, { exact: true }) });

test.describe('V-6: el aviso de archivo idéntico sale antes de registrar', () => {
  test('antes de registrar, encima de la subida, y sin tocar la lista de versiones', async ({ page }) => {
    const { api } = apiConDuplicado({ versiones: [identica()] });
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirSabana(page);
    await expect(page.locator('[data-versions]')).not.toBeEmpty();
    const listaAntes = await page.locator('[data-versions]').textContent();
    await confirmarCarga(page);

    const dialogo = dialogoDuplicado(page);
    await expect(dialogo).toBeVisible();
    // La lista de versiones de la consola no cambia mientras el aviso está abierto (criterio 12).
    expect(await page.locator('[data-versions]').textContent()).toBe(listaAntes);
    // Los dos abiertos: el de subida sigue debajo, y el aviso es el de arriba.
    await expect(page.locator('dialog[open]')).toHaveCount(DOS);
    await expect(page.locator('dialog[open]').last()).toHaveAttribute('data-dialog', 'duplicate');
    // Se pidió sin confirmar, y nada se registró todavía.
    expect(confirmaciones(api)).toHaveLength(1);
    expect(confirmaciones(api)[0].confirmar_identico ?? false).toBe(false);
    await expect(page.getByText('Este archivo ya está registrado')).toBeVisible();
  });

  test('con una idéntica: la línea de una versión y la consecuencia', async ({ page }) => {
    const { api } = apiConDuplicado({ versiones: [identica()] });
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirSabana(page);
    await confirmarCarga(page);

    const dialogo = dialogoDuplicado(page);
    await expect(dialogo.getByText('Es idéntico a esta versión del corte del')).toBeVisible();
    await expect(dialogo.locator('ul li')).toHaveCount(1);
    await expect(dialogo.getByText('La versión vigente no cambia sin que lo confirmes.')).toBeVisible();
  });

  test('con dos o más: la línea de varias, la fecha una vez, la lista en orden y las etiquetas', async ({
    page,
  }) => {
    const { api } = apiConDuplicado({
      versiones: [
        identica(),
        identica({
          id: ID_NUEVA,
          version: VERSION_NUEVA,
          vigente: false,
          estado: 'fallida',
          nombre_archivo: NOMBRE_LARGO,
          creado_en: '2026-09-10T09:40:00-05:00',
        }),
      ],
    });
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirSabana(page);
    await confirmarCarga(page);

    const dialogo = dialogoDuplicado(page);
    await expect(dialogo.getByText('Es idéntico a estas versiones del corte del')).toBeVisible();
    // La fecha de corte aparece una sola vez, en la línea de arriba.
    await expect(dialogo.getByText('corte del')).toHaveCount(1);

    const filas = dialogo.locator('ul li');
    await expect(filas).toHaveCount(DOS);
    await expect(filas.nth(0)).toContainText('Versión 1');
    await expect(filas.nth(0)).toContainText('Vigente');
    await expect(filas.nth(0)).toContainText('subida el');
    await expect(filas.nth(1)).toContainText(`Versión ${VERSION_NUEVA}`);
    await expect(filas.nth(1)).toContainText('Fallida');
    await expect(filas.nth(1)).not.toContainText('Vigente');
    await expect(filas.nth(1)).toContainText('subida el');

    // El nombre va en mono.
    const nombre = dialogo.getByText(NOMBRE_LARGO, { exact: true });
    await expect(nombre).toBeVisible();
    const fuente = await nombre.evaluate((el) => getComputedStyle(el).fontFamily);
    expect(fuente.toLowerCase()).toContain('mono');
  });

  test('cada versión idéntica va en tres líneas apiladas, sin « · » entre las partes (criterio 21)', async ({
    page,
  }) => {
    const { api } = apiConDuplicado({
      versiones: [
        identica(),
        identica({
          id: ID_NUEVA,
          version: VERSION_NUEVA,
          vigente: false,
          estado: 'fallida',
          nombre_archivo: NOMBRE_LARGO,
          creado_en: '2026-09-10T09:40:00-05:00',
        }),
      ],
    });
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirSabana(page);
    await confirmarCarga(page);

    const filas = dialogoDuplicado(page).locator('ul li');
    await expect(filas).toHaveCount(DOS);
    await filaApilada(filas.nth(0));
    await filaApilada(filas.nth(1));
  });

  test('pone el foco en «No registrar»', async ({ page }) => {
    const { api } = apiConDuplicado({ versiones: [identica()] });
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirSabana(page);
    await confirmarCarga(page);

    await expect(noRegistrar(dialogoDuplicado(page))).toBeFocused();
  });

  (['Escape', 'No registrar'] as const).forEach((salida) => {
    test(`${salida} cierra sin registrar, devuelve el foco y deja la subida como estaba`, async ({ page }) => {
      const { api } = apiConDuplicado({ versiones: [identica()] });
      conCargaMapeada(api);
      await montarApi(page, api);

      await page.goto('/cargas');
      await subirSabana(page);
      await confirmarCarga(page);

      const dialogo = dialogoDuplicado(page);
      await expect(dialogo).toBeVisible();
      if (salida === 'Escape') await page.keyboard.press('Escape');
      else await noRegistrar(dialogo).click();

      await expect(dialogo).toBeHidden();
      await expect(page.getByRole('button', { name: 'Confirmar y cargar' })).toBeFocused();
      // La subida sigue abierta, en el paso del mapeo, con la fecha que tenía.
      await expect(page.locator('dialog[open]')).toHaveCount(1);
      await expect(page.locator('#upload-date')).toHaveValue(FECHA);
      await expect(page.getByRole('button', { name: 'Confirmar y cargar' })).toBeEnabled();
      // Nada se registró: solo se pidió una vez, sin confirmar.
      expect(confirmaciones(api)).toHaveLength(1);
      expect(confirmaciones(api)[0].confirmar_identico ?? false).toBe(false);
    });
  });

  test('«Registrar de todas formas» reintenta con la confirmación, bloquea los botones mientras tanto', async ({
    page,
  }) => {
    const escenario = apiConDuplicado({ versiones: [identica()], demora: true });
    conCargaMapeada(escenario.api);
    await montarApi(page, escenario.api);

    await page.goto('/cargas');
    await subirSabana(page);
    await confirmarCarga(page);

    const dialogo = dialogoDuplicado(page);
    await expect(dialogo).toBeVisible();
    await registrar(dialogo).click();

    await expect(registrar(dialogo)).toHaveAttribute('data-loading', 'true');
    await expect(registrar(dialogo)).toBeDisabled();
    await expect(noRegistrar(dialogo)).toBeDisabled();

    escenario.liberar();

    await expect(dialogo).toBeHidden();
    expect(confirmaciones(escenario.api)).toHaveLength(DOS);
    expect(confirmaciones(escenario.api)[1].confirmar_identico).toBe(true);
    // Al registrar, la subida se cierra y el procesamiento sigue; ningún aviso después.
    await expect(page.locator('dialog:has(#upload-file)')).toBeHidden();
    await expect(page.getByText('Este archivo ya está registrado')).toBeHidden();
  });

  test('al registrar, la consola elige la fecha de la versión registrada (criterio 15)', async ({ page }) => {
    const escenario = apiConDuplicado({ versiones: [identica()] });
    escenario.api.versiones = [
      version({ id: ID_VIGENTE, version: PRIMERA_VERSION, vigente: true }),
      version({ id: ID_OTRA, version: PRIMERA_VERSION, fecha_corte: FECHA_POSTERIOR, vigente: true }),
    ];
    // La versión registrada queda procesando: el seguimiento no abre la pregunta de V-4.
    escenario.api.seguimiento = [
      version({ id: ID_NUEVA, version: VERSION_NUEVA, estado: 'procesando', vigente: false, filas_total: null, filas_ingestadas: null }),
    ];
    conCargaMapeada(escenario.api);
    await montarApi(page, escenario.api);

    await page.goto('/cargas');
    // Sin subir nada, la consola abre en la fecha más reciente, que no es la de la sábana.
    await expect(page.locator(`[data-date-node="${FECHA_POSTERIOR}"][aria-selected="true"]`)).toBeVisible();
    await subirSabana(page);
    await confirmarCarga(page);
    await registrar(dialogoDuplicado(page)).click();

    await expect(dialogoDuplicado(page)).toBeHidden();
    await expect(page.locator(`[data-date-node="${FECHA}"][aria-selected="true"]`)).toBeVisible();
    await expect(page.locator(`[data-date-node="${FECHA_POSTERIOR}"][aria-selected="true"]`)).toHaveCount(0);
  });

  test('si el reintento falla, el aviso se cierra y el error sale donde sale el de registrar', async ({
    page,
  }) => {
    const { api } = apiConDuplicado({
      versiones: [identica()],
      reintento: codigoDeRechazo(ESTADO_ERROR, 'error_interno'),
    });
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirSabana(page);
    await confirmarCarga(page);

    const dialogo = dialogoDuplicado(page);
    await expect(dialogo).toBeVisible();
    await registrar(dialogo).click();

    await expect(dialogo).toBeHidden();
    // El error sale donde sale el de registrar: el texto bajo el paso de subida (criterio 16).
    await expect(page.locator('[data-confirmar-error]')).not.toBeEmpty();
  });

  test('sin idénticas, registra directo, sigue el procesamiento y no hay aviso', async ({ page }) => {
    const api = apiVacia();
    conCargaMapeada(api, { respuestasConfirmar: [REGISTRADA_SIN_IDENTICAS] });
    // Mientras se procesa, el panel de progreso queda visible (el seguimiento no termina).
    api.seguimiento = [
      version({ id: ID_NUEVA, version: PRIMERA_VERSION, estado: 'procesando', vigente: false, filas_total: null, filas_ingestadas: null }),
    ];
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirSabana(page);
    await confirmarCarga(page);

    await expect(page.locator('[data-progress]')).toBeVisible();
    await expect(page.locator('[data-progress-title]')).toContainText(`${PRIMERA_VERSION}`);
    await expect(dialogoDuplicado(page)).toBeHidden();
    // Una sola llamada, la que registra: nadie pidió confirmar porque no había nada que confirmar.
    expect(confirmaciones(api)).toHaveLength(1);
    expect(confirmaciones(api)[0].confirmar_identico ?? false).toBe(false);
  });

  test('la vigente no cambia sola, y después de registrar no sale ningún aviso (criterios 10 y 20)', async ({
    page,
  }) => {
    const { api } = apiConDuplicado({ versiones: [identica()] });
    const vigente = version({ id: ID_VIGENTE, version: 1, vigente: true });
    const nueva = version({ id: ID_NUEVA, version: VERSION_NUEVA, vigente: false, filas_ingestadas: FILAS_NUEVA });
    api.versiones = [vigente];
    api.seguimiento = [nueva];
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirSabana(page);
    await confirmarCarga(page);

    const dialogo = dialogoDuplicado(page);
    await expect(dialogo).toBeVisible();
    api.versiones = [nueva, vigente];
    await registrar(dialogo).click();

    // La pregunta de la vigente sale directo, con «mantener la vigente actual» marcada.
    const pregunta = page.locator('dialog[data-dialog="vigente"]');
    await expect(pregunta).toBeVisible();
    await expect(pregunta.locator('input[value="keep"]')).toBeChecked();
    await expect(pregunta.locator('input[value="replace"]')).not.toBeChecked();
    await expect(dialogo).toBeHidden();
    expect(confirmaciones(api)[confirmaciones(api).length - 1].confirmar_identico).toBe(true);

    // Confirmar sin cambiar la elección no asigna nada: la vigente sigue siendo la anterior (criterio 10).
    await pregunta.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await expect(pregunta).toBeHidden();
    expect(api.pedidos.some((p) => p.metodo === 'POST' && p.url.includes('/vigente'))).toBe(false);
    await expect(filaDeVersion(page, PRIMERA_VERSION).locator('.tag--vigente')).toHaveCount(1);
    await expect(filaDeVersion(page, VERSION_NUEVA).locator('.tag--vigente')).toHaveCount(0);
  });
});

test.describe('18: los textos del aviso (es y en)', () => {
  const RUTA = (idioma: 'es' | 'en'): string => join(process.cwd(), 'src', 'i18n', `${idioma}.json`);
  const catalogo = (idioma: 'es' | 'en'): Record<string, string> =>
    JSON.parse(readFileSync(RUTA(idioma), 'utf8')) as Record<string, string>;

  const TEXTOS: Record<'es' | 'en', Record<string, string>> = {
    es: {
      'console.duplicate.title': 'Este archivo ya está registrado',
      'console.duplicate.una': 'Es idéntico a esta versión del corte del {fecha}:',
      'console.duplicate.varias': 'Es idéntico a estas versiones del corte del {fecha}:',
      'console.duplicate.subida': 'subida el {fecha}',
      'console.duplicate.consecuencia':
        'Si lo registras, queda como una versión nueva y se procesa. La versión vigente no cambia sin que lo confirmes.',
      'console.duplicate.cancelar': 'No registrar',
      'console.duplicate.confirmar': 'Registrar de todas formas',
    },
    en: {
      'console.duplicate.title': 'This file is already registered',
      'console.duplicate.una': 'It is identical to this version of the {fecha} cut-off:',
      'console.duplicate.varias': 'It is identical to these versions of the {fecha} cut-off:',
      'console.duplicate.subida': 'uploaded on {fecha}',
      'console.duplicate.consecuencia':
        'If you register it, it becomes a new version and is processed. The current version does not change unless you confirm it.',
      'console.duplicate.cancelar': 'Do not register',
      'console.duplicate.confirmar': 'Register anyway',
    },
  };

  (['es', 'en'] as const).forEach((idioma) => {
    test(`${idioma}: las siete claves existen con su texto`, () => {
      const datos = catalogo(idioma);
      Object.entries(TEXTOS[idioma]).forEach(([clave, texto]) => {
        expect(datos[clave], clave).toBe(texto);
      });
    });

    test(`${idioma}: las claves retiradas ya no existen`, () => {
      const datos = catalogo(idioma);
      expect(datos).not.toHaveProperty('console.duplicate.body');
      expect(datos).not.toHaveProperty('console.duplicate.dismiss');
    });
  });

  test('ningún archivo de src usa las claves retiradas', () => {
    const archivos = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entrada) =>
        entrada.isDirectory() ? archivos(join(dir, entrada.name)) : [join(dir, entrada.name)],
      );
    const EXTENSIONES_DE_CODIGO = ['.astro', '.ts', '.tsx', '.js', '.json'];
    const fuentes = archivos(join(process.cwd(), 'src')).filter((ruta) =>
      EXTENSIONES_DE_CODIGO.some((extension) => ruta.endsWith(extension)),
    );
    expect(fuentes.length).toBeGreaterThan(0);
    const usadas = fuentes.filter((ruta) => {
      const texto = readFileSync(ruta, 'utf8');
      return texto.includes('console.duplicate.body') || texto.includes('console.duplicate.dismiss');
    });
    expect(usadas).toEqual([]);
  });
});

test.describe('19: axe con el aviso abierto', () => {
  test.use({ reducedMotion: 'reduce' });

  const estados = [
    { nombre: 'claro a 1280', tema: 'light', ancho: ANCHO_ESCRITORIO, alto: ALTO_ESCRITORIO },
    { nombre: 'oscuro a 1280', tema: 'dark', ancho: ANCHO_ESCRITORIO, alto: ALTO_ESCRITORIO },
    { nombre: 'claro a 360', tema: 'light', ancho: ANCHO_MOVIL, alto: ALTO_MOVIL },
    { nombre: 'oscuro a 360', tema: 'dark', ancho: ANCHO_MOVIL, alto: ALTO_MOVIL },
  ] as const;

  estados.forEach((estado) => {
    test(`sin violaciones, ${estado.nombre}`, async ({ page }) => {
      await page.addInitScript((elegido) => {
        localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
      }, estado.tema);
      await page.setViewportSize({ width: estado.ancho, height: estado.alto });

      const { api } = apiConDuplicado({
        versiones: [
          identica(),
          identica({ id: ID_NUEVA, version: VERSION_NUEVA, vigente: false, estado: 'fallida', nombre_archivo: NOMBRE_LARGO }),
        ],
      });
      conCargaMapeada(api);
      await montarApi(page, api);

      await page.goto('/cargas');
      await subirSabana(page);
      await confirmarCarga(page);
      await expect(dialogoDuplicado(page)).toBeVisible();

      const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
      const resumen = resultado.violations.map(
        (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
      );
      expect(resumen).toEqual([]);
    });
  });
});

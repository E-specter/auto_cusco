/**
 * V-9 en la consola de cargas: las cabeceras que cambiaron (T-NUC-F4, criterios 11 a 22).
 * Contra la API interceptada, con cabeceras sintéticas con tildes, mayúsculas y espacios.
 *
 * Los textos son los de docs/cargas-interfaz.md §3.4; el diálogo V-4, el de §3.2, y la forma de
 * cada comparación, el de §3.3. El criterio 20 pasa axe en claro, oscuro y 360 px.
 */
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';

import type { components } from '../src/lib/contrato-api';
import {
  ARCHIVO_SINTETICO,
  apiVacia,
  montarApi,
  version,
  type ApiFalsa,
  type Manejador,
  type VersionFalsa,
} from './api-falsa';
import { conCargaMapeada, confirmarCarga } from './api-falsa-carga-mapeada';
import { json } from './apoyo';

type Cabeceras = components['schemas']['CabecerasVersionRespuesta'];
type Comparacion = components['schemas']['ComparacionCabecerasRespuesta'];

const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const FECHA = '2026-09-10';
const FECHA_ANTERIOR = '2026-09-09';
// La fecha como la escribe la consola en español (formatDate): «09 set. 2026».
const FECHA_ANTERIOR_TEXTO = '09 set. 2026';
const ID_ANTERIOR = 6;
const ID_VIGENTE = 7;
const ID_NUEVA = 8;
const ID_SIN_HUELLA = 9;
const VERSION_UNO = 1;
const VERSION_DOS = 2;
const HUELLA_VIGENTE = 'aaaa1111';
const HUELLA_NUEVA = 'bbbb2222';
// Estados HTTP y nivel de título: los del contrato.
const ESTADO_ACEPTADO = 202;
const ESTADO_OK = 200;
const NIVEL_TITULO = 3;
// La ruta «/cargas/{id}/cabeceras», partida por «/», tiene cuatro tramos (el primero, vacío).
const TRAMOS_RUTA_CABECERAS = 4;
// Viewports: escritorio y el mínimo de 360 px.
const ANCHO_ESCRITORIO = 1280;
const ALTO_ESCRITORIO = 900;
const ANCHO_MOVIL = 360;
const ALTO_MOVIL = 800;
// Un « · » abre renglón cuando su carácter cae al menos esta fracción de alto más abajo.
const UMBRAL_RENGLON = 0.5;
const SEPARADOR = '·';
// Cabeceras con nombre largo, para que a 360 px se partan en renglones.
// De 44 caracteres: a 360 px con el separador en espacio normal (F04), el « · » abre renglón con este nombre.
const CABECERA_LARGA_1 = 'Teléfono Alterno de Contacto de Referencia 2';
const CABECERA_LARGA_2 = 'Correo Electrónico del Titular Ampliado';
const CABECERA_LARGA_3 = 'Referencia Domiciliaria Actualizada';
// Los textos de «solo el orden» y «sin cambios» en español (docs/cargas-interfaz.md §3.4).
const SOLO_ORDEN_ES = 'Las mismas cabeceras, en otro orden.';
const IGUALES_ES = 'Las mismas cabeceras.';
// El criterio 19 pide once claves console.cabeceras.* en cada idioma (soloOrden y error incluidas).
const CLAVES_CABECERAS = 11;
// Criterio 23 (retoque r1): si GET /cabeceras falla, el resumen dice esto; el estado HTTP es el error.
const ERROR_ES = 'No se pudieron cargar las cabeceras de esta versión.';
const ESTADO_ERROR = 500;

const RESPUESTA_NUEVA = {
  estado: ESTADO_ACEPTADO,
  cuerpo: {
    id: ID_NUEVA,
    fecha_corte: FECHA,
    version: VERSION_DOS,
    estado: 'en_cola',
    versiones_identicas: [],
    aviso: null,
  },
};

/** Una comparación de la respuesta, con la forma del contrato y las listas vacías por defecto. */
function comparacion(
  carga_id: number,
  fecha_corte: string,
  version: number,
  cambios: Partial<Pick<Comparacion, 'agregadas' | 'quitadas' | 'renombradas' | 'solo_orden'>> = {},
): Comparacion {
  return {
    carga_id,
    fecha_corte,
    version,
    agregadas: [],
    quitadas: [],
    renombradas: [],
    solo_orden: false,
    ...cambios,
  };
}

/** Un manejador que falla (500) la petición de cabeceras de esa versión: el resto de la API sigue. */
function fallaCabeceras(id: number): Manejador {
  return async (route, ruta, metodo) => {
    if (metodo !== 'GET' || ruta !== `/cargas/${id}/cabeceras`) return false;
    await json(route, ESTADO_ERROR, { detail: 'error interno' });
    return true;
  };
}

/** La vigente de FECHA, sin cambios de formato: la huella es la de la vigente. */
const vigenteDeFecha = (): VersionFalsa =>
  version({ id: ID_VIGENTE, version: VERSION_UNO, vigente: true, huella_formato: HUELLA_VIGENTE });

/** La versión que se registra después de la vigente, con otra huella: el formato cambió. */
const nuevaVersion = (huella: string = HUELLA_NUEVA): VersionFalsa =>
  version({ id: ID_NUEVA, version: VERSION_DOS, vigente: false, huella_formato: huella });

/** La vigente de FECHA frente a la nueva: una agregada, una quitada y una renombrada (criterio 11). */
const CAMBIOS_COMPLETOS: Cabeceras = {
  frente_dia: comparacion(ID_VIGENTE, FECHA, VERSION_UNO, {
    agregadas: ['Teléfono Alterno'],
    quitadas: ['Observación'],
    renombradas: [{ antes: 'Días Atraso', ahora: 'DIAS DE ATRASO' }],
  }),
  frente_anterior: null,
};

/** La versión dos, con las dos comparaciones: la de la vigente del día y la de la fecha anterior. */
const DOS_COMPARACIONES: Cabeceras = {
  frente_dia: comparacion(ID_VIGENTE, FECHA, VERSION_UNO, { agregadas: ['Teléfono Alterno'] }),
  frente_anterior: comparacion(ID_ANTERIOR, FECHA_ANTERIOR, VERSION_UNO),
};

/**
 * El manejador de `GET /cargas/{id}/cabeceras`: la comparación que cada versión pida. Una versión
 * sin entrada responde las dos comparaciones en null, como una sin cabeceras leídas.
 */
function manejadorDeCabeceras(porVersion: Partial<Record<number, Cabeceras>>): Manejador {
  return async (route, ruta, metodo) => {
    // «/cargas/8/cabeceras» se parte en ['', 'cargas', '8', 'cabeceras']; «/cargas/8» y
    // «/cargas/8/incidencias» no tienen esos cuatro tramos con ese recurso y esa acción.
    const tramos = ruta.split('/');
    const esCabeceras =
      tramos.length === TRAMOS_RUTA_CABECERAS && tramos[1] === 'cargas' && tramos[3] === 'cabeceras';
    if (metodo !== 'GET' || !esCabeceras) return false;
    const cuerpo = porVersion[Number(tramos[2])] ?? { frente_dia: null, frente_anterior: null };
    await json(route, ESTADO_OK, cuerpo);
    return true;
  };
}

/** La API falsa de una subida: la respuesta de registrar y el seguimiento que termina en nueva. */
function apiDeSubida(nueva: VersionFalsa): ApiFalsa {
  const api = apiVacia();
  api.respuestasSubida = [RESPUESTA_NUEVA];
  api.seguimiento = [nueva];
  return api;
}

async function subirArchivo(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Subir sábana' }).click();
  await page.locator('#upload-file').setInputFiles(ARCHIVO_SINTETICO);
}

const dialogoV4 = (page: Page): Locator => page.locator('dialog[data-dialog="vigente"]');
const avisoFormato = (page: Page): Locator => dialogoV4(page).locator('[data-vigente-format]');
const resumen = (page: Page): Locator =>
  page.getByRole('region', { name: 'Resumen de la versión', exact: true });
const bloqueCabeceras = (page: Page): Locator =>
  resumen(page).getByRole('heading', { level: NIVEL_TITULO, name: 'Cabeceras', exact: true });
/** La fila de la lista de versiones con ese número (la fecha activa). */
const versionEnLista = (page: Page, numero: number): Locator =>
  page.locator('li.version', { hasText: `Versión ${numero}` });
const elegirVersion = (page: Page, numero: number): Promise<void> =>
  versionEnLista(page, numero).getByRole('button', { name: 'Ver esta versión', exact: true }).click();

async function alturaDe(elemento: Locator): Promise<number> {
  const caja = await elemento.boundingBox();
  if (!caja) throw new Error('El elemento no está visible');
  return caja.y;
}

/** Cada altura queda debajo de la anterior: el orden en que se leen los grupos. */
function enOrden(alturas: number[]): boolean {
  return alturas.slice(1).every((altura, indice) => altura > alturas[indice]);
}

async function expectSinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const hallazgos = resultado.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(hallazgos).toEqual([]);
}

/**
 * Cuántos « · » hay en el elemento y cuántos abren renglón: el carácter cae más abajo que el
 * visible anterior, por al menos `umbral` de su alto. Se evalúa en el navegador.
 */
function separadoresAlPrincipioDeRenglon(
  raiz: HTMLElement,
  { umbral, separador }: { umbral: number; separador: string },
): { separadores: number; alInicio: number } {
  const textos = (nodo: Node): Text[] =>
    nodo.nodeType === Node.TEXT_NODE ? [nodo as Text] : Array.from(nodo.childNodes).flatMap(textos);
  const visibles = textos(raiz)
    .flatMap((texto) =>
      texto.data.split('').map((caracter, indice) => {
        const rango = document.createRange();
        rango.setStart(texto, indice);
        rango.setEnd(texto, indice + 1);
        return { caracter, caja: rango.getBoundingClientRect() };
      }),
    )
    .filter((letra) => letra.caracter.trim() !== '' && letra.caja.height > 0);
  const abreRenglon = (indice: number): boolean => {
    if (indice === 0) return true;
    const anterior = visibles[indice - 1].caja;
    return visibles[indice].caja.top - anterior.top >= anterior.height * umbral;
  };
  return {
    separadores: visibles.filter((letra) => letra.caracter === separador).length,
    alInicio: visibles.filter(
      (letra, indice) => letra.caracter === separador && abreRenglon(indice),
    ).length,
  };
}

test.describe('V-4: el aviso de formato lleva el detalle de las cabeceras', () => {
  test('11: el diálogo lista los tres grupos en orden, dentro del aviso de formato', async ({
    page,
  }) => {
    const vigente = vigenteDeFecha();
    const nueva = nuevaVersion();
    const api = apiDeSubida(nueva);
    api.versiones = [vigente];
    api.manejadores = [manejadorDeCabeceras({ [ID_NUEVA]: CAMBIOS_COMPLETOS })];
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirArchivo(page);
    api.versiones = [nueva, vigente];
    await confirmarCarga(page);

    const aviso = avisoFormato(page);
    await expect(dialogoV4(page)).toBeVisible();
    await expect(aviso).toBeVisible();
    await expect(aviso.getByText('Agregadas (1)', { exact: true })).toBeVisible();
    await expect(aviso.getByText('Quitadas (1)', { exact: true })).toBeVisible();
    await expect(aviso.getByText('Renombradas (1)', { exact: true })).toBeVisible();
    await expect(aviso).toContainText('Teléfono Alterno');
    await expect(aviso).toContainText('Observación');
    await expect(aviso).toContainText('Días Atraso pasó a DIAS DE ATRASO');

    const alturas = await Promise.all(
      ['Agregadas (1)', 'Quitadas (1)', 'Renombradas (1)'].map((etiqueta) =>
        alturaDe(aviso.getByText(etiqueta, { exact: true })),
      ),
    );
    expect(enOrden(alturas)).toBe(true);
  });

  test('12: con las mismas cabeceras, el diálogo no muestra el aviso', async ({ page }) => {
    const vigente = vigenteDeFecha();
    // Mismo formato: misma huella, y las comparaciones no traen nada.
    const nueva = nuevaVersion(HUELLA_VIGENTE);
    const api = apiDeSubida(nueva);
    api.versiones = [vigente];
    api.manejadores = [
      manejadorDeCabeceras({
        [ID_NUEVA]: { frente_dia: comparacion(ID_VIGENTE, FECHA, VERSION_UNO), frente_anterior: null },
      }),
    ];
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirArchivo(page);
    api.versiones = [nueva, vigente];
    await confirmarCarga(page);

    await expect(dialogoV4(page)).toBeVisible();
    await expect(avisoFormato(page)).toBeHidden();
  });

  test('13: un grupo vacío no se muestra: solo agregadas, sin «Quitadas» ni «Renombradas»', async ({
    page,
  }) => {
    const vigente = vigenteDeFecha();
    const nueva = nuevaVersion();
    const api = apiDeSubida(nueva);
    api.versiones = [vigente];
    api.manejadores = [
      manejadorDeCabeceras({
        [ID_NUEVA]: {
          frente_dia: comparacion(ID_VIGENTE, FECHA, VERSION_UNO, { agregadas: ['Teléfono Alterno'] }),
          frente_anterior: null,
        },
      }),
    ];
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirArchivo(page);
    api.versiones = [nueva, vigente];
    await confirmarCarga(page);

    const aviso = avisoFormato(page);
    await expect(aviso).toBeVisible();
    await expect(aviso.getByText('Agregadas (1)', { exact: true })).toBeVisible();
    // Un grupo vacío no tiene bloque ni etiqueta, tampoco con conteo cero («Quitadas (0)»).
    await expect(aviso.locator('[data-cabeceras-grupo="quitadas"]')).toHaveCount(0);
    await expect(aviso.locator('[data-cabeceras-grupo="renombradas"]')).toHaveCount(0);
    // Regex ^(Quitadas|Renombradas) \( acepta "Quitadas (0)" y "Renombradas (1)"; rechaza "Agregadas (1)".
    // Probar: https://regex101.com/?regex=%5E(Quitadas%7CRenombradas)%20%5C(
    await expect(aviso.getByText(/^(Quitadas|Renombradas) \(/)).toHaveCount(0);
  });

  test('18: a 360 px las cabeceras van en mono tal como vienen, y ningún renglón empieza con « · »', async ({
    page,
  }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO_MOVIL });
    const vigente = vigenteDeFecha();
    const nueva = nuevaVersion();
    const api = apiDeSubida(nueva);
    api.versiones = [vigente];
    api.manejadores = [
      manejadorDeCabeceras({
        [ID_NUEVA]: {
          frente_dia: comparacion(ID_VIGENTE, FECHA, VERSION_UNO, {
            agregadas: [CABECERA_LARGA_1, CABECERA_LARGA_2, CABECERA_LARGA_3],
            quitadas: ['Observación Clínica Extensa', 'Días Cierre Mes Anterior'],
          }),
          frente_anterior: null,
        },
      }),
    ];
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirArchivo(page);
    api.versiones = [nueva, vigente];
    await confirmarCarga(page);

    const aviso = avisoFormato(page);
    await expect(aviso).toBeVisible();
    // Tal como vienen en el archivo: con tilde y mayúsculas, en mono.
    const cabecera = aviso.getByText(CABECERA_LARGA_1, { exact: true });
    await expect(cabecera).toBeVisible();
    const fuente = await cabecera.evaluate((el) => getComputedStyle(el).fontFamily.toLowerCase());
    expect(fuente).toContain('mono');
    // Los nombres van separados por « · », y ninguno de esos separadores abre renglón.
    const cuenta = await aviso.evaluate(separadoresAlPrincipioDeRenglon, {
      umbral: UMBRAL_RENGLON,
      separador: SEPARADOR,
    });
    expect(cuenta.separadores).toBeGreaterThan(0);
    expect(cuenta.alInicio).toBe(0);
  });

  test('19: los textos de la comparación salen en inglés desde su clave', async ({ page }) => {
    const vigente = vigenteDeFecha();
    const nueva = nuevaVersion();
    const api = apiDeSubida(nueva);
    api.versiones = [vigente];
    api.manejadores = [manejadorDeCabeceras({ [ID_NUEVA]: CAMBIOS_COMPLETOS })];
    conCargaMapeada(api);
    await montarApi(page, api);
    // El idioma se fija antes de cargar la página: los botones de la subida se llaman en inglés.
    await page.addInitScript(() => {
      localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: 'en' }));
    });

    await page.goto('/cargas');
    await page.getByRole('button', { name: 'Upload sheet', exact: true }).click();
    await page.locator('#upload-file').setInputFiles(ARCHIVO_SINTETICO);
    api.versiones = [nueva, vigente];
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    const confirmar = page.getByRole('button', { name: 'Confirm and load', exact: true });
    await expect(confirmar).toBeEnabled();
    await confirmar.click();

    const aviso = avisoFormato(page);
    await expect(aviso).toBeVisible();
    await expect(aviso.getByText('Added (1)', { exact: true })).toBeVisible();
    await expect(aviso.getByText('Removed (1)', { exact: true })).toBeVisible();
    await expect(aviso.getByText('Renamed (1)', { exact: true })).toBeVisible();
    await expect(aviso).toContainText('Días Atraso became DIAS DE ATRASO');
    await expect(aviso).not.toContainText('Agregadas');
  });

  test('22: con solo_orden, el diálogo muestra la línea de orden debajo y no los grupos', async ({
    page,
  }) => {
    const vigente = vigenteDeFecha();
    const nueva = nuevaVersion();
    const api = apiDeSubida(nueva);
    api.versiones = [vigente];
    api.manejadores = [
      manejadorDeCabeceras({
        [ID_NUEVA]: {
          frente_dia: comparacion(ID_VIGENTE, FECHA, VERSION_UNO, { solo_orden: true }),
          frente_anterior: null,
        },
      }),
    ];
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirArchivo(page);
    api.versiones = [nueva, vigente];
    await confirmarCarga(page);

    const aviso = avisoFormato(page);
    await expect(aviso).toBeVisible();
    await expect(aviso.getByText(SOLO_ORDEN_ES, { exact: true })).toBeVisible();
    await expect(aviso.locator('[data-cabeceras-grupo]')).toHaveCount(0);
    // Regex ^(Agregadas|Quitadas|Renombradas) \( : acepta "Agregadas (1)" y "Quitadas (2)"; rechaza
    // "Las mismas cabeceras, en otro orden.". Probar: https://regex101.com/?regex=%5E(Agregadas%7CQuitadas%7CRenombradas)%20%5C(
    await expect(aviso.getByText(/^(Agregadas|Quitadas|Renombradas) \(/)).toHaveCount(0);
  });

  test('22 (control): con grupos y solo_orden falso, el diálogo no muestra la línea de orden', async ({
    page,
  }) => {
    const vigente = vigenteDeFecha();
    const nueva = nuevaVersion();
    const api = apiDeSubida(nueva);
    api.versiones = [vigente];
    api.manejadores = [manejadorDeCabeceras({ [ID_NUEVA]: CAMBIOS_COMPLETOS })];
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirArchivo(page);
    api.versiones = [nueva, vigente];
    await confirmarCarga(page);

    const aviso = avisoFormato(page);
    await expect(aviso.getByText('Agregadas (1)', { exact: true })).toBeVisible();
    await expect(aviso.getByText(SOLO_ORDEN_ES, { exact: true })).toHaveCount(0);
  });

  test('23: si GET /cabeceras falla, el diálogo V-4 se abre con el aviso y sin detalle', async ({
    page,
  }) => {
    const vigente = vigenteDeFecha();
    const nueva = nuevaVersion();
    const api = apiDeSubida(nueva);
    api.versiones = [vigente];
    api.manejadores = [fallaCabeceras(ID_NUEVA)];
    conCargaMapeada(api);
    await montarApi(page, api);

    await page.goto('/cargas');
    await subirArchivo(page);
    api.versiones = [nueva, vigente];
    await confirmarCarga(page);

    await expect(dialogoV4(page)).toBeVisible();
    await expect(avisoFormato(page)).toBeVisible();
    await expect(avisoFormato(page).locator('[data-vigente-format-detalle]')).toBeEmpty();
  });
});

test.describe('Resumen de la versión: el bloque «Cabeceras»', () => {
  test('14: la primera versión de una fecha compara solo con la fecha anterior', async ({ page }) => {
    const api = apiVacia();
    api.versiones = [
      version({ id: ID_ANTERIOR, fecha_corte: FECHA_ANTERIOR, version: VERSION_UNO, vigente: true }),
      vigenteDeFecha(),
    ];
    api.manejadores = [
      manejadorDeCabeceras({
        [ID_VIGENTE]: {
          frente_dia: null,
          frente_anterior: comparacion(ID_ANTERIOR, FECHA_ANTERIOR, VERSION_UNO, {
            agregadas: ['Teléfono Alterno'],
          }),
        },
      }),
    ];
    await montarApi(page, api);

    await page.goto('/cargas');

    await expect(bloqueCabeceras(page)).toBeVisible();
    await expect(
      resumen(page).getByText(`Frente a la vigente de la parte Completa del ${FECHA_ANTERIOR_TEXTO} (versión 1)`, {
        exact: true,
      }),
    ).toBeVisible();
    await expect(resumen(page).getByText('Frente a la vigente de la parte Completa de este día', { exact: false })).toHaveCount(0);
  });

  test('15: una versión que no es la vigente muestra las dos comparaciones, en orden, y una sin cambios', async ({
    page,
  }) => {
    const api = apiVacia();
    api.versiones = [
      version({ id: ID_ANTERIOR, fecha_corte: FECHA_ANTERIOR, version: VERSION_UNO, vigente: true }),
      vigenteDeFecha(),
      nuevaVersion(),
    ];
    api.manejadores = [manejadorDeCabeceras({ [ID_NUEVA]: DOS_COMPARACIONES })];
    await montarApi(page, api);

    await page.goto('/cargas');
    await elegirVersion(page, VERSION_DOS);

    const titulos = [
      'Frente a la vigente de la parte Completa de este día (versión 1)',
      `Frente a la vigente de la parte Completa del ${FECHA_ANTERIOR_TEXTO} (versión 1)`,
    ];
    await expect(resumen(page).getByText(titulos[0], { exact: true })).toBeVisible();
    await expect(resumen(page).getByText(titulos[1], { exact: true })).toBeVisible();
    const alturas = await Promise.all(
      titulos.map((titulo) => alturaDe(resumen(page).getByText(titulo, { exact: true }))),
    );
    expect(enOrden(alturas)).toBe(true);
    // La comparación sin cambios lleva su línea; la de la vigente del día trae el grupo.
    await expect(resumen(page).getByText('Las mismas cabeceras.', { exact: true })).toHaveCount(1);
    await expect(resumen(page).getByText('Agregadas (1)', { exact: true })).toHaveCount(1);
    // Con grupos, solo_orden es falso: la línea de orden no aparece.
    await expect(resumen(page).getByText(SOLO_ORDEN_ES, { exact: true })).toHaveCount(0);
    const mutedSinCambios = await resumen(page)
      .getByText('Las mismas cabeceras.', { exact: true })
      .evaluate((el) => el.classList.contains('muted'));
    expect(mutedSinCambios).toBe(true);
  });

  test('16: sin fecha anterior con vigente, el resumen dice que no hay con qué comparar', async ({
    page,
  }) => {
    const api = apiVacia();
    api.versiones = [vigenteDeFecha()];
    api.manejadores = [
      manejadorDeCabeceras({ [ID_VIGENTE]: { frente_dia: null, frente_anterior: null } }),
    ];
    await montarApi(page, api);

    await page.goto('/cargas');

    await expect(bloqueCabeceras(page)).toBeVisible();
    await expect(
      resumen(page).getByText('La parte Completa no tiene una vigente en una fecha anterior para comparar.', {
        exact: true,
      }),
    ).toBeVisible();
  });

  (['fallida', 'en_cola'] as const).forEach((estado) => {
    test(`17: una versión ${estado} sin huella de formato no muestra el bloque`, async ({ page }) => {
      const sinHuella = version({
        id: ID_SIN_HUELLA,
        version: VERSION_DOS,
        vigente: false,
        estado,
        huella_formato: null,
        motivo_fallo: estado === 'fallida' ? 'Archivo ilegible' : null,
      });
      const api = apiVacia();
      api.versiones = [vigenteDeFecha(), sinHuella];
      await montarApi(page, api);

      await page.goto('/cargas');
      await elegirVersion(page, VERSION_DOS);

      await expect(page.locator('[data-summary-badge]')).toContainText(`Versión ${VERSION_DOS}`);
      // Si el bloque fuera a salir, saldría con la respuesta de GET cabeceras: la ausencia se afirma con la red en reposo.
      await page.waitForLoadState('networkidle');
      await expect(bloqueCabeceras(page)).toHaveCount(0);
    });
  });

  test('17 (control): una fallida con huella de formato muestra el bloque tras el motivo', async ({
    page,
  }) => {
    const fallida = version({
      id: ID_SIN_HUELLA,
      version: VERSION_DOS,
      vigente: false,
      estado: 'fallida',
      huella_formato: HUELLA_NUEVA,
      motivo_fallo: 'Columna obligatoria ausente',
    });
    const api = apiVacia();
    api.versiones = [vigenteDeFecha(), fallida];
    api.manejadores = [
      manejadorDeCabeceras({
        [ID_SIN_HUELLA]: {
          frente_dia: comparacion(ID_VIGENTE, FECHA, VERSION_UNO, { agregadas: ['Teléfono Alterno'] }),
          frente_anterior: null,
        },
      }),
    ];
    await montarApi(page, api);

    await page.goto('/cargas');
    await elegirVersion(page, VERSION_DOS);

    await expect(bloqueCabeceras(page)).toBeVisible();
    const alturaMotivo = await alturaDe(
      resumen(page).getByText('Columna obligatoria ausente', { exact: false }),
    );
    expect(await alturaDe(bloqueCabeceras(page))).toBeGreaterThan(alturaMotivo);
  });

  test('22: en el resumen, solo_orden sale en .muted y no sale «Las mismas cabeceras.» en esa comparación', async ({
    page,
  }) => {
    const api = apiVacia();
    api.versiones = [
      version({ id: ID_ANTERIOR, fecha_corte: FECHA_ANTERIOR, version: VERSION_UNO, vigente: true }),
      vigenteDeFecha(),
      nuevaVersion(),
    ];
    api.manejadores = [
      manejadorDeCabeceras({
        [ID_NUEVA]: {
          frente_dia: comparacion(ID_VIGENTE, FECHA, VERSION_UNO, { solo_orden: true }),
          frente_anterior: comparacion(ID_ANTERIOR, FECHA_ANTERIOR, VERSION_UNO),
        },
      }),
    ];
    await montarApi(page, api);

    await page.goto('/cargas');
    await elegirVersion(page, VERSION_DOS);

    const bloqueDelDia = resumen(page).locator('.cabeceras__frente', {
      hasText: 'Frente a la vigente de la parte Completa de este día (versión 1)',
    });
    const linea = bloqueDelDia.getByText(SOLO_ORDEN_ES, { exact: true });
    await expect(linea).toBeVisible();
    expect(await linea.evaluate((el) => el.classList.contains('muted'))).toBe(true);
    await expect(bloqueDelDia.getByText(IGUALES_ES, { exact: true })).toHaveCount(0);
    // La comparación con la fecha anterior no cambió nada: esa sí lleva «Las mismas cabeceras.».
    await expect(resumen(page).getByText(IGUALES_ES, { exact: true })).toHaveCount(1);
  });

  test('23: si GET /cabeceras falla, el resumen muestra el título y la línea de error, y el resto sigue', async ({
    page,
  }) => {
    const api = apiVacia();
    api.versiones = [
      version({ id: ID_ANTERIOR, fecha_corte: FECHA_ANTERIOR, version: VERSION_UNO, vigente: true }),
      vigenteDeFecha(),
      nuevaVersion(),
    ];
    api.manejadores = [fallaCabeceras(ID_NUEVA)];
    await montarApi(page, api);

    await page.goto('/cargas');
    await elegirVersion(page, VERSION_DOS);

    await expect(bloqueCabeceras(page)).toBeVisible();
    const linea = resumen(page).getByText(ERROR_ES, { exact: true });
    await expect(linea).toBeVisible();
    expect(await linea.evaluate((el) => el.classList.contains('muted'))).toBe(true);
    // El resto del resumen sigue: la versión elegida sigue nombrada.
    await expect(page.locator('[data-summary-badge]')).toContainText(`Versión ${VERSION_DOS}`);
  });
});

test.describe('Textos del detalle (es y en)', () => {
  const catalogo = (idioma: 'es' | 'en'): Record<string, string> =>
    JSON.parse(readFileSync(join(process.cwd(), 'src', 'i18n', `${idioma}.json`), 'utf8')) as Record<
      string,
      string
    >;

  const TEXTOS: Record<'es' | 'en', Record<string, string>> = {
    es: {
      'console.cabeceras.titulo': 'Cabeceras',
      'console.cabeceras.frenteDia': 'Frente a la vigente de la parte {parte} de este día (versión {version})',
      'console.cabeceras.frenteAnterior': 'Frente a la vigente de la parte {parte} del {fecha} (versión {version})',
      'console.cabeceras.iguales': 'Las mismas cabeceras.',
      'console.cabeceras.soloOrden': 'Las mismas cabeceras, en otro orden.',
      'console.cabeceras.error': 'No se pudieron cargar las cabeceras de esta versión.',
      'console.cabeceras.agregadas': 'Agregadas ({n})',
      'console.cabeceras.quitadas': 'Quitadas ({n})',
      'console.cabeceras.renombradas': 'Renombradas ({n})',
      'console.cabeceras.renombrada': '{antes} pasó a {ahora}',
      'console.cabeceras.sinAnterior': 'La parte {parte} no tiene una vigente en una fecha anterior para comparar.',
      'console.vigente.formatChanged': 'El formato de esta versión es distinto al de la vigente de su parte.',
    },
    en: {
      'console.cabeceras.titulo': 'Headers',
      'console.cabeceras.frenteDia': "Compared with this day's current version of the {parte} part (version {version})",
      'console.cabeceras.frenteAnterior': 'Compared with the current version of the {parte} part of {fecha} (version {version})',
      'console.cabeceras.iguales': 'Same headers.',
      'console.cabeceras.soloOrden': 'Same headers, in a different order.',
      'console.cabeceras.error': 'The headers of this version could not be loaded.',
      'console.cabeceras.agregadas': 'Added ({n})',
      'console.cabeceras.quitadas': 'Removed ({n})',
      'console.cabeceras.renombradas': 'Renamed ({n})',
      'console.cabeceras.renombrada': '{antes} became {ahora}',
      'console.cabeceras.sinAnterior': 'The {parte} part has no current version on an earlier date to compare with.',
      'console.vigente.formatChanged': "This version's format differs from the current one of its part.",
    },
  };

  (['es', 'en'] as const).forEach((idioma) => {
    test(`19 (claves) ${idioma}: las claves console.cabeceras.* existen con su texto`, () => {
      const datos = catalogo(idioma);
      Object.entries(TEXTOS[idioma]).forEach(([clave, texto]) => {
        expect(datos[clave], clave).toBe(texto);
      });
    });

    test(`19 (cuenta) ${idioma}: hay exactamente once claves console.cabeceras.*`, () => {
      const claves = Object.keys(catalogo(idioma)).filter((clave) =>
        clave.startsWith('console.cabeceras.'),
      );
      expect(claves).toHaveLength(CLAVES_CABECERAS);
    });
  });
});

test.describe('20: axe en claro, oscuro y 360 px', () => {
  test.use({ reducedMotion: 'reduce' });

  const ESTADOS = [
    { nombre: 'claro a 1280', tema: 'light', ancho: ANCHO_ESCRITORIO, alto: ALTO_ESCRITORIO },
    { nombre: 'oscuro a 1280', tema: 'dark', ancho: ANCHO_ESCRITORIO, alto: ALTO_ESCRITORIO },
    { nombre: 'claro a 360', tema: 'light', ancho: ANCHO_MOVIL, alto: ALTO_MOVIL },
    { nombre: 'oscuro a 360', tema: 'dark', ancho: ANCHO_MOVIL, alto: ALTO_MOVIL },
  ] as const;

  ESTADOS.forEach((estado) => {
    test(`el diálogo V-4 con el detalle, ${estado.nombre}`, async ({ page }) => {
      await page.addInitScript((elegido) => {
        localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
      }, estado.tema);
      await page.setViewportSize({ width: estado.ancho, height: estado.alto });
      const vigente = vigenteDeFecha();
      const nueva = nuevaVersion();
      const api = apiDeSubida(nueva);
      api.versiones = [vigente];
      api.manejadores = [manejadorDeCabeceras({ [ID_NUEVA]: CAMBIOS_COMPLETOS })];
      conCargaMapeada(api);
      await montarApi(page, api);

      await page.goto('/cargas');
      await subirArchivo(page);
      api.versiones = [nueva, vigente];
      await confirmarCarga(page);

      await expect(avisoFormato(page)).toBeVisible();
      await expectSinViolaciones(page);
    });

    test(`el resumen con las dos comparaciones, ${estado.nombre}`, async ({ page }) => {
      await page.addInitScript((elegido) => {
        localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
      }, estado.tema);
      await page.setViewportSize({ width: estado.ancho, height: estado.alto });
      const api = apiVacia();
      api.versiones = [
        version({ id: ID_ANTERIOR, fecha_corte: FECHA_ANTERIOR, version: VERSION_UNO, vigente: true }),
        vigenteDeFecha(),
        nuevaVersion(),
      ];
      api.manejadores = [manejadorDeCabeceras({ [ID_NUEVA]: DOS_COMPARACIONES })];
      await montarApi(page, api);

      await page.goto('/cargas');
      await elegirVersion(page, VERSION_DOS);

      await expect(bloqueCabeceras(page)).toBeVisible();
      await expectSinViolaciones(page);
    });
  });
});

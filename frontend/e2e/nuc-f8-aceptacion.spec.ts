/**
 * Las partes de la asignación en la consola de /cargas, contra la API falsa de partes (T-NUC-F8, criterios
 * 1 a 22 de `docs/modulos/herramientas/cortes/T-NUC-F8.md`, y las pruebas mínimas de §5.9). Los textos salen
 * de `es.json` y `en.json` por clave. Todo es sintético: partes, archivo y cifras.
 *
 * El número del criterio va al principio de cada prueba; los criterios sin prueba aquí se dicen en el informe.
 */
import { expect, test, type Locator, type Page } from '@playwright/test';

import { apiVacia } from './api-falsa';
import { type ApiFalsaCargaMapeada, conCargaMapeada } from './api-falsa-carga-mapeada';
import {
  ARCHIVO,
  COMPLETA,
  CONFLICTO,
  NO_ENCONTRADA,
  PREVENTIVA,
  VENCIDA,
  comparacionDe,
  contienePlantilla,
  detalleDe,
  dialogoSubida,
  enHuecoDeFecha,
  fijarAjuste,
  lista,
  montarApiPartes,
  rechazoPagareEnOtraParte,
  texto,
  versionDe,
  type EstadoPartes,
  type Idioma,
  type VersionPartes,
} from './api-falsa-partes-aceptacion';

const IDIOMAS: Idioma[] = ['es', 'en'];
const NIVEL_SUBTITULO = 3;
const NINGUNO = 0;
const ACEPTADA = 202;
const LONGITUD_PARTE = 40;

// Ids y números de versión de la fecha de prueba (2026-09-10).
const ID_PREVENTIVA_V1 = 1;
const ID_VENCIDA_V2 = 2;
const ID_PREVENTIVA_V3 = 3;
const ID_VENCIDA_V4 = 4;
const ID_NUEVA = 5;
const ID_PREVENTIVA_ANTERIOR = 6;
const VERSION_DOS = 2;
const VERSION_TRES = 3;
const VERSION_CUATRO = 4;
const PAGARES_UNO = 1;
const PAGARES_TRES = 3;
const PAGARES_CUATRO = 4;
const PAGARES_NUEVE = 9;
const PAGARES_DOCE = 12;
const VERSIONES_DOS = 2;
const FECHA_ANTERIOR = '2026-09-09';
const FECHA_PRUEBA = '2026-09-10';
// La fecha de prueba como la escribe cada idioma (formatDate, con el Intl del navegador): el día y el año siempre van.
const ANIO_PRUEBA = '2026';
const DIA_PRUEBA = '10';
const PARTE_NUEVA = 'Recuperacion';
const PREVENTIVA_EN_MAYUSCULAS = 'PREVENTIVA';
const PREVENTIVA_CON_TILDE = 'Prevéntiva';
// Radios de la subida: una por parte, más «Otra parte».
const RADIOS_CON_UNA_PARTE = 2;
const RADIOS_CON_DOS_PARTES = 3;

type Partes = EstadoPartes['partes'];
const PARTES_DOS: Partes = [
  { parte: VENCIDA, versiones: VERSIONES_DOS },
  { parte: PREVENTIVA, versiones: VERSIONES_DOS },
];
const PARTES_TRES: Partes = [
  { parte: VENCIDA, versiones: VERSIONES_DOS },
  { parte: PREVENTIVA, versiones: VERSIONES_DOS },
  { parte: COMPLETA, versiones: VERSIONES_DOS },
];
const PARTE_UNICA: Partes = [{ parte: COMPLETA, versiones: 1 }];

const vigentePreventiva = versionDe({ id: ID_PREVENTIVA_V3, version: VERSION_TRES, parte: PREVENTIVA, vigente: true });
const noVigentePreventiva = versionDe({ id: ID_PREVENTIVA_V1, version: 1, parte: PREVENTIVA, vigente: false });
const vigenteVencida = versionDe({ id: ID_VENCIDA_V4, version: VERSION_CUATRO, parte: VENCIDA, vigente: true });
const noVigenteVencida = versionDe({ id: ID_VENCIDA_V2, version: VERSION_DOS, parte: VENCIDA, vigente: false });

/** Respuesta de la subida: el id y el número que la consola sigue en su sondeo. */
function respuestaSubida(id: number, version: number) {
  return {
    estado: ACEPTADA,
    cuerpo: { id, fecha_corte: '2026-09-10', version, estado: 'en_cola', versiones_identicas: [], aviso: null },
  };
}

/** La consola con su API de partes. Lo que la prueba cambia después se asigna sobre `estado` y `api`. */
async function abrirConsola(page: Page, idioma: Idioma, datos: Partial<EstadoPartes> = {}, partes: Partes = PARTES_DOS) {
  await fijarAjuste(page, idioma);
  const api = apiVacia();
  const carga = conCargaMapeada(api);
  const estado = await montarApiPartes(page, api, { partes, ...datos });
  await page.goto('/cargas');
  return { api, carga, estado };
}

/** Los radios de la subida ya pintados, leídos en orden: se espera a su número antes de leer, para no leer una lista vacía. */
async function marcadosDeRadios(page: Page, idioma: Idioma, cuantos: number): Promise<boolean[]> {
  await expect(radiosPartes(page, idioma)).toHaveCount(cuantos);
  return radiosPartes(page, idioma).evaluateAll((elementos) => elementos.map((el) => (el as HTMLInputElement).checked));
}

/** Lo que la pantalla responde a la subida de una sábana de la parte elegida (si la hay). */
async function subirSabana(page: Page, idioma: Idioma, parte?: string): Promise<void> {
  await page.getByRole('button', { name: texto(idioma, 'console.upload.open') }).click();
  if (parte !== undefined) await grupoPartes(page, idioma).getByLabel(parte, { exact: true }).check();
  await page.locator('#upload-file').setInputFiles(ARCHIVO);
}

/** «Continuar» del paso 1 y «Confirmar y cargar» del mapeo, dentro del diálogo de subida. */
async function confirmarSubida(page: Page, idioma: Idioma): Promise<void> {
  await dialogoSubida(page).getByRole('button', { name: texto(idioma, 'console.mapeo.continuar'), exact: true }).click();
  await dialogoSubida(page).getByRole('button', { name: texto(idioma, 'console.mapeo.confirmar'), exact: true }).click();
}

const grupoPartes = (page: Page, idioma: Idioma): Locator =>
  dialogoSubida(page).getByRole('group', { name: texto(idioma, 'console.parte.titulo') });
const radiosPartes = (page: Page, idioma: Idioma): Locator => grupoPartes(page, idioma).getByRole('radio');
const continuar = (page: Page, idioma: Idioma): Locator =>
  dialogoSubida(page).getByRole('button', { name: texto(idioma, 'console.mapeo.continuar'), exact: true });
const campoNombre = (page: Page, idioma: Idioma): Locator =>
  dialogoSubida(page).getByLabel(texto(idioma, 'console.parte.nombre'), { exact: true });

/** El diálogo de subir con el archivo puesto y «Otra parte» elegida, listo para escribir el nombre. */
async function abrirOtraParte(page: Page, idioma: Idioma): Promise<ApiFalsaCargaMapeada> {
  const { carga } = await abrirConsola(page, idioma, {}, PARTES_DOS);
  await page.getByRole('button', { name: texto(idioma, 'console.upload.open') }).click();
  await page.locator('#upload-file').setInputFiles(ARCHIVO);
  await radiosPartes(page, idioma).last().check();
  return carga;
}

/** La fila de la lista de versiones con ese número (la prueba de la lista usa su texto, en el idioma). */
const versionEnLista = (page: Page, idioma: Idioma, numero: number): Locator =>
  page.locator('li.version', { hasText: texto(idioma, 'console.day.version', { version: numero }) });

/** Un h3 de la lista de partes: el nombre de una parte, exacto. */
const encabezadoGrupo = (page: Page, nombre: string): Locator =>
  page.getByRole('heading', { level: NIVEL_SUBTITULO, name: nombre, exact: true });
/** El estado de un grupo: el bloque que contiene su encabezado. */
const estadoGrupo = (page: Page, nombre: string): Locator => encabezadoGrupo(page, nombre).locator('xpath=..');

const dialogoV4 = (page: Page): Locator => page.locator('dialog[data-dialog="vigente"]');
const dialogoActivo = (page: Page): Locator => page.getByRole('dialog');

/** El color de advertencia tal como lo resuelve la hoja de estilos, para comparar el del estado sin vigente. */
async function colorDeAdvertencia(page: Page): Promise<string> {
  return page.evaluate(() => {
    const sonda = document.createElement('span');
    sonda.style.color = 'var(--color-warning-text)';
    document.body.append(sonda);
    const color = getComputedStyle(sonda).color;
    sonda.remove();
    return color;
  });
}

/**
 * Sube una sábana de la parte y deja que termine: el seguimiento devuelve la versión nueva terminada. Lo que
 * la prueba necesita antes de confirmar (cabeceras, respuestas de vigente) entra en `extra`.
 */
async function subirQueTermina(
  page: Page,
  idioma: Idioma,
  parte: string,
  nueva: VersionPartes,
  otras: VersionPartes[],
  { partes = PARTES_DOS, extra = {} }: { partes?: Partes; extra?: Partial<EstadoPartes> } = {},
) {
  const { api, estado } = await abrirConsola(page, idioma, { versiones: otras, ...extra }, partes);
  api.respuestasSubida = [respuestaSubida(nueva.id, nueva.version)];
  await subirSabana(page, idioma, parte);
  estado.versiones = [nueva, ...otras];
  estado.seguimiento = [nueva];
  await confirmarSubida(page, idioma);
  return { api, estado };
}

IDIOMAS.forEach((idioma) => {
  test.describe(`subir: la parte de la asignación (${idioma})`, () => {
    test('1: un radio por parte en el orden de la API, y «Otra parte» al final', async ({ page }) => {
      await abrirConsola(page, idioma, {}, PARTES_DOS);
      await page.getByRole('button', { name: texto(idioma, 'console.upload.open') }).click();

      await expect(radiosPartes(page, idioma)).toHaveCount(RADIOS_CON_DOS_PARTES);
      const nombres = await radiosPartes(page, idioma).evaluateAll((elementos) =>
        elementos.map((el) => (el as HTMLInputElement).labels?.[0]?.textContent?.trim() ?? ''),
      );
      expect(nombres).toEqual([VENCIDA, PREVENTIVA, texto(idioma, 'console.parte.nueva')]);
      await expect(grupoPartes(page, idioma)).toContainText(texto(idioma, 'console.parte.hint'));
    });

    test('2: con una sola parte va elegida; con dos o más, ninguna', async ({ page }) => {
      await abrirConsola(page, idioma, {}, PARTE_UNICA);
      await page.getByRole('button', { name: texto(idioma, 'console.upload.open') }).click();
      expect(await marcadosDeRadios(page, idioma, RADIOS_CON_UNA_PARTE)).toEqual([true, false]);
    });

    test('2b: con dos partes ninguna va elegida', async ({ page }) => {
      await abrirConsola(page, idioma, {}, PARTES_DOS);
      await page.getByRole('button', { name: texto(idioma, 'console.upload.open') }).click();
      const dos = await marcadosDeRadios(page, idioma, RADIOS_CON_DOS_PARTES);
      expect(dos.some((marcado) => marcado)).toBe(false);
    });

    test('2c: sin partes, «Otra parte» va elegida con «Completa» en el campo, y el nombre que se escriba es el que viaja', async ({ page }) => {
      const { carga } = await abrirConsola(page, idioma, {}, []);
      await page.getByRole('button', { name: texto(idioma, 'console.upload.open') }).click();
      await page.locator('#upload-file').setInputFiles(ARCHIVO);

      await expect(radiosPartes(page, idioma).last()).toBeChecked();
      await expect(campoNombre(page, idioma)).toHaveValue(COMPLETA);
      await campoNombre(page, idioma).fill(PARTE_NUEVA);
      await confirmarSubida(page, idioma);

      await expect.poll(() => carga.confirmaciones.length).toBe(1);
      expect(carga.confirmaciones[0].parte).toBe(PARTE_NUEVA);
    });

    test('3: «Continuar» sin parte pone el error dentro del grupo, bajo la leyenda y antes de los radios; el foco va al primer radio y no envía', async ({ page }) => {
      const { carga } = await abrirConsola(page, idioma, {}, PARTES_DOS);
      await page.getByRole('button', { name: texto(idioma, 'console.upload.open') }).click();
      await page.locator('#upload-file').setInputFiles(ARCHIVO);

      await continuar(page, idioma).click();

      const grupo = grupoPartes(page, idioma);
      const error = grupo.getByText(texto(idioma, 'console.parte.error.falta'), { exact: true });
      await expect(error).toBeVisible();
      const cajaLeyenda = await grupo.locator('legend').boundingBox();
      const cajaError = await error.boundingBox();
      const cajaRadio = await radiosPartes(page, idioma).first().boundingBox();
      const enOrden = Boolean(
        cajaLeyenda &&
          cajaError &&
          cajaRadio &&
          cajaError.y >= cajaLeyenda.y + cajaLeyenda.height &&
          cajaError.y + cajaError.height <= cajaRadio.y,
      );
      expect(enOrden).toBe(true);

      // El fieldset se describe con el hint y con el error: se leen los textos de los ids de aria-describedby.
      const descripcion = await grupo.evaluate((fieldset) =>
        (fieldset.getAttribute('aria-describedby') ?? '')
          .split(' ')
          .filter(Boolean)
          .map((id) => document.getElementById(id)?.textContent?.trim() ?? '')
          .join(' | '),
      );
      expect(descripcion).toContain(texto(idioma, 'console.parte.hint'));
      expect(descripcion).toContain(texto(idioma, 'console.parte.error.falta'));

      await expect(grupo).not.toHaveAttribute('aria-invalid');
      await expect(radiosPartes(page, idioma).first()).toBeFocused();
      expect(carga.borradoresCreados).toHaveLength(NINGUNO);
    });

    test('4: «Otra parte» muestra el nombre con maxlength 40; sin nombre (o solo espacios) marca aria-invalid, lleva el foco al campo y no envía', async ({ page }) => {
      const carga = await abrirOtraParte(page, idioma);

      await expect(campoNombre(page, idioma)).toBeVisible();
      await expect(campoNombre(page, idioma)).toHaveAttribute('maxlength', String(LONGITUD_PARTE));

      await continuar(page, idioma).click();
      await expect(dialogoSubida(page).getByText(texto(idioma, 'console.parte.error.nombre'), { exact: true })).toBeVisible();
      await expect(campoNombre(page, idioma)).toHaveAttribute('aria-invalid', 'true');
      await expect(campoNombre(page, idioma)).toBeFocused();

      await campoNombre(page, idioma).fill('   ');
      await continuar(page, idioma).click();
      await expect(dialogoSubida(page).getByText(texto(idioma, 'console.parte.error.nombre'), { exact: true })).toBeVisible();
      await expect(campoNombre(page, idioma)).toHaveAttribute('aria-invalid', 'true');
      await expect(campoNombre(page, idioma)).toBeFocused();
      expect(carga.borradoresCreados).toHaveLength(NINGUNO);
    });

    test('5a: un nombre que coincide sin contar mayúsculas muestra el aviso con la parte existente y no bloquea', async ({ page }) => {
      const carga = await abrirOtraParte(page, idioma);
      await campoNombre(page, idioma).fill(PREVENTIVA_EN_MAYUSCULAS);

      await expect(
        dialogoSubida(page).getByText(texto(idioma, 'console.parte.existe', { parte: PREVENTIVA }), { exact: true }),
      ).toBeVisible();
      await continuar(page, idioma).click();
      await expect.poll(() => carga.borradoresCreados.length).toBe(1);
    });

    test('5b: un nombre que coincide sin contar tildes muestra el aviso y no bloquea', async ({ page }) => {
      const carga = await abrirOtraParte(page, idioma);
      await campoNombre(page, idioma).fill(PREVENTIVA_CON_TILDE);

      await expect(
        dialogoSubida(page).getByText(texto(idioma, 'console.parte.existe', { parte: PREVENTIVA }), { exact: true }),
      ).toBeVisible();
      await continuar(page, idioma).click();
      await expect.poll(() => carga.borradoresCreados.length).toBe(1);
    });

    test('5c: un nombre que coincide sin contar espacios en los extremos muestra el aviso y no bloquea', async ({ page }) => {
      const carga = await abrirOtraParte(page, idioma);
      await campoNombre(page, idioma).fill('  Preventiva  ');

      await expect(
        dialogoSubida(page).getByText(texto(idioma, 'console.parte.existe', { parte: PREVENTIVA }), { exact: true }),
      ).toBeVisible();
      await continuar(page, idioma).click();
      await expect.poll(() => carga.borradoresCreados.length).toBe(1);
    });

    test('5f: con espacios interiores de más, el nombre cuenta como la parte que tiene uno solo entre palabras', async ({ page }) => {
      const partePreVentiva: Partes = [{ parte: 'Pre ventiva', versiones: VERSIONES_DOS }];
      const { carga } = await abrirConsola(page, idioma, {}, partePreVentiva);
      await page.getByRole('button', { name: texto(idioma, 'console.upload.open') }).click();
      await page.locator('#upload-file').setInputFiles(ARCHIVO);
      await radiosPartes(page, idioma).last().check();
      await campoNombre(page, idioma).fill('Pre  ventiva');

      await expect(
        dialogoSubida(page).getByText(texto(idioma, 'console.parte.existe', { parte: 'Pre ventiva' }), { exact: true }),
      ).toBeVisible();
      await continuar(page, idioma).click();
      await expect.poll(() => carga.borradoresCreados.length).toBe(1);
    });

    test('5d: con un nombre que coincide, el aviso va bajo el campo del nombre', async ({ page }) => {
      await abrirOtraParte(page, idioma);
      await campoNombre(page, idioma).fill(PREVENTIVA_EN_MAYUSCULAS);

      const aviso = dialogoSubida(page).getByText(texto(idioma, 'console.parte.existe', { parte: PREVENTIVA }), { exact: true });
      await expect(aviso).toBeVisible();
      const cajaCampo = await campoNombre(page, idioma).boundingBox();
      const cajaAviso = await aviso.boundingBox();
      expect(Boolean(cajaCampo && cajaAviso && cajaAviso.y >= cajaCampo.y + cajaCampo.height)).toBe(true);
    });

    test('5e: con un nombre que coincide, el envío lleva el nombre escrito recortado y no el de la parte existente', async ({ page }) => {
      const carga = await abrirOtraParte(page, idioma);
      await campoNombre(page, idioma).fill(' preventiva ');

      await continuar(page, idioma).click();
      await expect.poll(() => carga.borradoresCreados.length).toBe(1);
      await dialogoSubida(page).getByRole('button', { name: texto(idioma, 'console.mapeo.confirmar'), exact: true }).click();
      await expect.poll(() => carga.confirmaciones.length).toBe(1);
      // Sin espacios en los extremos; las mayúsculas quedan como las escribió quien sube.
      expect(carga.confirmaciones[0].parte).toBe('preventiva');
    });
  });

  test.describe(`borrador: la parte viaja al paso de mapeo y a desde-borrador (${idioma})`, () => {
    test('6: el paso de mapeo muestra «Parte: {parte}» sobre «Confirmar y cargar», y el envío lleva la parte', async ({ page }) => {
      const { carga } = await abrirConsola(page, idioma, {}, PARTES_DOS);
      await subirSabana(page, idioma, PREVENTIVA);
      await continuar(page, idioma).click();

      const linea = dialogoSubida(page).getByText(texto(idioma, 'console.parte.del', { parte: PREVENTIVA }), { exact: true });
      const confirmar = dialogoSubida(page).getByRole('button', { name: texto(idioma, 'console.mapeo.confirmar'), exact: true });
      await expect(linea).toBeVisible();
      const cajaLinea = await linea.boundingBox();
      const cajaConfirmar = await confirmar.boundingBox();
      expect(cajaLinea && cajaConfirmar && cajaLinea.y < cajaConfirmar.y).toBe(true);

      await confirmar.click();
      await expect.poll(() => carga.confirmaciones.length).toBe(1);
      expect(carga.confirmaciones[0].parte).toBe(PREVENTIVA);
    });

    test('6b: con «Otra parte», la línea y el envío llevan el nombre sin espacios en los extremos, y el mapeo no tiene el grupo de partes', async ({ page }) => {
      const carga = await abrirOtraParte(page, idioma);
      await campoNombre(page, idioma).fill(`  ${PARTE_NUEVA}  `);
      await continuar(page, idioma).click();

      const linea = dialogoSubida(page).locator('.muted').filter({ hasText: texto(idioma, 'console.parte.del', { parte: PARTE_NUEVA }) });
      await expect(linea).toBeVisible();
      await expect(grupoPartes(page, idioma)).toHaveCount(NINGUNO);

      await dialogoSubida(page).getByRole('button', { name: texto(idioma, 'console.mapeo.confirmar'), exact: true }).click();
      await expect.poll(() => carga.confirmaciones.length).toBe(1);
      expect(carga.confirmaciones[0].parte).toBe(PARTE_NUEVA);
    });
  });

  test.describe(`versiones de una fecha, por parte (${idioma})`, () => {
    const versionesBase = [vigentePreventiva, noVigentePreventiva, vigenteVencida, noVigenteVencida];

    test('7: un h3 por parte en orden alfabético, también con una sola', async ({ page }) => {
      await abrirConsola(page, idioma, { versiones: versionesBase }, PARTES_DOS);
      const titulos = (await page.getByRole('heading', { level: NIVEL_SUBTITULO }).allTextContents())
        .map((t) => t.trim())
        .filter((t) => [PREVENTIVA, VENCIDA].includes(t));
      expect(titulos).toEqual([PREVENTIVA, VENCIDA]);
    });

    test('7b: con una sola parte, el grupo y su subtítulo van igual', async ({ page }) => {
      await abrirConsola(page, idioma, { versiones: [versionDe({ id: ID_PREVENTIVA_V1, parte: COMPLETA, vigente: true })] }, PARTE_UNICA);
      await expect(encabezadoGrupo(page, COMPLETA)).toBeVisible();
    });

    test('8: cada grupo con vigente dice «Vigente: versión N» con su número', async ({ page }) => {
      await abrirConsola(page, idioma, { versiones: versionesBase }, PARTES_DOS);
      await expect(
        estadoGrupo(page, PREVENTIVA).getByText(texto(idioma, 'console.parte.conVigente', { version: VERSION_TRES }), { exact: true }),
      ).toBeVisible();
      await expect(
        estadoGrupo(page, VENCIDA).getByText(texto(idioma, 'console.parte.conVigente', { version: VERSION_CUATRO }), { exact: true }),
      ).toBeVisible();
    });

    test('8b: un grupo sin vigente dice «Sin vigente» con el color de advertencia', async ({ page }) => {
      await abrirConsola(page, idioma, { versiones: [vigentePreventiva, noVigenteVencida] }, PARTES_DOS);
      const sinVigente = estadoGrupo(page, VENCIDA).getByText(texto(idioma, 'console.parte.sinVigente'), { exact: true });
      await expect(sinVigente).toBeVisible();
      await expect(sinVigente).toHaveCSS('color', await colorDeAdvertencia(page));
    });

    test('9: con dos vigentes, la línea de asignación suma las dos con Intl.ListFormat', async ({ page }) => {
      await abrirConsola(page, idioma, { versiones: versionesBase }, PARTES_DOS);
      const partes = lista(idioma, [
        texto(idioma, 'console.parte.versionDe', { parte: PREVENTIVA, version: VERSION_TRES }),
        texto(idioma, 'console.parte.versionDe', { parte: VENCIDA, version: VERSION_CUATRO }),
      ]);
      await expect(page.getByText(texto(idioma, 'console.parte.asignacion', { partes }), { exact: true })).toBeVisible();
    });

    test('9b: con una sola vigente, la línea de asignación no va', async ({ page }) => {
      await abrirConsola(page, idioma, { versiones: [vigentePreventiva, noVigenteVencida] }, PARTES_DOS);
      await expect(encabezadoGrupo(page, VENCIDA)).toBeVisible();
      const unica = texto(idioma, 'console.parte.versionDe', { parte: PREVENTIVA, version: VERSION_TRES });
      await expect(page.getByText(texto(idioma, 'console.parte.asignacion', { partes: unica }), { exact: true })).toHaveCount(NINGUNO);
    });

    test('9c: sin ninguna vigente sigue «Esta fecha no tiene versión vigente…» y no hay línea de asignación', async ({ page }) => {
      await abrirConsola(page, idioma, { versiones: [noVigentePreventiva, noVigenteVencida] }, PARTES_DOS);
      await expect(page.getByText(texto(idioma, 'console.day.noVigente'), { exact: true })).toBeVisible();
      const unica = texto(idioma, 'console.parte.versionDe', { parte: PREVENTIVA, version: 1 });
      await expect(page.getByText(texto(idioma, 'console.parte.asignacion', { partes: unica }), { exact: true })).toHaveCount(NINGUNO);
    });

    test('9d: una fecha con solo «Completa» muestra un grupo y ninguna línea de asignación', async ({ page }) => {
      const completa = versionDe({ id: ID_PREVENTIVA_V1, parte: COMPLETA, vigente: true, version: 1 });
      await abrirConsola(page, idioma, { versiones: [completa] }, PARTE_UNICA);
      await expect(encabezadoGrupo(page, COMPLETA)).toBeVisible();
      const unica = texto(idioma, 'console.parte.versionDe', { parte: COMPLETA, version: 1 });
      await expect(page.getByText(texto(idioma, 'console.parte.asignacion', { partes: unica }), { exact: true })).toHaveCount(NINGUNO);
    });

    test('10: una fecha con una parte vigente y otra sin vigente se marca «Con vigente» en el listón, como una con todas vigentes', async ({ page }) => {
      await abrirConsola(page, idioma, { versiones: [vigentePreventiva, noVigenteVencida] }, PARTES_DOS);
      await expect(page.locator(`[data-date-node="${FECHA_PRUEBA}"]`)).toHaveAttribute('data-state', 'vigente');
    });

    test('10b: una fecha sin vigente en ninguna parte se marca «Sin vigente» en el listón', async ({ page }) => {
      await abrirConsola(page, idioma, { versiones: [noVigentePreventiva, noVigenteVencida] }, PARTES_DOS);
      await expect(page.locator(`[data-date-node="${FECHA_PRUEBA}"]`)).toHaveAttribute('data-state', 'sin');
    });
  });

  test.describe(`V-4 por parte (${idioma})`, () => {
    test('12: el diálogo sale cuando la parte ya tenía vigente, y su título nombra la parte', async ({ page }) => {
      const nueva = versionDe({ id: ID_NUEVA, version: VERSION_CUATRO, parte: PREVENTIVA, vigente: false });
      await subirQueTermina(page, idioma, PREVENTIVA, nueva, [vigentePreventiva, noVigentePreventiva]);

      await expect(dialogoV4(page)).toBeVisible();
      const titulo = texto(idioma, 'console.vigente.title', { parte: PREVENTIVA });
      expect(contienePlantilla(await dialogoV4(page).innerText(), titulo)).toBe(true);
      await expect(dialogoV4(page)).toContainText(texto(idioma, 'console.vigente.intro', { nueva: VERSION_CUATRO, parte: PREVENTIVA }));
    });

    test('12b: con cabeceras de otro formato, el aviso dice «formato distinto» de la vigente de su parte', async ({ page }) => {
      const nueva = versionDe({ id: ID_NUEVA, version: VERSION_CUATRO, parte: PREVENTIVA, huella_formato: 'bbbb2222' });
      const cabeceras = {
        [ID_NUEVA]: {
          frente_dia: comparacionDe({ carga_id: ID_PREVENTIVA_V3, fecha_corte: '2026-09-10', version: VERSION_TRES, agregadas: ['Teléfono Alterno'] }),
          frente_anterior: null,
        },
      };
      await subirQueTermina(page, idioma, PREVENTIVA, nueva, [vigentePreventiva, noVigentePreventiva], { extra: { cabeceras } });

      await expect(dialogoV4(page)).toBeVisible();
      await expect(dialogoV4(page).locator('[data-vigente-format]')).toContainText(texto(idioma, 'console.vigente.formatChanged'));
    });

    test('13: una versión de una parte sin vigente no abre V-4', async ({ page }) => {
      const nueva = versionDe({ id: ID_NUEVA, version: 1, parte: VENCIDA, vigente: false });
      await subirQueTermina(page, idioma, VENCIDA, nueva, [vigentePreventiva]);

      // La lista ya muestra el grupo de la parte nueva: entonces el diálogo habría salido, si fuera a salir.
      await expect(encabezadoGrupo(page, VENCIDA)).toBeVisible();
      await expect(dialogoV4(page)).toBeHidden();
    });
  });

  test.describe(`V-13 al terminar (${idioma})`, () => {
    test('14: una versión terminada con bloqueo muestra el aviso en su fila, en pasado, con una parte en singular', async ({ page }) => {
      const nueva = versionDe({
        id: ID_NUEVA,
        version: 1,
        parte: VENCIDA,
        vigente: false,
        bloqueo: [{ parte: PREVENTIVA, pagares: PAGARES_UNO }],
      });
      await subirQueTermina(page, idioma, VENCIDA, nueva, [vigentePreventiva]);

      const aviso = versionEnLista(page, idioma, 1).locator('.notice--warning');
      await expect(aviso).toContainText(
        texto(idioma, 'console.parte.compartidos', {
          version: 1,
          detalle: detalleDe(idioma, { parte: PREVENTIVA, pagares: PAGARES_UNO }),
        }),
      );
      await expect(estadoGrupo(page, VENCIDA).getByText(texto(idioma, 'console.parte.sinVigente'), { exact: true })).toBeVisible();
      await expect(versionEnLista(page, idioma, 1).getByRole('button', { name: texto(idioma, 'console.day.makeVigente'), exact: true })).toBeVisible();
    });

    test('14 (plural): con varios pagarés, «{n} pagarés con la vigente de la parte …»', async ({ page }) => {
      const nueva = versionDe({
        id: ID_NUEVA,
        version: 1,
        parte: VENCIDA,
        vigente: false,
        bloqueo: [{ parte: PREVENTIVA, pagares: PAGARES_DOCE }],
      });
      await subirQueTermina(page, idioma, VENCIDA, nueva, [vigentePreventiva]);

      await expect(versionEnLista(page, idioma, 1).locator('.notice--warning')).toContainText(
        texto(idioma, 'console.parte.compartidos', {
          version: 1,
          detalle: detalleDe(idioma, { parte: PREVENTIVA, pagares: PAGARES_DOCE }),
        }),
      );
    });

    test('14 (dos partes): las dos en el detalle, en orden alfabético, unidas por la conjunción del idioma', async ({ page }) => {
      const nueva = versionDe({
        id: ID_NUEVA,
        version: 1,
        parte: VENCIDA,
        vigente: false,
        // La API lista la de más pagarés primero; el aviso la ordena por nombre.
        bloqueo: [
          { parte: PREVENTIVA, pagares: PAGARES_DOCE },
          { parte: COMPLETA, pagares: PAGARES_TRES },
        ],
      });
      await subirQueTermina(page, idioma, VENCIDA, nueva, [vigentePreventiva], { partes: PARTES_TRES });

      const detalle = lista(idioma, [
        detalleDe(idioma, { parte: COMPLETA, pagares: PAGARES_TRES }),
        detalleDe(idioma, { parte: PREVENTIVA, pagares: PAGARES_DOCE }),
      ]);
      await expect(versionEnLista(page, idioma, 1).locator('.notice--warning')).toContainText(
        texto(idioma, 'console.parte.compartidos', { version: 1, detalle }),
      );
    });

    test('14b: el aviso sale de bloqueo aunque la otra parte haya cambiado después', async ({ page }) => {
      const nueva = versionDe({
        id: ID_NUEVA,
        version: 1,
        parte: VENCIDA,
        vigente: false,
        bloqueo: [{ parte: PREVENTIVA, pagares: PAGARES_DOCE }],
      });
      // La vigente de Preventiva ya no es la que se bloqueó: la consola no lo recalcula ni lo oculta.
      const preventivaCambiada = versionDe({ id: ID_PREVENTIVA_V1, version: 1, parte: PREVENTIVA, vigente: true });
      await subirQueTermina(page, idioma, VENCIDA, nueva, [preventivaCambiada]);

      await expect(versionEnLista(page, idioma, 1).locator('.notice--warning')).toContainText(
        texto(idioma, 'console.parte.compartidos', {
          version: 1,
          detalle: detalleDe(idioma, { parte: PREVENTIVA, pagares: PAGARES_DOCE }),
        }),
      );
    });
  });

  test.describe(`V-13 al elegir: el 409 (${idioma})`, () => {
    test('15: «Hacer vigente» con 409 pagare_en_otra_parte deja el diálogo abierto, con el aviso armado con partes, no con bloqueo', async ({ page }) => {
      // La versión 2 de Vencida trae un bloqueo de 9 pagarés; el 409 dice 4. Debe salir el 4.
      const dos = versionDe({
        id: ID_VENCIDA_V2,
        version: VERSION_DOS,
        parte: VENCIDA,
        vigente: false,
        bloqueo: [{ parte: PREVENTIVA, pagares: PAGARES_NUEVE }],
      });
      const { estado } = await abrirConsola(page, idioma, { versiones: [vigentePreventiva, vigenteVencida, dos] });
      estado.respuestasVigente = [
        { estado: CONFLICTO, cuerpo: rechazoPagareEnOtraParte([{ parte: PREVENTIVA, pagares: PAGARES_CUATRO }]) },
      ];

      await versionEnLista(page, idioma, VERSION_DOS).getByRole('button', { name: texto(idioma, 'console.day.makeVigente'), exact: true }).click();
      await dialogoActivo(page).getByRole('button', { name: texto(idioma, 'console.setVigente.confirm'), exact: true }).click();

      const dialogo = dialogoActivo(page);
      await expect(dialogo).toBeVisible();
      const alerta = dialogo.locator('.notice--danger[role="alert"]');
      await expect(alerta).toBeVisible();
      const detalle = detalleDe(idioma, { parte: PREVENTIVA, pagares: PAGARES_CUATRO });
      expect(contienePlantilla(await alerta.innerText(), texto(idioma, 'console.parte.error409', { version: VERSION_DOS, detalle }))).toBe(true);
      await expect(alerta).not.toContainText(detalleDe(idioma, { parte: PREVENTIVA, pagares: PAGARES_NUEVE }));

      await expect(dialogo.getByRole('button', { name: texto(idioma, 'console.setVigente.confirm'), exact: true })).toBeDisabled();
      await expect(dialogo.getByRole('button', { name: texto(idioma, 'console.parte.cerrar'), exact: true })).toBeVisible();
    });

    test('16: en V-4, «Pasar a la versión» con ese 409 deja el diálogo abierto y vuelve a «Mantener»', async ({ page }) => {
      // V-4 solo sale si la parte ya tiene vigente: la de la versión 3 lo es.
      const nueva = versionDe({ id: ID_NUEVA, version: VERSION_DOS, parte: PREVENTIVA, vigente: false });
      await subirQueTermina(page, idioma, PREVENTIVA, nueva, [vigentePreventiva, noVigentePreventiva], {
        extra: {
          respuestasVigente: [{ estado: CONFLICTO, cuerpo: rechazoPagareEnOtraParte([{ parte: VENCIDA, pagares: PAGARES_TRES }]) }],
        },
      });

      const dialogo = dialogoV4(page);
      await expect(dialogo).toBeVisible();
      // La etiqueta de cada opción incluye su nota («La cartera, el historial…»): se busca por el título, sin exact.
      await dialogo.getByLabel(texto(idioma, 'console.vigente.replace', { version: VERSION_DOS })).check();
      await dialogo.getByRole('button', { name: texto(idioma, 'console.vigente.confirm'), exact: true }).click();

      await expect(dialogo).toBeVisible();
      await expect(dialogo.locator('.notice--danger[role="alert"]')).toBeVisible();
      await expect(dialogo.getByLabel(texto(idioma, 'console.vigente.keep', { version: VERSION_TRES }))).toBeChecked();
    });

    test('17: un 409 sin codigo pagare_en_otra_parte sigue mostrando console.setVigente.error409', async ({ page }) => {
      const dos = versionDe({ id: ID_VENCIDA_V2, version: VERSION_DOS, parte: VENCIDA, vigente: false });
      const { estado } = await abrirConsola(page, idioma, { versiones: [vigentePreventiva, vigenteVencida, dos] });
      estado.respuestasVigente = [{ estado: CONFLICTO, cuerpo: { detail: 'Rechazo de prueba sin codigo' } }];

      await versionEnLista(page, idioma, VERSION_DOS).getByRole('button', { name: texto(idioma, 'console.day.makeVigente'), exact: true }).click();
      await dialogoActivo(page).getByRole('button', { name: texto(idioma, 'console.setVigente.confirm'), exact: true }).click();

      await expect(dialogoActivo(page).getByText(texto(idioma, 'console.setVigente.error409'), { exact: true })).toBeVisible();
    });
  });

  test.describe(`eliminar y hacer vigente, por parte (${idioma})`, () => {
    test('18: eliminar la vigente de una parte usa los textos con la parte y la fecha', async ({ page }) => {
      await abrirConsola(page, idioma, { versiones: [vigentePreventiva, noVigentePreventiva] });
      await versionEnLista(page, idioma, VERSION_TRES).getByRole('button', { name: texto(idioma, 'console.day.delete'), exact: true }).click();

      const dialogo = dialogoActivo(page);
      await expect(dialogo).toBeVisible();
      const textoDialogo = await dialogo.innerText();
      expect(contienePlantilla(textoDialogo, texto(idioma, 'console.delete.vigenteWarning', { parte: PREVENTIVA }))).toBe(true);
      expect(contienePlantilla(textoDialogo, texto(idioma, 'console.delete.vigenteChoice', { parte: PREVENTIVA }))).toBe(true);
      // La fecha va en su hueco, no solo entre el texto de antes y el de después: lleva el año y el día.
      const fechaDelAviso = enHuecoDeFecha(textoDialogo, texto(idioma, 'console.delete.vigenteWarning', { parte: PREVENTIVA }));
      expect(fechaDelAviso).toContain(DIA_PRUEBA);
      expect(fechaDelAviso).toContain(ANIO_PRUEBA);
      const fechaDeLaCasilla = enHuecoDeFecha(textoDialogo, texto(idioma, 'console.delete.vigenteChoice', { parte: PREVENTIVA }));
      expect(fechaDeLaCasilla).toContain(DIA_PRUEBA);
      expect(fechaDeLaCasilla).toContain(ANIO_PRUEBA);
      await expect(dialogo).toContainText(texto(idioma, 'console.delete.vigenteAlternative'));
    });

    test('18b: «Hacer vigente» dice qué versión cambia, de qué parte y de qué fecha', async ({ page }) => {
      const dos = versionDe({ id: ID_VENCIDA_V2, version: VERSION_DOS, parte: VENCIDA, vigente: false });
      await abrirConsola(page, idioma, { versiones: [vigenteVencida, dos] });
      await versionEnLista(page, idioma, VERSION_DOS).getByRole('button', { name: texto(idioma, 'console.day.makeVigente'), exact: true }).click();

      const textoDialogo = await dialogoActivo(page).innerText();
      expect(
        contienePlantilla(textoDialogo, texto(idioma, 'console.setVigente.body', { version: VERSION_DOS, parte: VENCIDA })),
      ).toBe(true);
    });
  });

  test.describe(`cabeceras por parte (${idioma})`, () => {
    test('19: los títulos de las cabeceras nombran la parte y la versión que comparan', async ({ page }) => {
      await abrirConsola(page, idioma, {
        versiones: [vigentePreventiva, noVigentePreventiva],
        cabeceras: {
          [ID_PREVENTIVA_V1]: {
            frente_dia: comparacionDe({ carga_id: ID_PREVENTIVA_V3, fecha_corte: '2026-09-10', version: VERSION_TRES }),
            frente_anterior: comparacionDe({ carga_id: ID_VENCIDA_V2, fecha_corte: FECHA_ANTERIOR, version: VERSION_DOS }),
          },
        },
      });
      await versionEnLista(page, idioma, 1).getByRole('button', { name: texto(idioma, 'console.day.select'), exact: true }).click();

      await expect(page.getByRole('heading', { name: texto(idioma, 'console.cabeceras.titulo'), exact: true })).toBeVisible();
      await expect(
        page.getByText(texto(idioma, 'console.cabeceras.frenteDia', { parte: PREVENTIVA, version: VERSION_TRES }), { exact: true }),
      ).toBeVisible();
      const cuerpo = await page.locator('body').innerText();
      expect(contienePlantilla(cuerpo, texto(idioma, 'console.cabeceras.frenteAnterior', { parte: PREVENTIVA, version: VERSION_DOS }))).toBe(true);
    });

    test('20: la primera versión de una parte nueva muestra solo la línea de sin anterior, con el nombre', async ({ page }) => {
      const primeraDeVencida = versionDe({ id: ID_VENCIDA_V2, version: 1, parte: VENCIDA, vigente: false });
      await abrirConsola(page, idioma, {
        versiones: [vigentePreventiva, primeraDeVencida],
        cabeceras: { [ID_VENCIDA_V2]: { frente_dia: null, frente_anterior: null } },
      });
      await versionEnLista(page, idioma, 1).getByRole('button', { name: texto(idioma, 'console.day.select'), exact: true }).click();

      await expect(page.getByText(texto(idioma, 'console.cabeceras.sinAnterior', { parte: VENCIDA }), { exact: true })).toBeVisible();
      const comparacionDeVencida = texto(idioma, 'console.cabeceras.frenteDia', { parte: VENCIDA, version: '' }).split(' (')[0];
      expect(await page.locator('body').innerText()).not.toContain(comparacionDeVencida);
    });
  });

  test.describe(`Cartera: la línea de asignación (${idioma})`, () => {
    async function abrirCartera(page: Page, versiones: VersionPartes[], resumen?: () => { estado: number; cuerpo: unknown }) {
      await fijarAjuste(page, idioma);
      const api = apiVacia();
      if (resumen) api.resumen = resumen;
      await montarApiPartes(page, api, { versiones });
      await page.goto('/cartera');
    }

    test('22: con dos vigentes, la línea de asignación sale bajo el selector de fecha', async ({ page }) => {
      await abrirCartera(page, [vigentePreventiva, vigenteVencida]);
      const partes = lista(idioma, [
        texto(idioma, 'console.parte.versionDe', { parte: PREVENTIVA, version: VERSION_TRES }),
        texto(idioma, 'console.parte.versionDe', { parte: VENCIDA, version: VERSION_CUATRO }),
      ]);
      await expect(page.getByText(texto(idioma, 'cartera.fecha.partes', { partes }), { exact: true })).toBeVisible();
    });

    test('22b: con una sola vigente no sale la línea', async ({ page }) => {
      await abrirCartera(page, [vigentePreventiva, noVigenteVencida]);
      await expect(page.locator('[data-disponibles]')).toBeVisible();
      const unica = texto(idioma, 'console.parte.versionDe', { parte: PREVENTIVA, version: VERSION_TRES });
      await expect(page.getByText(texto(idioma, 'cartera.fecha.partes', { partes: unica }), { exact: true })).toHaveCount(NINGUNO);
    });

    test('22c: una fecha sin vigente dice «ninguna versión vigente» con el texto nuevo', async ({ page }) => {
      await abrirCartera(page, [versionDe({ id: ID_PREVENTIVA_V1, vigente: false, estado: 'fallida' })], () => ({
        estado: NO_ENCONTRADA,
        cuerpo: { detail: 'La fecha no tiene una version vigente de sabana' },
      }));
      await expect(page.getByText(texto(idioma, 'cartera.aviso.sinVigente.cuerpo'), { exact: true })).toBeVisible();
    });
  });

  test.describe(`Entradas y salidas: el texto del corte (${idioma})`, () => {
    test('21: «Corte del {fecha} frente al del {anterior}…» usa el texto nuevo y no el de la versión vigente', async ({ page }) => {
      await fijarAjuste(page, idioma);
      const anterior = versionDe({ id: ID_PREVENTIVA_ANTERIOR, fecha_corte: FECHA_ANTERIOR, version: VERSION_DOS, parte: PREVENTIVA, vigente: true });
      await montarApiPartes(page, apiVacia(), { versiones: [vigentePreventiva, anterior] });
      await page.goto('/cargas');

      const NIVEL_SECCION = 2; // los títulos de cada sección son h2
      const panel = page
        .locator('section')
        .filter({ has: page.getByRole('heading', { level: NIVEL_SECCION, name: texto(idioma, 'console.movimientos.titulo'), exact: true }) })
        .last();
      await expect(panel).toBeVisible();

      // Las fechas se arman con la app, así que la prueba fija los trozos fijos de la frase: «Corte del», «frente al del»
      // y la cola con la suma de partes. Acepta «Corte del 10 sep 2026 frente al del 9 sep 2026, los dos con…» y no
      // acepta una frase sin la cola nueva.
      const [cabeza, resto] = texto(idioma, 'console.movimientos.frente', { fecha: 'X', anterior: 'Y' }).split('X');
      const [medio, cola] = (resto ?? '').split('Y');
      await expect(panel).toContainText((cabeza ?? '').trim());
      await expect(panel).toContainText((medio ?? '').trim());
      await expect(panel).toContainText((cola ?? '').trim());
    });
  });
});

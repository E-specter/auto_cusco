/**
 * Automated accessibility (WCAG 2.1 A and AA rules of axe-core) on every
 * screen and on the states where problems hide: open dialogs, a selection
 * marked as not applicable, the dark theme.
 *
 * axe catches roughly a third of accessibility problems. It does not replace
 * a keyboard pass; it replaces the part that gets forgotten between releases.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import {
  ARCHIVO_SINTETICO,
  apiSupervisionCalendario,
  apiVacia,
  montarApi,
  montarApiSupervisionCalendario,
  seleccionGuardada,
  version,
} from './api-falsa';
import {
  archivoIdentico,
  codigoDeRechazo,
  conCargaMapeada,
  elegirParte,
  versionIdentica,
  type ApiFalsaCargaMapeada,
} from './api-falsa-carga-mapeada';
import {
  DOS_COMPARACIONES,
  ID_NUEVA,
  SOLO_ORDEN,
  TRES_GRUPOS,
  apiConSubidaDeCabeceras,
  apiConTresVersiones,
  comparacionFalsa,
  manejadorDeCabeceras,
  subirHastaLaPregunta,
} from './api-falsa-cabeceras';
import { analisisSintetico, columna } from './api-falsa-mapeador';
import {
  apiMowaMes,
  campanaSintetica,
  consumoSintetico,
  montarApiMowaMes,
  previsualizacionCampanaSintetica,
  SIN_TARIFA_GUARDADA,
} from './api-falsa-mowa-mes';
import { apiArchivosCarga, crearCompuerta, manejadorArchivosCarga } from './api-falsa-archivos-carga';
import { apiDefiniciones, definicionFalsa, manejadorDefiniciones } from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';
import { apiSpeechV2, montarConfiguracion, versionV2Sintetica } from './api-falsa-speech-v2';
import { v2ConBorrados } from './fixtures-gsm7';
import { montarSeleccion } from './apoyo-seleccion';

const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

// Contrast measured mid-entrance reads a half-faded paragraph as a failure.
// With reduced motion every screen lands in its final state at once, which is
// also a real mode the product supports.
test.use({ reducedMotion: 'reduce' });

async function sinViolaciones(page: Page): Promise<void> {
  // A preview that is still recalculating is dimmed, and axe would read the dimmed contrast. A screen
  // with a preview says so (`data-previa` + `data-calculando`): wait for it to be up to date, never
  // for a fixed time.
  const previa = page.locator('[data-previa]');
  if ((await previa.count()) > 0) await expect(previa).toHaveAttribute('data-calculando', 'false');
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(resumen).toEqual([]);
}

/**
 * A preview with the full sample (20 rows) and 250 exclusions of which the
 * API lists the first 100: both tables paged, the "there are more" notice on.
 */
function previaConTablasPaginadas() {
  return previsualizacionCampanaSintetica(
    { fecha_corte: '2026-09-13', filtros: [], cantidad: 1000, tipo_carga: 'masiva', salida: 'numero_largo', herramientas: { keyword: false, respuesta_automatica: false, blacklist_indecopi: false, speech_optimizado: false }, programacion: 'hora_determinada', envios: ['2026-09-14T09:00:00-05:00'] },
    {
      muestra: Array.from({ length: 20 }, (_, i) => ({
        numero: `900000${String(i + 1).padStart(3, '0')}`,
        mensaje: `Mensaje sintetico ${i + 1}`,
        dni: `00${String(100000 + i)}`,
        supervision: false,
        pagare: `${'0'.repeat(14)}${String(1000 + i)}`,
        segmento: '9_a_30' as const,
        largo: 60,
        advertencias: [],
      })),
      exclusiones: {
        total: 250,
        limite: 100,
        desplazamiento: 0,
        exclusiones: Array.from({ length: 100 }, (_, i) => ({
          pagare: `${'0'.repeat(14)}${String(2000 + i)}`,
          codigo: 'telefono_invalido' as const,
          campos: [],
        })),
      },
    },
  );
}

/** One `dias_atraso_no_cuadra` warning, with its structured days, next to the usual error. */
function apiConAdvertenciaDeDias() {
  const api = apiConDatos();
  api.versiones = [version({ incidencias_advertencia: 1 })];
  api.incidencias.push({
    fila: 12,
    columna: 'dias_atraso',
    codigo: 'dias_atraso_no_cuadra',
    severidad: 'advertencia',
    detalle: 'dias_atraso 45; a la fecha de corte van 47 dias',
    valor_original: '45',
    parametros: { calculados: 47 },
  });
  return api;
}

async function abrirIncidenciasConAdvertencia(page: Page) {
  await montarApi(page, apiConAdvertenciaDeDias());
  await page.goto('/cargas');
  await expect(page.getByRole('cell', { name: 'dias_atraso_no_cuadra' })).toBeVisible();
  await expect(page.getByText('van 47 días', { exact: false })).toBeVisible();
}

function apiConDatos() {
  const api = apiVacia();
  api.versiones = [version()];
  api.incidencias = [
    { fila: 8, columna: 'pagare', codigo: 'pagare_repetido', severidad: 'error', detalle: 'x', valor_original: null },
  ];
  api.selecciones = [seleccionGuardada()];
  return api;
}

for (const tema of ['light', 'dark'] as const) {
  test.describe(`tema ${tema === 'light' ? 'claro' : 'oscuro'}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((elegido) => {
        localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
      }, tema);
    });

    test('bienvenida', async ({ page }) => {
      await montarApi(page, apiConDatos());
      await page.goto('/');
      await expect(page.getByRole('link', { name: 'Abrir la consola de cargas' })).toBeVisible();
      await sinViolaciones(page);
    });

    test('consola de cargas', async ({ page }) => {
      await montarApi(page, apiConDatos());
      await page.goto('/cargas');
      await expect(page.getByRole('cell', { name: 'pagare_repetido' })).toBeVisible();
      await sinViolaciones(page);
    });

    test('selección de cartera con métricas, segmentos y productos', async ({ page }) => {
      await montarApi(page, apiConDatos());
      await page.goto('/cartera');
      await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva mayor saldo' });
      await page.getByRole('button', { name: 'Agregar indicador' }).click();
      await expect(page.locator('[data-solicitados]')).toHaveText('500');
      await expect(page.locator('.productos__tabla')).toBeVisible();
      await sinViolaciones(page);
    });

    test('cartera con el Segmento Financiero, su pista y las filas de fuera de rango', async ({ page }) => {
      await montarApi(page, apiConDatos());
      await page.goto('/cartera');
      await expect(page.locator('#segmento-hint')).toBeVisible();
      await expect(page.getByRole('rowheader', { name: 'Sin dato de días de atraso' })).toBeVisible();
      await sinViolaciones(page);
    });

    test('cartera con la tabla de productos y su Segmento Financiero', async ({ page }) => {
      await montarApi(page, apiConDatos());
      await page.goto('/cartera');
      await expect(page.getByRole('cell', { name: 'Más de 120 días' })).toBeVisible();
      await expect(page.getByRole('cell', { name: 'Sin dato de días de atraso' })).toBeVisible();
      await sinViolaciones(page);
    });

    test('cartera por defecto: Segmento Financiero y su pista nueva', async ({ page }) => {
      await montarApi(page, apiConDatos());
      await page.goto('/cartera');
      await expect(page.locator('#segmento-hint')).toContainText('no es el campo «Segmento financiero de la sábana»');
      await expect(page.getByLabel('Segmentar por').locator('option').nth(1)).toHaveText('Segmento Financiero');
      await sinViolaciones(page);
    });

    test('incidencias de una versión con la advertencia dias_atraso_no_cuadra', async ({ page }) => {
      await abrirIncidenciasConAdvertencia(page);
      await sinViolaciones(page);
    });

    test('configuración de MOWA MES, con el aviso de WhatsApp faltante', async ({ page }) => {
      const api = apiMowaMes();
      api.configuracion = { ...api.configuracion, whatsapp_contacto: null };
      await montarConfiguracion(page, api);
      await page.goto('/mowa-mes/configuracion');
      await expect(page.getByText('Falta WhatsApp').first()).toBeVisible();
      await sinViolaciones(page);
    });

    test('configuración de MOWA MES, con el Speech original en el editor y su aviso', async ({ page }) => {
      await montarConfiguracion(page, apiMowaMes());
      await page.goto('/mowa-mes/configuracion');
      await expect(page.getByText('Este es el Speech original: no se modifica.')).toBeVisible();
      await expect(page.locator('#mm-speech-v2 [data-segmento-botones] button')).toHaveCount(6);
      await sinViolaciones(page);
    });

    test('seguimiento de MOWA MES, con el aviso del límite excedido', async ({ page }) => {
      const api = apiMowaMes();
      api.consumo = (mes) => ({
        mes,
        limite: 2_500_000,
        cargados_mes: 2_600_000,
        esta_campana: 0,
        total: 2_600_000,
        disponible: -100_000,
        excedido: true,
      });
      await montarApiMowaMes(page, api);
      await page.goto('/mowa-mes/seguimiento');
      await expect(page.getByText('El mes superó el límite', { exact: false })).toBeVisible();
      await sinViolaciones(page);
    });

    test('seguimiento de MOWA MES, con un .csv elegido y el hint de los formatos del reporte', async ({ page }) => {
      await montarApiMowaMes(page, apiMowaMes());
      await page.goto('/mowa-mes/seguimiento');
      await page.getByLabel('Archivo del reporte').setInputFiles({
        name: 'REPORTE_SINTETICO.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from('id;estado;numero\n990000001;enviado;900000001\n'),
      });
      await expect(page.locator('[data-reporte-nombre]')).toHaveText('REPORTE_SINTETICO.csv');
      await expect(page.locator('#mm-reporte-hint')).toContainText('.csv');
      await sinViolaciones(page);
    });

    test('campaña de MOWA MES, con la previsualización y el aviso del límite excedido', async ({ page }) => {
      const api = apiMowaMes();
      api.respuestas.previsualizarCampana = [
        {
          estado: 200,
          cuerpo: previsualizacionCampanaSintetica(
            { fecha_corte: '2026-09-13', filtros: [], cantidad: 1000, tipo_carga: 'masiva', salida: 'numero_largo', herramientas: { keyword: false, respuesta_automatica: false, blacklist_indecopi: false, speech_optimizado: false }, programacion: 'hora_determinada', envios: ['2026-09-14T09:00:00-05:00'] },
            {
              limite: { mes: '2026-09', limite: 2_500_000, cargados_mes: 2_490_000, esta_campana: 982, total: 2_490_982, disponible: 9018, excedido: true },
            },
          ),
        },
      ];
      await montarApiMowaMes(page, api);
      await montarSeleccion(page);
      await page.goto('/mowa-mes/campana');
      await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 1000' });
      await expect(page.locator('[data-limite-excedido]')).toBeVisible();
      await sinViolaciones(page);
    });

    test('campaña de MOWA MES, con las tablas paginadas y el aviso de más exclusiones', async ({ page }) => {
      const api = apiMowaMes();
      api.respuestas.previsualizarCampana = [{ estado: 200, cuerpo: previaConTablasPaginadas() }];
      await montarApiMowaMes(page, api);
      await montarSeleccion(page);
      await page.goto('/mowa-mes/campana');
      await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 1000' });
      await expect(page.locator('[data-exclusiones-truncadas]')).toBeVisible();
      await expect(page.getByRole('group', { name: 'Paginación de la muestra' })).toBeVisible();
      await sinViolaciones(page);

      // Second page: the previous button on, the next one disabled.
      await page.getByRole('group', { name: 'Paginación de la muestra' }).getByRole('button', { name: 'Siguientes' }).click();
      await expect(page.locator('[data-muestra-pager] [data-page-range]')).toHaveText('11–20 de 20');
      await sinViolaciones(page);
    });

    test('configuración de MOWA MES, con el error de la plantilla y el de la tarifa', async ({ page }) => {
      const api = apiMowaMes();
      await montarApiMowaMes(page, api);
      await page.goto('/mowa-mes/configuracion');
      await expect(page.locator('[data-plantilla-ejemplo]')).toContainText('Nombre del primer archivo:');
      await sinViolaciones(page);

      await page.getByLabel('Nombre de los archivos').fill('carga_{banco}');
      await expect(page.locator('[data-plantilla-error]')).toContainText('No es una variable de la plantilla: {banco}');
      await sinViolaciones(page);

      await page.getByLabel('Nombre de los archivos').fill('carga_{campana}');
      await page.getByLabel('Tarifa por SMS (S/)').fill('abc');
      await page.getByRole('button', { name: 'Guardar plataforma' }).click();
      await expect(page.locator('[data-tarifa-error]')).toContainText('La tarifa debe ser un decimal');
      await sinViolaciones(page);
    });

    test('seguimiento de MOWA MES, con los estados del costo y el aviso de campañas sin tarifa', async ({ page }) => {
      const api = apiMowaMes();
      api.campanas = [
        campanaSintetica({ id: 3, descripcion: 'Campaña sintética 3' }),
        campanaSintetica({ id: 2, descripcion: 'Campaña sintética 2', costo_real: '0.0000', costo_real_estado: 'calculado' }),
        campanaSintetica({ id: 1, descripcion: 'Campaña sintética 1', ...SIN_TARIFA_GUARDADA }),
      ];
      api.consumo = (mes) => consumoSintetico(mes, { campanas_sin_tarifa: 2 });
      await montarApiMowaMes(page, api);
      await page.goto('/mowa-mes/seguimiento');
      await expect(page.locator('[data-costo-mes]')).toContainText('no incluye 2 campañas sin tarifa');
      await expect(page.getByText('Pendiente del reporte').first()).toBeVisible();
      await expect(page.getByText('No disponible').first()).toBeVisible();
      await sinViolaciones(page);

      // The campaign without a rate in the detail too: muted words with the reason.
      await page.getByRole('button', { name: 'Ver la campaña 1' }).click();
      await expect(page.getByRole('heading', { name: 'Campaña 1' })).toBeVisible();
      await sinViolaciones(page);
    });

    test('campaña de MOWA MES, con el nombre estimado, el costo y el error de la plantilla', async ({ page }) => {
      const api = apiMowaMes();
      await montarApiMowaMes(page, api);
      await montarSeleccion(page);
      await page.goto('/mowa-mes/campana');
      await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 1000' });
      await expect(page.locator('[data-nombre-primer-archivo]')).toContainText('[campana]');
      await expect(page.locator('[data-nombre-estimado]')).toBeVisible();
      await expect(page.locator('[data-cifras] .stat', { hasText: 'Costo estimado' })).toContainText('S/ 19.64');
      await sinViolaciones(page);

      await page.getByLabel('Nombre de los archivos').fill('carga_{banco}');
      await expect(page.locator('[data-plantilla-error]')).toContainText('{banco}');
      await sinViolaciones(page);
    });
  });
}

test('cartera: diálogo de guardar con error de nombre', async ({ page }) => {
  const api = apiConDatos();
  api.respuestasCrearSeleccion = [{ estado: 409, cuerpo: { detail: 'repetido' } }];
  await montarApi(page, api);
  await page.goto('/cartera');
  await page.getByRole('button', { name: 'Guardar como nueva' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Guardar la selección' });
  await dialogo.getByLabel('Nombre').fill('Repetido');
  await dialogo.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(dialogo.getByText('Ya existe una selección con ese nombre. Elige otro.')).toBeVisible();
  await sinViolaciones(page);
});

test('calendario: diálogo de excepción con error', async ({ page }) => {
  await montarApiSupervisionCalendario(page, apiSupervisionCalendario());
  await page.goto('/calendario');
  await page.getByRole('row', { name: /Año Nuevo/ }).getByRole('button', { name: /Retirar el feriado/ }).click();
  const dialogo = page.getByRole('dialog');
  await dialogo.getByRole('button', { name: 'Retirar feriado' }).click();
  await expect(dialogo.getByText('Escribe una descripción.')).toBeVisible();
  await sinViolaciones(page);
});

test('mowa-mes seguimiento: diálogo de reporte ya importado (409) con error', async ({ page }) => {
  const api = apiMowaMes();
  api.respuestas.importarReporte = [
    { estado: 409, cuerpo: { detail: 'Ya se importó el reporte de los ID campaña 990000001; confirma para reemplazarlo.' } },
  ];
  await montarApiMowaMes(page, api);
  await page.goto('/mowa-mes/seguimiento');
  await page.getByLabel('Archivo del reporte').setInputFiles({
    name: 'REPORTE_SINTETICO.xlsx',
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    buffer: Buffer.from('reporte sintetico de prueba'),
  });
  await page.getByRole('button', { name: 'Importar reporte' }).click();
  const dialogo = page.getByRole('dialog', { name: 'Este reporte ya estaba importado' });
  await expect(dialogo.getByText('Ya se importó el reporte de los ID campaña 990000001; confirma para reemplazarlo.')).toBeVisible();
  await sinViolaciones(page);
});

test('mowa-mes campaña: diálogo del límite mensual con error', async ({ page }) => {
  const api = apiMowaMes();
  api.respuestas.previsualizarCampana = [
    {
      estado: 200,
      cuerpo: previsualizacionCampanaSintetica(
        { fecha_corte: '2026-09-13', filtros: [], cantidad: 1000, tipo_carga: 'masiva', salida: 'numero_largo', herramientas: { keyword: false, respuesta_automatica: false, blacklist_indecopi: false, speech_optimizado: false }, programacion: 'hora_determinada', envios: ['2026-09-14T09:00:00-05:00'] },
        {
          limite: { mes: '2026-09', limite: 2_500_000, cargados_mes: 2_490_000, esta_campana: 982, total: 2_490_982, disponible: 9018, excedido: true },
        },
      ),
    },
  ];
  api.respuestas.crearCampana = [
    {
      estado: 409,
      cuerpo: { detail: 'La campana supera el limite mensual; confirma para continuar', codigo: 'limite_excedido' },
    },
  ];
  await montarApiMowaMes(page, api);
  await montarSeleccion(page);
  await page.goto('/mowa-mes/campana');
  await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 1000' });
  await page.getByRole('button', { name: 'Crear campaña' }).click();
  const dialogo = page.getByRole('dialog', { name: 'La campaña superaría el límite mensual' });
  await expect(dialogo.getByText('La campaña supera el límite mensual. Confirma para crearla igual.')).toBeVisible();
  await sinViolaciones(page);
});

test('cartera: selección que no aplica, con partes marcadas', async ({ page }) => {
  const api = apiConDatos();
  api.selecciones = [
    seleccionGuardada({
      filtros: ['campo_retirado:igual:x'],
      aplicable: false,
      problemas: [{ parte: 'filtro', expresion: 'campo_retirado:igual:x', detalle: 'El campo no existe' }],
    }),
  ];
  await montarApi(page, api);
  await page.goto('/cartera');
  await page.getByLabel('Selección guardada').selectOption({ index: 1 });
  await expect(page.getByRole('heading', { name: 'La selección tiene partes que no aplican.' })).toBeVisible();
  await sinViolaciones(page);
});

// The column builder, in the states where problems hide: an open row with its editor, the
// variants selector, a dialog, the problems summary and an old version opened to look at.
async function abrirColumnas(
  page: Page,
  versiones = 1,
  conOtra = false,
  ajustar?: (definicion: ReturnType<typeof definicionFalsa>) => void,
) {
  const definiciones = apiDefiniciones();
  const principal = definicionFalsa({ id: 1, nombre: 'SMS preventivo', versiones });
  ajustar?.(principal);
  definiciones.definiciones.push(principal);
  // A second one, so a name can be taken (the 409 of «Renombrar»).
  if (conOtra) definiciones.definiciones.push(definicionFalsa({ id: 2, nombre: 'WhatsApp cobranza' }));
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(definiciones)];
  await montarApi(page, base);
  await page.goto('/columnas');
  await page.getByLabel('Definición guardada').selectOption('1');
  await expect(page.getByLabel('Nombre de la columna 1')).toBeVisible();
  return definiciones;
}

for (const tema of ['light', 'dark'] as const) {
  test.describe(`columnas de carga, tema ${tema === 'light' ? 'claro' : 'oscuro'}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((elegido) => {
        localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
      }, tema);
    });

    test('la lista de columnas con su vista previa', async ({ page }) => {
      await abrirColumnas(page);
      await expect(page.locator('.cl-previa')).toBeVisible();
      await sinViolaciones(page);
    });

    test('una fila abierta con el editor de texto', async ({ page }) => {
      await abrirColumnas(page);
      await page.getByRole('button', { name: 'Editar mensaje' }).click();
      await expect(page.locator('#columna-editor')).toBeVisible();
      await sinViolaciones(page);
    });

    test('una columna de variable directa y el formato de una fecha', async ({ page }) => {
      await abrirColumnas(page);
      await page.getByLabel('Tipo de telefono').selectOption('fecha');
      await page.getByRole('button', { name: 'Editar telefono' }).click();
      await expect(page.locator('#columna-editor-directa')).toBeVisible();
      await sinViolaciones(page);
    });

    test('la segmentación y las variantes por segmento', async ({ page }) => {
      await abrirColumnas(page);
      await page.getByText('Segmentación', { exact: true }).click();
      await page.getByLabel('Segmentar las columnas').check();
      await page.getByRole('button', { name: 'Editar mensaje' }).click();
      await page.getByLabel('Variar por segmento').check();
      await expect(page.locator('#columna-editor [data-segmento-botones] button').first()).toBeVisible();
      await sinViolaciones(page);
    });

    test('el diálogo de confirmación al quitar una columna con contenido', async ({ page }) => {
      await abrirColumnas(page);
      await page.getByRole('button', { name: 'Quitar telefono' }).click();
      await expect(page.getByRole('dialog', { name: 'Quitar la columna' })).toBeVisible();
      await sinViolaciones(page);
    });

    test('el resumen de problemas tras un guardado rechazado', async ({ page }) => {
      await abrirColumnas(page);
      await page.getByRole('button', { name: 'Agregar columna' }).click();
      await page.getByRole('button', { name: 'Guardar' }).click();
      await expect(page.getByRole('alert').filter({ hasText: 'impide guardar' })).toBeVisible();
      await sinViolaciones(page);
    });

    test('el diálogo de renombrar, abierto y con el error de nombre repetido', async ({ page }) => {
      await abrirColumnas(page, 1, true);
      await page.locator('[data-renombrar]').click();
      await expect(page.getByRole('dialog', { name: /^Renombrar / })).toBeVisible();
      await sinViolaciones(page);

      await page.getByLabel('Nombre nuevo').fill('whatsapp cobranza');
      await page.getByRole('dialog').getByRole('button', { name: 'Renombrar', exact: true }).click();
      await expect(page.locator('[data-renombrar-error]')).toContainText('Ya hay una definición con ese nombre');
      // The button went from off to on: its colour transition runs even with reduced motion, and axe
      // would read it half way. Wait for every transition to finish, not for a fixed time.
      // A transition that is cancelled or replaced before it ends rejects `finished`; that is not a failure to wait for.
      await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined))));
      await sinViolaciones(page);
    });

    test('el aviso de una versión que segmenta sin el ajuste a la fecha de envío', async ({ page }) => {
      await abrirColumnas(page, 1, false, (definicion) => {
        definicion.versiones[0].contenido.segmentacion = {
          criterio: {
            tipo: 'calculado',
            variable_dias: 'dias_atraso',
            tabla: [{ clave: 'preventiva', etiqueta: 'Preventiva', desde: null, hasta: 0 }],
          },
          politica: 'excluir',
        };
      });
      await expect(page.locator('[data-sin-ajuste]')).toBeVisible();
      await sinViolaciones(page);
    });

    test('una versión antigua en solo lectura, con el aviso', async ({ page }) => {
      await abrirColumnas(page, 3);
      await page.getByLabel('Versión', { exact: true }).selectOption('2');
      await expect(page.getByText('Estás viendo la versión 2. La vigente es la 3.')).toBeVisible();
      await sinViolaciones(page);
    });
  });
}

test('columnas de carga a 360 px: el nombre con su botón «Renombrar» y el diálogo abierto', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await abrirColumnas(page, 1, true);
  await expect(page.locator('[data-renombrar]')).toBeVisible();
  await sinViolaciones(page);
  await page.locator('[data-renombrar]').click();
  await expect(page.getByRole('dialog', { name: /^Renombrar / })).toBeVisible();
  await sinViolaciones(page);
});

test('columnas de carga a 360 px: la fila abierta y las tablas se alcanzan con teclado', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await abrirColumnas(page);
  await page.getByRole('button', { name: 'Editar mensaje' }).click();
  await expect(page.locator('#columna-editor')).toBeVisible();
  await sinViolaciones(page);
});

// The speech of the MOWA MES configuration: the segment editor, the backend's problems per segment and a
// segment with no maximum length.
async function abrirSpeechV2(
  page: Page,
  ajustar?: (api: ReturnType<typeof apiMowaMes>, v2: ReturnType<typeof apiSpeechV2>) => void,
) {
  const api = apiMowaMes();
  const { v2 } = await montarConfiguracion(page, api);
  ajustar?.(api, v2);
  await page.goto('/mowa-mes/configuracion');
  await expect(page.locator('#mm-speech-v2 [data-segmento-botones] button')).toHaveCount(6);
  return { api, v2 };
}

for (const tema of ['light', 'dark'] as const) {
  test.describe(`speech v2 de MOWA MES, tema ${tema === 'light' ? 'claro' : 'oscuro'}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((elegido) => {
        localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
      }, tema);
    });

    test('una versión v2 guardada, con el editor por segmento y sus niveles', async ({ page }) => {
      await abrirSpeechV2(page, (api) => api.versiones.push(versionV2Sintetica(api.versiones[0])));
      await page.locator('#mm-version').selectOption({ label: 'Speech v2' });
      await expect(page.locator('#mm-speech-v2 [data-segmento-botones] button').nth(2)).toContainText('156');
      await sinViolaciones(page);
    });

    test('la línea de lo que GSM-7 borra', async ({ page }) => {
      await abrirSpeechV2(page, (api) => v2ConBorrados(api));
      await page.locator('#mm-version').selectOption({ label: 'Speech v2' });
      await page.locator('#mm-speech-v2 [data-segmento-botones] button').nth(0).click();
      await expect(page.locator('[data-borrados-v2]')).toBeVisible();
      await sinViolaciones(page);
    });

    test('un segmento sin máximo calculable, con su motivo', async ({ page }) => {
      await abrirSpeechV2(page, (api) => {
        const v = versionV2Sintetica(api.versiones[0]);
        v.expresiones.find((e) => e.segmento === '1_a_8')!.expresion = {
          nodos: [{ tipo: 'variable', nombre: 'titular', funciones: [], obligatoria: true }],
        };
        api.versiones.push(v);
      });
      await page.locator('#mm-version').selectOption({ label: 'Speech v2' });
      await expect(page.locator('#mm-speech-v2 [data-segmento-botones] button').nth(1)).toContainText('máximo');
      await sinViolaciones(page);
    });

    test('los problemas del backend por segmento tras un guardado rechazado', async ({ page }) => {
      const { v2 } = await abrirSpeechV2(page);
      v2.respuestasCrear = [
        {
          estado: 400,
          cuerpo: {
            detail: 'No se guarda',
            problemas: [
              { segmento: '9_a_30', campo: 'expresion', detalle: 'x', codigo: 'telefono_invalido', catalogo: 'mowa_mes', ubicacion: null },
            ],
          },
        },
      ];
      await page.locator('#mm-speech-v2 [data-segmento-botones] button').nth(2).click();
      await page.locator('#mm-speech-v2').getByRole('textbox').last().fill(', pague ya.');
      await expect(async () => {
        await page.locator('[data-speech-guardar]').click();
        await expect(page.locator('[data-speech-problemas-lista] li').first()).toBeVisible({ timeout: 1500 });
      }).toPass();
      await sinViolaciones(page);
    });
  });
}

test('speech v2 a 360 px: el editor por segmento se alcanza con teclado', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await abrirSpeechV2(page);
  await expect(page.locator('#mm-speech-v2')).toBeVisible();
  await sinViolaciones(page);
});

// A table wider than a phone scrolls sideways; its hidden columns must be
// reachable by keyboard (axe: scrollable-region-focusable, WCAG 2.1.1).
for (const ruta of ['/cargas', '/cartera'] as const) {
  test(`${ruta} a 360 px: las tablas que desbordan se alcanzan con teclado`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await montarApi(page, apiConDatos());
    await page.goto(ruta);
    if (ruta === '/cartera') {
      await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva mayor saldo' });
      await expect(page.locator('.productos__tabla')).toBeVisible();
    } else {
      await expect(page.getByRole('cell', { name: 'pagare_repetido' })).toBeVisible();
    }
    await sinViolaciones(page);
  });
}

test('cartera a 360 px: la tabla de productos con su Segmento Financiero, dentro de su caja', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await montarApi(page, apiConDatos());
  await page.goto('/cartera');
  await expect(page.getByRole('cell', { name: 'Más de 120 días' })).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await sinViolaciones(page);
});

test('cartera a 360 px: el Segmento Financiero con su pista y las filas de fuera de rango', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await montarApi(page, apiConDatos());
  await page.goto('/cartera');
  await expect(page.locator('#segmento-hint')).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'Más de 120 días' })).toBeAttached();
  await sinViolaciones(page);
});

test('cartera por defecto a 360 px: Segmento Financiero y su pista nueva', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await montarApi(page, apiConDatos());
  await page.goto('/cartera');
  await expect(page.locator('#segmento-hint')).toContainText('no es el campo «Segmento financiero de la sábana»');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await sinViolaciones(page);
});

test('incidencias con la advertencia dias_atraso_no_cuadra a 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await abrirIncidenciasConAdvertencia(page);
  await sinViolaciones(page);
});

// Hover and press are states axe never sees on a still page: the primary
// button must keep AA contrast while the pointer is on it and while pressed.
for (const tema of ['light', 'dark'] as const) {
  test(`botón primario con el mouse encima y presionado, tema ${tema === 'light' ? 'claro' : 'oscuro'}`, async ({ page }) => {
    await page.addInitScript((elegido) => {
      localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
    }, tema);
    await montarApi(page, apiConDatos());
    await page.goto('/cargas');
    const boton = page.locator('.btn--primary').first();
    await expect(boton).toBeVisible();

    await boton.hover();
    // Colour transitions run regardless of reduced motion; let them settle.
    await page.waitForTimeout(250);
    await sinViolaciones(page);

    await page.mouse.down();
    await page.waitForTimeout(250);
    await sinViolaciones(page);
    await page.mouse.up();
  });
}

// "Generar carga" (/generar-carga): the preview with its notices and problems, the options of a format,
// the notices after a download, a cancel and a refusal, and the table that overflows on a phone.
async function abrirGenerarCarga(
  page: Page,
  ajustar?: (cargas: ReturnType<typeof apiArchivosCarga>) => void,
) {
  const base = apiVacia();
  base.versiones = [version({ fecha_corte: '2026-09-10', vigente: true })];
  base.selecciones = [seleccionGuardada({ id: 1, nombre: 'Preventiva top 500', cantidad: 500 })];
  const definiciones = apiDefiniciones();
  definiciones.definiciones.push(definicionFalsa({ id: 7, nombre: 'SMS preventivo', versiones: 2 }));
  const cargas = apiArchivosCarga();
  ajustar?.(cargas);
  base.manejadores = [manejadorDefiniciones(definiciones), manejadorArchivosCarga(cargas)];
  await montarApi(page, base);
  await page.goto('/generar-carga');
  await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 500' });
  await page.getByLabel('Definición guardada').selectOption({ label: 'SMS preventivo' });
  await expect(page.locator('[data-previa-contenido]')).toBeVisible();
  return cargas;
}

const conProblemas = (cargas: ReturnType<typeof apiArchivosCarga>) => {
  cargas.disponibles = 300;
  cargas.segmentadas = [7];
  cargas.errores = [{ fila: 2, campo: 'mensaje', detalle: 'La variable titular está vacía' }];
  cargas.exclusiones = Array.from({ length: 6 }, (_, i) => ({
    fila: i + 1,
    pagare: `90000${String(i).padStart(2, '0')}`,
    codigo: 'sin_segmento' as const,
    detalle: 'El producto no cae en ningún segmento',
  }));
};

for (const tema of ['light', 'dark'] as const) {
  test.describe(`generar carga, tema ${tema === 'light' ? 'claro' : 'oscuro'}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((elegido) => {
        localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
      }, tema);
    });

    test('con la vista previa lista', async ({ page }) => {
      await abrirGenerarCarga(page);
      await sinViolaciones(page);
    });

    test('con avisos, problemas y un grupo abierto', async ({ page }) => {
      await abrirGenerarCarga(page, conProblemas);
      await expect(page.locator('[data-aviso-suficiencia]')).toBeVisible();
      await expect(page.locator('[data-aviso-exclusiones]')).toBeVisible();
      await page.getByRole('button', { name: 'Ver los 6' }).click();
      await expect(page.locator('.gc-problemas__lista li').first()).toBeVisible();
      await sinViolaciones(page);
    });

    test('con las opciones de un formato y «Personalizado» abierto', async ({ page }) => {
      await abrirGenerarCarga(page);
      await page.locator('[data-formatos]').getByRole('button', { name: 'CSV', exact: true }).click();
      await page.getByLabel('Delimitador', { exact: true }).selectOption({ label: 'Personalizado' });
      await expect(page.locator('#gc-op-delimitador-propio')).toBeVisible();
      await sinViolaciones(page);
    });

    test('con la fecha de envío rechazada: el error bajo el campo y el motivo junto al botón', async ({ page }) => {
      await abrirGenerarCarga(page);
      await page.getByLabel('Fecha de envío').fill('2026-09-01');
      await expect(page.locator('[data-envio-error]')).toContainText('es anterior a la fecha de corte');
      await sinViolaciones(page);
    });

    test('con la línea de la fecha de envío sobre la tabla', async ({ page }) => {
      await abrirGenerarCarga(page);
      await page.getByLabel('Fecha de envío').fill('2026-09-12');
      await expect(page.locator('[data-previa-envio]')).toContainText('2 días después del corte');
      await sinViolaciones(page);
    });

    test('con la cantidad inválida y el motivo junto al botón', async ({ page }) => {
      await abrirGenerarCarga(page);
      await page.getByLabel('Cantidad a generar').fill('0');
      await expect(page.locator('[data-cantidad-error]')).not.toBeEmpty();
      await sinViolaciones(page);
    });

    test('tras generar, tras cancelar y tras un rechazo', async ({ page }) => {
      const cargas = await abrirGenerarCarga(page);
      await Promise.all([page.waitForEvent('download'), page.locator('[data-generar]').click()]);
      await expect(page.locator('[data-resultado-exito]')).toBeVisible();
      await sinViolaciones(page);

      const { compuerta, liberar } = crearCompuerta();
      cargas.compuerta = compuerta;
      await page.locator('[data-generar]').click();
      await page.locator('[data-cancelar]').click();
      await expect(page.locator('[data-resultado-cancelado]')).toBeVisible();
      await sinViolaciones(page);
      liberar();

      cargas.compuerta = null;
      cargas.respuestas.generar = [{ estado: 404, cuerpo: { detail: 'No hay cartera', codigo: 'sin_version_vigente' } }];
      await page.locator('[data-generar]').click();
      await expect(page.locator('[data-resultado-error]')).toBeVisible();
      await sinViolaciones(page);
    });
  });
}

test('generar carga a 360 px: el campo de la fecha de envío y su error', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await abrirGenerarCarga(page);
  await page.getByLabel('Fecha de envío').fill('2026-09-01');
  await expect(page.locator('[data-envio-error]')).not.toBeEmpty();
  await sinViolaciones(page);
});

test('generar carga a 360 px: la tabla de la muestra y la de problemas se alcanzan con teclado', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await abrirGenerarCarga(page, conProblemas);
  await sinViolaciones(page);
});

// The upload dialog in two steps (T-MAP-F2): the file step, the column step with the reading options, the
// notice that asks before re-reading, a refusal under an option and the problems the 422 brings back.
async function abrirCargaEnDosPasos(page: Page, parcial: Partial<ApiFalsaCargaMapeada> = {}) {
  const api = apiVacia();
  const carga = conCargaMapeada(api, parcial);
  await montarApi(page, api);
  await page.goto('/cargas');
  await page.getByRole('button', { name: 'Subir sábana' }).click();
  await expect(page.getByRole('dialog', { name: 'Subir una sábana' })).toBeVisible();
  return { api, carga };
}

async function alSegundoPaso(page: Page) {
  await page.locator('#upload-file').setInputFiles(ARCHIVO_SINTETICO);
  await elegirParte(page);
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('button', { name: 'Confirmar y cargar' })).toBeVisible();
}

const VARIAS_HOJAS_Y_PARECIDOS = analisisSintetico(
  [
    columna(0, 'Pagare', 'coincide', 'pagare'),
    columna(1, 'Saldo Capital', 'parecido', 'saldo_capital_pendiente'),
    columna(2, 'Titular', 'coincide', 'titular'),
  ],
  { hojas: ['VENCIDA', 'MORA'], hoja: 'VENCIDA', detectados: ['hoja'] },
);

for (const tema of ['light', 'dark'] as const) {
  test.describe(`subir sábana en dos pasos, tema ${tema === 'light' ? 'claro' : 'oscuro'}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((elegido) => {
        localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
      }, tema);
    });

    test('paso 1: el archivo y la fecha de corte', async ({ page }) => {
      await abrirCargaEnDosPasos(page);
      await page.locator('#upload-file').setInputFiles(ARCHIVO_SINTETICO);
      await expect(page.locator('#upload-date')).toHaveValue('2026-09-10');
      await sinViolaciones(page);
    });

    test('paso 1: el rechazo de un archivo bajo el campo', async ({ page }) => {
      await abrirCargaEnDosPasos(page, { erroresBorrador: [codigoDeRechazo(400, 'archivo_vacio')] });
      await page.locator('#upload-file').setInputFiles(ARCHIVO_SINTETICO);
      await elegirParte(page);
      await page.getByRole('button', { name: 'Continuar' }).click();
      await expect(page.getByText('El archivo está vacío.')).toBeVisible();
      await sinViolaciones(page);
    });

    test('paso 2: las columnas por revisar, las hojas y el motivo de «Confirmar y cargar»', async ({ page }) => {
      await abrirCargaEnDosPasos(page, { analisis: VARIAS_HOJAS_Y_PARECIDOS });
      await alSegundoPaso(page);
      await expect(page.getByText('Revisa 1 columna para poder cargar.')).toBeVisible();
      await sinViolaciones(page);
    });

    test('paso 2: el aviso que pregunta antes de volver a leer y el rechazo de una hoja', async ({ page }) => {
      await abrirCargaEnDosPasos(page, { analisis: VARIAS_HOJAS_Y_PARECIDOS });
      await alSegundoPaso(page);
      await page.getByRole('button', { name: 'Aceptar sugerencias (1)' }).click();
      await page.getByLabel('Hoja').selectOption('MORA');
      await expect(page.locator('[data-reanalizar]')).toBeVisible();
      await sinViolaciones(page);
    });

    test('paso 2: un CSV con separador y codificación', async ({ page }) => {
      const csv = analisisSintetico([columna(0, 'Pagare', 'coincide', 'pagare')], {
        formato: 'csv', hojas: ['datos'], hoja: 'datos', separador: ';', codificacion: 'utf-8', detectados: ['separador', 'codificacion'],
      });
      await abrirCargaEnDosPasos(page, { analisis: csv });
      await alSegundoPaso(page);
      await expect(page.getByLabel('Separador')).toBeVisible();
      await sinViolaciones(page);
    });

    test('paso 2: el aviso de archivo idéntico, antes de registrar', async ({ page }) => {
      await abrirConArchivoIdentico(page);
      await expect(page.getByRole('dialog', { name: 'Este archivo ya está registrado' })).toBeVisible();
      await sinViolaciones(page);
    });
  });
}

// V-6: the file is identical to versions of its date, one current and one failed; the dialog opens over the upload's.
async function abrirConArchivoIdentico(page: Page) {
  const identicas = [
    versionIdentica({ id: 7, version: 1, vigente: true }),
    versionIdentica({ id: 8, version: 2, estado: 'fallida', nombre_archivo: 'sabana_sintetica_con_un_nombre_muy_largo_para_partirse_a_360_px_2026_09_10.xlsb' }),
  ];
  await abrirCargaEnDosPasos(page, { respuestasConfirmar: [archivoIdentico('2026-09-10', identicas)] });
  await alSegundoPaso(page);
  await page.getByRole('button', { name: 'Confirmar y cargar' }).click();
}

test('subir sábana a 360 px: el aviso de archivo idéntico cabe y se alcanza con teclado', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await abrirConArchivoIdentico(page);
  const aviso = page.getByRole('dialog', { name: 'Este archivo ya está registrado' });
  await expect(aviso).toBeVisible();

  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(desborde).toBeLessThanOrEqual(0);
  await expect(aviso.getByRole('button', { name: 'No registrar' })).toBeFocused();
  await aviso.getByRole('button', { name: 'Registrar de todas formas' }).focus();
  await expect(aviso.getByRole('button', { name: 'Registrar de todas formas' })).toBeInViewport();
  await sinViolaciones(page);
});

test('subir sábana a 360 px: el paso 2 cabe y la acción se alcanza con teclado', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await abrirCargaEnDosPasos(page, { analisis: VARIAS_HOJAS_Y_PARECIDOS });
  await alSegundoPaso(page);

  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(desborde).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Aceptar sugerencias (1)' }).click();
  const confirmar = page.getByRole('button', { name: 'Confirmar y cargar' });
  await expect(confirmar).toBeEnabled();
  await confirmar.focus();
  await expect(confirmar).toBeFocused();
  await expect(confirmar).toBeInViewport();
  await sinViolaciones(page);
});

// ---- Default supervisors and working-day calendar: their own screens (T-MM-C10, L-F7) ------------------

for (const tema of ['light', 'dark'] as const) {
  test.describe(`supervisores y calendario, tema ${tema === 'light' ? 'claro' : 'oscuro'}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript((elegido) => {
        localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
      }, tema);
    });

    test('supervisores, con la lista guardada', async ({ page }) => {
      await montarApiSupervisionCalendario(page, apiSupervisionCalendario());
      await page.goto('/supervisores');
      await expect(page.getByLabel('Número del supervisor 1')).toBeVisible();
      await sinViolaciones(page);
    });

    test('supervisores, con un cambio sin guardar y un campo señalado', async ({ page }) => {
      await montarApiSupervisionCalendario(page, apiSupervisionCalendario());
      await page.goto('/supervisores');
      await page.getByRole('button', { name: 'Agregar supervisor' }).click();
      await page.getByRole('button', { name: 'Guardar supervisores' }).click();
      await expect(page.getByText('El supervisor 3 no tiene número.')).toBeVisible();
      await sinViolaciones(page);
    });

    test('supervisores, sin ninguno guardado: el aviso de que no se podrá crear una campaña', async ({ page }) => {
      const api = apiSupervisionCalendario();
      api.supervision = { procedencias: ['Procedencia A'], supervisores: [] };
      await montarApiSupervisionCalendario(page, api);
      await page.goto('/supervisores');
      await expect(page.getByText('Sin supervisores no se puede crear ninguna campaña.', { exact: false })).toBeVisible();
      await sinViolaciones(page);
    });

    test('calendario, con feriados, un día agregado y uno retirado', async ({ page }) => {
      await montarApiSupervisionCalendario(page, apiSupervisionCalendario());
      await page.goto('/calendario');
      await expect(page.getByText('Retirado este año')).toBeVisible();
      await sinViolaciones(page);
    });

    test('calendario, con el diálogo de una excepción abierto', async ({ page }) => {
      await montarApiSupervisionCalendario(page, apiSupervisionCalendario());
      await page.goto('/calendario');
      await page.getByRole('button', { name: 'Agregar día no laborable' }).click();
      await expect(page.getByRole('dialog', { name: 'Agregar un día no laborable' })).toBeVisible();
      await sinViolaciones(page);
    });

    test('configuración de MOWA MES, con el aviso de las pantallas nuevas', async ({ page }) => {
      await montarConfiguracion(page, apiMowaMes());
      await page.goto('/mowa-mes/configuracion');
      await expect(page.locator('[data-pantallas-nuevas]')).toBeVisible();
      await expect(page.locator('#mm-speech-v2 [data-segmento-botones] button')).toHaveCount(6);
      await sinViolaciones(page);
    });
  });
}

test('supervisores y calendario a 360 px: caben sin desplazar la página de lado y sin violaciones', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await montarApiSupervisionCalendario(page, apiSupervisionCalendario());

  for (const [ruta, visible] of [
    ['/supervisores', () => page.getByLabel('Número del supervisor 1')],
    ['/calendario', () => page.getByText('Retirado este año')],
  ] as const) {
    await page.goto(ruta);
    await expect(visible()).toBeVisible();
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(desborde, ruta).toBeLessThanOrEqual(0);
    await sinViolaciones(page);
  }
});

// ---- The headers that changed (V-9, T-NUC-F4): the V-4 notice with its detail and the summary's block ---

for (const tema of ['light', 'dark'] as const) {
  for (const ancho of [1280, 360] as const) {
    test.describe(`cabeceras que cambiaron, tema ${tema === 'light' ? 'claro' : 'oscuro'} a ${ancho} px`, () => {
      test.beforeEach(async ({ page }) => {
        await page.addInitScript((elegido) => {
          localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
        }, tema);
        await page.setViewportSize({ width: ancho, height: ancho === 360 ? 800 : 900 });
      });

      test('el diálogo V-4 con el detalle bajo el aviso de formato', async ({ page }) => {
        const { api, vigente, nueva } = apiConSubidaDeCabeceras({ [ID_NUEVA]: TRES_GRUPOS });
        await subirHastaLaPregunta(page, api, vigente, nueva);
        await expect(page.locator('dialog[data-dialog="vigente"] [data-vigente-format]')).toContainText('Renombradas (1)');
        await sinViolaciones(page);
      });

      test('el diálogo V-4 cuando solo cambió el orden', async ({ page }) => {
        const { api, vigente, nueva } = apiConSubidaDeCabeceras({ [ID_NUEVA]: SOLO_ORDEN });
        await subirHastaLaPregunta(page, api, vigente, nueva);
        await expect(page.locator('dialog[data-dialog="vigente"] [data-vigente-format]')).toContainText('en otro orden');
        await sinViolaciones(page);
      });

      test('el resumen con las dos comparaciones, una sin cambios', async ({ page }) => {
        await montarApi(page, apiConTresVersiones({ [ID_NUEVA]: DOS_COMPARACIONES }));
        await page.goto('/cargas');
        await page.locator('li.version', { hasText: 'Versión 2' }).getByRole('button', { name: 'Ver esta versión', exact: true }).click();
        await expect(page.getByRole('heading', { level: 3, name: 'Cabeceras', exact: true })).toBeVisible();
        await sinViolaciones(page);
      });

      test('el resumen cuando no se pudieron cargar las cabeceras', async ({ page }) => {
        const api = apiConTresVersiones({});
        api.manejadores = [
          async (route, ruta) => {
            if (!ruta.endsWith('/cabeceras')) return false;
            await route.fulfill({ status: 500, contentType: 'application/json', body: '{"detail":"fallo de prueba"}' });
            return true;
          },
        ];
        await montarApi(page, api);
        await page.goto('/cargas');
        await expect(page.getByText('No se pudieron cargar las cabeceras de esta versión.', { exact: true })).toBeVisible();
        await sinViolaciones(page);
      });

      test('el resumen de una versión fallida con huella: el motivo y el bloque de cabeceras', async ({ page }) => {
        const api = apiConTresVersiones({});
        api.versiones = [
          version({ id: 9, version: 2, vigente: false, estado: 'fallida', motivo_fallo: 'Falta la columna Pagare', huella_formato: 'cccc3333' }),
          version({ id: 7, version: 1, vigente: true }),
        ];
        api.manejadores = [
          manejadorDeCabeceras({
            9: { frente_dia: comparacionFalsa(7, '2026-09-10', { quitadas: ['Pagare'] }), frente_anterior: null },
          }),
        ];
        await montarApi(page, api);
        await page.goto('/cargas');
        await page.locator('.version__pick').nth(0).click();
        await expect(page.locator('[data-summary]')).toContainText('Falta la columna Pagare');
        await expect(page.getByRole('heading', { level: 3, name: 'Cabeceras', exact: true })).toBeVisible();
        await sinViolaciones(page);
      });
    });
  }
}

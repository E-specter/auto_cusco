/**
 * Aceptación de T-WM-F5, grupo B, criterio B-8 con axe (docs/modulos/whatsmkt/cortes/T-WM-F5.md): sin violaciones en claro, oscuro y a 360 px,
 * en los estados que pide el corte: el editor con una píldora pendiente y su aviso, el panel de una compuesta, el editor con la sexta, la vista
 * previa con una pendiente (su línea de debajo, fuera del editor: se pasa el segmento entero) y la confirmación de salida a Columnas de carga
 * (`dialog[open]`, en el mismo estado del enlace de la compuesta). El axe de los demás estados se pasa al editor del mensaje (`#wm-msg-segmento-editor`);
 * lo de fuera (la lista de mensajes, el menú) ya lo cubre `accesibilidad.spec.ts`.
 *
 * Mismo escenario que `whatsmkt-macros-editor-aceptacion.spec.ts` (la definición de cuatro columnas y el mensaje «Vencimiento y cuota»).
 * Las reglas son las de `accesibilidad.spec.ts`. Los valores son inventados.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiWhatsmkt, montarApiWhatsmkt } from './api-falsa-whatsmkt';
import { mensajeFalso, mensajesFalsos, montarMensajesWhatsmkt } from './api-falsa-whatsmkt-mensajes';
import { columnasDeEscenario, DEFINICION_ID, MENSAJE_ID, NOMBRE_MENSAJE, SEGUNDO_MENSAJE_ID } from './api-apoyo-macros-editor-aceptacion';

const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const TEMAS = ['light', 'dark'] as const;
const ETIQUETA_TEMA: Record<(typeof TEMAS)[number], string> = { light: 'claro', dark: 'oscuro' };
const ANCHO_MOVIL = 360;
const ANCHO_ESCRITORIO = 1280;
const ALTO_MOVIL = 640;
const CUATRO = 4;
const TEXTO = 'Vence [$MACRO2$] · cuota [$MACRO3$] · [$MACRO1$] · [$MACRO4$]';
const ETIQUETA_TELEFONO = 'Teléfono';
const ETIQUETA_REGION = 'Región';
const SEIS = 6;

const editorSeg = (page: Page) => page.locator('#wm-msg-segmento-editor');
const piezas = (page: Page) => editorSeg(page).locator('[data-linea] [data-pieza]');
const insignias = (page: Page) => editorSeg(page).locator('[data-insignia]');
const segmentos = (page: Page) => page.locator('#wm-mensajes-segmento');

/** Monta la configuración con el escenario, con el tema y el ancho pedidos, y espera a que el editor tenga sus cuatro insignias. */
async function abrir(page: Page, tema: (typeof TEMAS)[number], ancho: number): Promise<void> {
  await page.addInitScript((elegido) => {
    localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
  }, tema);
  await page.setViewportSize({ width: ancho, height: ALTO_MOVIL });
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = DEFINICION_ID;
  api.segmentos[0].texto_guardado_id = MENSAJE_ID;
  api.segmentos[1].texto_guardado_id = SEGUNDO_MENSAJE_ID;
  const mensajes = mensajesFalsos();
  mensajes.definicion.columnas = columnasDeEscenario();
  mensajes.textos.textos.push(mensajeFalso(MENSAJE_ID, NOMBRE_MENSAJE, [TEXTO]));
  await montarApiWhatsmkt(page, api);
  await montarMensajesWhatsmkt(page, mensajes, api);
  await page.goto('/whatsmkt/configuracion');
  await expect(segmentos(page)).toHaveAttribute('data-montado', 'true');
  await expect(insignias(page), 'las cuatro insignias del escenario').toHaveCount(CUATRO);
}

/** Inserta una variable al final del texto, por su etiqueta, y espera a que haya `cuantas` píldoras. */
async function insertarAlFinal(page: Page, busqueda: string, cuantas: number): Promise<void> {
  await editorSeg(page).locator('[data-tramo]').last().click();
  await page.keyboard.type(` [@${busqueda}`);
  await page.keyboard.press('Enter');
  await expect(piezas(page)).toHaveCount(cuantas);
}

/** Analiza `incluir` con las reglas de WCAG 2 A y AA, y devuelve las violaciones en una línea cada una. */
async function violaciones(page: Page, incluir: string): Promise<string[]> {
  const resultado = await new AxeBuilder({ page }).include(incluir).withTags(REGLAS).analyze();
  return resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

/** El editor del mensaje, salvo que el estado pida el segmento entero (con la vista previa, que va fuera del editor). */
const EDITOR = '#wm-msg-segmento-editor';
const SEGMENTO = '#wm-mensajes-segmento';
const DIALOGO_ABIERTO = 'dialog[open]';

const ESTADOS = [
  {
    nombre: 'el editor con una píldora pendiente y su aviso',
    incluir: EDITOR,
    preparar: async (page: Page) => {
      await insertarAlFinal(page, ETIQUETA_TELEFONO, CUATRO + 1);
    },
  },
  {
    nombre: 'el panel de una compuesta',
    incluir: EDITOR,
    preparar: async (page: Page) => {
      await piezas(page).filter({ hasText: 'Pago mínimo' }).click();
    },
  },
  {
    nombre: 'el editor con la sexta macro',
    incluir: EDITOR,
    preparar: async (page: Page) => {
      await insertarAlFinal(page, ETIQUETA_TELEFONO, CUATRO + 1);
      await insertarAlFinal(page, ETIQUETA_REGION, SEIS);
    },
  },
  {
    nombre: 'la vista previa con una pendiente y su línea de debajo',
    incluir: SEGMENTO,
    preparar: async (page: Page) => {
      await insertarAlFinal(page, ETIQUETA_TELEFONO, CUATRO + 1);
    },
  },
  {
    nombre: 'la confirmación de salida a Columnas de carga',
    incluir: DIALOGO_ABIERTO,
    preparar: async (page: Page) => {
      await insertarAlFinal(page, ETIQUETA_TELEFONO, CUATRO + 1);
      await piezas(page).filter({ hasText: 'Pago mínimo' }).click();
      await editorSeg(page).getByRole('link', { name: 'Editar en Columnas de carga', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Hay cambios sin guardar', exact: true })).toBeVisible();
    },
  },
];

const COMBINACIONES = TEMAS.flatMap((tema) => ESTADOS.map((estado) => ({ tema, estado })));

COMBINACIONES.forEach(({ tema, estado }) => {
  test(`B-8 axe sin violaciones: ${estado.nombre}, tema ${ETIQUETA_TEMA[tema]}, escritorio`, async ({ page }) => {
    await abrir(page, tema, ANCHO_ESCRITORIO);
    await estado.preparar(page);
    expect(await violaciones(page, estado.incluir), `violaciones en ${estado.nombre}, tema ${ETIQUETA_TEMA[tema]}`).toEqual([]);
  });

  test(`B-8 axe sin violaciones: ${estado.nombre}, tema ${ETIQUETA_TEMA[tema]}, 360 px`, async ({ page }) => {
    await abrir(page, tema, ANCHO_MOVIL);
    await estado.preparar(page);
    expect(await violaciones(page, estado.incluir), `violaciones en ${estado.nombre}, tema ${ETIQUETA_TEMA[tema]}, a 360 px`).toEqual([]);
  });
});

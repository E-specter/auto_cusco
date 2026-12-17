/**
 * Aceptación de T-WM-F6 (docs/modulos/whatsmkt/cortes/T-WM-F6.md, criterios 1 a 14; el 15 es un arreglo del dev y no tiene prueba aquí):
 * el bloque «Macros de …» del panel de la definición por defecto, qué mensajes usa cada macro, y la píldora que conserva su nombre
 * después del 409 sin definición (§17.7).
 *
 * Contra la API falsa del dev (`api-falsa-whatsmkt.ts` y `api-falsa-whatsmkt-mensajes.ts`) y el apoyo de este corte
 * (`api-apoyo-uso-macros-aceptacion.ts`): el `GET /whatsmkt/mensajes/uso-macros` se responde desde los mensajes de la falsa, así que los
 * guardados y las deshabilitaciones se reflejan en la siguiente lectura. Ningún criterio se comprueba con una espera fija: el bloque se
 * espera por su contenido o por el contador de lecturas del `GET`.
 *
 * Los textos son inventados y los teléfonos, 900000xxx.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

import type { TextoFalso } from './api-falsa-textos-guardados';
import { montarDefinicion, montarUsoMacros, type ColumnaDePrueba, type UsoMacrosFalso } from './api-apoyo-uso-macros-aceptacion';
import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { mensajeFalso, mensajesFalsos, montarMensajesWhatsmkt, type MensajesFalsos } from './api-falsa-whatsmkt-mensajes';
import type { ColumnaFalsa } from './macros-falsas';

// Números y textos sueltos con nombre, para no escribir literales en las pruebas.
const NINGUNA = 0;
const UNA = 1;
const TOLERANCIA_PX = 1;
const ANCHO_ESCRITORIO = 1280;
const ANCHO_MOVIL = 360;
const ALTO = 900;
const ESTADO_ERROR = 500;
const ID_DEFINICION_DEFECTO = 11;
const ID_DEFINICION_CON_APELLIDO = 12;
const VERSION_DEFINICION = 3;
const FECHA_DESHABILITADO = '2026-10-01T09:00:00-05:00';
const REGLAS_AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const RUTA_CONFIGURACION = '/whatsmkt/configuracion';

// Los títulos y las filas que la prueba espera, en el idioma de cada criterio.
const NOMBRE_DEFINICION = 'Contactos WhatsMKT';
const NOMBRE_CON_APELLIDO = 'Contactos WhatsMKT con apellido';
const TITULO_ES = 'Macros de «Contactos WhatsMKT»';
const TITULO_EN = 'Macros of “Contactos WhatsMKT”';
const TITULO_CON_APELLIDO_ES = 'Macros de «Contactos WhatsMKT con apellido»';
const NINGUNO_ES = 'Ningún mensaje la usa. Puedes borrarla en Columnas de carga si eso no cambia el número de una que sí se usa.';
const NOMBRE_LARGO = 'PreventivoConUnNombreMuyLargoSinEspaciosParaVerQueSeParteEnLaFila';

// La definición del ejemplo base de la §17.8: titular (MACRO1), vencimiento (MACRO2) y cuota (MACRO3).
const COLUMNAS_BASE: ColumnaDePrueba[] = [
  { etiqueta: 'Nombres del titular', variable: 'titular' },
  { etiqueta: 'Fecha de vencimiento', variable: 'fecha_vencimiento_cuota' },
  { etiqueta: 'Monto de la cuota', variable: 'monto_cuota' },
];
// La otra definición del criterio 10: las mismas variables con otras etiquetas, para ver que el bloque pasa a ella.
const COLUMNAS_CON_APELLIDO: ColumnaDePrueba[] = [
  { etiqueta: 'Nombres y apellidos', variable: 'titular' },
  { etiqueta: 'Vencimiento', variable: 'fecha_vencimiento_cuota' },
  { etiqueta: 'Cuota', variable: 'monto_cuota' },
];

// ---- Escenario ----------------------------------------------------------------------------------------------

/** El ejemplo base: «Preventivo» usa MACRO1 y MACRO3; «Tramo 1 a 8», deshabilitado, usa MACRO1; MACRO2 no la usa nadie. */
function textosBase(nombrePreventivo = 'Preventivo'): TextoFalso[] {
  return [
    mensajeFalso(101, nombrePreventivo, ['Hola [$MACRO1$], tu cuota de [$MACRO3$] vence. INFO por [whatsapp]']),
    mensajeFalso(102, 'Tramo 1 a 8', ['Hola [$MACRO1$], ponte al día. INFO por [whatsapp]'], { deshabilitado_en: FECHA_DESHABILITADO }),
  ];
}

function columnasFalsas(columnas: ColumnaDePrueba[]): ColumnaFalsa[] {
  return columnas.map((columna) => ({ etiqueta: columna.etiqueta, pieza: columna.variable ? { nombre: columna.variable, funciones: [] } : null }));
}

interface Opciones {
  api?: ApiFalsaWhatsmkt;
  textos?: TextoFalso[];
  columnas?: ColumnaDePrueba[];
  /** El control del `GET`, antes de la primera lectura: filas extra, o un fallo. */
  uso?: Partial<UsoMacrosFalso>;
  /** Definiciones de otro id que la página pueda leer, con sus propias columnas. */
  definiciones?: Array<{ id: number; nombre: string; columnas: ColumnaDePrueba[] }>;
}

/** La configuración con la definición por defecto y el mensaje que cada rango usa (el de «Preventivo» en el primero). */
function apiConfigurada(): ApiFalsaWhatsmkt {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = ID_DEFINICION_DEFECTO;
  api.segmentos[0].texto_guardado_id = 101;
  api.segmentos[1].texto_guardado_id = 102;
  return api;
}

function mensajesDelEscenario(opciones: Opciones): MensajesFalsos {
  const mensajes = mensajesFalsos();
  mensajes.textos.textos = opciones.textos ?? textosBase();
  mensajes.definicion = { version: VERSION_DEFINICION, nombre: NOMBRE_DEFINICION, columnas: columnasFalsas(opciones.columnas ?? COLUMNAS_BASE) };
  return mensajes;
}

/**
 * Abre la configuración. El orden importa: las falsas del dev primero y después las de este corte, porque Playwright atiende primero
 * la última ruta registrada.
 */
async function abrir(page: Page, opciones: Opciones = {}): Promise<{ api: ApiFalsaWhatsmkt; mensajes: MensajesFalsos; uso: UsoMacrosFalso }> {
  const api = opciones.api ?? apiConfigurada();
  const mensajes = mensajesDelEscenario(opciones);
  await montarApiWhatsmkt(page, api);
  await montarMensajesWhatsmkt(page, mensajes, api);
  for (const definicion of opciones.definiciones ?? []) await montarDefinicion(page, definicion.id, definicion.nombre, definicion.columnas);
  const uso = await montarUsoMacros(page, mensajes, opciones.uso);
  await page.goto(RUTA_CONFIGURACION);
  await expect(page.locator('[data-contenido]')).toBeVisible();
  await expect(segmentos(page)).toHaveAttribute('data-montado', 'true');
  return { api, mensajes, uso };
}

async function preferencias(page: Page, tema: 'light' | 'dark', idioma: 'es' | 'en'): Promise<void> {
  await page.addInitScript(
    ({ theme, language }) => localStorage.setItem('app:appearance', JSON.stringify({ theme, language })),
    { theme: tema, language: idioma },
  );
}

// ---- Localizadores ------------------------------------------------------------------------------------------

const segmentos = (page: Page) => page.locator('#wm-mensajes-segmento');
const editorSeg = (page: Page) => page.locator('#wm-msg-segmento-editor');
const pildora = (page: Page, nombre: string | RegExp) => editorSeg(page).locator('[data-linea]').getByRole('button', { name: nombre });
const guardar = (page: Page) => segmentos(page).locator('[data-textos-guardar]');
const dialogo = (page: Page) => page.locator('dialog[data-guardado-resumen]');
const botonGuardarDelDialogo = (page: Page) => dialogo(page).getByRole('button', { name: 'Guardar', exact: true });
const vistaDelCliente = (page: Page) => segmentos(page).locator('.wm-vista__texto');
// El panel de la definición por defecto, con su bloque (`[data-uso-macros]`), y el bloque entero por su contenido.
const panelDeLaDefinicion = (page: Page) => page.locator('section[aria-labelledby="wm-definicion-title"]');
const bloque = (page: Page) => panelDeLaDefinicion(page).locator('[data-uso-macros]');
const tituloDelBloque = (page: Page, titulo: string) => page.getByRole('heading', { level: 3, name: titulo, exact: true });
const listaDelBloque = (page: Page, titulo: string) => page.getByRole('list', { name: titulo, exact: true });
const filasDe = (page: Page, titulo: string) => listaDelBloque(page, titulo).getByRole('listitem');
const pistaDe = (fila: Locator) => fila.locator('.field__hint');

/** Espera a que no quede red en vuelo: el `GET` de después de un guardado llega después de la acción que lo causó. */
const esperarRed = (page: Page): Promise<void> => page.waitForLoadState('networkidle');

/** Una marca en la ventana: si sigue después de una acción, la página no se recargó. */
const marcar = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { marca?: string }).marca = 'viva';
  });
const marcaSigue = (page: Page) => page.evaluate(() => (window as unknown as { marca?: string }).marca);

/** Escribe una pastilla de la cartera al final del texto, y espera a que el editor la cree. */
async function insertarPildora(page: Page, etiqueta: string): Promise<void> {
  await editorSeg(page).locator('[data-tramo]').last().click();
  await page.keyboard.type(` [@${etiqueta}`);
  await page.keyboard.press('Enter');
  await expect(pildora(page, etiqueta)).toBeVisible();
}

/** Axe con las reglas WCAG 2.1 A y AA, sobre toda la página: el bloque del ejemplo base va dentro. */
async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS_AXE).analyze();
  const resumen = resultado.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, 160)} → ${(n.failureSummary ?? '').replace(/\s+/g, ' ')}`).join(' | ')}`,
  );
  expect(resumen).toEqual([]);
}

// Los criterios de contraste y animación se miden con todo en su estado final.
test.use({ reducedMotion: 'reduce' });

test.describe('el bloque con el ejemplo base (criterios 1 a 5)', () => {
  test('1. el panel de la definición por defecto muestra el título y tres filas, en el orden de la definición', async ({ page }) => {
    await abrir(page);

    await expect(bloque(page)).toBeVisible();
    await expect(tituloDelBloque(page, TITULO_ES)).toBeVisible();
    const filas = filasDe(page, TITULO_ES);
    await expect(filas).toHaveCount(3);
    await expect(filas.nth(0)).toContainText('MACRO1 · Nombres del titular');
    await expect(filas.nth(1)).toContainText('MACRO2 · Fecha de vencimiento');
    await expect(filas.nth(2)).toContainText('MACRO3 · Monto de la cuota');
  });

  test('2. quién usa cada macro: MACRO1 la usan «Preventivo» y el deshabilitado; MACRO3, solo «Preventivo»', async ({ page }) => {
    await abrir(page);

    const filas = filasDe(page, TITULO_ES);
    await expect(pistaDe(filas.nth(0))).toHaveText('La usan: «Preventivo» y «Tramo 1 a 8» (deshabilitado).');
    await expect(pistaDe(filas.nth(2))).toHaveText('La usan: «Preventivo».');
  });

  test('3. la fila de MACRO2, que nadie usa, dice el texto de «ninguno»', async ({ page }) => {
    await abrir(page);

    await expect(pistaDe(filasDe(page, TITULO_ES).nth(1))).toHaveText(NINGUNO_ES);
  });

  test('4. en inglés, la fila de MACRO1 une los dos mensajes con «and» y marca el deshabilitado con «(disabled)»', async ({ page }) => {
    await preferencias(page, 'light', 'en');
    await abrir(page);

    await expect(tituloDelBloque(page, TITULO_EN)).toBeVisible();
    const fila = filasDe(page, TITULO_EN).nth(0);
    await expect(fila).toContainText('MACRO1 · Nombres del titular');
    await expect(pistaDe(fila)).toHaveText('Used by: “Preventivo” and “Tramo 1 a 8” (disabled).');
  });

  test('5. un n sin columna no da fila: las tres de siempre no cambian', async ({ page }) => {
    await abrir(page, { uso: { sumar: [{ n: 7, mensajes: [{ id: 103, nombre: 'Aviso sin columna', deshabilitado: false }] }] } });

    const filas = filasDe(page, TITULO_ES);
    await expect(filas).toHaveCount(3);
    await expect(filas.nth(0)).toContainText('MACRO1 · Nombres del titular');
    await expect(pistaDe(filas.nth(0))).toHaveText('La usan: «Preventivo» y «Tramo 1 a 8» (deshabilitado).');
    await expect(pistaDe(filas.nth(2))).toHaveText('La usan: «Preventivo».');
    await expect(bloque(page)).not.toContainText('MACRO7');
    await expect(bloque(page)).not.toContainText('Aviso sin columna');
  });
});

test.describe('sin definición por defecto (criterio 6)', () => {
  test('6. el bloque no se muestra y la página no pide el GET', async ({ page }) => {
    const api = apiConfigurada();
    api.configuracion.definicion_defecto_id = null;
    const { uso } = await abrir(page, { api });

    await esperarRed(page);
    await expect(bloque(page)).toBeHidden();
    await expect(page.getByText(NINGUNO_ES)).toHaveCount(NINGUNA);
    expect(uso.lecturas).toBe(NINGUNA);
  });
});

test.describe('filas sin etiqueta (criterio 7)', () => {
  test('7. una columna reusable sin etiqueta se nombra con su pieza; una compuesta, solo con su marcador', async ({ page }) => {
    await abrir(page, {
      columnas: [
        { etiqueta: 'Nombres del titular', variable: 'titular' },
        { etiqueta: null, variable: 'monto_cuota' },
        { etiqueta: null, variable: null },
      ],
    });

    const filas = filasDe(page, TITULO_ES);
    await expect(filas).toHaveCount(3);
    await expect(filas.nth(1)).toContainText('MACRO2 · Monto de la cuota');
    await expect(filas.nth(2)).toContainText('MACRO3');
    await expect(filas.nth(2)).not.toContainText('MACRO3 ·');
    await expect(pistaDe(filas.nth(2))).toHaveText('La usan: «Preventivo».');
  });
});

test.describe('los cambios se reflejan sin recargar (criterios 8 a 10)', () => {
  test('8. guardar un mensaje con una columna nueva suma su fila, marcada como usada por ese mensaje, sin recargar', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await expect(filasDe(page, TITULO_ES)).toHaveCount(3);

    await marcar(page);
    await insertarPildora(page, 'Teléfono');
    await expect(guardar(page)).toBeEnabled();
    await guardar(page).click();
    await expect(dialogo(page)).toBeVisible();
    await botonGuardarDelDialogo(page).click();

    await expect(dialogo(page)).toBeHidden();
    await expect(filasDe(page, TITULO_ES)).toHaveCount(4);
    const nueva = filasDe(page, TITULO_ES).nth(3);
    await expect(nueva).toContainText('MACRO4 · Teléfono');
    await expect(pistaDe(nueva)).toHaveText('La usan: «Preventivo».');
    expect(await marcaSigue(page)).toBe('viva');
    expect(mensajes.llamadas.guardar).toHaveLength(UNA);
  });

  test('9. deshabilitar «Preventivo» pone «(deshabilitado)» en sus nombres del bloque, sin recargar', async ({ page }) => {
    const { uso } = await abrir(page);
    await expect(pistaDe(filasDe(page, TITULO_ES).nth(0))).toHaveText('La usan: «Preventivo» y «Tramo 1 a 8» (deshabilitado).');
    const lecturasAntes = uso.lecturas;

    await marcar(page);
    await page.getByRole('button', { name: 'Deshabilitar «Preventivo»', exact: true }).click();

    await expect(pistaDe(filasDe(page, TITULO_ES).nth(0))).toHaveText('La usan: «Preventivo» (deshabilitado) y «Tramo 1 a 8» (deshabilitado).');
    await expect(pistaDe(filasDe(page, TITULO_ES).nth(2))).toHaveText('La usan: «Preventivo» (deshabilitado).');
    expect(uso.lecturas).toBeGreaterThan(lecturasAntes);
    expect(await marcaSigue(page)).toBe('viva');
  });

  test('10. elegir otra definición sin guardar no cambia el bloque; guardar el panel lo pasa a la nueva, con sus filas', async ({ page }) => {
    await abrir(page, { definiciones: [{ id: ID_DEFINICION_CON_APELLIDO, nombre: NOMBRE_CON_APELLIDO, columnas: COLUMNAS_CON_APELLIDO }] });
    await expect(filasDe(page, TITULO_ES).nth(0)).toContainText('MACRO1 · Nombres del titular');
    // Antes de elegir, el select debe tener ya su valor: un cambio al montar no es una elección de la persona.
    await expect(page.locator('#wm-definicion')).toHaveValue(String(ID_DEFINICION_DEFECTO));

    await page.locator('#wm-definicion').selectOption({ label: NOMBRE_CON_APELLIDO });

    await expect(tituloDelBloque(page, TITULO_ES)).toBeVisible();
    await expect(filasDe(page, TITULO_ES).nth(0)).toContainText('MACRO1 · Nombres del titular');
    await panelDeLaDefinicion(page).getByRole('button', { name: 'Guardar definición' }).click();

    await expect(tituloDelBloque(page, TITULO_CON_APELLIDO_ES)).toBeVisible();
    const filas = filasDe(page, TITULO_CON_APELLIDO_ES);
    await expect(filas).toHaveCount(3);
    await expect(filas.nth(0)).toContainText('MACRO1 · Nombres y apellidos');
    await expect(filas.nth(1)).toContainText('MACRO2 · Vencimiento');
    await expect(filas.nth(2)).toContainText('MACRO3 · Cuota');
    await expect(tituloDelBloque(page, TITULO_ES)).toHaveCount(NINGUNA);
  });
});

test.describe('si el GET falla (criterio 11)', () => {
  const casos: Array<{ nombre: string; respuesta: 'red' | { estado: number } }> = [
    { nombre: 'con un 500', respuesta: { estado: ESTADO_ERROR } },
    { nombre: 'sin red', respuesta: 'red' },
  ];
  for (const caso of casos) {
    test(`11. ${caso.nombre}: el bloque no se muestra, y el resto del panel y el editor siguen funcionando`, async ({ page }) => {
      const { uso } = await abrir(page, { uso: { respuesta: caso.respuesta } });
      await expect.poll(() => uso.lecturas).toBeGreaterThan(NINGUNA);
      await esperarRed(page);

      await expect(bloque(page)).toBeHidden();
      await expect(page.getByText(NINGUNO_ES)).toHaveCount(NINGUNA);
      // El resto del panel: el select, su botón de guardar y el enlace a Columnas de carga.
      await expect(page.locator('#wm-definicion')).toBeEnabled();
      await expect(panelDeLaDefinicion(page).getByRole('button', { name: 'Guardar definición' })).toBeVisible();
      await expect(panelDeLaDefinicion(page).getByRole('link', { name: 'Editar en Columnas de carga', exact: true })).toBeVisible();
      // El editor del mensaje: se escribe y «Guardar» se activa.
      await editorSeg(page).locator('[data-tramo]').last().click();
      await page.keyboard.type(' Prueba.');
      await expect(guardar(page)).toBeEnabled();
    });
  }
});

test.describe('a 360 px (criterio 12)', () => {
  test.use({ viewport: { width: ANCHO_MOVIL, height: ALTO } });

  test('12. sin desborde horizontal: las filas se apilan y un nombre largo sin espacios se parte', async ({ page }) => {
    await abrir(page, { textos: textosBase(NOMBRE_LARGO) });

    const filas = filasDe(page, TITULO_ES);
    await expect(filas).toHaveCount(3);
    await expect(pistaDe(filas.nth(0))).toContainText(NOMBRE_LARGO);

    const desbordePagina = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(desbordePagina).toBeLessThanOrEqual(TOLERANCIA_PX);
    const cajas = await filas.evaluateAll((elementos) =>
      elementos.map((elemento) => {
        const caja = elemento.getBoundingClientRect();
        return { y: caja.top, alto: caja.height, derecha: caja.right };
      }),
    );
    for (const caja of cajas) expect(caja.derecha).toBeLessThanOrEqual(ANCHO_MOVIL + TOLERANCIA_PX);
    for (let i = 1; i < cajas.length; i++) expect(cajas[i].y).toBeGreaterThanOrEqual(cajas[i - 1].y + cajas[i - 1].alto - TOLERANCIA_PX);
    const desbordeDeLaPista = await pistaDe(filas.nth(0)).evaluate((elemento) => elemento.scrollWidth - elemento.clientWidth);
    expect(desbordeDeLaPista).toBeLessThanOrEqual(TOLERANCIA_PX);
  });
});

test.describe('accesibilidad del bloque (criterio 13)', () => {
  test('13a. axe sin violaciones en claro, a 1280 px', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_ESCRITORIO, height: ALTO });
    await preferencias(page, 'light', 'es');
    await abrir(page);

    await expect(filasDe(page, TITULO_ES)).toHaveCount(3);
    await sinViolaciones(page);
  });

  test('13b. axe sin violaciones en oscuro, a 1280 px', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_ESCRITORIO, height: ALTO });
    await preferencias(page, 'dark', 'es');
    await abrir(page);

    await expect(filasDe(page, TITULO_ES)).toHaveCount(3);
    await sinViolaciones(page);
  });

  test('13c. axe sin violaciones a 360 px', async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO });
    await preferencias(page, 'light', 'es');
    await abrir(page);

    await expect(filasDe(page, TITULO_ES)).toHaveCount(3);
    await sinViolaciones(page);
  });
});

test.describe('la píldora sin definición (criterio 14, §17.7)', () => {
  test('14. tras el 409 sin definición, al cerrar, «Teléfono» conserva su nombre en la píldora, en su nombre accesible y en la vista', async ({
    page,
  }) => {
    const { api } = await abrir(page);
    await insertarPildora(page, 'Teléfono');
    await expect(guardar(page)).toBeEnabled();
    await guardar(page).click();
    await expect(dialogo(page)).toBeVisible();
    // Se quita la definición por defecto entre el resumen y el guardado: el 409 llega sin definición.
    api.configuracion.definicion_defecto_id = null;

    await botonGuardarDelDialogo(page).click();
    await expect(dialogo(page).locator('.notice--warning')).toBeFocused();
    await dialogo(page).getByRole('button', { name: 'Seguir editando' }).click();
    await expect(dialogo(page)).toBeHidden();

    const pastilla = pildora(page, /^Teléfono\b/);
    await expect(pastilla).toBeVisible();
    await expect(pastilla).toHaveAccessibleName(/^Teléfono\b/);
    await expect(pastilla).not.toHaveAccessibleName(/telefono/i);
    await expect(vistaDelCliente(page)).toContainText('(Teléfono)');
    await expect(vistaDelCliente(page)).not.toContainText(/telefono/i);
    await expect(editorSeg(page)).not.toContainText(/telefono/i);
  });
});

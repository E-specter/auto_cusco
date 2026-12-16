/**
 * Aceptación de T-WM-F5, grupo A, en la pantalla (docs/modulos/whatsmkt/cortes/T-WM-F5.md, criterios 10 a 21, y el 24 con axe): el guardado del
 * mensaje con sus columnas nuevas, el diálogo del resumen, el 409, `soloDefinicion`, `definicion_invalida`, el error de red, el caso sin definición
 * por defecto y el tope de la campaña.
 *
 * Contra la API falsa del dev (`api-falsa-whatsmkt-mensajes.ts`): su resumen y su guardado responden con la regla de B11 sobre la definición que la
 * falsa guarda, el 409 sale de la versión que la prueba cambia (`mensajes.definicion.version`), y los guiones (`mensajes.guiones`) fuerzan los casos
 * que la falsa no produce sola. Cada petición queda en `mensajes.llamadas`. Un criterio que dice «no se escribe nada» se comprueba contando esas
 * llamadas y las escrituras de `/textos-guardados`, no con una espera.
 *
 * Los cuerpos de error de abajo son los del contrato (`contrato-api.d.ts`). Todos los valores son inventados; los teléfonos son 900000xxx.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import type { components } from '../src/lib/contrato-api';
import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt } from './api-falsa-whatsmkt-campana';
import { mensajesFalsos, montarMensajesWhatsmkt, type GuionDelGuardado, type MensajesFalsos } from './api-falsa-whatsmkt-mensajes';
import { montarSeleccion } from './apoyo-seleccion';

type ErrorMensaje = components['schemas']['DetalleErrorGuardadoWhatsmkt'];
type ErrorConCodigo = components['schemas']['DetalleErrorGuardadoConCodigoWhatsmkt'];

// Números sueltos con nombre, para no escribir literales en las pruebas.
const NINGUNA = 0;
const UNA = 1;
const DOS = 2;
const TRES = 3;
const TRAMO_CUOTA_DE_TEXTO = 2;
const TRAMO_FINAL = 6;
const SEGUNDO_MENSAJE_ID = 102;
const BAD_REQUEST = 400;
const CONFLICTO = 409;
const ERROR_SERVIDOR = 500;
const MAXIMO_MACROS = 5;
const ANCHO_ESCRITORIO = 1280;
const ANCHO_MOVIL = 360;
const ALTO_VENTANA = 900;
const LARGO_HTML_EN_INFORME = 160;

// Los datos del escenario de la falsa: el mensaje «Preventivo inicial» (101, versión 1), la definición «Definición 11» (versión 3, con titular en
// la columna 2 y saldo en la 3). La cuota, al guardarla, es la columna 4 (macro 3).
const MENSAJE_ID = 101;
const NOMBRE_MENSAJE = 'Preventivo inicial';
const DEFINICION_ID = 11;
const NOMBRE_DEFINICION = 'Definición 11';
const VERSION_DEFINICION = 3;
const VERSION_NUEVA = VERSION_DEFINICION + UNA;
const VERSION_SIGUIENTE = VERSION_NUEVA + UNA;
const COLUMNA_CUOTA = 4;
const ETIQUETA_CUOTA = 'Monto de la cuota';
// Los textos del diálogo `definicion_invalida` (§17.7, clave `whatsmkt.guardado.definicionInvalida`) y los dos problemas de la definición de los guiones,
// con sus textos del constructor (`textoEnriquecido.codigo.referencia_vacia` y `funcion_desconocida`), en es.
const TEXTO_DEFINICION_INVALIDA = 'La definición no admite las columnas nuevas: no pasa las reglas de Columnas de carga. Revísala allí y vuelve a guardar.';
const TEXTOS_PROBLEMAS_DEL_CONSTRUCTOR = [
  'Hay una variable sin nombre. Elige una de la lista o quita la pieza.',
  'Esta función no existe. Quítala y elige una del menú.',
];
const RUTA_VALIDACION = '**/api/texto-enriquecido/validacion';

const TITULO = 'Guardar el mensaje y sus columnas nuevas';
const RUTA_CONFIGURACION = '/whatsmkt/configuracion';
const RUTA_CAMPANA = '/whatsmkt/campana';
const RUTA_RESUMEN = '**/api/whatsmkt/mensajes/resumen-guardado';
const REGLAS_AXE = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
// El nombre técnico de la pastilla de la cuota cuando la definición no la conoce, sin importar mayúsculas. Acepta "MONTO_CUOTA" y "monto_cuota";
// rechaza "Monto de la cuota" (el nombre del catálogo). Probar: https://regex101.com/?regex=monto_cuota&flags=gi&testString=MONTO_CUOTA%0Amonto_cuota%0AMonto%20de%20la%20cuota
const NOMBRE_TECNICO_CUOTA = /monto_cuota/i;
// Separadores de espacio de un fallo de axe, para leerlo en una línea. Acepta "  el\ndiálogo" y rechaza "dialogo" (no tiene separador).
// Probar: https://regex101.com/?regex=%5Cs%2B&flags=g&testString=uno%20%20dos%0Atres
const SEPARADORES = /\s+/g;

// Reiniciar el test de animaciones: el diálogo se mide cuando ya no anima (la lección de T-WM-F5 con el diálogo animado).
test.use({ reducedMotion: 'reduce' });

// ---- Respuestas de error del contrato, para los guiones -----------------------------------------------------

/** 400 `definicion_invalida`: la definición con sus columnas nuevas no pasa el validador del constructor. */
const errorDefinicionInvalida = (): ErrorMensaje => ({
  detail: 'La definición con sus columnas nuevas no vale.',
  codigo: 'definicion_invalida',
  problemas: [
    { codigo: 'referencia_vacia', detalle: 'La columna nueva no tiene una referencia.', ubicacion: null, nombre: null, columna: COLUMNA_CUOTA, segmento: null, campo: null },
    { codigo: 'funcion_desconocida', detalle: 'Una función de la columna no existe.', ubicacion: null, nombre: null, columna: COLUMNA_CUOTA, segmento: null, campo: null },
  ],
  definicion_guardada: null,
});

const FRASE_DEL_SERVIDOR = 'Frase del servidor, respaldo de un código sin texto en el constructor.';

/** 400 `definicion_invalida` con un solo problema: para probar cómo se traduce cada código (criterio 18). */
const errorConUnProblema = (codigo: string, detalle: string, nombre: string | null = null): ErrorMensaje => {
  const problema = { codigo, detalle, ubicacion: null, nombre, columna: COLUMNA_CUOTA, segmento: null, campo: null };
  return {
    detail: 'La definición con sus columnas nuevas no vale.',
    codigo: 'definicion_invalida',
    problemas: [problema as NonNullable<ErrorMensaje['problemas']>[number]],
    definicion_guardada: null,
  };
};

/** `soloDefinicion`: la definición se escribió y el mensaje no (aquí, deshabilitado, 409), con `definicion_guardada`. */
const error409MensajeFallido = (): ErrorConCodigo => ({
  detail: 'El mensaje está deshabilitado.',
  codigo: 'texto_guardado_deshabilitado',
  definicion_id: null,
  nombre: null,
  version: null,
  definicion_guardada: { id: DEFINICION_ID, nombre: NOMBRE_DEFINICION, version: VERSION_NUEVA },
});

/** 409 `definicion_desactualizada`: la definición por defecto ya está en otra versión que la del resumen. */
const error409Definicion = (version: number): ErrorConCodigo => ({
  detail: 'La definición por defecto cambió desde el resumen.',
  codigo: 'definicion_desactualizada',
  definicion_id: DEFINICION_ID,
  nombre: NOMBRE_DEFINICION,
  version,
  definicion_guardada: null,
});

/** 500 que no es de dominio: un error genérico, sin `definicion_guardada`. */
const errorDelServidor = () => ({ detail: 'Error interno' });

// ---- Escenario ----------------------------------------------------------------------------------------------

/** La configuración ya armada: la definición por defecto y el mensaje de los dos primeros rangos. */
function apiConfigurada(): ApiFalsaWhatsmkt {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = DEFINICION_ID;
  api.segmentos[0].texto_guardado_id = MENSAJE_ID;
  api.segmentos[1].texto_guardado_id = SEGUNDO_MENSAJE_ID;
  return api;
}

async function abrir(page: Page, api = apiConfigurada(), mensajes: MensajesFalsos = mensajesFalsos()): Promise<{ api: ApiFalsaWhatsmkt; mensajes: MensajesFalsos }> {
  await montarApiWhatsmkt(page, api);
  await montarMensajesWhatsmkt(page, mensajes, api);
  await page.goto(RUTA_CONFIGURACION);
  await expect(page.locator('[data-contenido]')).toBeVisible();
  await expect(segmentos(page)).toHaveAttribute('data-montado', 'true');
  await expect(tramo(page, TRAMO_CUOTA_DE_TEXTO)).toHaveValue(', tu cuota vence el ');
  return { api, mensajes };
}

const segmentos = (page: Page) => page.locator('#wm-mensajes-segmento');
// El editor común del primer panel: sus tramos de texto (por su posición), sus pastillas y su buscador.
const editorSeg = (page: Page) => page.locator('#wm-msg-segmento-editor');
const tramo = (page: Page, indice = 0) => editorSeg(page).locator(`[data-tramo="${indice}"]`);
const pildora = (page: Page, nombre: string | RegExp) => editorSeg(page).locator('[data-linea]').getByRole('button', { name: nombre });
const guardar = (page: Page) => segmentos(page).locator('[data-textos-guardar]');
const descartar = (page: Page) => segmentos(page).locator('[data-textos-descartar]');
const dialogo = (page: Page) => page.locator('dialog[data-guardado-resumen]');
const botonGuardarDelDialogo = (page: Page) => dialogo(page).getByRole('button', { name: 'Guardar', exact: true });
const resumenDeErrores = (page: Page) => segmentos(page).locator('[data-textos-editor] > .editor-texto__resumen');
/** Las escrituras de «Guardar» de siempre (POST /textos-guardados…): el guardado que no pasa por las columnas. */
const escriturasDeTextos = (mensajes: MensajesFalsos) => mensajes.textos.pedidos.filter((p) => p.metodo === 'POST' && p.ruta.startsWith('/textos-guardados'));

/**
 * Espera a que no quede red en vuelo. Un guardado que sale al cerrar el diálogo llega a la falsa después de la lectura,
 * así que contar antes deja pasar un guardado que sí ocurre (por eso M10 sobrevivía a 12a).
 */
const esperarRed = (page: Page): Promise<void> => page.waitForLoadState('networkidle');

/** Escribe una pastilla de la cartera al final del texto: sin columna en la definición, queda pendiente. */
async function insertarPildora(page: Page, etiqueta: string): Promise<void> {
  await editorSeg(page).locator('[data-tramo]').last().click();
  await page.keyboard.type(` [@${etiqueta}`);
  await page.keyboard.press('Enter');
  // La pastilla aparece cuando el editor la crea: sin esperarla, la siguiente acción puede llegar antes que la macro.
  await expect(pildora(page, etiqueta)).toBeVisible();
}

/** Escribe la cuota al final del texto: la pastilla pendiente, y «Guardar» queda activo. */
async function insertarCuota(page: Page): Promise<void> {
  await tramo(page, TRAMO_FINAL).click();
  await page.keyboard.type(` Cuota [@${ETIQUETA_CUOTA}`);
  await page.keyboard.press('Enter');
  await expect(guardar(page)).toBeEnabled();
}

/** Pulsa «Guardar» con pendientes y espera el diálogo. */
async function abrirResumen(page: Page): Promise<void> {
  await insertarCuota(page);
  await guardar(page).click();
  await expect(dialogo(page)).toBeVisible();
}

async function confirmar(page: Page): Promise<void> {
  await botonGuardarDelDialogo(page).click();
}

/** Espera a que el elemento deje de animar (el diálogo entra con una animación y su fondo). */
async function asentado(locator: ReturnType<Page['locator']>): Promise<void> {
  await expect.poll(() => locator.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(NINGUNA);
}

function compuerta(): { espera: Promise<void>; abrir: () => void } {
  let soltar: () => void = () => undefined;
  const espera = new Promise<void>((resolver) => {
    soltar = resolver;
  });
  return { espera, abrir: () => soltar() };
}

/**
 * Retiene la respuesta del resumen hasta que la prueba la suelte: el «Guardar» queda ocupado mientras. Se registra DESPUÉS de la falsa, así que
 * contesta primero, y pasa a la falsa con `route.fallback()`.
 */
async function retenerElResumen(page: Page): Promise<() => void> {
  const retenida = compuerta();
  await page.route(RUTA_RESUMEN, async (route) => {
    await retenida.espera;
    await route.fallback();
  });
  return retenida.abrir;
}

/**
 * Retiene la validación del editor (`POST /texto-enriquecido/validacion`) hasta que la prueba la suelte. El editor la pide 500 ms después de cada
 * edición de la persona, con el mismo origen; retenerla fija el orden: llega después del rechazo del guardado, sin depender del reloj.
 */
async function retenerLaValidacion(page: Page): Promise<() => void> {
  const retenida = compuerta();
  await page.route(RUTA_VALIDACION, async (route) => {
    await retenida.espera;
    await route.fallback();
  });
  return retenida.abrir;
}

// ---- Criterios 10 a 13: qué pasa al guardar --------------------------------------------------------

test.describe('guardar con pendientes o sin ellas (criterios 10 a 13)', () => {
  test('10. sin columnas pendientes, Guardar guarda sin diálogo y sin pedir el resumen', async ({ page }) => {
    const { mensajes } = await abrir(page);

    await tramo(page, TRAMO_FINAL).click();
    await page.keyboard.type(' Más.');
    await guardar(page).click();

    await expect.poll(() => escriturasDeTextos(mensajes).length).toBe(UNA);
    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.llamadas.resumen).toHaveLength(NINGUNA);
    expect(mensajes.llamadas.guardar).toHaveLength(NINGUNA);
  });

  test('11. con pendientes, Guardar queda ocupado mientras pide el resumen; el diálogo muestra mensaje, columna nueva y reusadas; el foco va a Guardar', async ({
    page,
  }) => {
    const { mensajes } = await abrir(page);
    const soltar = await retenerElResumen(page);

    await insertarCuota(page);
    await guardar(page).click();
    await expect(guardar(page)).toHaveAttribute('aria-busy', 'true');
    await expect(guardar(page)).toBeDisabled();
    soltar();

    const dlg = page.getByRole('dialog', { name: TITULO });
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText(`Mensaje «${NOMBRE_MENSAJE}»: versión ${DOS}. La ${UNA} no cambia.`);
    await expect(dlg).toContainText(`Definición «${NOMBRE_DEFINICION}»: versión ${VERSION_NUEVA}, con 1 columna nueva. La ${VERSION_DEFINICION} no cambia.`);
    // Una lista anidada con cada columna nueva, por su número en la definición.
    await expect(dlg.locator('li li')).toHaveText([`Columna ${COLUMNA_CUOTA}: ${ETIQUETA_CUOTA}`]);
    // La regla de B11: las columnas que el mensaje ya usa (titular en la 2, saldo en la 3) salen como reusadas.
    await expect(dlg).toContainText('Usa columnas que ya estaban en la definición: 2 y 3.');
    await expect(dlg).toContainText('Los otros mensajes y las campañas ya creadas no cambian.');
    await expect(dlg.getByRole('button', { name: 'Seguir editando' })).toBeVisible();
    await expect(botonGuardarDelDialogo(page)).toBeFocused();

    // Se lee como resumen: el título y la lista son el nombre y la descripción del diálogo.
    const idTitulo = await dlg.getAttribute('aria-labelledby');
    const idLista = await dlg.getAttribute('aria-describedby');
    await expect(page.locator(`#${idTitulo}`)).toHaveText(TITULO);
    await expect(page.locator(`#${idLista}`)).toContainText(`Columna ${COLUMNA_CUOTA}`);

    expect(mensajes.llamadas.resumen).toHaveLength(UNA);
    expect(mensajes.llamadas.guardar).toHaveLength(NINGUNA);
  });

  test('11b. un mensaje nuevo con pendientes pide el resumen sin id de mensaje y el diálogo dice «versión 1»', async ({ page }) => {
    const { mensajes } = await abrir(page);

    await segmentos(page).getByRole('button', { name: 'Nuevo' }).first().click();
    await segmentos(page).getByLabel('Nombre', { exact: true }).fill('Promoción de fin de mes');
    await editorSeg(page).locator('[data-tramo="0"]').click();
    await page.keyboard.type(`Cuota: [@${ETIQUETA_CUOTA}`);
    await page.keyboard.press('Enter');
    await guardar(page).click();

    const dlg = page.getByRole('dialog', { name: TITULO });
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText('Mensaje «Promoción de fin de mes»: versión 1.');
    await confirmar(page);

    await expect(dlg).toBeHidden();
    expect(mensajes.llamadas.guardar).toHaveLength(UNA);
    expect(mensajes.llamadas.guardar[0]!.ruta).toBe('/whatsmkt/mensajes/guardar-con-columnas');
    expect(mensajes.llamadas.guardar[0]!.cuerpo).toMatchObject({ nombre: 'Promoción de fin de mes' });
  });

  test('12a. Escape cierra el diálogo sin llamar al guardado: el texto sigue en el editor', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await abrirResumen(page);

    await page.keyboard.press('Escape');

    await expect(dialogo(page)).toBeHidden();
    await expect(pildora(page, ETIQUETA_CUOTA)).toBeVisible();
    await esperarRed(page);
    expect(mensajes.llamadas.guardar).toHaveLength(NINGUNA);
    expect(escriturasDeTextos(mensajes)).toHaveLength(NINGUNA);
  });

  test('12b. «Seguir editando» cierra el diálogo sin llamar al guardado', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await abrirResumen(page);

    await dialogo(page).getByRole('button', { name: 'Seguir editando' }).click();

    await expect(dialogo(page)).toBeHidden();
    await esperarRed(page);
    expect(mensajes.llamadas.guardar).toHaveLength(NINGUNA);
    expect(escriturasDeTextos(mensajes)).toHaveLength(NINGUNA);
  });

  test('12c. «Descartar cambios» deja la definición y el mensaje como estaban: no se llamó a nada que escriba', async ({ page }) => {
    const { mensajes } = await abrir(page);
    await abrirResumen(page);
    await dialogo(page).getByRole('button', { name: 'Seguir editando' }).click();
    await expect(dialogo(page)).toBeHidden();

    await descartar(page).click();

    await expect(pildora(page, ETIQUETA_CUOTA)).toHaveCount(NINGUNA);
    await esperarRed(page);
    expect(mensajes.llamadas.guardar).toHaveLength(NINGUNA);
    expect(escriturasDeTextos(mensajes)).toHaveLength(NINGUNA);
  });

  test('13. confirmar manda definicion_id, version_base y las etiquetas, cierra el diálogo y anuncia guardado.listo; el foco queda en el panel de mensajes', async ({
    page,
  }) => {
    const { mensajes } = await abrir(page);
    await abrirResumen(page);

    await confirmar(page);

    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.llamadas.guardar).toHaveLength(UNA);
    const { ruta, cuerpo } = mensajes.llamadas.guardar[0]!;
    expect(ruta).toBe(`/whatsmkt/mensajes/${MENSAJE_ID}/guardar-con-columnas`);
    expect(cuerpo).toMatchObject({ definicion_id: DEFINICION_ID, version_base: VERSION_DEFINICION });
    // La etiqueta va con la clave del nodo de la cuota en la expresión que se envió, sin comillas.
    const expresion = (cuerpo as { expresion: { nodos: Array<{ tipo: string; nombre?: string }> } }).expresion;
    const indice = expresion.nodos.findIndex((nodo) => nodo.tipo === 'variable' && nodo.nombre === 'monto_cuota');
    expect(indice).toBeGreaterThanOrEqual(NINGUNA);
    expect(cuerpo).toMatchObject({ etiquetas: { [String(indice)]: ETIQUETA_CUOTA } });

    await expect(
      page.getByRole('status').filter({ hasText: `Se guardó «${NOMBRE_MENSAJE}», versión ${DOS}, y «${NOMBRE_DEFINICION}», versión ${VERSION_NUEVA}.` }),
    ).toBeVisible();
    // Criterio 13 (§17.6): tras guardar, «Guardar» se apaga y no puede tener el foco; el foco va al select de textos del panel. Dentro del panel no basta.
    await expect(segmentos(page).locator('[data-textos-select]')).toHaveCount(UNA);
    await expect(segmentos(page).locator('[data-textos-select]')).toBeFocused();
  });
});

// ---- Criterios 14 a 19: los errores ---------------------------------------------------------------

test.describe('los errores del guardado (criterios 14 a 19)', () => {
  test('14. un error del mensaje en el resumen (demasiadas_macros, seis macros) no abre el diálogo: va al resumen de errores, con el foco en él', async ({
    page,
  }) => {
    const { mensajes } = await abrir(page);

    // Con las dos macros del mensaje y la cuota quedan cuatro; tres pastillas más dan seis macros distintas (RF-WM-47).
    await insertarCuota(page);
    await insertarPildora(page, 'Teléfono');
    await insertarPildora(page, 'Región');
    await insertarPildora(page, 'Agencia');
    // Sin espera antes del clic: si la validación del editor llega después del rechazo, el resumen tiene que seguir (criterio 26, prueba 26).
    await guardar(page).click();

    await expect(resumenDeErrores(page)).toBeVisible();
    await expect(resumenDeErrores(page).locator('li')).toContainText(`El mensaje usa ${MAXIMO_MACROS + UNA} macros`);
    await expect.poll(() => resumenDeErrores(page).evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.llamadas.guardar).toHaveLength(NINGUNA);
  });

  test('15. 409 definicion_desactualizada: el diálogo pide el resumen otra vez con el aviso y el foco; no guarda solo; si vuelve a dar 409, se repite', async ({
    page,
  }) => {
    const { mensajes } = await abrir(page);
    await abrirResumen(page);
    // Otra persona cambia la definición por defecto después del resumen: la versión que se guardó ya no es la vigente.
    mensajes.definicion.version = VERSION_NUEVA;

    await confirmar(page);

    const aviso = dialogo(page).locator('.notice--warning');
    await expect(aviso).toBeFocused();
    await expect(aviso).toContainText('cambió mientras tanto');
    await expect(aviso).toContainText(`versión ${VERSION_NUEVA}`);
    // El resumen se pide otra vez y se muestra en el mismo diálogo; no hay un segundo guardado.
    await expect(dialogo(page)).toContainText(`versión ${VERSION_SIGUIENTE}, con 1 columna nueva. La ${VERSION_NUEVA} no cambia.`);
    expect(mensajes.llamadas.resumen).toHaveLength(DOS);
    expect(mensajes.llamadas.guardar).toHaveLength(UNA);

    // Otra vez cambia antes de confirmar: el 409 se repite, con el resumen de nuevo.
    mensajes.definicion.version = VERSION_SIGUIENTE;
    await confirmar(page);
    await expect.poll(() => mensajes.llamadas.guardar.length).toBe(DOS);
    await expect(dialogo(page).locator('.notice--warning')).toContainText(`versión ${VERSION_SIGUIENTE}`);
    await expect.poll(() => mensajes.llamadas.resumen.length).toBe(TRES);

    await confirmar(page);
    await expect(dialogo(page)).toBeHidden();
    const versiones = mensajes.llamadas.guardar.map((g) => (g.cuerpo as { version_base: number }).version_base);
    expect(versiones).toEqual([VERSION_DEFINICION, VERSION_NUEVA, VERSION_SIGUIENTE]);
  });

  test('16. 409 sin definición por defecto: el aviso con el foco, sin Guardar; al cerrar, la página vuelve a leer la configuración y la pastilla sigue', async ({
    page,
  }) => {
    const { api, mensajes } = await abrir(page);
    await abrirResumen(page);
    // Se quita la definición por defecto entre el resumen y el guardado.
    api.configuracion.definicion_defecto_id = null;
    const lecturasAntes = api.pedidos.filter((p) => p.metodo === 'GET' && p.ruta.startsWith(RUTA_CONFIGURACION)).length;

    await confirmar(page);

    await expect(dialogo(page).locator('.notice--warning')).toBeFocused();
    await expect(botonGuardarDelDialogo(page)).toHaveCount(NINGUNA);
    await dialogo(page).getByRole('button', { name: 'Seguir editando' }).click();

    await expect(dialogo(page)).toBeHidden();
    await expect.poll(() => api.pedidos.filter((p) => p.metodo === 'GET' && p.ruta.startsWith(RUTA_CONFIGURACION)).length).toBeGreaterThan(lecturasAntes);
    await expect(segmentos(page).getByText('No hay una definición por defecto')).toBeVisible();
    // Sin definición, el contexto ya no conoce la variable: la pastilla conserva el nombre que tenía (§17.7), nunca el técnico.
    await expect(pildora(page, ETIQUETA_CUOTA)).toBeVisible();
    await expect(pildora(page, NOMBRE_TECNICO_CUOTA)).toHaveCount(NINGUNA);
    expect(mensajes.llamadas.guardar).toHaveLength(UNA);
  });

  test('17. soloDefinicion: el diálogo dice que se guardó la definición y no el mensaje; «Seguir editando» cierra; volver a guardar el mismo texto guarda sin diálogo; una variable nueva lista las reusadas', async ({
    page,
  }) => {
    const { mensajes } = await abrir(page);
    mensajes.guiones.guardar.push({ estado: CONFLICTO, cuerpo: error409MensajeFallido() });
    await abrirResumen(page);

    await confirmar(page);

    const alerta = dialogo(page).getByRole('alert');
    await expect(alerta).toContainText(`Se guardó la definición «${NOMBRE_DEFINICION}», versión ${VERSION_NUEVA}, pero no el mensaje.`);
    await expect(alerta).toContainText('El mensaje está deshabilitado.');
    await dialogo(page).getByRole('button', { name: 'Seguir editando' }).click();
    await expect(dialogo(page)).toBeHidden();
    await expect(pildora(page, ETIQUETA_CUOTA)).toBeVisible();

    // La definición ya tiene la columna de la cuota: el mismo texto no tiene pendientes y se guarda sin diálogo.
    await guardar(page).click();
    await expect.poll(() => escriturasDeTextos(mensajes).length).toBe(UNA);
    await expect(dialogo(page)).toBeHidden();
    expect(mensajes.llamadas.resumen).toHaveLength(UNA);
    expect(mensajes.llamadas.guardar).toHaveLength(UNA);

    // Una variable nueva sí abre el resumen, y lista como reusadas las columnas que el mensaje ya usa (2, 3 y 4).
    await insertarPildora(page, 'Teléfono');
    await guardar(page).click();
    await expect(dialogo(page)).toBeVisible();
    await expect(dialogo(page)).toContainText('Usa columnas que ya estaban en la definición: 2, 3 y 4.');
    expect(mensajes.llamadas.resumen).toHaveLength(DOS);
  });

  test('18a. definicion_invalida en el resumen: el diálogo trae role=alert, la lista, Editar en Columnas de carga y Seguir editando, sin Guardar; no va al resumen de errores ni escribe', async ({
    page,
  }) => {
    const { mensajes } = await abrir(page);
    mensajes.guiones.resumen.push({ estado: BAD_REQUEST, cuerpo: errorDefinicionInvalida() });

    await insertarCuota(page);
    await guardar(page).click();

    await expect(dialogo(page)).toBeVisible();
    await expect(dialogo(page).getByRole('alert')).toContainText(TEXTO_DEFINICION_INVALIDA);
    await expect(dialogo(page).locator('ul li')).toHaveText(TEXTOS_PROBLEMAS_DEL_CONSTRUCTOR);
    await expect(dialogo(page).getByRole('link', { name: 'Editar en Columnas de carga' })).toBeVisible();
    await expect(dialogo(page).getByRole('button', { name: 'Seguir editando' })).toBeVisible();
    await expect(botonGuardarDelDialogo(page)).toHaveCount(NINGUNA);
    await expect(resumenDeErrores(page)).toBeHidden();
    expect(mensajes.llamadas.guardar).toHaveLength(NINGUNA);
    expect(escriturasDeTextos(mensajes)).toHaveLength(NINGUNA);
  });

  test('18b. definicion_invalida al guardar: lo mismo, y no se escribe nada', async ({ page }) => {
    const { mensajes } = await abrir(page);
    mensajes.guiones.guardar.push({ estado: BAD_REQUEST, cuerpo: errorDefinicionInvalida() });
    await abrirResumen(page);

    await confirmar(page);

    await expect(dialogo(page).getByRole('alert')).toContainText(TEXTO_DEFINICION_INVALIDA);
    await expect(dialogo(page).locator('ul li')).toHaveText(TEXTOS_PROBLEMAS_DEL_CONSTRUCTOR);
    await expect(botonGuardarDelDialogo(page)).toHaveCount(NINGUNA);
    await expect(dialogo(page).getByRole('button', { name: 'Seguir editando' })).toBeVisible();
    expect(mensajes.llamadas.guardar).toHaveLength(UNA);
    expect(escriturasDeTextos(mensajes)).toHaveLength(NINGUNA);
  });

  test('18c. un problema cuyo código no tiene texto en el constructor se muestra con la frase del servidor, como respaldo', async ({ page }) => {
    const { mensajes } = await abrir(page);
    mensajes.guiones.resumen.push({ estado: BAD_REQUEST, cuerpo: errorConUnProblema('codigo_sin_texto_en_el_constructor', FRASE_DEL_SERVIDOR) });

    await insertarCuota(page);
    await guardar(page).click();

    await expect(dialogo(page).locator('ul li')).toHaveText([FRASE_DEL_SERVIDOR]);
  });

  test('18d. un problema de plataforma sigue con su texto del constructor y el nombre de la columna, no con la frase del servidor', async ({ page }) => {
    const { mensajes } = await abrir(page);
    mensajes.guiones.resumen.push({ estado: BAD_REQUEST, cuerpo: errorConUnProblema('plataforma_columnas_de_mas', FRASE_DEL_SERVIDOR, 'Cuota extra') });

    await insertarCuota(page);
    await guardar(page).click();

    await expect(dialogo(page).locator('ul li')).toHaveText(['La plataforma no admite más columnas que las fijas. Quita la columna «Cuota extra».']);
  });

  const FALLOS_DE_RED: ReadonlyArray<{ nombre: string; guion: { red: true } | { estado: number; cuerpo: unknown } }> = [
    { nombre: 'de red', guion: { red: true } },
    { nombre: 'del servidor', guion: { estado: ERROR_SERVIDOR, cuerpo: errorDelServidor() } },
  ];

  FALLOS_DE_RED.forEach(({ nombre, guion }) => {
    test(`19. un error ${nombre} antes de escribir: el aviso en role=alert dentro del diálogo, y el mensaje sigue en el editor`, async ({ page }) => {
      const { mensajes } = await abrir(page);
      mensajes.guiones.guardar.push(guion);
      await abrirResumen(page);

      await confirmar(page);

      await expect(dialogo(page).getByRole('alert')).not.toBeEmpty();
      await expect(pildora(page, ETIQUETA_CUOTA)).toBeVisible();
      expect(mensajes.llamadas.guardar).toHaveLength(UNA);
      expect(escriturasDeTextos(mensajes)).toHaveLength(NINGUNA);
    });
  });
});

// ---- Criterio 26 (H1): la validación que llega después de un rechazo -----------------------------

test.describe('la validación del editor después de un rechazo (criterio 26, H1)', () => {
  test('26. la validación que llega después del rechazo del guardado no borra el resumen de errores, aunque la expresión no cambió', async ({ page }) => {
    const { mensajes } = await abrir(page);
    // Se retiene hasta que el rechazo ya está en pantalla: la validación llega después, sin depender de los 500 ms del editor.
    const soltar = await retenerLaValidacion(page);

    await insertarCuota(page);
    await insertarPildora(page, 'Teléfono');
    await insertarPildora(page, 'Región');
    await insertarPildora(page, 'Agencia');
    await guardar(page).click();

    await expect(resumenDeErrores(page)).toContainText(`El mensaje usa ${MAXIMO_MACROS + UNA} macros`);
    await expect.poll(() => resumenDeErrores(page).evaluate((el) => el.contains(document.activeElement))).toBe(true);

    // El editor emite `expresioncambiada` con `pendiente` en falso al terminar cada validación. Se cuentan desde aquí: la única que llega es la retenida.
    await page.evaluate(() => {
      const cuenta = { cerradas: 0 };
      document.addEventListener('expresioncambiada', (evento) => {
        // Solo la validación de la persona (origen usuario): otro editor de la página también emite al validarse, y no es esta.
        const { origen, pendiente } = (evento as CustomEvent<{ origen: string; pendiente: boolean }>).detail;
        if (origen === 'usuario' && pendiente === false) cuenta.cerradas += 1;
      });
      (window as unknown as { validacionesCerradas: () => number }).validacionesCerradas = () => cuenta.cerradas;
    });
    const respondida = page.waitForResponse((respuesta) => respuesta.url().includes('/texto-enriquecido/validacion'));
    soltar();
    await respondida;
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { validacionesCerradas: () => number }).validacionesCerradas()))
      .toBeGreaterThan(NINGUNA);

    // El editor ya dio su validación con la misma expresión: el resumen del rechazo sigue, y el foco también.
    await expect(resumenDeErrores(page)).toBeVisible();
    await expect(resumenDeErrores(page)).toContainText(`El mensaje usa ${MAXIMO_MACROS + UNA} macros`);
    await expect.poll(() => resumenDeErrores(page).evaluate((el) => el.contains(document.activeElement))).toBe(true);
    expect(mensajes.llamadas.guardar).toHaveLength(NINGUNA);
  });
});

// ---- Criterios 20 y 21: sin definición, y el tope de la campaña -----------------------------------

test.describe('sin definición por defecto y la campaña (criterios 20 y 21)', () => {
  test('20. sin definición por defecto, el buscador ofrece solo el enlace de WhatsApp y arriba se ve sinMacros con su texto nuevo', async ({ page }) => {
    const api = apiConfigurada();
    api.configuracion.definicion_defecto_id = null;
    await abrir(page, api);

    await tramo(page, TRAMO_FINAL).click();
    await page.keyboard.type('[@');

    const opciones = editorSeg(page).getByRole('listbox', { name: 'Elegir una variable' }).getByRole('option');
    await expect(opciones).toHaveCount(UNA);
    await expect(opciones).toContainText('Enlace de WhatsApp');
    await expect(
      segmentos(page).getByText(
        'No hay una definición por defecto. Elige una más abajo, en Definición por defecto, para insertar variables. El enlace de WhatsApp sí se puede insertar.',
      ),
    ).toBeVisible();
  });

  test('21. un mensaje con seis macros da demasiadas_macros en la previsualización: Crear apagado, «Editar en la configuración» en lugar de «Ir al campo», y sin el hint de cinco macros', async ({
    page,
  }) => {
    const api = apiConfigurada();
    await montarApiWhatsmkt(page, api);
    await montarCampanaWhatsmkt(
      page,
      campanaFalsa({
        problemasExtra: [{ codigo: 'demasiadas_macros', detalle: 'El mensaje usa 6 macros: WhatsMKT admite hasta 5.', segmento: '1_a_8', parametros: { n: MAXIMO_MACROS + UNA, maximo: MAXIMO_MACROS } }],
      }),
    );
    await montarSeleccion(page);
    await page.goto(RUTA_CAMPANA);
    await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 1000' });
    await expect(page.locator('[data-campana]')).toBeVisible();

    const problema = page.locator('[data-problemas-lista] li').filter({ hasText: 'El mensaje usa 6 macros' });
    await expect(problema).toHaveCount(UNA);
    await expect(problema.getByRole('link', { name: 'Editar en la configuración' })).toBeVisible();
    await expect(problema.getByRole('button', { name: 'Ir al campo' })).toHaveCount(NINGUNA);
    await expect(page.locator('[data-crear]')).toBeDisabled();
    await expect(page.getByText('WhatsMKT publica hasta 5 variables')).toBeHidden();
  });
});

// ---- Criterio 24: axe en el diálogo, en claro y oscuro, a 1280 y 360 px ----------------------------

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS_AXE).analyze();
  const resumen = resultado.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, LARGO_HTML_EN_INFORME)} → ${(n.failureSummary ?? '').replace(SEPARADORES, ' ')}`).join(' | ')}`,
  );
  expect(resumen).toEqual([]);
}

const VARIANTES = [
  { tema: 'light', ancho: ANCHO_ESCRITORIO, nombre: 'claro, 1280 px' },
  { tema: 'dark', ancho: ANCHO_ESCRITORIO, nombre: 'oscuro, 1280 px' },
  { tema: 'light', ancho: ANCHO_MOVIL, nombre: 'claro, 360 px' },
  { tema: 'dark', ancho: ANCHO_MOVIL, nombre: 'oscuro, 360 px' },
] as const;

/** Pone un guion en la cola de la falsa: el resumen o el guardado, la próxima vez. Lo da el test, que es quien tiene la falsa. */
type Guionar = (tipo: 'resumen' | 'guardar', guion: GuionDelGuardado) => void;

const ESTADOS_DEL_DIALOGO: ReadonlyArray<{ nombre: string; preparar: (page: Page, guionar: Guionar) => Promise<void> }> = [
  {
    nombre: 'el diálogo del resumen',
    preparar: async (page) => {
      await abrirResumen(page);
    },
  },
  {
    nombre: 'el diálogo con el aviso del 409',
    preparar: async (page, guionar) => {
      guionar('guardar', { estado: CONFLICTO, cuerpo: error409Definicion(VERSION_NUEVA) });
      await abrirResumen(page);
      await confirmar(page);
      await expect(dialogo(page).locator('.notice--warning')).toBeVisible();
    },
  },
  {
    nombre: 'el diálogo de soloDefinicion',
    preparar: async (page, guionar) => {
      guionar('guardar', { estado: CONFLICTO, cuerpo: error409MensajeFallido() });
      await abrirResumen(page);
      await confirmar(page);
      await expect(dialogo(page).getByRole('alert')).toBeVisible();
    },
  },
  {
    nombre: 'el diálogo de definicion_invalida',
    preparar: async (page, guionar) => {
      guionar('resumen', { estado: BAD_REQUEST, cuerpo: errorDefinicionInvalida() });
      await insertarCuota(page);
      await guardar(page).click();
      await expect(dialogo(page).getByRole('alert')).toBeVisible();
    },
  },
];

ESTADOS_DEL_DIALOGO.forEach((estado) => {
  VARIANTES.forEach((variante) => {
    test(`24. axe sin violaciones en ${estado.nombre}, ${variante.nombre}`, async ({ page }) => {
      await page.setViewportSize({ width: variante.ancho, height: ALTO_VENTANA });
      await page.addInitScript((tema) => {
        localStorage.setItem('app:appearance', JSON.stringify({ theme: tema, language: 'es' }));
      }, variante.tema);
      const { mensajes } = await abrir(page);

      await estado.preparar(page, (tipo, guion) => {
        (tipo === 'resumen' ? mensajes.guiones.resumen : mensajes.guiones.guardar).push(guion);
      });
      await asentado(dialogo(page));

      await sinViolaciones(page);
    });
  });
});

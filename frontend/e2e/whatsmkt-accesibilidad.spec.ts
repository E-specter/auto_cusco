/**
 * Automated accessibility (WCAG 2.1 A and AA rules of axe-core) on the WhatsMKT screens of T-WM-F1a, in the
 * light and dark themes, at 1280 and 360 px (RF-WM-44), including the states where problems hide: the
 * dropdown open and the errors under a row, a time slot, the name template and a limit.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiWhatsmkt, errorWhatsmkt, montarApiWhatsmkt } from './api-falsa-whatsmkt';
import { mensajeFalso, mensajesFalsos, montarMensajesWhatsmkt } from './api-falsa-whatsmkt-mensajes';
import { campanaFalsa, montarCampanaWhatsmkt, texto } from './api-falsa-whatsmkt-campana';
import { informeFalso, montarSeguimientoWhatsmkt, seguimientoFalso } from './api-falsa-whatsmkt-seguimiento';
import { json } from './apoyo';
import { montarSeleccion } from './apoyo-seleccion';

const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

// Contrast measured mid-entrance reads a half-faded paragraph as a failure: with reduced motion every screen
// lands in its final state at once, which is also a real mode the product supports.
test.use({ reducedMotion: 'reduce' });

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map(
    (v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, 160)} → ${(n.failureSummary ?? '').replace(/\s+/g, ' ')}`).join(' | ')}`,
  );
  expect(resumen).toEqual([]);
}

const anchos = [
  ['1280 px', { width: 1280, height: 900 }],
  ['360 px', { width: 360, height: 900 }],
] as const;

for (const tema of ['light', 'dark'] as const) {
  for (const [nombreAncho, tamano] of anchos) {
    test.describe(`WhatsMKT, tema ${tema === 'light' ? 'claro' : 'oscuro'}, ${nombreAncho}`, () => {
      test.beforeEach(async ({ page }) => {
        await page.setViewportSize(tamano);
        await page.addInitScript((elegido) => {
          localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
        }, tema);
        const api = apiWhatsmkt();
        await montarApiWhatsmkt(page, api);
        // The settings read the saved messages and the default definition; what a spec registers after this one answers first.
        await montarMensajesWhatsmkt(page, mensajesFalsos(), api);
      });

      test('campaña, sin selección elegida', async ({ page }) => {
        await montarCampanaWhatsmkt(page, campanaFalsa());
        await montarSeleccion(page);
        await page.goto('/whatsmkt/campana');
        await expect(page.getByRole('heading', { name: 'Campaña de WhatsMKT', level: 1 })).toBeVisible();
        await expect(page.locator('[data-guardia]')).toBeVisible();
        await sinViolaciones(page);
      });

      test('campaña, con la previsualización del lote, sus problemas y los productos fuera de las campañas', async ({ page }) => {
        await montarCampanaWhatsmkt(
          page,
          campanaFalsa({
            problemasExtra: [
              { codigo: 'sin_supervisores', detalle: 'Sin supervisores', segmento: null, parametros: {} },
              { codigo: 'sin_whatsapp', detalle: 'Sin WhatsApp', segmento: '1_a_8', parametros: {} },
            ],
          }),
        );
        await montarSeleccion(page);
        await page.goto('/whatsmkt/campana');
        await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 1000' });
        // The fixture has no default definition: choosing one is what lets the preview be asked for.
        await page.locator('#wm-definicion').selectOption({ label: 'Contactos WhatsMKT' });
        await page.locator('[data-franja="horario_1"]').check();
        await expect(page.locator('[data-campana]')).toBeVisible();
        await expect(page.locator('[data-fuera]')).toBeVisible();
        await expect(page.locator('[data-previa]')).toHaveAttribute('data-calculando', 'false');
        await sinViolaciones(page);
      });

      test('campaña, con la ficha del lote creado, con su aviso y la subida de un archivo archivado', async ({ page }) => {
        // A message with the link needs the shared WhatsApp to be created (W-1); the card's notice is the one the fake scripts.
        await page.route('**/api/contacto', (route) => json(route, 200, { whatsapp: '900000123' }));
        await montarCampanaWhatsmkt(page, campanaFalsa({ avisosFicha: ['sin_whatsapp'] }));
        await montarSeleccion(page);
        await page.goto('/whatsmkt/campana');
        await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 1000' });
        await page.locator('#wm-definicion').selectOption({ label: 'Contactos WhatsMKT' });
        await page.locator('[data-franja="horario_1"]').check();
        // The fixture's segments own no message: each one that will make a campaign needs its own, or nothing can be created.
        await page.locator('#wm-mensaje-preventiva').selectOption({ label: 'Preventivo' });
        await page.locator('#wm-mensaje-1_a_8').selectOption({ label: 'Tramo 2' });
        // An archived file found again: its status and «Restaurar y usar» are on screen next to the select.
        await page.getByLabel('Texto + archivo').check();
        await page.locator('[data-subir-entrada="adjunto"]').setInputFiles({ name: 'spot-anterior.mp4', mimeType: 'video/mp4', buffer: Buffer.from('sintetico') });
        await expect(page.getByRole('button', { name: 'Restaurar y usar' }).first()).toBeVisible();
        await sinViolaciones(page);
        await page.getByLabel('Solo texto').check();
        await expect(page.locator('[data-crear]')).toBeEnabled();
        await page.locator('[data-crear]').click();
        await expect(page.locator('#wm-sec-ficha')).toBeVisible();
        await expect(page.locator('[data-ficha-avisos]')).toBeVisible();
        await sinViolaciones(page);
      });

      // Back from Columnas de carga (T-WM-F2b): the announcement of the definition chosen, the notice of one that is gone, the error of one that is not WhatsMKT's.
      // T-WM-F12: a campaign whose file was renumbered, in the preview and on its card.
      test('campaña, con la previsualización de un archivo renumerado y la ficha con su aviso', async ({ page }) => {
        await page.route('**/api/contacto', (route) => json(route, 200, { whatsapp: '900000123' }));
        await montarCampanaWhatsmkt(
          page,
          campanaFalsa({ definicion: 4, textos: [texto(101, 'Preventivo'), texto(102, 'Tramo 2')], usadas: { 101: [1, 2, 4], 102: [1, 2, 3, 4] } }),
        );
        await montarSeleccion(page);
        await page.goto('/whatsmkt/campana');
        await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 1000' });
        await page.locator('#wm-definicion').selectOption({ label: 'Contactos WhatsMKT' });
        await page.locator('[data-franja="horario_1"]').check();
        await page.locator('#wm-mensaje-preventiva').selectOption({ label: 'Preventivo' });
        await page.locator('#wm-mensaje-1_a_8').selectOption({ label: 'Tramo 2' });
        await expect(page.locator('[data-campana]')).toBeVisible();
        await expect(page.locator('[data-previa]')).toHaveAttribute('data-calculando', 'false');
        await expect(page.locator('[data-macros-renumeradas]')).toBeVisible();
        await sinViolaciones(page);
        await page.locator('[data-campanas] button').nth(1).click();
        await sinViolaciones(page);
        await expect(page.locator('[data-crear]')).toBeEnabled();
        await page.locator('[data-crear]').click();
        await expect(page.locator('#wm-sec-ficha')).toBeVisible();
        await expect(page.locator('#wm-sec-ficha [data-ficha-datos] .field__hint')).toBeVisible();
        await sinViolaciones(page);
      });

      // T-WM-F5: a message with 6 macros is an error of its campaign, with the way to the settings.
      test('campaña, con un mensaje de 6 macros: el error en el resumen y «Editar en la configuración»', async ({ page }) => {
        await montarCampanaWhatsmkt(
          page,
          campanaFalsa({ definicion: 7, textos: [texto(101, 'Preventivo'), texto(102, 'Tramo 2')], usadas: { 101: [1, 2, 3, 4, 5, 6], 102: [1, 2] } }),
        );
        await montarSeleccion(page);
        await page.goto('/whatsmkt/campana');
        await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 1000' });
        await page.locator('#wm-definicion').selectOption({ label: 'Contactos WhatsMKT' });
        await page.locator('[data-franja="horario_1"]').check();
        await page.locator('#wm-mensaje-preventiva').selectOption({ label: 'Preventivo' });
        await page.locator('#wm-mensaje-1_a_8').selectOption({ label: 'Tramo 2' });
        await expect(page.locator('[data-previa]')).toHaveAttribute('data-calculando', 'false');
        await expect(page.locator('[data-problemas-lista]').getByRole('link', { name: 'Editar en la configuración' })).toBeVisible();
        await expect(page.locator('[data-crear]')).toBeDisabled();
        await sinViolaciones(page);
      });

      test('campaña, de vuelta de Columnas con la definición elegida y su anuncio', async ({ page }) => {
        await montarCampanaWhatsmkt(page, campanaFalsa());
        await montarSeleccion(page);
        await page.goto('/whatsmkt/campana?definicion=12&version=1');
        await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 1000' });
        await expect(page.locator('[data-definicion-anuncio]')).toHaveText('Se eligió «Contactos WhatsMKT con apellido», versión 1.');
        await sinViolaciones(page);
      });

      test('campaña, de vuelta con una definición que ya no existe, con su aviso', async ({ page }) => {
        await montarCampanaWhatsmkt(page, campanaFalsa());
        await montarSeleccion(page);
        await page.goto('/whatsmkt/campana?definicion=99&version=1');
        await page.getByLabel('Selección guardada').selectOption({ label: 'Preventiva top 1000' });
        await expect(page.locator('[data-definicion-noexiste]')).toBeVisible();
        await sinViolaciones(page);
      });

      test('configuración, recién vuelta de Columnas con la definición elegida y su anuncio', async ({ page }) => {
        await page.goto('/whatsmkt/configuracion?definicion=12&version=1');
        await expect(page.locator('[data-definicion-anuncio]')).toHaveText(
          'Se eligió «Contactos WhatsMKT con apellido», versión 1. Falta guardarla como definición por defecto.',
        );
        await sinViolaciones(page);
      });

      test('configuración, de vuelta con una definición que no es de WhatsMKT, con su error', async ({ page }) => {
        await page.goto('/whatsmkt/configuracion?definicion=13&version=1');
        await expect(page.locator('[data-definicion-error]')).toHaveText('La definición elegida no es de WhatsMKT.');
        await sinViolaciones(page);
      });

      // The report (T-WM-F3b): the reconciliation with a total that differs, the refusal under the field, and the confirmation to replace one.
      test('seguimiento, con la conciliación y el aviso de que el total del informe no coincide', async ({ page }) => {
        const estado = seguimientoFalso();
        estado.campanas.find((c) => c.resumen.id === 36)!.informe = informeFalso(36, { total_informado: 101, filas: 99, coincide_total: false });
        await montarSeguimientoWhatsmkt(page, estado);
        await page.goto('/whatsmkt/seguimiento?campana=36');
        await expect(page.locator('[data-conciliacion-total]')).toBeVisible();
        await expect(page.locator('[data-conciliacion-tablas] table')).toHaveCount(2);
        await sinViolaciones(page);
      });

      test('seguimiento, con el error del informe bajo su campo y el aviso de pendiente', async ({ page }) => {
        const estado = seguimientoFalso();
        estado.respuestas.informe = [{ estado: 422, cuerpo: errorWhatsmkt('informe_sin_encabezados') }];
        await montarSeguimientoWhatsmkt(page, estado);
        await page.goto('/whatsmkt/seguimiento?campana=37');
        // The detail resets the form when it opens: the file is chosen once it is there.
        await expect(page.locator('[data-detalle]')).toBeVisible();
        await page.locator('#wm-informe').setInputFiles({ name: 'informe.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('sintetico') });
        await page.getByRole('button', { name: 'Importar informe', exact: true }).click();
        await expect(page.locator('[data-informe-error]')).not.toBeEmpty();
        await expect(page.locator('[data-detalle-pendiente]')).toBeVisible();
        await sinViolaciones(page);
      });

      test('seguimiento, con la confirmación de reemplazar un informe', async ({ page }) => {
        await montarSeguimientoWhatsmkt(page, seguimientoFalso());
        await page.goto('/whatsmkt/seguimiento?campana=36');
        // The detail resets the form when it opens: the file is chosen once it is there.
        await expect(page.locator('[data-detalle]')).toBeVisible();
        await page.locator('#wm-informe').setInputFiles({ name: 'informe.xlsx', mimeType: 'application/octet-stream', buffer: Buffer.from('sintetico') });
        await page.getByRole('button', { name: 'Importar informe', exact: true }).click();
        await expect(page.locator('[data-dialog="confirmar"]')).toBeVisible();
        await sinViolaciones(page);
      });

      test('seguimiento, con la lista que no se pudo actualizar y su aviso para reintentar', async ({ page }) => {
        const estado = seguimientoFalso();
        estado.fallos.lista = [null, { estado: 500, cuerpo: { detail: 'No responde' } }, { estado: 500, cuerpo: { detail: 'No responde' } }];
        await montarSeguimientoWhatsmkt(page, estado);
        await page.goto('/whatsmkt/seguimiento');
        await page.locator('tr[data-campana="37"]').getByRole('button', { name: /^Descartar/ }).click();
        await page.locator('[data-dialog="confirmar"]').getByRole('button', { name: 'Descartar', exact: true }).click();
        await page.locator('[data-dialog="error"]').getByRole('button', { name: 'Cerrar' }).click();
        await expect(page.locator('[data-lista-vieja]')).toBeVisible();
        await sinViolaciones(page);
      });

      test('seguimiento, con la lista y el detalle abierto con sus productos fuera del lote', async ({ page }) => {
        await montarSeguimientoWhatsmkt(page, seguimientoFalso());
        await page.goto('/whatsmkt/seguimiento?campana=37');
        await expect(page.getByRole('heading', { name: 'Seguimiento de WhatsMKT', level: 1 })).toBeVisible();
        await expect(page.locator('[data-detalle]')).toBeVisible();
        await sinViolaciones(page);
        // The folded list open: its table and its pager are on screen too.
        await page.locator('[data-detalle-fuera-titulo]').click();
        await expect(page.locator('[data-detalle-fuera-tabla] tbody tr').first()).toBeVisible();
        await sinViolaciones(page);
      });

      test('seguimiento, con las descartadas y la confirmación de eliminar', async ({ page }) => {
        await montarSeguimientoWhatsmkt(page, seguimientoFalso());
        await page.goto('/whatsmkt/seguimiento?vista=descartadas');
        await expect(page.locator('tr[data-campana="30"]')).toBeVisible();
        await sinViolaciones(page);
        await page.locator('tr[data-campana="30"]').getByRole('button', { name: /^Eliminar definitivamente/ }).click();
        await expect(page.locator('[data-dialog="confirmar"]')).toBeVisible();
        await sinViolaciones(page);
      });

      test('configuración, con todos sus paneles y el aviso del WhatsApp de contacto a la vista', async ({ page }) => {
        await page.goto('/whatsmkt/configuracion');
        await expect(page.locator('[data-contenido]')).toBeVisible();
        // Without a shared number and with enabled messages that carry the link, the notice with its link shows (T-WM-B17).
        await expect(page.locator('[data-sin-whatsapp]')).toBeVisible();
        await expect(page.locator('[data-sin-whatsapp] a')).toHaveText('Datos de contacto');
        await sinViolaciones(page);
      });

      test('configuración, con los archivados abiertos y el error de la subida', async ({ page }) => {
        await page.goto('/whatsmkt/configuracion');
        await expect(page.locator('[data-contenido]')).toBeVisible();
        // The library fold open, with its table of archived attachments.
        await page.locator('[data-biblioteca-archivados] summary').click();
        await expect(page.getByRole('table', { name: 'Adjuntos archivados' })).toBeVisible();

        await page.locator('#wm-adjunto').setInputFiles({ name: 'datos.txt', mimeType: 'text/plain', buffer: Buffer.from('sintetico') });
        await page.getByRole('button', { name: 'Subir un archivo' }).click();
        await expect(page.locator('[data-adjunto-error]')).not.toBeEmpty();

        await sinViolaciones(page);
      });

      test('configuración, con el error de una franja, el del nombre y el de un tope', async ({ page }) => {
        await page.goto('/whatsmkt/configuracion');
        await expect(page.locator('[data-contenido]')).toBeVisible();

        await page.locator('#wm-h1-fin').fill('08:00');
        await page.locator('#wm-h1-fin').blur();
        await expect(page.locator('[data-franja="horario_1"] [data-franja-error]')).not.toBeEmpty();

        await page.locator('#wm-plantilla').fill(`${'a'.repeat(64)}{segmento}`);
        await expect(page.locator('[data-plantilla-error]')).not.toBeEmpty();

        // A limit says its error on leaving the field.
        await page.locator('#wm-tope-mensaje').fill('0');
        await page.locator('#wm-tope-mensaje').blur();
        await expect(page.locator('[data-tope-error="tope_mensaje"]')).not.toBeEmpty();

        await sinViolaciones(page);
      });

      // The message in the common editor (T-WM-F4): the summary of problems with its links, the counter over the limit, the panel of a pill with no
      // functions and its link to Columnas, and the preview with a row of the definition.
      test('configuración, con los mensajes: el resumen de problemas, el tope pasado y la vista previa', async ({ page }) => {
        const api = apiWhatsmkt();
        api.configuracion.definicion_defecto_id = 11;
        api.configuracion.tope_mensaje = 30;
        api.contacto.whatsapp = '900000123';
        api.segmentos[0].texto_guardado_id = 101;
        api.segmentos[1].texto_guardado_id = 102;
        const mensajes = mensajesFalsos();
        mensajes.textos.textos.push(mensajeFalso(106, 'Con una macro de más', ['Hola 😀 [$MACRO7$] y [whatsapp]']));
        await montarApiWhatsmkt(page, api);
        await montarMensajesWhatsmkt(page, mensajes, api);
        await page.goto('/whatsmkt/configuracion');
        await expect(page.locator('#wm-mensajes-segmento')).toHaveAttribute('data-montado', 'true');
        await expect(page.locator('#wm-msg-segmento-editor [data-tramo="2"]')).toHaveValue(/tu cuota vence el/);
        await page.locator('#wm-mensajes-segmento [data-textos-select]').selectOption('106');
        const resumen = page.locator('#wm-mensajes-segmento [data-textos-editor] > .editor-texto__resumen');
        await expect(resumen.locator('li')).toHaveCount(3);
        await expect(page.locator('#wm-msg-segmento-editor [data-largo-nivel]')).toHaveText('Pasa el tope');
        await expect(page.locator('#wm-mensajes-segmento .wm-vista__texto')).toContainText('https://wa.me/+51900000123');
        await sinViolaciones(page);
      });

      test('configuración, con el panel de una píldora con funciones y el buscador de variables abierto', async ({ page }) => {
        const api = apiWhatsmkt();
        api.configuracion.definicion_defecto_id = 11;
        api.segmentos[0].texto_guardado_id = 101;
        await montarApiWhatsmkt(page, api);
        await montarMensajesWhatsmkt(page, mensajesFalsos(), api);
        await page.goto('/whatsmkt/configuracion');
        await expect(page.locator('#wm-mensajes-segmento')).toHaveAttribute('data-montado', 'true');
        await expect(page.locator('#wm-msg-segmento-editor [data-tramo="2"]')).toHaveValue(/tu cuota vence el/);
        await page.locator('#wm-msg-segmento-editor [data-linea]').getByRole('button', { name: /^Titular, macro 1\./ }).click();
        await expect(page.locator('#wm-msg-segmento-editor').getByRole('button', { name: 'Agregar función', exact: true })).toBeVisible();
        await sinViolaciones(page);
        await page.locator('#wm-msg-segmento-editor [data-tramo="6"]').click();
        await page.keyboard.type('[@');
        await expect(page.locator('#wm-msg-segmento-editor').getByRole('listbox', { name: 'Elegir una variable' })).toBeVisible();
        await sinViolaciones(page);
      });

      // T-WM-F6: the block of the macros of the saved definition, with a macro used by an enabled message and a disabled one, and one that nobody uses.
      test('configuración, con el bloque de las macros y los mensajes que las usan', async ({ page }) => {
        const api = apiWhatsmkt();
        api.configuracion.definicion_defecto_id = 11;
        api.segmentos[0].texto_guardado_id = 101;
        const mensajes = mensajesFalsos();
        mensajes.definicion.nombre = 'Contactos WhatsMKT';
        mensajes.definicion.columnas = [
          { etiqueta: 'Nombres del titular', pieza: { nombre: 'titular', funciones: [] } },
          { etiqueta: 'Fecha de vencimiento', pieza: { nombre: 'fecha_vencimiento_cuota', funciones: [] } },
          { etiqueta: 'Monto de la cuota', pieza: { nombre: 'monto_cuota', funciones: [] } },
        ];
        mensajes.textos.textos = [
          mensajeFalso(101, 'Preventivo', ['Hola [$MACRO1$], tu cuota de [$MACRO3$]. INFO por [whatsapp]']),
          mensajeFalso(102, 'Tramo 1 a 8', ['Hola [$MACRO1$].'], { deshabilitado_en: '2026-10-10T10:00:00-05:00' }),
        ];
        await montarApiWhatsmkt(page, api);
        await montarMensajesWhatsmkt(page, mensajes, api);
        await page.goto('/whatsmkt/configuracion');
        await expect(page.locator('[data-uso-macros] li')).toHaveCount(3);
        await expect(page.locator('[data-uso-macros] li').first().locator('.field__hint')).toContainText('(deshabilitado)');
        await sinViolaciones(page);
      });
    });
  }

  test(`el desplegable de WhatsMKT abierto, tema ${tema === 'light' ? 'claro' : 'oscuro'}`, async ({ page }) => {
    await page.addInitScript((elegido) => {
      localStorage.setItem('app:appearance', JSON.stringify({ theme: elegido, language: 'es' }));
    }, tema);
    await montarApiWhatsmkt(page, apiWhatsmkt());
    // The settings read the saved messages and the default definition; what a spec registers after this one answers first.
    await montarMensajesWhatsmkt(page, mensajesFalsos());
    // The campaign screen reads the selection, the saved texts and a definition: without them it opens its error dialog.
    await montarCampanaWhatsmkt(page, campanaFalsa());
    await montarSeleccion(page);
    await page.goto('/whatsmkt/campana');

    await page.getByRole('button', { name: 'WhatsMKT' }).click();
    await expect(page.getByRole('link', { name: 'WhatsMKT: campaña' })).toBeVisible();

    await sinViolaciones(page);
  });
}

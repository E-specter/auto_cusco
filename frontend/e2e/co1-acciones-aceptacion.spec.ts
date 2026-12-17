/**
 * Criterios 7 a 10 de T-UX-2-CO-1: «Editar» lleva texto y es la primera acción de la fila; subir, bajar,
 * duplicar y quitar siguen como iconos; en solo lectura «Ver» reemplaza a «Editar»; y abrir otra fila cierra
 * la que estaba abierta (motor-texto-enriquecido-interfaz.md §15.2 y §15.6).
 *
 * Escrito desde el corte y la regla, sin leer la implementación. Los datos son sintéticos.
 */
import { expect, test } from '@playwright/test';

import {
  accionesDe,
  arrancar,
  celdaContenido,
  colorDeToken,
  COLUMNAS_CON_VACIA,
  coloresDe,
  MENSAJE,
  primerTrazoDe,
  TEXTOS,
  tieneClases,
  trazoDe,
  VACIA,
  DOS_VERSIONES,
} from './co1-apoyo';

const T = TEXTOS.es;

test.describe('criterio 7: «Editar» lleva texto', () => {
  test('es btn btn--sm, con el icono pencil y el texto «Editar»; con la fila abierta dice «Cerrar» con chevron-up', async ({
    page,
  }) => {
    await arrancar(page);
    const editar = page.getByRole('button', { name: T.editar('mensaje'), exact: true });

    await expect(editar).toHaveText(T.corto.editar);
    await expect(editar).toHaveAccessibleName(T.editar('mensaje'));
    expect(await tieneClases(editar, ['btn', 'btn--sm'])).toBe(true);
    expect(await tieneClases(editar, ['btn--icon'])).toBe(false);
    expect(await trazoDe(editar.locator('svg').first())).toBe(primerTrazoDe('pencil'));

    await editar.click();

    const cerrar = page.getByRole('button', { name: T.cerrar('mensaje'), exact: true });
    await expect(cerrar).toHaveText(T.corto.cerrar);
    await expect(cerrar).toHaveAccessibleName(T.cerrar('mensaje'));
    expect(await trazoDe(cerrar.locator('svg').first())).toBe(primerTrazoDe('chevron-up'));
  });
});

test.describe('criterio 8: las demás acciones siguen como iconos', () => {
  test('subir, bajar, duplicar y quitar son iconos sin texto, después de «Editar»', async ({ page }) => {
    await arrancar(page);
    const acciones = accionesDe(page, T, 'mensaje');
    const orden = [T.editar('mensaje'), T.subir('mensaje'), T.bajar('mensaje'), T.duplicar('mensaje'), T.quitar('mensaje')];

    await expect(acciones).toHaveCount(orden.length);
    await Promise.all(
      orden.map(async (nombre, indice) => {
        await expect(acciones.nth(indice)).toHaveAccessibleName(nombre);
        if (indice > 0) {
          expect(await tieneClases(acciones.nth(indice), ['btn--icon'])).toBe(true);
          expect(await acciones.nth(indice).innerText()).toBe('');
        }
      }),
    );
  });
});

test.describe('criterio 9: en una versión de solo lectura', () => {
  test('«Ver» con el icono eye; el resumen abre la fila; una columna vacía dice «Sin contenido», sin color de acción', async ({
    page,
  }) => {
    await arrancar(page, { columnas: COLUMNAS_CON_VACIA, versiones: DOS_VERSIONES, version: '1' });
    const ver = page.getByRole('button', { name: T.ver('mensaje'), exact: true });

    await expect(ver).toHaveText(T.corto.ver);
    await expect(ver).toHaveAccessibleName(T.ver('mensaje'));
    expect(await trazoDe(ver.locator('svg').first())).toBe(primerTrazoDe('eye'));
    await expect(page.getByRole('button', { name: T.editar('mensaje'), exact: true })).toHaveCount(0);

    const resumen = celdaContenido(page, MENSAJE);
    const detalle = await resumen.getAttribute('aria-controls');
    await resumen.click();
    await expect(page.locator(`[id="${detalle}"]`)).toBeVisible();

    const celdaVacia = page.locator('td[data-celda="contenido"]').nth(VACIA);
    await expect(celdaVacia).toContainText(T.corto.vacio);
    await expect(page.getByText(T.corto.agregar, { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: T.agregarA('vacia'), exact: true })).toHaveCount(0);
    expect(await coloresDe(celdaVacia)).not.toContain(await colorDeToken(page, '--color-accent-text'));
  });
});

test.describe('criterio 10: abrir otra fila cierra la que estaba abierta', () => {
  test('«Editar» de otra columna cierra la fila abierta', async ({ page }) => {
    await arrancar(page);
    const editarMensaje = page.getByRole('button', { name: T.editar('mensaje'), exact: true });
    const detalleMensaje = await editarMensaje.getAttribute('aria-controls');

    await editarMensaje.click();
    await expect(page.getByRole('button', { name: T.cerrar('mensaje'), exact: true })).toHaveAttribute('aria-expanded', 'true');
    await page.getByRole('button', { name: T.editar('telefono'), exact: true }).click();

    await expect(page.getByRole('button', { name: T.editar('mensaje'), exact: true })).toHaveAttribute('aria-expanded', 'false');
    await expect(page.getByRole('button', { name: T.cerrar('telefono'), exact: true })).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator(`[id="${detalleMensaje}"]`)).toHaveCount(0);
    await expect(page.locator('#columna-editor')).toHaveCount(1);
  });
});

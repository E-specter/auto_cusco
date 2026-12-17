/**
 * Criterio 11 de T-UX-2-CO-1: a 360 px, en la tabla apilada, el botón de Contenido ocupa el ancho de su celda y
 * queda debajo de su etiqueta; «Editar» va primero con su texto y no se corta; y ningún botón de la fila mide
 * menos de 44 × 44 px (motor-texto-enriquecido-interfaz.md §15.4).
 *
 * Escrito desde el corte y la regla, sin leer la implementación. Los datos son sintéticos.
 */
import { expect, test, type Page } from '@playwright/test';

import {
  accionesDe,
  ALTO,
  ANCHO_MOVIL,
  arrancar,
  BOTONES_DE_FILA,
  celdaContenido,
  MENSAJE,
  MINIMO_TACTIL,
  TELEFONO,
  TEXTOS,
  TOLERANCIA_PX,
} from './co1-apoyo';

const T = TEXTOS.es;

/** Las cajas de los botones de una fila: el resumen de Contenido y sus cinco acciones. Espera a que la fila esté pintada. */
async function cajasDeFila(page: Page, indice: number, nombre: string) {
  await expect(celdaContenido(page, indice)).toBeVisible();
  await expect(accionesDe(page, T, nombre)).toHaveCount(BOTONES_DE_FILA - 1);
  const botones = [celdaContenido(page, indice), ...(await accionesDe(page, T, nombre).all())];
  return Promise.all(botones.map((boton) => boton.boundingBox()));
}

test.describe('criterio 11: a 360 px', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: ANCHO_MOVIL, height: ALTO });
  });

  test('el botón de Contenido ocupa el ancho de su celda y queda debajo de la etiqueta de la columna', async ({ page }) => {
    await arrancar(page);
    const resumen = celdaContenido(page, MENSAJE);

    const medidas = await resumen.evaluate((el: Element) => {
      const td = el.closest('td');
      if (td === null) return null;
      const estilo = getComputedStyle(td);
      const interior = td.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
      // La etiqueta es el ::before de la celda (ui.css, tabla apilable ancha). No tiene caja en el DOM: se mide
      // por su letra y su margen, que van delante del botón.
      const etiqueta = getComputedStyle(td, '::before');
      const bajoEtiqueta = parseFloat(etiqueta.fontSize) + parseFloat(etiqueta.marginBottom);
      return {
        boton: el.getBoundingClientRect().width,
        interior,
        arribaBoton: el.getBoundingClientRect().top - td.getBoundingClientRect().top,
        bajoEtiqueta,
      };
    });

    expect(medidas).not.toBeNull();
    if (medidas === null) return;
    expect(Math.abs(medidas.boton - medidas.interior)).toBeLessThanOrEqual(TOLERANCIA_PX);
    expect(medidas.arribaBoton).toBeGreaterThanOrEqual(medidas.bajoEtiqueta - TOLERANCIA_PX);
  });

  test('«Editar» va primero, con su texto, y no se corta', async ({ page }) => {
    await arrancar(page);
    const editar = page.getByRole('button', { name: T.editar('mensaje'), exact: true });

    await expect(editar).toHaveText(T.corto.editar);
    await expect(accionesDe(page, T, 'mensaje').first()).toHaveAccessibleName(T.editar('mensaje'));
    expect(await editar.evaluate((el: Element, tolerancia: number) => el.scrollWidth <= el.clientWidth + tolerancia, TOLERANCIA_PX)).toBe(
      true,
    );
  });

  test('ningún botón de la fila mide menos de 44 × 44 px, en la fila de «telefono» y en la de «mensaje»', async ({ page }) => {
    await arrancar(page);

    const filas = await Promise.all([cajasDeFila(page, TELEFONO, 'telefono'), cajasDeFila(page, MENSAJE, 'mensaje')]);

    filas.forEach((cajas) => {
      expect(cajas).toHaveLength(BOTONES_DE_FILA);
      expect(cajas.every((caja) => caja !== null && caja.width >= MINIMO_TACTIL && caja.height >= MINIMO_TACTIL)).toBe(true);
    });
  });
});

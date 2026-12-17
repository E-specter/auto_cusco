/**
 * Criterio 12 de T-UX-2-CO-1: los textos nuevos de Contenido, «Editar», «Cerrar» y «Ver» salen en es y en
 * (motor-texto-enriquecido-interfaz.md §15.5). Cada idioma se prueba en edición y en solo lectura.
 *
 * Escrito desde el corte y la regla, sin leer la implementación. Los datos son sintéticos.
 */
import { expect, test } from '@playwright/test';

import {
  accionesDe,
  arrancar,
  celdaContenido,
  COLUMNAS_CON_VACIA,
  DOS_VERSIONES,
  MENSAJE,
  TEXTOS,
  VACIA,
  type Idioma,
} from './co1-apoyo';

const IDIOMAS: Idioma[] = ['es', 'en'];

IDIOMAS.forEach((idioma) => {
  const T = TEXTOS[idioma];

  test.describe(`criterio 12 (${idioma})`, () => {
    test('en edición: el resumen, «Agregar contenido», «Editar» y, abierta, «Cerrar»', async ({ page }) => {
      await arrancar(page, { columnas: COLUMNAS_CON_VACIA, idioma });
      const resumen = celdaContenido(page, MENSAJE);

      await expect(resumen).toHaveText(T.textoMensaje);
      await expect(resumen).toHaveAccessibleName(T.resumen(T.textoMensaje, 'mensaje'));
      await expect(page.getByRole('button', { name: T.agregarA('vacia'), exact: true })).toHaveText(T.corto.agregar);

      const editar = page.getByRole('button', { name: T.editar('mensaje'), exact: true });
      await expect(editar).toHaveText(T.corto.editar);
      await editar.click();

      await expect(page.getByRole('button', { name: T.cerrar('mensaje'), exact: true })).toHaveText(T.corto.cerrar);
    });

    test('en solo lectura: «Ver» y «Sin contenido»', async ({ page }) => {
      await arrancar(page, { columnas: COLUMNAS_CON_VACIA, idioma, versiones: DOS_VERSIONES, version: '1' });

      await expect(page.getByRole('button', { name: T.ver('mensaje'), exact: true })).toHaveText(T.corto.ver);
      await expect(page.locator('td[data-celda="contenido"]').nth(VACIA)).toContainText(T.corto.vacio);
    });

    test('las acciones de la fila llevan su nombre accesible', async ({ page }) => {
      await arrancar(page, { idioma });
      const acciones = accionesDe(page, T, 'mensaje');
      const nombres = [T.editar('mensaje'), T.subir('mensaje'), T.bajar('mensaje'), T.duplicar('mensaje'), T.quitar('mensaje')];

      await Promise.all(nombres.map((nombre, indice) => expect(acciones.nth(indice)).toHaveAccessibleName(nombre)));
    });
  });
});

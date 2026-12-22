/** T-HI-F33: «Ir al problema» de una columna en `/columnas` llega siempre a un control. Datos sintéticos. */
import { expect, test, type Page } from '@playwright/test';

import { apiVacia, montarApi } from './api-falsa';
import { apiDefiniciones, contenidoSintetico, definicionFalsa, manejadorDefiniciones } from './api-falsa-definiciones';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido } from './api-falsa-texto-enriquecido';

async function guardarConProblema(page: Page, parcial: Record<string, unknown>): Promise<void> {
  const definicion = definicionFalsa({ id: 1, nombre: 'SMS F33', versiones: 1, plataforma: null });
  const [modelo] = contenidoSintetico().columnas;
  definicion.versiones[0].contenido.columnas = [{ ...modelo, nombre: 'a', orden: 0 }];
  const api = apiDefiniciones();
  api.definiciones.push(definicion);
  const problema = { codigo: 'definicion_invalida', detalle: 'Problema sintético', columna: 0, segmento: null, campo: null, ubicacion: null, nombre: null, ...parcial };
  api.respuestas.guardarVersion = [{ estado: 400, cuerpo: { detail: 'No se puede guardar', codigo: 'definicion_invalida', problemas: [problema] } }];
  const base = apiVacia();
  base.manejadores = [manejarTextoEnriquecido(apiTextoEnriquecidoVacia()), manejadorDefiniciones(api)];
  await montarApi(page, base);
  await page.addInitScript(() => localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: 'es' })));
  await page.goto('/columnas');
  await page.getByLabel('Definición guardada').selectOption('1');
  await page.locator('[data-campo="nombre"][data-columna]').fill('b');
  await page.locator('.cl-pie [data-guardar]').click();
}

const ir = (page: Page) => page.locator('.cl-pie [data-resumen]:visible').getByRole('button', { name: 'Ir al problema' }).first();
const filaAbrir = (page: Page) => page.locator('[data-filas] .table__abrir');
const enElEditor = (page: Page) => page.locator('#columna-editor :focus');

test('un veto con campo null va al nombre de la columna sin abrir la fila', async ({ page }) => {
  await guardarConProblema(page, { codigo: 'regla_de_la_plataforma' });
  await ir(page).click();
  await expect(page.locator('[data-campo="nombre"][data-columna]')).toBeFocused();
  await expect(filaAbrir(page)).toHaveAttribute('aria-expanded', 'false');
});

test('un problema de la expresión con la fila cerrada deja el foco en el editor', async ({ page }) => {
  await guardarConProblema(page, { codigo: 'variable_desconocida', campo: 'expresion' });
  await ir(page).click();
  await expect(enElEditor(page)).toBeFocused();
});

test('dos pulsaciones seguidas no cierran la fila y el foco queda en el editor', async ({ page }) => {
  await guardarConProblema(page, { codigo: 'variable_desconocida' });
  await ir(page).dblclick();
  await expect(enElEditor(page)).toBeFocused();
  await expect(filaAbrir(page)).toHaveAttribute('aria-expanded', 'true');
});

test('un problema del tipo va al selector de tipo', async ({ page }) => {
  await guardarConProblema(page, { campo: 'tipo' });
  await ir(page).click();
  await expect(page.locator('[data-campo="tipo"]')).toBeFocused();
});

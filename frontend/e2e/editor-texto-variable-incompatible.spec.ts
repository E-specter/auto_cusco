/**
 * T-HI-F26 (docs/motor-texto-enriquecido-interfaz.md §2.6): un parámetro en «Otra variable» cuya variable guardada no
 * sirve la muestra primero, elegida y con `disabled`, con su porqué y un hint de advertencia. Sobre la página de prueba
 * del editor, con el motor falso: `sumar_dias` pide un número en `dias`. Todo es sintético.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import type { components } from '../src/lib/contrato-api';
import { apiVacia, montarApi } from './api-falsa';
import { apiTextoEnriquecidoVacia, manejarTextoEnriquecido, type ApiFalsaTextoEnriquecido } from './api-falsa-texto-enriquecido';

test.use({ reducedMotion: 'reduce' });

type Variable = components['schemas']['VariableRespuesta'];

const conVariable = (variable: string) => ({
  nodos: [
    { tipo: 'variable', nombre: 'fecha_vencimiento_cuota', funciones: [{ nombre: 'sumar_dias', args: [{ variable }] }] },
  ],
});

interface Caso {
  ajustar?: (motor: ApiFalsaTextoEnriquecido) => void;
  extra?: string;
  idioma?: 'es' | 'en';
  tema?: 'light' | 'dark';
}

async function abrir(page: Page, variable: string, caso: Caso = {}) {
  const motor = apiTextoEnriquecidoVacia();
  caso.ajustar?.(motor);
  const api = apiVacia();
  api.manejadores = [manejarTextoEnriquecido(motor)];
  await montarApi(page, api);
  await page.addInitScript(
    (apariencia) => localStorage.setItem('app:appearance', JSON.stringify(apariencia)),
    { theme: caso.tema ?? 'light', language: caso.idioma ?? 'es' },
  );
  await page.goto(
    `/pruebas/editor-texto?componente=editor&expresion=${encodeURIComponent(JSON.stringify(conVariable(variable)))}${caso.extra ?? ''}`,
  );
  await expect(page.locator('body')).toHaveAttribute('data-montado', 'true');
  await page.locator('#editor-prueba [data-pieza]').first().click();
  return motor;
}

const editor = (page: Page) => page.locator('#editor-prueba');
const lista = (page: Page) => editor(page).locator('select[data-control-parametro="0:dias"]');
const aviso = (page: Page) => editor(page).locator('[data-hint-parametro="0:dias"]');
const opciones = (page: Page) => lista(page).locator('option');

const ultimaExpresion = (motor: ApiFalsaTextoEnriquecido) =>
  (motor.pedidos.filter((p) => p.ruta === '/texto-enriquecido/validacion').at(-1)?.cuerpo as { expresion: unknown } | undefined)
    ?.expresion;

const sinNumeros = (motor: ApiFalsaTextoEnriquecido) => {
  const c = motor.catalogos['mowa_mes.speech'].contexto;
  c.variables = c.variables.filter((v) => v.tipo !== 'numero');
};

test.describe('una variable guardada que no sirve (§2.6)', () => {
  test('de otro tipo: primero, elegida e inactiva, con su porqué y el hint', async ({ page }) => {
    await abrir(page, 'fecha_vencimiento_cuota');

    await expect(opciones(page).first()).toHaveText('Vencimiento de la cuota · es fecha, no sirve aquí');
    await expect(opciones(page).first()).toBeDisabled();
    await expect(lista(page)).toHaveValue('fecha_vencimiento_cuota');
    expect(await opciones(page).count()).toBeGreaterThan(1);
    await expect(aviso(page)).toHaveText('Este valor pide una variable de tipo número. Elige otra o usa un valor fijo.');
    await expect(aviso(page)).toHaveCSS(
      'color',
      await page.evaluate(() => {
        const sonda = document.createElement('span');
        sonda.style.color = 'var(--color-warning-text)';
        document.body.append(sonda);
        const color = getComputedStyle(sonda).color;
        sonda.remove();
        return color;
      }),
    );
    const id = await aviso(page).getAttribute('id');
    expect(await lista(page).getAttribute('aria-describedby')).toContain(id!);
  });

  test('al elegir una compatible, la opción vieja y el hint se van y se guarda la nueva', async ({ page }) => {
    const motor = await abrir(page, 'fecha_vencimiento_cuota');

    await lista(page).selectOption({ index: 1 });
    const nueva = await lista(page).inputValue();

    await expect(lista(page).locator('[data-invalida]')).toHaveCount(0);
    await expect(aviso(page)).toHaveText('');
    await expect.poll(() => JSON.stringify(ultimaExpresion(motor))).toContain(`"args":[{"variable":"${nueva}"}]`);
  });

  test('que ya no existe: dice el nombre guardado tal cual', async ({ page }) => {
    await abrir(page, 'no_existe_xyz');

    await expect(opciones(page).first()).toHaveText('no_existe_xyz · ya no existe');
    await expect(opciones(page).first()).toBeDisabled();
    await expect(lista(page)).toHaveValue('no_existe_xyz');
    await expect(aviso(page)).toContainText('Este valor pide una variable de tipo número.');
  });

  test('un tipo sin clave se muestra con su nombre tal cual', async ({ page }) => {
    await abrir(page, 'campo_raro', {
      ajustar: (motor) => {
        const raro = { nombre: 'campo_raro', tipo: 'moneda', clave_nombre: null, origen: 'cartera', etiqueta: null, adicional: false, archivado: false, tema: 'deuda' };
        motor.catalogos['mowa_mes.speech'].contexto.variables.push(raro as unknown as Variable);
      },
    });

    await expect(opciones(page).first()).toHaveText('campo raro · es moneda, no sirve aquí');
  });

  test('con un parametro_invalido del servidor se ve el error y no el hint', async ({ page }) => {
    await abrir(page, 'fecha_vencimiento_cuota', {
      ajustar: (motor) => {
        motor.validacion = () => ({
          problemas: [
            { codigo: 'parametro_invalido', detalle: 'x', ubicacion: { nodo: 0, funcion: 0, parametro: 'dias' }, nombre: null, columna: null, segmento: null, campo: null },
          ],
          tipo: 'fecha',
          cota: null,
          sin_cota: null,
          variables: ['fecha_vencimiento_cuota'],
        });
      },
    });

    await expect(editor(page).locator('[data-error-parametro="0:dias"]')).not.toHaveText('');
    await expect(aviso(page)).toHaveText('');
  });

  test('sin compatibles, con una guardada: solo esa opción y el hint de que no hay', async ({ page }) => {
    await abrir(page, 'fecha_vencimiento_cuota', { ajustar: sinNumeros });

    await expect(opciones(page)).toHaveCount(1);
    await expect(opciones(page).first()).toBeDisabled();
    await expect(aviso(page)).toHaveText('No hay variables de tipo número. Usa un valor fijo.');
  });

  test('sin compatibles y sin guardada, «Otra variable» deja la lista vacía e inactiva con el hint', async ({ page }) => {
    await abrir(page, 'fecha_vencimiento_cuota', { ajustar: sinNumeros });

    await editor(page).getByRole('button', { name: 'Valor fijo' }).click();
    await editor(page).getByRole('button', { name: 'Otra variable' }).click();

    await expect(lista(page)).toBeDisabled();
    await expect(opciones(page)).toHaveCount(0);
    await expect(aviso(page)).toHaveText('No hay variables de tipo número. Usa un valor fijo.');
  });

  test('de «Valor fijo» a «Otra variable» entra la primera compatible, sin opción inválida ni hint', async ({ page }) => {
    await abrir(page, 'fecha_vencimiento_cuota');
    const primera = await opciones(page).nth(1).getAttribute('value');

    await editor(page).getByRole('button', { name: 'Valor fijo' }).click();
    await editor(page).getByRole('button', { name: 'Otra variable' }).click();

    await expect(lista(page)).toHaveValue(primera!);
    await expect(lista(page).locator('[data-invalida]')).toHaveCount(0);
    await expect(aviso(page)).toHaveCount(0);
  });

  test('una guardada compatible se ve como siempre', async ({ page }) => {
    await abrir(page, 'saldo_capital_pendiente');

    await expect(lista(page)).toHaveValue('saldo_capital_pendiente');
    await expect(lista(page).locator('[data-invalida]')).toHaveCount(0);
    await expect(aviso(page)).toHaveCount(0);
  });

  test('en solo lectura, lo mismo con la lista inactiva', async ({ page }) => {
    await abrir(page, 'fecha_vencimiento_cuota', { extra: '&soloLectura=1' });

    await expect(lista(page)).toBeDisabled();
    await expect(opciones(page).first()).toHaveText('Vencimiento de la cuota · es fecha, no sirve aquí');
    await expect(aviso(page)).not.toHaveText('');
  });

  test('en inglés, los textos salen en en', async ({ page }) => {
    await abrir(page, 'fecha_vencimiento_cuota', { idioma: 'en' });

    await expect(opciones(page).first()).toContainText("· it is date, it doesn't fit here");
    await expect(aviso(page)).toHaveText('This value needs a variable of type number. Choose another one or use a fixed value.');
  });

  for (const tema of ['light', 'dark'] as const) {
    test(`axe sin violaciones con la opción inválida elegida (${tema})`, async ({ page }) => {
      await abrir(page, 'fecha_vencimiento_cuota', { tema });

      const { violations } = await new AxeBuilder({ page })
        .include('#editor-prueba')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(violations).toEqual([]);
    });
  }
});

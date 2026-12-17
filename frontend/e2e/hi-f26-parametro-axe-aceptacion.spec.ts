/**
 * Aceptación de T-HI-F26 (docs/modulos/herramientas/cortes/T-HI-F26.md), criterio 14: axe sin violaciones con la opción
 * inválida elegida, en claro y en oscuro. El caso es el de `hi-f26-parametro-aceptacion.spec.ts` (criterio 1): una
 * variable de fecha guardada donde se pide un número, con el panel de la pieza abierto.
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

import { FECHA, PISTA_INCOMPATIBLE, abrirParametro, catalogoConDosNumeros, expresionDias, motorCon, pista, referencia } from './hi-f26-fixtures';

test.use({ reducedMotion: 'reduce' });

const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const TEMAS = ['light', 'dark'] as const;
const ETIQUETA_TEMA: Record<(typeof TEMAS)[number], string> = { light: 'claro', dark: 'oscuro' };

TEMAS.forEach((tema) => {
  test(`14 (tema ${ETIQUETA_TEMA[tema]}): sin violaciones de axe con la opción inválida elegida`, async ({ page }) => {
    const motor = motorCon(catalogoConDosNumeros());
    await abrirParametro(page, { motor, expresion: expresionDias(referencia(FECHA)), tema });
    // El aviso sale después de la opción inválida: se espera a que esté pintado antes de medir.
    await expect(pista(page, PISTA_INCOMPATIBLE)).toHaveText(PISTA_INCOMPATIBLE);

    const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
    const resumen = resultado.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);

    expect(resumen, 'axe no encuentra violaciones con la opción inválida elegida').toEqual([]);
  });
});

/**
 * Aceptacion en pantalla de T-WM-F12 (docs/whatsmkt-interfaz.md §14.5), contra las APIs falsas del modulo. Se escribio desde la
 * regla, sin leer la solucion del dev. Cubre la muestra de la previsualizacion, el aviso de renumeracion, el lote por segmento,
 * la ficha con «Copiar», el detalle del seguimiento, el aviso de mas de 5 macros, lo que no cambia, y axe en claro, oscuro y 360.
 * La API falsa usa una definicion de 4 macros (titular, vencimiento, cuota y saldo) salvo que la prueba diga otra cosa. Telefonos
 * sinteticos (900000xxx).
 */
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { apiWhatsmkt, montarApiWhatsmkt, type ApiFalsaWhatsmkt } from './api-falsa-whatsmkt';
import { campanaFalsa, montarCampanaWhatsmkt, texto, type CampanaFalsa } from './api-falsa-whatsmkt-campana';
import { campanaGuardada, montarSeguimientoWhatsmkt, seguimientoFalso, type SeguimientoFalso } from './api-falsa-whatsmkt-seguimiento';
import { montarSeleccion } from './apoyo-seleccion';

const RUTA = '/whatsmkt/campana';
const RUTA_SEGUIMIENTO = '/whatsmkt/seguimiento';
const AVISO = 'Este archivo lleva solo las macros que usa su mensaje, numeradas desde 1 en el orden en que aparecen. Por eso los números pueden no coincidir con los de la definición.';
const AVISO_EN = 'This file only has the macros its message uses, numbered from 1 in the order they appear. That is why the numbers may not match the ones in the definition.';
// El tope de 5 macros es el error demasiadas_macros de la campaña (§17.5, criterio 21), ya no un aviso bajo la muestra.
const TOPE = 'WhatsMKT admite hasta 5';
const TOPE_EN = 'WhatsMKT allows up to 5';
const ENLACE = 'https://wa.me/+51900000123';
// Un marcador sin reemplazar: acepta "[$MACRO3$]" y "[$MARCRO3$]" (la errata del encabezado); rechaza "[$MARCRO" y "[whatsapp]".
// Probar: https://regex101.com/?regex=%5C%5B%5C%24MA(R)%3FCRO%5Cd%2B%5C%24%5C%5D&flags=g&testString=%5B%24MACRO3%24%5D%20%5B%24MARCRO3%24%5D%20%5B%24MARCRO%20%5Bwhatsapp%5D
const MARCADOR_MACRO = /\[\$MA(R)?CRO\d+\$\]/;
const REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const LARGO_HTML = 160;
// Uno o mas espacios en blanco: acepta "a  b" (dos espacios) y rechaza "ab". Probar: https://regex101.com/?regex=%5Cs%2B&flags=g&testString=a%20%20b%0Aab
const ESPACIOS = /\s+/g;

const ESCRITORIO = 1280;
const MOVIL = 360;
const ALTO_VENTANA = 900;
const TEMAS = ['light', 'dark'] as const;
const ANCHOS = [ESCRITORIO, MOVIL] as const;
const TOLERANCIA_POSICION = 1;
const TOLERANCIA_ANCHO = 2;

// Los dos mensajes del lote: el de la campana preventiva (101) y el de 1 a 8 dias (102). La configuracion los trae.
const TEXTO_PREVENTIVO = 101;
const TEXTO_TRAMO_2 = 102;
const DEFINICION_POR_DEFECTO = 11;
const DEFINICION_DE_CUATRO = 4;
const DEFINICION_DE_SIETE = 7;

// Las macros de la definicion de cuatro (la numeracion de la configuracion) y el archivo que deja cada mensaje.
const TITULAR = 1;
const VENCIMIENTO = 2;
const CUOTA = 3;
const SALDO = 4;
const CUATRO_MACROS = [TITULAR, VENCIMIENTO, CUOTA, SALDO];
const SIN_CUOTA = [TITULAR, VENCIMIENTO, SALDO];
const TRES_PRIMERAS = [TITULAR, VENCIMIENTO, CUOTA];
const QUINTA = 5;
const SEXTA = 6;
const SEIS_MACROS = [TITULAR, VENCIMIENTO, CUOTA, SALDO, QUINTA, SEXTA];
const UNA_VEZ = 1;
const NINGUNA = 0;
const MAXIMO_MACROS = 5;
/** El problema de la campaña cuando el archivo lleva seis macros: lo que da la previsualización del backend (`validar_tope_macros`). */
const ERROR_SEIS_MACROS = {
  codigo: 'demasiadas_macros' as const,
  detalle: `El mensaje usa ${SEIS_MACROS.length} macros distintas: el maximo es ${MAXIMO_MACROS}`,
  segmento: '1_a_8',
  parametros: { n: SEIS_MACROS.length, maximo: MAXIMO_MACROS },
};
// Las columnas de la muestra: la de «número» es la 0, y la macro k del archivo es la k.
const COLUMNA_TITULAR = 1;
const COLUMNA_VENCIMIENTO = 2;
const COLUMNA_SALDO = 3;

// Las campanas del seguimiento: la 37 se renumero y la 38 es de antes de T-WM-F12.
const CAMPANA_RENUMERADA = 37;
const CAMPANA_VIEJA = 38;

interface Vista {
  tema?: 'light' | 'dark';
  idioma?: 'es' | 'en';
  ancho?: number;
}

/** Las columnas de la muestra: «número» y una por macro del archivo. */
const columnas = (macros: number[]) => 1 + macros.length;

/** La configuracion ya armada: la definicion por defecto y el mensaje de los dos primeros segmentos. */
function apiConfigurada(): ApiFalsaWhatsmkt {
  const api = apiWhatsmkt();
  api.configuracion.definicion_defecto_id = DEFINICION_POR_DEFECTO;
  api.segmentos[0].texto_guardado_id = TEXTO_PREVENTIVO;
  api.segmentos[1].texto_guardado_id = TEXTO_TRAMO_2;
  // Ajuste de fase 2 (W-1): la falsa ya no inventa el número; sale el de Datos de contacto, y el mensaje con [whatsapp] lo pide.
  api.contacto = { whatsapp: '900000123' };
  return api;
}

/** La campana con su lote de la seleccion guardada, en la vista que se pida (tema, idioma y ancho). */
async function conLote(page: Page, parcial: Partial<CampanaFalsa> = {}, vista: Vista = {}): Promise<void> {
  await page.addInitScript(
    (valores: { tema: string; idioma: string }) =>
      localStorage.setItem('app:appearance', JSON.stringify({ theme: valores.tema, language: valores.idioma })),
    { tema: vista.tema ?? 'light', idioma: vista.idioma ?? 'es' },
  );
  await page.setViewportSize({ width: vista.ancho ?? ESCRITORIO, height: ALTO_VENTANA });
  await montarApiWhatsmkt(page, apiConfigurada());
  await montarCampanaWhatsmkt(page, campanaFalsa({ textos: [texto(TEXTO_PREVENTIVO, 'Preventivo'), texto(TEXTO_TRAMO_2, 'Tramo 2')], ...parcial }));
  await montarSeleccion(page);
  await page.goto(RUTA);
  await page.locator('select', { has: page.locator('option', { hasText: 'Preventiva top 1000' }) }).selectOption({ label: 'Preventiva top 1000' });
  await expect(page.locator('[data-campana]')).toBeVisible();
}

/** Marca el primer horario y crea el lote: aparece la ficha de cada campana. */
async function creado(page: Page): Promise<void> {
  await page.locator('[data-franja="horario_1"]').check();
  await expect(page.locator('[data-crear]')).toBeEnabled();
  await page.locator('[data-crear]').click();
  await expect(page.locator('#wm-sec-ficha')).toBeVisible();
}

const cabeceras = (page: Page) => page.locator('[data-muestra] thead th');
const aviso = (page: Page, texto = AVISO) => page.locator('.field__hint', { hasText: texto });
const datoDeTexto = (page: Page) => page.locator('#wm-sec-ficha .wm-ficha__dato', { hasText: 'Texto del mensaje' });
const detalle = (page: Page) => page.locator('[data-detalle]');

/** Si el aviso que contiene `buscado` va despues del titulo «Muestra» en el documento. */
const avisoBajoElTituloMuestra = (page: Page, buscado: string) =>
  page.evaluate((texto: string) => {
    const titulo = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].find((el) => el.textContent?.trim() === 'Muestra');
    const hint = [...document.querySelectorAll('.field__hint')].find((el) => el.textContent?.includes(texto));
    return titulo && hint ? Boolean(titulo.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING) : false;
  }, buscado);

async function sinViolaciones(page: Page): Promise<void> {
  const resultado = await new AxeBuilder({ page }).withTags(REGLAS).analyze();
  const resumen = resultado.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.nodes.map((n) => `${n.target.join(' ')} ${n.html.slice(0, LARGO_HTML)} → ${(n.failureSummary ?? '').replace(ESPACIOS, ' ')}`).join(' | ')}`,
  );
  expect(resumen).toEqual([]);
}

// Con movimiento reducido cada pantalla queda en su estado final de una vez: el contraste medido a mitad de la entrada da falsos fallos.
test.use({ reducedMotion: 'reduce' });

test.describe('previsualizacion: la muestra del archivo de cada campana', () => {
  test('un mensaje que usa las macros 1, 2 y 4 muestra tres columnas de macro con su etiqueta, y el aviso bajo «Muestra»', async ({ page }) => {
    await conLote(page, { definicion: DEFINICION_DE_CUATRO, usadas: { [TEXTO_PREVENTIVO]: SIN_CUOTA } });

    await expect(cabeceras(page)).toHaveCount(columnas(SIN_CUOTA));
    await expect(cabeceras(page).nth(0)).toContainText('número');
    await expect(cabeceras(page).nth(COLUMNA_TITULAR)).toContainText('[$MARCRO1$]');
    await expect(cabeceras(page).nth(COLUMNA_TITULAR)).toContainText('Nombres del titular');
    await expect(cabeceras(page).nth(COLUMNA_VENCIMIENTO)).toContainText('[$MARCRO2$]');
    await expect(cabeceras(page).nth(COLUMNA_VENCIMIENTO)).toContainText('Vencimiento');
    await expect(cabeceras(page).nth(COLUMNA_SALDO)).toContainText('[$MARCRO3$]');
    await expect(cabeceras(page).nth(COLUMNA_SALDO)).toContainText('Saldo');
    await expect(aviso(page)).toBeVisible();
    expect(await avisoBajoElTituloMuestra(page, AVISO)).toBe(true);
  });

  test('«Así lo verá el cliente» lleva los valores de la primera fila de productos y ningún marcador, ni MACRO ni MARCRO', async ({ page }) => {
    await conLote(page, { definicion: DEFINICION_DE_CUATRO, usadas: { [TEXTO_PREVENTIVO]: SIN_CUOTA } });

    await expect(page.locator('[data-ejemplo-bloque]')).toBeVisible();
    await expect(page.locator('[data-ejemplo]')).toHaveText(`Hola Maria 2026-10-20 1500.50, Preventivo. INFO por ${ENLACE}`);
    await expect(page.locator('[data-ejemplo]')).not.toContainText(MARCADOR_MACRO);
  });

  test('un mensaje que usa las cuatro macros no lleva el aviso', async ({ page }) => {
    await conLote(page, { definicion: DEFINICION_DE_CUATRO, usadas: { [TEXTO_PREVENTIVO]: CUATRO_MACROS, [TEXTO_TRAMO_2]: CUATRO_MACROS } });

    await expect(cabeceras(page)).toHaveCount(columnas(CUATRO_MACROS));
    await expect(aviso(page)).toBeHidden();
  });

  test('un mensaje sin macros deja solo «número» en la muestra, y lleva el aviso', async ({ page }) => {
    await conLote(page, { definicion: DEFINICION_DE_CUATRO, usadas: { [TEXTO_PREVENTIVO]: [] } });

    await expect(cabeceras(page)).toHaveCount(columnas([]));
    await expect(cabeceras(page).nth(0)).toContainText('número');
    await expect(page.locator('[data-muestra] tbody tr').first().locator('td')).toHaveCount(columnas([]));
    await expect(aviso(page)).toBeVisible();
  });

  test('en un lote por segmento, cambiar de campana cambia las columnas de la muestra y hace aparecer o desaparecer el aviso', async ({ page }) => {
    await conLote(page, { definicion: DEFINICION_DE_CUATRO, usadas: { [TEXTO_PREVENTIVO]: SIN_CUOTA, [TEXTO_TRAMO_2]: CUATRO_MACROS } });
    const botones = page.locator('[data-campanas] button');

    await expect(botones.nth(0)).toHaveAttribute('aria-pressed', 'true');
    await expect(cabeceras(page)).toHaveCount(columnas(SIN_CUOTA));
    await expect(aviso(page)).toBeVisible();

    await botones.nth(1).click();

    await expect(botones.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(cabeceras(page)).toHaveCount(columnas(CUATRO_MACROS));
    await expect(aviso(page)).toBeHidden();
  });
});

test.describe('mas de 5 macros (§14.3)', () => {
  test('una campana cuyo archivo lleva 6 macros da el error demasiadas_macros en la previsualizacion: Crear apagado y «Editar en la configuracion»', async ({ page }) => {
    await conLote(page, { definicion: DEFINICION_DE_SIETE, usadas: { [TEXTO_PREVENTIVO]: SEIS_MACROS }, problemasExtra: [ERROR_SEIS_MACROS] });

    const problema = page.locator('[data-problemas-lista] li').filter({ hasText: TOPE });
    // La lista el error una vez por cada campaña del lote que usa ese mensaje: basta con que aparezca y que cada una lleve el enlace.
    await expect.poll(() => problema.count()).toBeGreaterThanOrEqual(UNA_VEZ);
    await expect(problema.getByRole('link', { name: 'Editar en la configuración' }).first()).toBeVisible();
    await expect(problema.getByRole('button', { name: 'Ir al campo' })).toHaveCount(NINGUNA);
    await page.locator('[data-franja="horario_1"]').check();
    await expect(page.locator('[data-crear]')).toBeDisabled();
  });

  test('una definicion de 7 macros con un mensaje que usa 3 no lo muestra, y la tabla de la definicion nunca lo lleva', async ({ page }) => {
    await conLote(page, { definicion: DEFINICION_DE_SIETE, usadas: { [TEXTO_PREVENTIVO]: TRES_PRIMERAS } });

    await expect(page.locator('[data-problemas-lista] li').filter({ hasText: TOPE })).toHaveCount(NINGUNA);
    await expect(aviso(page)).toBeVisible();
    await expect(page.locator('[data-columnas-tabla]')).not.toContainText('admite hasta 5');
  });
});

test.describe('lo que no cambia (§14.4)', () => {
  test('la tabla de la definicion y el mensaje siguen con la numeracion de la definicion', async ({ page }) => {
    await conLote(page, { definicion: DEFINICION_DE_CUATRO, usadas: { [TEXTO_PREVENTIVO]: SIN_CUOTA } });

    // La fila de «Saldo» sigue siendo la macro 4 de la definicion. Su encabezado por defecto es [$MARCRO4$] (la tabla muestra el encabezado, no el marcador).
    // /^Saldo$/ acepta la celda "Saldo" y rechaza "Saldo de capital pendiente", que es el contenido de la macro 2.
    // Probar: https://regex101.com/?regex=%5ESaldo%24&flags=g&testString=Saldo%0ASaldo%20de%20capital%20pendiente
    const saldo = page.locator('[data-columnas-tabla] tr').filter({ has: page.locator('td', { hasText: /^Saldo$/ }) });
    await expect(saldo.locator('td').nth(0)).toHaveText('4');
    await expect(saldo.locator('td').nth(1)).toHaveText('[$MARCRO4$]');
    // El bloque de solo lectura de «Mensaje» (§3.4) es un .mono con el texto guardado, en la numeracion de la definicion.
    const bloque = page.locator('.mono', { hasText: '[$MACRO4$]' });
    await expect(bloque.first()).toBeVisible();
    await expect(bloque.first()).not.toContainText('[$MACRO3$]');
  });
});

test.describe('la ficha de la campana renumerada', () => {
  test('«Texto del mensaje» va renumerado, «Copiar» copia ese texto y el aviso va bajo el valor', async ({ page }) => {
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await conLote(page, { definicion: DEFINICION_DE_CUATRO, usadas: { [TEXTO_PREVENTIVO]: SIN_CUOTA } });
    await creado(page);

    const dato = datoDeTexto(page);
    const esperado = `Hola [$MACRO1$] [$MACRO2$] [$MACRO3$], Preventivo. INFO por ${ENLACE}`;
    await expect(dato.locator('.wm-ficha__valor')).toHaveText(esperado);
    await expect(dato.locator('.wm-ficha__valor')).not.toContainText('[$MACRO4$]');
    await expect(dato.locator('.field__hint')).toHaveText(AVISO);

    await page.locator('#wm-sec-ficha').getByRole('button', { name: 'Copiar Texto del mensaje' }).click();
    await expect(page.locator('#wm-sec-ficha [data-ficha-copia-estado]')).toHaveText('Copiado: Texto del mensaje');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(esperado);
  });

  test('a 360 px el aviso va debajo del valor, a todo su ancho, y el dato se apila', async ({ page }) => {
    await conLote(page, { definicion: DEFINICION_DE_CUATRO, usadas: { [TEXTO_PREVENTIVO]: SIN_CUOTA } }, { ancho: MOVIL });
    await creado(page);

    const dato = datoDeTexto(page);
    const etiqueta = await dato.locator('dt').boundingBox();
    const valor = await dato.locator('.wm-ficha__valor').boundingBox();
    const pista = await dato.locator('.field__hint').boundingBox();
    expect(etiqueta && valor && pista).toBeTruthy();
    expect(etiqueta!.y).toBeLessThan(valor!.y);
    expect(pista!.y).toBeGreaterThanOrEqual(valor!.y + valor!.height - 1);
    expect(Math.abs(pista!.x - valor!.x)).toBeLessThan(TOLERANCIA_POSICION);
    expect(Math.abs(pista!.width - valor!.width)).toBeLessThan(TOLERANCIA_ANCHO);
  });

  test('una campana con las cuatro macros no lleva el aviso en su ficha', async ({ page }) => {
    await conLote(page, { definicion: DEFINICION_DE_CUATRO, usadas: { [TEXTO_PREVENTIVO]: CUATRO_MACROS } });
    await creado(page);

    await expect(datoDeTexto(page).locator('.field__hint')).toHaveCount(0);
  });
});

test.describe('el detalle del seguimiento', () => {
  /** Dos campanas: la renumerada (su mensaje ya va con los numeros del archivo) y una de antes de T-WM-F12. */
  function seguimientoConRenumerada(): SeguimientoFalso {
    const estado = seguimientoFalso();
    estado.campanas = [
      campanaGuardada(CAMPANA_RENUMERADA, { nombre: 'CUZCO_Vencida (Preventiva) whatsapp 2026.09.13', segmento: 'preventiva', segmento_etiqueta: 'Preventiva' }, {
        renumerada: true,
        mensaje: `Hola [$MACRO1$], tu saldo [$MACRO3$]. INFO por ${ENLACE}`,
      }),
      campanaGuardada(CAMPANA_VIEJA, { nombre: 'CUZCO_Vencida (Tramo 2) whatsapp 2026.09.13', segmento: 'tramo_2', segmento_etiqueta: 'Tramo 2' }, {
        renumerada: false,
        mensaje: `Hola [$MACRO1$], tu saldo [$MACRO4$]. INFO por ${ENLACE}`,
      }),
    ];
    return estado;
  }

  async function abrirDetalle(page: Page, estado: SeguimientoFalso, id: number): Promise<void> {
    await page.addInitScript(() => localStorage.setItem('app:appearance', JSON.stringify({ theme: 'light', language: 'es' })));
    await montarApiWhatsmkt(page, apiWhatsmkt());
    await montarSeguimientoWhatsmkt(page, estado);
    await page.goto(`${RUTA_SEGUIMIENTO}?campana=${id}`);
    await expect(detalle(page)).toBeVisible();
  }

  test('el detalle de una campana renumerada lleva el aviso, y el de una campana de antes no', async ({ page }) => {
    await abrirDetalle(page, seguimientoConRenumerada(), CAMPANA_RENUMERADA);

    const dato = detalle(page).locator('.wm-ficha__dato', { hasText: 'Texto del mensaje' });
    await expect(dato.locator('.wm-ficha__valor')).toContainText('[$MACRO3$]');
    await expect(dato.locator('.field__hint')).toHaveText(AVISO);

    await page.goto(`${RUTA_SEGUIMIENTO}?campana=${CAMPANA_VIEJA}`);
    await expect(detalle(page)).toBeVisible();
    const vieja = detalle(page).locator('.wm-ficha__dato', { hasText: 'Texto del mensaje' });
    await expect(vieja.locator('.wm-ficha__valor')).toContainText('[$MACRO4$]');
    await expect(vieja.locator('.field__hint')).toHaveCount(0);
  });

  test('una exclusion macro_vacia del saldo dice «La macro 3 (Saldo)» en la campana renumerada, no «La macro 4»', async ({ page }) => {
    await abrirDetalle(page, seguimientoConRenumerada(), CAMPANA_RENUMERADA);

    const exclusiones = page.locator('[data-detalle-exclusiones]');
    await expect(exclusiones).toContainText('La macro 3 (Saldo) queda vacía');
    await expect(exclusiones).not.toContainText('La macro 4');
  });
});

test.describe('en ingles', () => {
  test('el aviso de renumeracion y el error de mas de 5 macros salen en ingles, con los textos de §17.9', async ({ page }) => {
    await conLote(page, { definicion: DEFINICION_DE_SIETE, usadas: { [TEXTO_PREVENTIVO]: SEIS_MACROS }, problemasExtra: [ERROR_SEIS_MACROS] }, { idioma: 'en' });

    await expect(aviso(page, AVISO_EN)).toBeVisible();
    await expect(page.locator('[data-problemas-lista] li').filter({ hasText: TOPE_EN }).first()).toContainText(`The message uses ${SEIS_MACROS.length} macros`);
    await expect(aviso(page, AVISO)).toBeHidden();
  });
});

TEMAS.flatMap((tema) => ANCHOS.map((ancho) => ({ tema, ancho }))).forEach(({ tema, ancho }) => {
  test(`axe sin violaciones en la previsualizacion y en la ficha renumeradas, tema ${tema}, ${ancho} px`, async ({ page }) => {
    await conLote(page, { definicion: DEFINICION_DE_CUATRO, usadas: { [TEXTO_PREVENTIVO]: SIN_CUOTA } }, { tema, ancho });
    await expect(aviso(page)).toBeVisible();
    await sinViolaciones(page);

    await creado(page);
    await expect(datoDeTexto(page).locator('.field__hint')).toBeVisible();
    await sinViolaciones(page);
  });
});

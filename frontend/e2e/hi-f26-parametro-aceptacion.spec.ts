/**
 * Aceptación de T-HI-F26 (docs/modulos/herramientas/cortes/T-HI-F26.md), criterios 1 a 13, sobre la página de prueba
 * `/pruebas/editor-texto` con la API falsa. El criterio 14 (axe) está en `hi-f26-parametro-axe-aceptacion.spec.ts`.
 *
 * Se escribió desde el corte y la regla §2.6 (docs/motor-texto-enriquecido-interfaz.md), sin leer la solución. Las
 * variables y los textos esperados están en `hi-f26-fixtures.ts`. Todo es sintético.
 */
import { expect, test } from '@playwright/test';

import {
  CERO,
  DIAS_ATRASO,
  DIAS_FIJOS,
  FECHA,
  MONTO_MORA,
  NO_EXISTE,
  NOMBRE_PARAMETRO_EN,
  TITULAR,
  PISTA_INCOMPATIBLE,
  PISTA_INCOMPATIBLE_EN,
  FECHA_VARIABLE,
  MONTO_VARIABLE,
  PISTA_MONEDA,
  PISTA_SIN_COMPATIBLES,
  PISTA_SIN_COMPATIBLES_EN,
  PISTA_SIN_COMPATIBLES_MONEDA,
  SALDO,
  TEXTO_INCOMPATIBLE_FECHA,
  TEXTO_INCOMPATIBLE_FECHA_EN,
  TEXTO_INCOMPATIBLE_MONEDA,
  TEXTO_NO_EXISTE,
  TEXTO_NO_EXISTE_EN,
  abrirParametro,
  argumentoDias,
  botonModo,
  campo,
  campoFijo,
  catalogoConDosNumeros,
  catalogoConParametroMoneda,
  catalogoConTipoSinClave,
  catalogoSinNumeros,
  colorDe,
  colorDeAviso,
  errorDeDias,
  expresionDias,
  motorCon,
  opciones,
  pista,
  problemaDias,
  referencia,
} from './hi-f26-fixtures';

test.use({ reducedMotion: 'reduce' });

const TEXTO_SALDO = 'Saldo de capital pendiente';
const TEXTO_DIAS_ATRASO = 'Días de atraso ajustados';

// ---- Criterios 1 a 3: la variable que no sirve, primera, elegida y deshabilitada -----------------------

test.describe('la variable guardada que no sirve (criterios 1 a 3)', () => {
  test('1: una variable de fecha donde se pide un número va primera, elegida, deshabilitada y con su texto', async ({ page }) => {
    const motor = motorCon(catalogoConDosNumeros());
    await abrirParametro(page, { motor, expresion: expresionDias(referencia(FECHA)) });

    await expect.poll(() => opciones(campo(page)).then((lista) => lista[CERO])).toEqual({
      valor: FECHA,
      texto: TEXTO_INCOMPATIBLE_FECHA,
      deshabilitada: true,
      elegida: true,
    });
  });

  test('2: la primera compatible no va elegida, y las compatibles siguen debajo en su orden de hoy', async ({ page }) => {
    const motor = motorCon(catalogoConDosNumeros());
    await abrirParametro(page, { motor, expresion: expresionDias(referencia(FECHA)) });

    await expect.poll(() => opciones(campo(page))).toEqual([
      { valor: FECHA, texto: TEXTO_INCOMPATIBLE_FECHA, deshabilitada: true, elegida: true },
      { valor: SALDO, texto: TEXTO_SALDO, deshabilitada: false, elegida: false },
      { valor: DIAS_ATRASO, texto: TEXTO_DIAS_ATRASO, deshabilitada: false, elegida: false },
    ]);
  });

  test('3: una variable guardada que ya no está en el catálogo dice «… ya no existe», con el nombre tal cual', async ({ page }) => {
    const motor = motorCon(catalogoConDosNumeros());
    await abrirParametro(page, { motor, expresion: expresionDias(referencia(NO_EXISTE)) });

    await expect.poll(() => opciones(campo(page)).then((lista) => lista[CERO])).toEqual({
      valor: NO_EXISTE,
      texto: TEXTO_NO_EXISTE,
      deshabilitada: true,
      elegida: true,
    });
  });
});

// ---- Criterio 4: el aviso bajo la lista, con el color de advertencia y unido por aria-describedby -----

const CASOS_CON_AVISO = [
  { nombre: 'de otro tipo', variable: FECHA },
  { nombre: 'que ya no existe', variable: NO_EXISTE },
];

CASOS_CON_AVISO.forEach(({ nombre, variable }) => {
  test(`4 (${nombre}): el aviso va bajo la lista, con --color-warning-text y unido al select por aria-describedby`, async ({ page }) => {
    const motor = motorCon(catalogoConDosNumeros());
    await abrirParametro(page, { motor, expresion: expresionDias(referencia(variable)) });

    const aviso = pista(page, PISTA_INCOMPATIBLE);
    await expect(aviso).toHaveText(PISTA_INCOMPATIBLE);
    const colorAviso = await colorDeAviso(page);
    expect(colorAviso).not.toBe('');
    expect(await colorDe(aviso)).toBe(colorAviso);

    const idAviso = await aviso.getAttribute('id');
    expect(idAviso).toBeTruthy();
    const descripcion = (await campo(page).getAttribute('aria-describedby')) ?? '';
    expect(descripcion.split(' ')).toContain(idAviso);
    const bajoLaLista = await campo(page).evaluate(
      (el, id) => Boolean(el.compareDocumentPosition(document.getElementById(id as string)!) & Node.DOCUMENT_POSITION_FOLLOWING),
      idAviso,
    );
    expect(bajoLaLista).toBe(true);
  });
});

// ---- Criterio 5: al elegir una compatible, la guardada desaparece y el aviso se va ---------------------

test('5: al elegir una compatible, la opción de la guardada desaparece, el aviso se va y la expresión guarda la nueva', async ({ page }) => {
  const motor = motorCon(catalogoConDosNumeros());
  await abrirParametro(page, { motor, expresion: expresionDias(referencia(FECHA)) });

  await campo(page).selectOption(DIAS_ATRASO);

  await expect.poll(() => argumentoDias(motor)).toEqual(referencia(DIAS_ATRASO));
  await expect.poll(() => opciones(campo(page))).toEqual([
    { valor: SALDO, texto: TEXTO_SALDO, deshabilitada: false, elegida: false },
    { valor: DIAS_ATRASO, texto: TEXTO_DIAS_ATRASO, deshabilitada: false, elegida: true },
  ]);
  await expect(pista(page, PISTA_INCOMPATIBLE)).toHaveCount(CERO);
});

// ---- Criterio 6: un parametro_invalido en el campo, y el aviso no se muestra --------------------------

test('6: con un parametro_invalido en dias, el error va en su campo, el aviso no se muestra y el select lo apunta', async ({ page }) => {
  const motor = motorCon(catalogoConDosNumeros());
  motor.validacion = () => ({ problemas: [problemaDias()], tipo: 'texto', cota: null, sin_cota: null, variables: [] });
  await abrirParametro(page, { motor, expresion: expresionDias(referencia(FECHA)) });

  const error = errorDeDias(page);
  await expect(error).toBeVisible();
  await expect(error).not.toBeEmpty();
  await expect(pista(page, PISTA_INCOMPATIBLE)).toHaveCount(CERO);

  const idError = await error.getAttribute('id');
  expect(idError).toBeTruthy();
  const descripcion = (await campo(page).getAttribute('aria-describedby')) ?? '';
  expect(descripcion.split(' ')).toContain(idError);
});

// ---- Criterio 7: pasar a valor fijo y volver deja la primera compatible, sin opción inválida -----------

test('7: pasar a «Valor fijo» y volver a «Otra variable» entra la primera compatible, sin opción inválida ni aviso', async ({ page }) => {
  const motor = motorCon(catalogoConDosNumeros());
  await abrirParametro(page, { motor, expresion: expresionDias(referencia(FECHA)) });

  await botonModo(page, 'Valor fijo').click();
  await expect(campoFijo(page)).toBeVisible();
  await botonModo(page, 'Otra variable').click();

  await expect.poll(() => argumentoDias(motor)).toEqual(referencia(SALDO));
  await expect.poll(() => opciones(campo(page))).toEqual([
    { valor: SALDO, texto: TEXTO_SALDO, deshabilitada: false, elegida: true },
    { valor: DIAS_ATRASO, texto: TEXTO_DIAS_ATRASO, deshabilitada: false, elegida: false },
  ]);
  await expect(pista(page, PISTA_INCOMPATIBLE)).toHaveCount(CERO);
});

// ---- Criterio 8: sin compatibles y con una guardada --------------------------------------------------

test('8: sin ninguna compatible y con una guardada, la lista lleva solo la guardada y el aviso dice que no hay', async ({ page }) => {
  const motor = motorCon(catalogoSinNumeros());
  await abrirParametro(page, { motor, expresion: expresionDias(referencia(FECHA)) });

  await expect.poll(() => opciones(campo(page))).toEqual([
    { valor: FECHA, texto: TEXTO_INCOMPATIBLE_FECHA, deshabilitada: true, elegida: true },
  ]);
  await expect(pista(page, PISTA_SIN_COMPATIBLES)).toHaveText(PISTA_SIN_COMPATIBLES);
  await expect(pista(page, PISTA_INCOMPATIBLE)).toHaveCount(CERO);
});

// ---- Criterio 9: «Otra variable», sin compatibles y sin guardada --------------------------------------

test('9: en «Otra variable», sin compatibles y sin guardada, la lista queda vacía y deshabilitada, con el aviso', async ({ page }) => {
  const motor = motorCon(catalogoSinNumeros());
  await abrirParametro(page, { motor, expresion: expresionDias(DIAS_FIJOS) });

  await botonModo(page, 'Otra variable').click();

  await expect(campo(page)).toBeDisabled();
  await expect.poll(() => opciones(campo(page))).toEqual([]);
  await expect(pista(page, PISTA_SIN_COMPATIBLES)).toHaveText(PISTA_SIN_COMPATIBLES);
});

// ---- Criterio 10: un tipo sin clave se muestra con su nombre tal cual --------------------------------

test('10: una variable de tipo sin clave en editorTexto.tipo.* se nombra tal cual en su opción', async ({ page }) => {
  const motor = motorCon(catalogoConTipoSinClave());
  await abrirParametro(page, { motor, expresion: expresionDias(referencia(MONTO_MORA)) });

  await expect.poll(() => opciones(campo(page)).then((lista) => lista[CERO])).toEqual({
    valor: MONTO_MORA,
    texto: TEXTO_INCOMPATIBLE_MONEDA,
    deshabilitada: true,
    elegida: true,
  });
});

test('10 (tipo pedido, sin compatibles): el aviso de «no hay» dice «moneda» tal cual', async ({ page }) => {
  const motor = motorCon(catalogoConParametroMoneda());
  await abrirParametro(page, { motor, expresion: expresionDias(referencia(FECHA)) });

  await expect(pista(page, PISTA_SIN_COMPATIBLES_MONEDA)).toHaveText(PISTA_SIN_COMPATIBLES_MONEDA);
});

test('10 (tipo pedido, con compatibles): el aviso de «pide una variable» dice «moneda» tal cual', async ({ page }) => {
  const motor = motorCon(catalogoConParametroMoneda([TITULAR, FECHA_VARIABLE, MONTO_VARIABLE]));
  await abrirParametro(page, { motor, expresion: expresionDias(referencia(FECHA)) });

  await expect(pista(page, PISTA_MONEDA)).toHaveText(PISTA_MONEDA);
});

// ---- Criterio 11: solo lectura, lo mismo con el select inactivo --------------------------------------

test('11: en solo lectura, la variable de otro tipo va primera, con su texto y su aviso, y el select inactivo', async ({ page }) => {
  const motor = motorCon(catalogoConDosNumeros());
  await abrirParametro(page, { motor, expresion: expresionDias(referencia(FECHA)), extra: '&soloLectura=1' });

  await expect(campo(page)).toBeDisabled();
  await expect.poll(() => opciones(campo(page)).then((lista) => lista[CERO])).toEqual({
    valor: FECHA,
    texto: TEXTO_INCOMPATIBLE_FECHA,
    deshabilitada: true,
    elegida: true,
  });
  await expect(pista(page, PISTA_INCOMPATIBLE)).toHaveText(PISTA_INCOMPATIBLE);
});

// ---- Criterio 12: una guardada compatible se ve como hoy ---------------------------------------------

test('12: una variable guardada que sí es compatible se ve como hoy: elegida, sin opción extra ni aviso', async ({ page }) => {
  const motor = motorCon(catalogoConDosNumeros());
  await abrirParametro(page, { motor, expresion: expresionDias(referencia(SALDO)) });

  await expect.poll(() => opciones(campo(page))).toEqual([
    { valor: SALDO, texto: TEXTO_SALDO, deshabilitada: false, elegida: true },
    { valor: DIAS_ATRASO, texto: TEXTO_DIAS_ATRASO, deshabilitada: false, elegida: false },
  ]);
  await expect(pista(page, PISTA_INCOMPATIBLE)).toHaveCount(CERO);
  await expect(pista(page, PISTA_SIN_COMPATIBLES)).toHaveCount(CERO);
});

// ---- Criterio 13: en inglés, los cuatro textos salen en en -------------------------------------------

test('13a (en): la variable de otro tipo sale con su texto y su aviso en inglés', async ({ page }) => {
  const motor = motorCon(catalogoConDosNumeros());
  await abrirParametro(page, { motor, expresion: expresionDias(referencia(FECHA)), idioma: 'en' });

  await expect.poll(() => opciones(campo(page, NOMBRE_PARAMETRO_EN)).then((lista) => lista[CERO])).toEqual({
    valor: FECHA,
    texto: TEXTO_INCOMPATIBLE_FECHA_EN,
    deshabilitada: true,
    elegida: true,
  });
  await expect(pista(page, PISTA_INCOMPATIBLE_EN)).toHaveText(PISTA_INCOMPATIBLE_EN);
});

test('13b (en): la variable que ya no existe sale con «no longer exists» en inglés', async ({ page }) => {
  const motor = motorCon(catalogoConDosNumeros());
  await abrirParametro(page, { motor, expresion: expresionDias(referencia(NO_EXISTE)), idioma: 'en' });

  await expect.poll(() => opciones(campo(page, NOMBRE_PARAMETRO_EN)).then((lista) => lista[CERO])).toEqual({
    valor: NO_EXISTE,
    texto: TEXTO_NO_EXISTE_EN,
    deshabilitada: true,
    elegida: true,
  });
});

test('13c (en): sin compatibles, el aviso dice «There are no variables of type number» en inglés', async ({ page }) => {
  const motor = motorCon(catalogoSinNumeros());
  await abrirParametro(page, { motor, expresion: expresionDias(referencia(FECHA)), idioma: 'en' });

  await expect(pista(page, PISTA_SIN_COMPATIBLES_EN)).toHaveText(PISTA_SIN_COMPATIBLES_EN);
});

/**
 * The words of a platform's rules (docs/motor-texto-enriquecido-interfaz.md §11.2 and §11.4): the
 * one-sentence summary the screen builds from the registered rules, and the text of a problem the
 * platform validation answers. The rules themselves are `plataformas.ts`.
 */

import type { ProblemaDefinicion } from './api-definiciones';
import { t, traducirPorPrefijo } from './i18n';
import { encabezadoPorPosicion, type ReglasPlataforma } from './plataformas';

/**
 * «WhatsMKT: la 1.ª columna, «número», es fija; las siguientes se llaman por su posición,
 * [$MARCRO1$], [$MARCRO2$]…, y son de texto». Each part comes from one rule, and a rule that
 * is not set adds nothing: there are no hidden rules, so this sentence is all the screen enforces.
 */
export function fraseDeReglas(reglas: ReglasPlataforma): string {
  const fijas = reglas.columnas_fijas.map((f) =>
    t('columnas.plataforma.reglas.fijas', { posicion: f.posicion, nombre: f.nombre }),
  );
  const primera = encabezadoPorPosicion(reglas, reglas.columnas_fijas.length);
  const segunda = encabezadoPorPosicion(reglas, reglas.columnas_fijas.length + 1);
  const ejemplo = [primera, segunda].filter((e): e is string => e !== null).join(', ');
  const partes = [fijas.join('; ')];
  if (ejemplo !== '') partes[0] += `; ${t('columnas.plataforma.reglas.posicion', { ejemplo })}`;
  if (reglas.tipo_resto !== null) {
    partes.push(t('columnas.plataforma.reglas.tipo', { tipo: t(`columnas.tipo.${reglas.tipo_resto}`).toLowerCase() }));
  }
  if (!reglas.admite_mas_columnas) partes.push(t('columnas.plataforma.reglas.sinMas'));
  return `${reglas.etiqueta}: ${partes.filter((p) => p !== '').join(', ')}.`;
}

/**
 * The text of a platform's veto (`regla_de_la_plataforma`, §17.2), in this order: the platform's own sentence
 * (`<plataforma>.codigo.<codigo_contexto>`, with the problem's parameters), the server's `detalle`, and the fallback
 * of the code. `codigo_contexto` and `parametros` may be missing or `null`.
 */
function textoDeVeto(
  problema: Pick<ProblemaDefinicion, 'detalle' | 'codigo_contexto' | 'parametros'>,
  plataforma: string | null,
): string {
  if (plataforma && problema.codigo_contexto) {
    const clave = `${plataforma.toLowerCase()}.codigo.${problema.codigo_contexto}`;
    const texto = t(clave, { ...(problema.parametros ?? {}) });
    if (texto !== clave) return texto;
  }
  return problema.detalle.trim() !== '' ? problema.detalle : t('textoEnriquecido.codigo.regla_de_la_plataforma');
}

/**
 * The text of a problem: its code's sentence (`textoEnriquecido.codigo.<codigo>`), or the server's
 * `detalle` when the code has none. The platform's own codes carry the name of the column. A veto of the
 * definition's platform (`plataforma` is its key) says what that platform says (§17.2).
 */
export function textoDeProblema(
  problema: Pick<ProblemaDefinicion, 'codigo' | 'detalle' | 'nombre' | 'codigo_contexto' | 'parametros'>,
  plataforma: string | null = null,
): string {
  if (problema.codigo === 'regla_de_la_plataforma') return textoDeVeto(problema, plataforma);
  // The backend uses definicion_invalida for unrelated errors: its generic text would say what did not happen (§4).
  if (problema.codigo === 'definicion_invalida' && problema.detalle) return problema.detalle;
  if (!problema.codigo.startsWith('plataforma_')) {
    return traducirPorPrefijo('textoEnriquecido.codigo', problema.codigo, problema.detalle);
  }
  const clave = `textoEnriquecido.codigo.${problema.codigo}`;
  const texto = t(clave, { nombre: problema.nombre ?? '' });
  return texto === clave ? problema.detalle : texto;
}

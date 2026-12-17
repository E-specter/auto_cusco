/**
 * «Antes de crear» (`components/AntesDeCrear.astro`, docs/interfaz-comun.md 3.5): draws a row for each requirement the page hands in,
 * with its state in text and in an icon, and a link to where it is solved when it is missing.
 *
 *     pintarAntesDeCrear(raiz, [
 *       { clave: 'supervisores', texto: t('canal.antes.supervisores'), listo: false, enlace: { href, texto } },
 *     ]);
 *
 * The texts arrive already translated: this knows no channel and calls no API. With everything ready the list folds into a closed
 * <details>; if something is missing again it is back in view. Only a change of state is announced (the first paint and a language
 * switch are not), and painting what is already there touches neither the DOM nor the focus.
 */

import { locale, t } from '../lib/i18n';

export interface Requisito {
  clave: string;
  texto: string;
  listo: boolean;
  /** Only a row that is missing shows it. */
  enlace?: { href: string; texto: string };
}

/** The states of the last paint, to announce what changed since. */
const anteriores = new WeakMap<HTMLElement, { estados: Map<string, boolean>; todoListo: boolean; idioma: string }>();

const estadoDe = (listo: boolean): string => t(listo ? 'canal.antes.listo' : 'canal.antes.falta');

function construirFila(raiz: HTMLElement, requisito: Requisito, firma: string): HTMLLIElement {
  const fila = document.createElement('li');
  fila.className = 'antes__fila';
  fila.dataset.requisito = requisito.clave;
  fila.dataset.estado = requisito.listo ? 'listo' : 'falta';
  fila.dataset.firma = firma;

  const icono = document.createElement('span');
  icono.className = 'antes__icono';
  icono.setAttribute('aria-hidden', 'true');
  const plantilla = raiz.querySelector<HTMLTemplateElement>(`template[data-antes-icono="${fila.dataset.estado}"]`);
  if (plantilla) icono.append(plantilla.content.cloneNode(true));

  const texto = document.createElement('span');
  texto.className = 'antes__texto';
  texto.textContent = requisito.texto;
  const estado = document.createElement('span');
  estado.className = 'antes__estado';
  estado.textContent = estadoDe(requisito.listo);
  fila.append(icono, texto, estado);

  if (!requisito.listo && requisito.enlace) {
    const enlace = document.createElement('a');
    enlace.className = 'antes__enlace';
    enlace.href = requisito.enlace.href;
    enlace.textContent = requisito.enlace.texto;
    fila.append(enlace);
  }
  return fila;
}

export function pintarAntesDeCrear(raiz: HTMLElement, requisitos: Requisito[]): void {
  const lista = raiz.querySelector<HTMLElement>('[data-antes-lista]')!;
  const plegado = raiz.querySelector<HTMLDetailsElement>('[data-antes-plegado]')!;
  const anuncio = raiz.querySelector<HTMLElement>('[data-antes-anuncio]')!;

  // A row whose requirement did not change is the same node: the focus and the page stay where they are.
  const existentes = new Map([...lista.children].map((fila) => [(fila as HTMLElement).dataset.requisito, fila]));
  const filas = requisitos.map((requisito) => {
    const firma = JSON.stringify([requisito.texto, requisito.listo, requisito.enlace ?? null, locale()]);
    const previa = existentes.get(requisito.clave) as HTMLElement | undefined;
    return previa?.dataset.firma === firma ? previa : construirFila(raiz, requisito, firma);
  });
  if (filas.length !== lista.children.length || filas.some((fila, i) => lista.children[i] !== fila)) lista.replaceChildren(...filas);

  const todoListo = requisitos.length > 0 && requisitos.every((requisito) => requisito.listo);
  if (todoListo && lista.parentElement !== plegado) {
    plegado.append(lista);
    plegado.open = false;
  } else if (!todoListo && lista.parentElement === plegado) {
    raiz.insertBefore(lista, plegado);
  }
  plegado.hidden = !todoListo;

  // After the first paint a new row counts as a change; losing a row can also complete the list.
  const antes = anteriores.get(raiz);
  const cambios = antes ? requisitos.filter((requisito) => antes.estados.get(requisito.clave) !== requisito.listo) : [];
  if (cambios.length > 0 || (antes && todoListo && !antes.todoListo)) {
    anuncio.textContent = todoListo
      ? t('canal.antes.todoListo')
      : cambios.map((requisito) => `${requisito.texto}: ${estadoDe(requisito.listo)}`).join('. ');
  } else if (antes && antes.idioma !== locale()) {
    anuncio.textContent = ''; // the old announcement would stay in the other language
  }
  anteriores.set(raiz, {
    estados: new Map(requisitos.map((requisito) => [requisito.clave, requisito.listo])),
    todoListo,
    idioma: locale(),
  });
  raiz.hidden = false;
}

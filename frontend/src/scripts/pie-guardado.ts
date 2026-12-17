/**
 * The status line of every save footer (`.pie-guardado`, docs/interfaz-comun.md 3.2), the same on every screen.
 * The screen says what each panel holds; this paints the status and decides which footer is the one that sticks.
 *
 *     pintarPies([{ pie, titulo: 'pr-uno', cambios: true, hora: null }, …]);
 *
 * Only the first footer with changes carries `data-cambios` (and so sticks). When another panel has changes too, its
 * status is a link to that panel's `h2`. Painting what is already painted touches nothing: a status that is rewritten with
 * the same text is announced twice and drops the focus of a link inside it. The buttons are the screen's.
 */

import { t } from '../lib/i18n';

export interface PieDePanel {
  pie: HTMLElement;
  /** The `id` of the panel's `h2`. */
  titulo: string;
  cambios: boolean;
  /** The time of the last save, already formatted; `null` when there has been none on this visit. */
  hora: string | null;
  /** `false` leaves the empty state (nothing loaded yet). */
  cargado?: boolean;
}

/** The text of a status and the `h2` it links to, if any. */
interface Estado {
  texto: string;
  enlace: string | null;
}

function estadoDe(p: PieDePanel, esPrimero: boolean, siguiente: PieDePanel | undefined): Estado {
  if (p.cargado === false) return { texto: '', enlace: null };
  if (esPrimero && siguiente) return { texto: t('common.pie.otroPanel'), enlace: siguiente.titulo };
  if (p.cambios) return { texto: t('common.pie.cambios'), enlace: null };
  return { texto: p.hora ? t('common.pie.guardado', { hora: p.hora }) : t('common.pie.sinCambios'), enlace: null };
}

function pintarEstado(estado: HTMLElement, { texto, enlace }: Estado): void {
  const actual = estado.querySelector('a');
  if (estado.textContent === texto && (actual?.getAttribute('href') ?? null) === (enlace === null ? null : `#${enlace}`)) return;
  if (enlace === null) {
    estado.textContent = texto;
    return;
  }
  const a = document.createElement('a');
  a.href = `#${enlace}`;
  a.textContent = texto;
  estado.replaceChildren(a);
}

export function pintarPies(pies: PieDePanel[]): void {
  const conCambios = pies.filter((p) => p.cargado !== false && p.cambios);
  pies.forEach((p) => {
    const esPrimero = p === conCambios[0];
    // The next panel with changes after this one, so the link of the first leads to a panel that has some.
    const siguiente = esPrimero ? conCambios[1] : undefined;
    if (esPrimero) {
      if (p.pie.dataset.cambios === undefined) p.pie.dataset.cambios = '';
    } else {
      delete p.pie.dataset.cambios;
    }
    const estado = p.pie.querySelector<HTMLElement>('[role="status"]');
    if (estado) pintarEstado(estado, estadoDe(p, esPrimero, siguiente));
  });
}

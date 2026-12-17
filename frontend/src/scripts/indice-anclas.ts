/**
 * The marks of the index of anchors (`components/IndiceAnclas.astro`, docs/interfaz-comun.md 3.6): a panel with unsaved
 * changes shows a dot in its link and says «(cambios sin guardar)» to a screen reader.
 *
 *     marcarEnIndice('pr-uno', true);
 *
 * The hidden text carries its key only while it is shown, so a language switch rewrites it and a panel without changes
 * leaves nothing behind. Marking what is already marked changes nothing.
 */

import { t } from '../lib/i18n';

const CLAVE = 'common.indice.cambios';

export function marcarEnIndice(id: string, conCambios: boolean): void {
  const enlace = document.querySelector<HTMLElement>(`[data-indice] a[href="#${id}"]`);
  const punto = enlace?.querySelector<HTMLElement>('[data-indice-punto]');
  const texto = enlace?.querySelector<HTMLElement>('[data-indice-cambios]');
  if (!punto || !texto) return;
  punto.hidden = !conCambios;
  texto.hidden = !conCambios;
  if (conCambios) {
    texto.dataset.i18n = CLAVE;
    if (texto.textContent === '') texto.textContent = t(CLAVE);
  } else {
    delete texto.dataset.i18n;
    texto.textContent = '';
  }
}

/**
 * The table of the products a campaign leaves out (Pagaré, Motivo and Detalle), stacking at 360 px: the one of the preview of the lot and the one of
 * the detail in the tracking draw the same thing, so it is drawn here once (docs/whatsmkt-interfaz.md §3.8 and §4.2).
 */

import { t, traducirPorPrefijo } from '../lib/i18n';
import { celda, tabla } from '../lib/tabla-dom';
import { detalleDeExclusion, etiquetaDeSegmento, type DatosDeSegmento } from '../lib/whatsmkt';

export function tablaDeExclusiones(
  filas: ReadonlyArray<{ pagare: string | null; codigo: string; detalle: string; macro?: number | null; etiqueta?: string | null; segmento?: string | null }>,
  segmentos: readonly DatosDeSegmento[] = [],
): HTMLElement {
  // «Segmento» only in a campaign that holds several: with one, every row would say the same (§15.2).
  const conSegmento = segmentos.length > 1;
  const { envoltorio, cuerpo } = tabla(
    'wm-exclusiones',
    [
      [t('whatsmkt.previa.col.pagare'), false],
      ...(conSegmento ? ([[t('whatsmkt.seguimiento.col.segmento'), false]] as Array<[string, boolean]>) : []),
      [t('whatsmkt.previa.col.motivo'), false],
      [t('whatsmkt.previa.col.detalle'), false],
    ],
    { apilable: true },
  );
  filas.forEach((exclusion) => {
    const motivo = celda('td', '', '', t('whatsmkt.previa.col.motivo'));
    const marca = document.createElement('span');
    marca.className = 'tag tag--neutral';
    marca.textContent = traducirPorPrefijo('whatsmkt.codigo', exclusion.codigo, exclusion.detalle);
    motivo.append(marca);
    const fila = document.createElement('tr');
    const segmento = segmentos.find((s) => s.clave === exclusion.segmento);
    fila.append(
      celda('td', exclusion.pagare ?? '—', 'mono', t('whatsmkt.previa.col.pagare')),
      ...(conSegmento ? [celda('td', segmento ? etiquetaDeSegmento(segmento, t) : '—', '', t('whatsmkt.seguimiento.col.segmento'))] : []),
      motivo,
      celda('td', detalleDeExclusion(exclusion), '', t('whatsmkt.previa.col.detalle')),
    );
    cuerpo.append(fila);
  });
  return envoltorio;
}

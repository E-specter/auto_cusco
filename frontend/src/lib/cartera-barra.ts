/** «{n} cumplen · {m} van» of the bar under 64rem (cartera-interfaz.md §0): `m` is the amount asked, capped at `n`; with no amount, `n`. */
import { formatNumber } from './format';
import { t } from './i18n';

export function textoBarraResultado(resumen: { disponibles: number; solicitados: number | null }): string {
  const van = resumen.solicitados === null ? resumen.disponibles : Math.min(resumen.solicitados, resumen.disponibles);
  return t('cartera.resultado.barra', { n: formatNumber(resumen.disponibles), m: formatNumber(van) });
}

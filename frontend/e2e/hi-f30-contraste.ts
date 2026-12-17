/**
 * Contraste de WCAG para las pruebas de aceptación de T-HI-F30 (`hi-f30-enlace-aviso-aceptacion.spec.ts` y
 * `hi-f30-verde-aceptacion.spec.ts`). El color se mide en el navegador, en sRGB de 8 bits, y la razón se calcula aquí,
 * fuera de la página. Lo que va dentro de `page.evaluate` no puede usar estas funciones: se serializa.
 *
 * Todo es sintético.
 */

/** Un color opaco en sRGB de 8 bits. `a` es el alfa: una medida solo vale si es opaca. */
export interface Canal {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** Alfa de un color opaco. Un fondo que no lo sea no permite medir el contraste. */
export const OPACO = 255;
/** Mínimo de WCAG AA para texto normal. */
export const CONTRASTE_MINIMO = 4.5;
/** Decimales con los que se muestra la razón en un mensaje de fallo. */
export const DECIMALES_RAZON = 2;

const MAXIMO_CANAL = 255;
const SUMANDO_CONTRASTE = 0.05;
const UMBRAL_LINEAL = 0.04045;
const DIVISOR_LINEAL = 12.92;
const AJUSTE_GAMMA = 0.055;
const DIVISOR_GAMMA = 1.055;
const EXPONENTE_GAMMA = 2.4;
const PESO_ROJO = 0.2126;
const PESO_VERDE = 0.7152;
const PESO_AZUL = 0.0722;

/** Luminancia relativa de WCAG sobre un color en sRGB. */
export function luminancia(c: Canal): number {
  const lineal = (canal: number) => {
    const s = canal / MAXIMO_CANAL;
    return s <= UMBRAL_LINEAL ? s / DIVISOR_LINEAL : ((s + AJUSTE_GAMMA) / DIVISOR_GAMMA) ** EXPONENTE_GAMMA;
  };
  return PESO_ROJO * lineal(c.r) + PESO_VERDE * lineal(c.g) + PESO_AZUL * lineal(c.b);
}

/** Razón de contraste de WCAG entre dos colores opacos, de 1 a 21. */
export function contraste(a: Canal, b: Canal): number {
  const [mayor, menor] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (mayor + SUMANDO_CONTRASTE) / (menor + SUMANDO_CONTRASTE);
}

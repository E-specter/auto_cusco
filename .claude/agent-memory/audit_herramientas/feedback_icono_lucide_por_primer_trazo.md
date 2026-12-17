---
name: icono-lucide-por-primer-trazo
description: Para afirmar que un botón lleva el icono X en un spec, comparar el primer d del svg del botón con el primer d de node_modules/lucide-static/icons/X.svg; el HTML inlinea solo el dibujo, sin nombre
metadata:
  type: feedback
---

El `Icon.astro` del proyecto inlinea el trazo de lucide sin nombre: el `svg` del botón no dice si es `pencil` o `plus`. Para afirmar un icono, leer el archivo de lucide con `readFileSync` (ruta relativa `node_modules/lucide-static/icons`, como ya hacen `hi-f22-aceptacion.spec.ts` y `mowa-mes-iconos-*`) y tomar el primer `d="..."` con `split(' d="')[1].split('"')[0]`. Del botón, `locator('svg').first()` y `el.querySelector('path')?.getAttribute('d')`.

**Why:** en T-UX-2-CO-1 el criterio 7 pide «el icono pencil» y el 5 «plus»; sin esto el spec solo vería un `svg` cualquiera. Se verificó que el primer trazo de pencil, plus, chevron-up y eye es distinto entre sí.

**How to apply:** en el apoyo del corte (`co1-apoyo.ts` en hi-co1) un helper `primerTrazoDe(icono)` y `trazoDe(svg)`. El primer trazo no sirve para iconos cuyo primer elemento sea un `circle`: en ese caso comparar el primer `path`. No hace falta regex, y el helper va en Node, no dentro de `evaluate`.

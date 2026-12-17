---
name: texto-con-parametros-completo
description: Para un texto de catálogo con parámetros, la prueba compara el texto entero con los parámetros reales de la clave; el prefijo antes del primer marcador no ve un {n} sin sustituir
metadata:
  type: feedback
---

La prueba del veto de WhatsMKT comparaba solo el trozo de la clave antes del primer `{` («No se puede borrar la columna»). Pasaba aunque el texto saliera con `{n}` y `{lista}` sin sustituir, y además usaba un parámetro inventado (`macro`) que la clave no tiene.

**Why:** el catálogo define los nombres de los parámetros (`{n}`, `{lista}` en `es.json`). Un nombre inventado deja el marcador sin sustituir, y el prefijo no lo detecta.

**How to apply:**
- Tomar los nombres de los parámetros de la clave en `src/i18n/es.json` (o de `git show HEAD:...`), nunca inventarlos.
- Construir el texto esperado sustituyendo cada parámetro y afirmar el texto completo, más `not.toMatch(/\{\w+\}/)` con su comentario.
- Antes de dar por falso un motivo de fallo sobre una clave, buscarla en HEAD: en T-HI-B10 el dev decía que `whatsmkt.codigo.macro_en_uso_borrar` no estaba y sí estaba.
- Relacionado: [[feedback_premisas_desde_head_no_worktree]].

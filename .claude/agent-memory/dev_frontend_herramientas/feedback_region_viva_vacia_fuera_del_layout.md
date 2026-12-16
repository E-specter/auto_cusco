---
name: region-viva-vacia-fuera-del-layout
description: una region aria-live vacia que no debe mover nada se saca del layout con position:absolute en :empty, no con margen negativo ni display:none
metadata:
  type: feedback
---

Una región `aria-live` que siempre está en el DOM y no debe ocupar sitio cuando está vacía: `.x:empty { position: absolute }`.

**Why:** el margen negativo no anula el `gap` de una rejilla (el audit midió +1 `--space-3` en la vista previa en T-HI-F22), y `display: none` saca el nodo del árbol de accesibilidad: llenarlo y mostrarlo a la vez puede no anunciarse la primera vez. Un ítem absoluto no genera fila ni gap en la rejilla y sigue en el árbol.

**How to apply:** medir con la prueba del audit (caja de la línea y de la vista previa con y sin el nodo), no a ojo. Al llenarse vuelve a estática sola (deja de ser `:empty`).

Aparte: si un spec del audit lee un contador justo después de un `toHaveText` que ya coincide (mismo número antes y después), la lectura corre contra el repintado debounced; el arreglo es `expect.poll`, y se pide en el informe, no se toca el spec.

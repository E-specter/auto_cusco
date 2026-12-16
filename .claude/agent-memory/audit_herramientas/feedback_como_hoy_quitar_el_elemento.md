---
name: como-hoy-quitar-el-elemento
description: Para afirmar «como hoy» con un elemento nuevo que no debe mover nada (un aviso vacío, un contador), medir la página con ese elemento y sin él; medir el vacío contra sí mismo no prueba nada
metadata:
  type: feedback
---

El criterio 2 de T-HI-F22 pide que, sin `fijarAviso`, la línea de piezas y la vista previa queden donde estaban. Mi primera prueba comparaba la página con el aviso vacío contra la misma página con el aviso vacío: pasaba siempre, aunque el aviso vacío empujara todo una separación.

**Why:** el marcado de hoy no tiene el nodo nuevo; la referencia correcta es la página sin el nodo. Medida real en T-HI-F22: el `[data-aviso]` vacío (caja de 0 px) añade una separación de rejilla (`gap` de `--space-3`, 12,94 px) y mueve la vista previa y el resultado hacia abajo; la línea no se mueve. El `margin` negativo del `:empty` del dev no cancela ese `gap`. Un vacío de 0 px no basta para afirmar el reparto.

**How to apply:**
- Para «como hoy», quitar en el DOM el nodo nuevo (`remove()`), medir las cajas de lo que no debe moverse, volver a medir con el nodo presente y comparar con `toEqual`.
- Un valor fijo (0 px) se afirma además, pero no sustituye la comparación.
- Una mutación que le da alto al vacío (`min-block-size`) debe romper esa prueba; si no la rompe, la prueba es débil.
- Si la comparación falla sobre el código del dev, es un defecto de su CSS: se reporta, no se ajusta la prueba. Ver [[mutacion-linea-base-roja-no-cuenta]].

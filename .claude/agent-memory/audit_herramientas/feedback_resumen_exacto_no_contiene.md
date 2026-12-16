---
name: resumen-exacto-no-contiene
description: Para el lugar de un problema en el resumen del editor, afirmar el texto exacto de la línea; toContainText no mata un sufijo de más (una insignia, un número)
metadata:
  type: feedback
---

Una aserción `toContainText(nombre)` sobre el resumen de errores del editor pasa aunque el lugar lleve algo de más al final, como la insignia de la pieza. Con `nombre` y la insignia en la misma línea, el texto sigue conteniendo el nombre.

**Why:** en T-HI-F22 r3 la mutación «resumen con la insignia sumada» sobrevivió a las pruebas de la regla 61 con `toContainText`. Hubo que cambiar a `toHaveText` sobre `li > span`, que es la línea sin el botón «Ir».

**How to apply:** en el resumen, `await expect(resumenItem(page)).toHaveText(\`${lugar}: ${mensaje}\`)`, con el lugar y el mensaje exactos. Lo mismo vale para el anuncio y para la nota «falta el dato»: usar `toHaveText`, nunca `toContainText`, cuando el criterio dice el nombre entero.

Ver [[feedback_aserto_debil_selector_generico]].

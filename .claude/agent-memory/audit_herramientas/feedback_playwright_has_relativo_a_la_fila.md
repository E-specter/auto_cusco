---
name: Playwright has= relativo a la fila
description: Un locator dentro de filter({has}) se evalua desde el elemento de la fila; si nace de una tabla, no encuentra nada y la prueba falla aunque la pagina sea correcta.
metadata:
  type: feedback
---

No armar el `has` de un `filter` de filas con un locator que empiece en `table` (p. ej. `tabla.getByRole('rowheader', ...)` donde `tabla` es `locator('table').filter(...)`). Dentro de una fila no hay `table`, asi que el `has` nunca coincide y el localizador da «element(s) not found».

**Why:** en T-NUC-F1 el helper `filaDe` fallo en la base con la pagina bien renderizada (el error-context mostraba la celda «0»). Costo una corrida de Playwright del turno.

**How to apply:** para elegir una fila por su cabecera, usar `tabla.getByRole('row', { name: etiqueta })` (nombre accesible de la fila, substring). Antes de culpar al codigo, mirar el `error-context.md` del fallo: si el DOM tiene lo esperado, el fallo es del localizador.

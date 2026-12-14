---
name: ausencia-espera-la-respuesta
description: una aserción de ausencia (toHaveCount(0), not.toBeVisible) sobre un bloque que sale tras una petición asíncrona pasa vacía; esperar la respuesta antes de afirmar
metadata:
  type: feedback
---

Un bloque que se pinta solo cuando llega una petición (p. ej. `GET /cargas/{id}/cabeceras`) no se puede comprobar como ausente con `toHaveCount(0)` justo después de cargar la página: la aserción pasa antes de que la respuesta llegue, y la mutación que lo muestra queda viva.

**Why:** en T-NUC-F4 (2026-12-14), la mutación F11 («el bloque se muestra sin huella de formato») quedó viva en la prueba 17: `toHaveCount(0)` se cumplía antes de que el bloque apareciera tras el GET.

**How to apply:** en specs con una ausencia que depende de una respuesta, esperar primero a la petición (la ruta del manejador atendida, o `page.waitForResponse`) o a un marcador que sí existe en ese estado, y solo después afirmar la ausencia. Confirmarlo con una mutación que muestre el bloque.

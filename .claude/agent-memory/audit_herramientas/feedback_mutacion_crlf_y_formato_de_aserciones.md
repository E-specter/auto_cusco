---
name: mutacion-crlf-y-formato-de-aserciones
description: Anclas de mutación de una línea (el worktree usa CRLF); formatDate pone el día con dos cifras; getComputedStyle devuelve `end` para la alineación a la derecha
metadata:
  type: feedback
---

1. **Anclas de mutación sin fin de línea.** Los archivos del worktree tienen CRLF. Un ancla con `\n` no casa y el script de mutación aborta (la restauración por copia sí queda bien). Usa anclas de una sola línea y pon `\r\n` solo si la inserción lo necesita, detectándolo con `"\r\n" in texto`.
   **Why:** la segunda rotura de F3 abortó el script por esto. **How to apply:** al armar cualquier mutación en la copia, comprueba que el ancla aparece exactamente una vez antes de escribir.

2. **Día con dos cifras.** `formatDate` (Intl, `day: '2-digit'`) escribe «08 set. 2026». Una regex `\b8\b` no lo acepta. Usa `\b0?8\b` con comentario de lo que acepta y rechaza.
   **Why:** dos pruebas de F3 fallaron por esto, y el panel estaba bien.

3. **Alineación a la derecha.** `getComputedStyle(...).textAlign` devuelve `end` cuando la regla usa `text-align: end`. En una página LTR es la misma alineación; acepta `right` o `end`.
   **Why:** una aserción literal de `right` fallaba con el CSS correcto.

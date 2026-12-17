---
name: valor-ignorado-prueba-vacia
description: Un parámetro que el código descarta (p. ej. ?volver= inválido) deja la prueba pasar sin comprobar nada; usar un valor que el código acepte y matar la rama con una mutación
metadata:
  type: feedback
---

En T-HI-B10 la prueba del 409 («no vuelve solo al canal de ?volver=») usaba `/cartera`. `volverValido` solo acepta los prefijos `/mowa-mes/` y `/whatsmkt/` (`frontend/src/lib/volver.ts`): descarta el valor y la página ni siquiera lo conoce. La prueba pasaba sin comprobar nada.

**Why:** un valor que el código ignora hace que la rama que la prueba quiere cubrir nunca se ejecute. La aserción se cumple en vacío.

**How to apply:**
- Para cubrir una rama que depende de un parámetro, usar un valor que la validación acepte; leer la validación antes de elegirlo.
- Confirmarlo con una mutación de la rama (en T-HI-B10, M8: el 409 navega al canal). Si la prueba sigue verde, es vacía.
- Relacionado: [[feedback_aserto_debil_selector_generico]] y [[feedback_muerte_por_el_motivo_y_orden]].

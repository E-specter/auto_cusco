---
name: tramo-final-es-al-final
description: En el editor, el tramo que cierra la línea se llama «Texto al final», no «Texto después de»; para probar el nombre de la pieza que precede a un tramo hace falta una pieza seguida de otro tramo
metadata:
  type: feedback
---

`posicionTramo` (src/lib/expresion.ts) da `final` al último nodo de la expresión, y solo `despues` a un tramo intermedio. Un tramo que sigue a una pieza y cierra la línea se etiqueta «Texto al final», sin nombre de variable.

**Why:** en T-HI-F22 r3, la prueba de la regla 60 esperaba «Texto después de Pieza 2» en el `.` final de `DOS_TITULARES` y fallaba: el tramo era «Texto al final». El criterio pide que cada tramo que sigue a una pieza diga su nombre, y ese tramo final no es de ese caso.

**How to apply:** para probar el «después de» de la segunda pieza, poner una tercera pieza después de ella, con un tramo intermedio entre ambas. Antes de afirmar un nombre accesible de tramo, mirar el árbol de accesibilidad del error-context (ahí sale «Texto al final»).

Relacionado: [[feedback_contrato_maxlength_no_descripcion]] (mismo principio: la aserción debe mirar el lugar exacto).

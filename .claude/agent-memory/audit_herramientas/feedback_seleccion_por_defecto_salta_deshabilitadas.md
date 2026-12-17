---
name: seleccion-por-defecto-salta-deshabilitadas
description: Una opción deshabilitada y primera no queda elegida sola; «elegida» sobre esa opción necesita selected, y quitar selected mata la prueba
metadata:
  type: feedback
---

En un `select` sin ninguna opción con `selected`, el navegador elige la primera opción **no deshabilitada** (algoritmo de selectedness de HTML). Si la primera opción es la inválida y va `disabled`, sin `selected` la elegida es la siguiente habilitada.

**Why:** en T-HI-F26 supuse que quitar `opcion.selected = true` era una mutación equivalente, porque la opción inválida va primera. La prueba la mató: 8 pruebas fallaron (`elegida` quedó en false). La igualdad de salida era falsa.

**How to apply:** cuando un criterio pida «elegida» sobre una opción deshabilitada, la prueba debe afirmar `elegida: true` sobre esa opción, y la mutación de `selected` debe matar. No declares equivalente una mutación de `selected` sin comprobarlo en el navegador. Ver [[feedback_mutacion_linea_base_roja_no_cuenta]] si el criterio ya fallaba en la base.

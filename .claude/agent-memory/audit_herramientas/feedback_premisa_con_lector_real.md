---
name: premisa-con-lector-real
description: en un corte de ingesta, comprobar la premisa con el lector real; la prueba roja usa un doble que la reproduzca y queda además una guardia con el lector real
metadata:
  type: feedback
---

Antes de escribir las pruebas de aceptación de un corte de ingesta, mira qué entrega de verdad el lector real (`lector_calamine.py` para xlsx, xlsb, xls y ods; `lector_csv.py`). En T-NUC-B2 la fila del tablero decía «la celda vacía llega como None», pero los dos lectores entregan `""`.

**Why:** con el lector real, la prueba de la premisa pasaba también en `main` y no demostraba nada. El fallo solo se reproducía con un doble que entregara `None`.

**How to apply:** la prueba que debe fallar sin el arreglo usa un doble que reproduzca la premisa, y además deja una prueba con el lector real que fije lo que de verdad llega. Si la premisa no se sostiene con el lector real, dilo en el informe.

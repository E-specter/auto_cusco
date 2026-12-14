---
name: premisa-con-lector-real
description: antes de escribir un corte de error de ingesta, comprobar la premisa con el lector real (calamine/csv entregan "" en celdas vacías, no None)
metadata:
  type: feedback
---

Antes de fijar los criterios de un corte que corrige la ingesta, comprueba con el lector real (`lector_calamine.py`, `lector_csv.py`) qué valor llega de verdad. En T-NUC-B2 la fila decía «la celda vacía llega como None», pero los lectores reales entregan `""`; el dev y el audit tuvieron que usar un doble para reproducir el fallo.

**Why:** una prueba con el lector real pasaba en `main` y no demostraba el arreglo; el corte se sostuvo por el caso en blanco/`NULL`, que sí llega del lector real.

**How to apply:** en el plan, pide una guardia con el lector real y la prueba roja con un doble que reproduzca la premisa; y en la mutación, incluye un valor no textual (entero) y textos con espacios para que `str()`/`strip()` no queden vivos.

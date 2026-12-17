---
name: lista-de-mutantes-por-ronda
description: Guardar en la memoria la lista exacta de mutantes de cada ronda; en el encargo urgente de T-WM-B16 (D1/D5) hubo que reconstruir «las 8 de la ronda anterior» de las familias del corte
metadata:
  type: feedback
---

La lista exacta de mutantes de una ronda (ID, texto original, texto de reemplazo y la prueba que la mata) se guarda en la memoria del audit, no solo en el corte. En el encargo urgente de T-WM-B16 (cambio de D1 y D5, 2026-12-16) el paso 4 pedía «las 8 de la ronda anterior que toquen macros_en_uso.py», y mi memoria no tenía esa lista. Se reconstruyeron de las familias de la sección Mutación del corte (veto de borrar, veto de mover, regla del null, lectura sin necesidad, paso 2 de D1) y se añadió una extra de D2.

**Why:** sin la lista exacta, la re-mutación no compara nada con la ronda anterior y «siguen muriendo» queda sin prueba.

**How to apply:** al cerrar una mutación, guardar una tabla con ID, cadena original, reemplazo, prueba que la mata y veredicto. El script de mutación que armó la copia (git archive HEAD más los archivos cambiados del dev, con restauración byte a byte) se puede reusar tal cual.

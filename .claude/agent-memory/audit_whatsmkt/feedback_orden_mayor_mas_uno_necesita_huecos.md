---
name: orden-mayor-mas-uno-necesita-huecos
description: Una prueba de «orden = mayor más uno» no distingue esa regla de «cantidad de órdenes» si la base no tiene huecos; usar órdenes con huecos (T-WM-B10)
metadata:
  type: feedback
---

Regla: para probar que la columna nueva toma el mayor de `ordenes` más uno, la definición base tiene que tener huecos (p. ej. `(0, 7, 9)` → `10`). Con `(0, 1, 2)`, «mayor más uno» y «cantidad de columnas» dan lo mismo y la prueba pasa con la mutación.

**Why:** en T-WM-B10 mi criterio 4 usaba una base sin huecos y la mutación que cambia el orden por `len(ordenes)` sobrevivió a esa prueba. Solo la atrapó la propiedad 10 y la prueba del dev. Lo reforcé con una prueba con huecos.

**How to apply:** al auditar cualquier regla de «el siguiente / el mayor más uno», construir la entrada con valores no contiguos y comprobar el valor exacto. Y correr la mutación «por cantidad» antes de dar la prueba por buena. Vale también para `posiciones` cuando el corte lo deja abierto (A3 de T-WM-B10: basta con mayor y creciente, no un valor exacto).

Relacionado: [[feedback_verde_en_fase_1_no_es_veredicto]].

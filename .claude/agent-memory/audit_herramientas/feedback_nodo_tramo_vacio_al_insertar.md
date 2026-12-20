---
name: nodo-tramo-vacio-al-insertar
description: Al insertar una variable al inicio de un tramo de texto, el tramo vacío que queda delante no cuenta como nodo de la expresión; el índice del titular pasa del 1 al 2, no al 3. Comprobarlo con expresion(), no con la palabra del dev
metadata:
  type: feedback
---

En el editor común, `insertarVariable` parte el tramo con el cursor y deja un tramo vacío delante de la variable nueva. `aExpresion` descarta los tramos vacíos, así que la expresión que ve la página es `[saldo, «Hola », titular, …]`: el titular queda en el nodo 2.

**Why:** en la fase 2 de T-HI-F22 el dev dijo que el titular caía en el nodo 2 y mi fase 1 lo había escrito en 3. El cálculo a mano (y la lectura de `insertarVariable`) dio 2. Un índice de nodo mal supuesto en una aserción hace fallar una prueba que está bien, o la hace pasar por casualidad.

**How to apply:**
- Un índice de nodo tras una inserción se afirma con `expresion().nodos` (la lista real, con los nombres de variable y los textos), no con lo que dice el dev.
- Recordar que `nodoDePieza` cuenta solo los tramos no vacíos, igual que `aExpresion`. Si un test de la página cuenta nodos con otra regla, esa regla es la que hay que probar.
- Antes de escribir un número de nodo, leer la función que lo calcula (`insertarVariable`, `aExpresion`, `nodoDePieza`).

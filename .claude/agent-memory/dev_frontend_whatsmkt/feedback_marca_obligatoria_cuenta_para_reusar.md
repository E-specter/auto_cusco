---
name: marca-obligatoria-cuenta-para-reusar
description: En WhatsMKT la marca `obligatoria` de un nodo cuenta para reusar una columna (el backend compara el nodo entero); cada copia de nodo en el frontend tiene que llevarla, y sin marca es igual a false
metadata:
  type: feedback
---

El backend reusa una columna cuando `campo.expresion.nodos == (variable,)`: variable, funciones y `obligatoria`. En `lib/whatsmkt-mensaje-macros.ts` la marca entra a `claveDe`, a `macrosDeLaDefinicionGuardada`, a `expresionConColumnas` y a `piezaDeMacro` (piezaAlInsertar); en `e2e/macros-falsas.ts` entra a `PiezaFalsa`, `NodoPedido` y `mismaPieza`.

**Why:** la píldora de una columna marcada se abría sin marca, y guardar el mensaje agregaba una columna duplicada y avisaba `aviso.nueva` donde el backend reusaba.

**How to apply:** al copiar o reconstruir un nodo `{ nombre, funciones }`, pasa la marca solo si es true (`...(x.obligatoria ? { obligatoria: true } : {})`) para que los `toEqual` de ausente y false sigan iguales; busca copias con grep de `funciones:` en `lib/whatsmkt-*` y en las falsas. `admiteObligatoria: false` solo quita la casilla: la marca sigue viajando en `expresion()`.

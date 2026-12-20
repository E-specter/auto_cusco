---
name: contador-repintado-por-evento
description: el contador de macros se repinta también por el evento del editor (montaje, fijarExpresion, validación a 500 ms); mutantes de una sola llamada sobreviven salvo que la prueba use plazo corto y texto editado (T-WM-F5 grupo B ronda 4)
metadata:
  type: feedback
---

Los mutantes que quitan una sola llamada a `pintarContadorDeMacros()` (la del montaje o la de `repintar()`) pueden sobrevivir: el editor emite un evento al montar y al fijar la expresión, y `alEvento` → `repasarMacros` vuelve a pintar el contador. Además, la validación del editor a los 500 ms también emite y lo corrige.

**Why:** en la ronda 2 y 3 de T-WM-F5 grupo B, `contador-perdido-tras-tope` y sus dos mitades sobrevivieron con una prueba de tope con plazo por defecto. La mutación del montaje sigue viva porque el evento de montaje repinta: es equivalente en lo observable.

**How to apply:** para matar el camino de `repintar()` hace falta una definición que llega tarde con el texto ya editado (no hay `fijarExpresion`, así que nada más repinta), un cambio de conteo real (una macro `[$MACRO5$]` escrita y una pendiente «Teléfono» que pasa a ser la columna 5: dos → una) y `expect` con `PLAZO_LLEGADA_DEFINICION` (300 ms) para ganar a la validación de 500 ms. El cambio de idioma no sirve para este mutante: la etiqueta «{n} / 5 macros» es igual en es y en en.

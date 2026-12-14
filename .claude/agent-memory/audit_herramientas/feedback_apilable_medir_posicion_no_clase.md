---
name: apilable-medir-posicion-no-clase
description: En pruebas de 360 px, la clase table--apilable va siempre; medir la posicion de las celdas, y acotar la tabla con un has de su columna
metadata:
  type: feedback
---

La clase `table--apilable` va puesta en la tabla a cualquier ancho; lo que cambia con el ancho es el CSS. Una prueba que mira `toHaveCount(0)` a 1280 falla siempre, y una que busca `table.table--apilable` encuentra varias tablas de la pantalla (en /cargas, mapeador y adicionales la llevan).

**Why:** en T-NUC-F6 r2 mi prueba de 1280 px esperaba cero tablas apiladas y la de 360 px una sola: ambas fallaron por el localizador, no por el producto.

**How to apply:** para comprobar que una tabla se apila, medir la posicion: a 360 la celda con su etiqueta queda debajo de la primera de la fila (`boundingBox().y` mayor); a 1280 todas las celdas de la fila comparten la misma `y`. Para acotar la tabla, filtrarla por la celda de su columna (`page.locator('table').filter({ has: page.locator('td[data-etiqueta="Valor original"]') })`). El contador «Advertencias» del resumen es `.summary__stat[data-severity="advertencia"] .stat__value`, no un texto suelto.

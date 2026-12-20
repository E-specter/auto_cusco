---
name: nombre-accesible-pieza-completo
description: El nombre accesible de una píldora lleva «. Abre sus funciones»; comparar el nombre entero con exact, nunca por substring (T-WM-F5 grupo B)
metadata:
  type: feedback
---

El nombre accesible de una píldora del editor de WhatsMKT es, por ejemplo, «Titular, macro 3. Abre sus funciones». Con `exact: false` (o con `getByRole('button', { name: 'Titular, macro 3' })`) también casa «Nombres del titular, macro 3», porque la búsqueda no distingue mayúsculas y es por substring.

**Why:** en T-WM-F5 grupo B, mi aserción de `, macro 3` dio 1 y después 2 coincidencias, y la de la cuota «macro 2» se leyó como fallo del dev cuando era mi expectativa mal escrita. El corte dice que el número es el de aparición (criterio 1), no el de la definición.

**How to apply:** en las aserciones de nombre de píldora, escribir el nombre completo con su sufijo y `exact: true`. Para decidir el número esperado, usar el orden de aparición del texto, no el `macroN` de la definición.

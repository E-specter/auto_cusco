---
name: anuncios-de-listas-dinamicas
description: Un criterio «se anuncia el cambio de estado» debe cubrir las filas que aparecen o se van, no solo las que cambian
metadata:
  type: feedback
---

En una lista que se repinta con su región viva, el criterio de anuncios cubre tres casos: una fila que cambia, una fila que aparece y una fila que se va y deja el total en otro estado. También dice qué pasa con el anuncio viejo al cambiar de idioma.

**Why:** en P-2 el criterio solo decía «un cambio de estado se anuncia». La fila del WhatsApp de contacto aparece según el mensaje elegido, y salía sin anuncio. Lo vi al leer el código, y costó una vuelta más del dev.

**How to apply:** al escribir el corte, buscar en la regla qué filas son condicionales («solo si…») y ponerlas en el criterio y en la página de prueba, para que el audit las pruebe en el navegador. Ver [[corte-de-ganchos-casos-de-prueba]].

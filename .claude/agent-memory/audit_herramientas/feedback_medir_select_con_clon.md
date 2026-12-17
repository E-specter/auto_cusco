---
name: medir-select-con-clon
description: Para saber si el texto de la opción elegida de un select nativo cabe, clonar el select en su sitio con solo esa opción y medir su ancho max-content; el canvas no descuenta la flecha ni el relleno
metadata:
  type: feedback
---

El ancho que pide una opción se mide clonando el `select` en el mismo sitio, con solo la opción elegida, con `inline-size: max-content` y sin restricciones de `min/max-inline-size`. Se compara el ancho de caja del clon con el del `select` real, y el clon sale del DOM al terminar (en un `finally`).

**Why:** en P-5-6 criterio 6, la medida con canvas daba 236 px de texto para un control de 264 px y parecía que cabía el «Segmento financiero». El clon dio 266,9 px para «No order (by promissory note)» frente a 264,25 px de control a 360 px: no cabe. La diferencia son el relleno y la flecha, que el canvas no ve.

**How to apply:** mide cada opción en secuencia sobre el mismo `select` (elegir, medir, pasar a la siguiente), porque el control cambia de tamaño según su texto. Anota los dos números en el informe, no solo el sí o el no: el ancho del control y el que pide la opción. Quita el clon antes de la siguiente aserción; si queda, el propio `select` pasa a tener dos hermanos y el resto de la prueba se falsea.

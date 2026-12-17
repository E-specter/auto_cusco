---
name: leer-dom-sin-reintento
description: locator.all(), textContent(), boundingBox() y evaluate leen una vez y no reintentan; esperar primero con una aserción que cuente o vea el elemento (toHaveCount, toBeVisible, tag)
metadata:
  type: feedback
---

Leer el DOM con `locator.all()`, `textContent()`, `boundingBox()` o `evaluate` no espera a que la fila esté pintada. Devuelve lo que hay en ese instante: 0 botones, un texto de estado anterior o una caja nula. Una aserción con `expect(...)` sí reintenta, así que la lectura va después de una aserción que ya pase.

**Why:** en T-UX-2-CO-1 (`co1-360`) `accionesDe(...).all()` salió con 1 caja en vez de 6 porque la tabla aún no se pintaba tras `arrancar`. En `co1-contenido` el nombre con variantes se leyó como «Agregar contenido» (estado previo de la celda) y la prueba falló aunque la pantalla fuera correcta.

**How to apply:** antes de leer una fila, afirmar su estado con `expect(...).toHaveCount(n)` o `toBeVisible()`; para un texto que depende de un dato (variantes), esperar primero el elemento que solo aparece con ese dato (p. ej. el `.tag`) y luego leer el resto. Un fallo que dice «Received length 1» o un texto de estado previo es esta trampa, no un fallo de la pantalla.

Relacionado: [[ausencia-espera-la-respuesta]] y [[tohavetext-ya-coincide-sondear-conteo]].

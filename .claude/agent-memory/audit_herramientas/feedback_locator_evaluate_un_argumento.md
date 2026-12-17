---
name: feedback_locator_evaluate_un_argumento
description: Playwright locator.evaluate admite un solo argumento además del elemento; con más, falla con "Too many arguments" y parece un fallo de la app
metadata:
  type: feedback
---

`locator.evaluate(fn, arg)` acepta un único `arg`. Para pasar varios datos, va un objeto: `{ caja, fracciones }`.

**Why:** en P-1 (ronda 3) la comprobación de «tapado» pasó tres argumentos y fallaron las cuatro pruebas del foco bajo la cabecera y dos más. El error decía «Too many arguments» en la línea del `evaluate`, pero a primera vista parecía un defecto de la cabecera.

**How to apply:** al escribir un `evaluate` con datos externos, pásalos en un solo objeto y lee la firma antes de culpar a la página. Un error de firma se ve en la línea de la llamada, no en el DOM.

Relacionado: [[feedback_evaluate_sin_referencias_de_modulo]].

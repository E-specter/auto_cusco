---
name: specs-esperar-montaje-y-idioma
description: En specs de WhatsMKT, esperar a que cargue el contenido (botones/opciones) antes de leer, y no depender del nombre del botón si la spec corre en inglés
metadata:
  type: feedback
---

Al cambiar textos de WhatsMKT, tres fallos se repiten en las specs: (1) leer `innerText` o `selectOption` justo tras `toBeVisible()` del contenedor, cuando los botones/opciones llegan después del fetch; (2) elegir un botón por su nombre en español en una spec que corre en inglés; (3) esperar un texto de motivo («Sin días de atraso») que la regla cambió.

**Why:** en T-WM-F11 fallaron 4 specs mías por esto, y el audit tuvo las mismas carreras en `whatsmkt-rangos.spec.ts`.

**How to apply:** esperar `toHaveCount(n)` o `data-montado="true"` antes de leer; localizar los botones del `.segmented` por posición (`.nth(i)`); tras cambiar claves i18n, grep del texto viejo en `e2e/` y en `tests/`.

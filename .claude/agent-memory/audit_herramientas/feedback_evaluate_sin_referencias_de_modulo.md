---
name: evaluate-sin-referencias-de-modulo
description: Lo que se pasa a page.evaluate se serializa; una constante o un helper del spec no existe en el navegador. El hook TS no lo detecta, tsc tampoco
metadata:
  type: feedback
---

Una función que se pasa a `page.evaluate` (o a `locator.evaluate` / `evaluateAll`) se serializa al navegador. Si dentro usa una constante del módulo (`ALTO_NULO`) o un helper del spec (`ventana()`), falla en tiempo de ejecución con ReferenceError. El hook de patrones y `tsc` pasan igual.

**Why:** al escribir `hi-f22-aceptacion.spec.ts` (fase 1, T-HI-F22) la primera versión tenía `ventana()` y `ALTO_NULO` dentro de `page.evaluate`. El hook solo marcó los números, no esto.

**How to apply:**
- Dentro de `evaluate` solo literales, `window` con su propio cast y argumentos pasados como segundo parámetro (`page.evaluate((v) => ..., valor)`).
- Un 0 o un 1 literal dentro del navegador sí vale; cualquier otro número, pasarlo como argumento.
- Al revisar un spec nuevo, buscar en cada `evaluate` los identificadores que vienen de fuera de la función.

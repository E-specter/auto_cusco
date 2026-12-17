---
name: playwright-no-clica-aria-disabled
description: Playwright click() espera "enabled" y trata aria-disabled como inactivo; para probar que un clic no hace nada usar click({force:true})
metadata:
  type: feedback
---

Un botón con `aria-disabled="true"` hace que `locator.click()` se quede esperando "element is not enabled" hasta el timeout; `toBeDisabled`/`toBeEnabled` sí cuentan `aria-disabled`.

**Why:** en P-5-6, «Generar y descargar» pasó de `disabled` a `aria-disabled`; mis dos pruebas de «pulsarlo no hace nada» agotaron los 30 s.

**How to apply:** para probar el clic de una persona sobre un control inactivo por `aria-disabled`, `click({ force: true })`; `hover` y `focus` no lo piden.

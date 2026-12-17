---
name: guardar-inactivo-sin-cambios
description: En un formulario con pie de guardado, «Guardar» queda inactivo sin cambios (interfaz-comun §3.2); la prueba que guarda, sobre todo la de veto o 409, tiene que editar antes
metadata:
  type: feedback
---

«Guardar» del pie de guardado fijo queda inactivo mientras no hay cambios (`docs/interfaz-comun.md` §3.2, «Sin cambios, ... «Guardar» queda inactivo»; en código, `puedeGuardar` de `constructor-version.ts`). Las pruebas que hacen `click()` en «Guardar» sin tocar nada esperan 30 s y fallan por tiempo de espera, no por el criterio.

**Why:** en T-HI-B10 el dev informó 8 fallos de este tipo (30, tres de 31, cuatro de axe del 34). Eran supuestos de la prueba, no del código.

**How to apply:**
- Antes de `click()` en «Guardar», editar un campo de la pantalla (p. ej. `nombreDe(page, 1).fill('a editada')`).
- Excepción: el modo «Usar como base» sí deja guardar sin cambios (`puedeGuardar` devuelve `true` en `base`); una prueba de ese modo no necesita la edición.
- Relacionado: [[feedback_ausencia_espera_la_respuesta]].

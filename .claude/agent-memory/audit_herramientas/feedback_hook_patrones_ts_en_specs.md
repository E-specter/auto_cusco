---
name: hook-patrones-ts-en-specs
description: El hook typescript-patterns-enforcer bloquea los specs nuevos de frontend/e2e por números mágicos, bucles for y regex sin comentario; escribir ya en ese estilo
metadata:
  type: feedback
---

Un spec nuevo de `frontend/e2e/` dispara el hook `typescript-patterns-enforcer` al escribirlo. Bloquea con: números mágicos (todo salvo 0 y 1, incluidos los índices `nth(2)`, las alturas y los estados HTTP), bucles `for`/`for...of` crudos (también a nivel de archivo, para registrar tests), y regex sin comentario de ejemplo.

**Why:** en T-HI-F17 la primera versión de `interfaz-360.spec.ts` se escribió con `for` y literales, el hook la rechazó y hubo que reescribirla. Los specs viejos (`navegacion.spec.ts`, etc.) sí tienen números sueltos y bucles, pero el hook se dispara sobre el archivo que se escribe, no sobre el resto.

**How to apply:**
- Constantes con nombre para cada número distinto de 0 y 1 (anchos, alturas, tolerancias, `N_SECCIONES`, `CONFLICTO = 409`, índices como `SEGMENTO_9_A_30`).
- Bucles: `(['es','en'] as const).forEach(...)` para registrar tests; `Promise.all(lista.map(async ...))` para comprobar elementos; `cajas.slice(1).forEach((c, i) => ...)` para comparar con el anterior.
- Regex: evitar en lo posible. `toHaveText`/`toContainText` con cadena exacta, o `split(' ')` en vez de `split(/\s+/)`. Si una regex hace falta, comentario encima con qué acepta y un ejemplo que casa y uno que no.
- Después de escribir, leer el mensaje del hook y corregir antes de seguir. Correr `tsc --noEmit -p tsconfig.json` (sin turno) para confirmar que el archivo entra en la compilación.

Sin turno solo valen `tsc`, `astro check`, `ruff` y `grep` (skill `operacion-multiagente`, sección 6).

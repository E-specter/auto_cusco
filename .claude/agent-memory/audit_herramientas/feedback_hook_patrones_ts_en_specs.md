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
- Sin asignar propiedades de un parámetro (`no-param-reassign`): un helper que hace `api.versiones = ...` sobre el `api` que recibe lo rechaza. Los helpers devuelven el objeto armado (`apiDeSubida(nueva)`) o un manejador (`manejadorDeCabeceras(...)`), y el test hace la asignación sobre su propio `const api`.
- Regex: el comentario de encima debe llevar un ejemplo citado que casa y uno que no («…» entre comillas), y el hook pide además un enlace de probador pre-llenado. Más simple: partir la ruta con `split('/')` y comparar tramos; no hace falta regex.

**Cómo se vio (T-NUC-F4, 2026-12-11):** la primera escritura de `cargas-cabeceras.spec.ts` pasó el hook a medias y la segunda reveló tres clases más (magic `200`/`202`/`3`, parámetro mutado, regex sin ejemplo). Escribir ya con constantes (`ESTADO_OK`, `NIVEL_TITULO`) y sin regex evita dos vueltas.

**Cómo se vio (T-NUC-F3, 2026-12-11):** `level: 2` en `getByRole('heading')` también cuenta como número mágico; y un espacio no separable (U+00A0) escrito dentro de una regex no lo casa `Edit` (el old_string no coincide): en ese caso reescribir el archivo entero con `Write` en vez de parchear línea a línea. Para espacios en regex, `\s` ya cubre el U+00A0.

Sin turno solo valen `tsc`, `astro check`, `ruff` y `grep` (skill `operacion-multiagente`, sección 6).

**Cómo se vio (T-HI-F22 ronda 3, 2026-12-15):** `motor.validacion = () => …` dentro de un ajuste que recibe la API falsa, y `el.style.inlineSize = …` sobre el elemento de un `evaluate`, se marcaron como `no-param-reassign`. Lo que pasó: un ajuste (`Ajuste`) devuelve las partes nuevas (`Partial<ApiFalsaTextoEnriquecido>`) y el `abrir` las mezcla con `{ ...base, ...partes }`. En el navegador, `el.style.setProperty('inline-size', …)` en vez de la asignación. Un objeto literal devuelto por una flecha de un `Ajuste` también lo disparó: la forma que pasó fue una función con `const validacion = () => …` y `return () => ({ validacion })`.

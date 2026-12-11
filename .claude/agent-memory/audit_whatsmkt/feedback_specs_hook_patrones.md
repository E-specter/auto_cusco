---
name: feedback-specs-hook-patrones
description: El hook ts-patterns bloquea en los specs y tests nuevos los números mágicos, los bucles for y las regex sin comentario con enlace probador; cómo escribirlos a la primera
metadata:
  type: feedback
---

El hook `typescript-patterns-enforcer` revisa cada archivo .ts que escribo o edito. Reporta, y pide corregir antes de seguir:

- **Números mágicos:** cada número va en una constante con nombre (`const RECHAZADO = 422;`), también en `e2e/` y `tests/`, aunque el código existente tenga números sueltos.
- **Bucles crudos (`for`):** se cambian por `.filter` / `.map` / `.some`, y las aserciones sobre listas usan el resultado (`expect(lista).toEqual([])`, con el mensaje en el segundo argumento).
- **Regex literal:** pide un comentario encima con lo que acepta, una cadena que casa y otra que no, y un enlace a regex101 con el patrón prellenado. Si no hace falta la regex, es mejor `includes` o una comprobación por caracteres.

**Why:** el hook lo impone el proyecto para TypeScript; sin cumplirlo, cada edición vuelve con bloqueo. Un número en una aserción hace ilegible el motivo del fallo.

**How to apply:** al escribir un spec o un test nuevo, aplicar las tres reglas desde el primer borrador. En las pruebas, el mensaje de la aserción dice qué falló (la clave, el idioma, el parámetro), así el fallo no necesita leer el código.

---
name: feedback-specs-hook-patrones
description: El hook ts-patterns bloquea en los specs y tests nuevos los números mágicos, los bucles for y las regex sin comentario con enlace probador; cómo escribirlos a la primera
metadata:
  type: feedback
---

El hook `typescript-patterns-enforcer` revisa cada archivo .ts que escribo o edito. Reporta, y pide corregir antes de seguir:

- **Números mágicos:** cada número va en una constante con nombre (`const RECHAZADO = 422;`), también en `e2e/` y `tests/`, aunque el código existente tenga números sueltos. Esto vale también para los números dentro de objetos o arrays a nivel de módulo (una tabla `LIMITES = { '1_a_8': { desde: 1, hasta: 8 } }` se marca): las constantes sueltas a nivel de módulo (`const OCHO = 8;`) sí pasan, y la tabla se arma con ellas. Solo 0 y 1 quedan como literales. Un `'/api'.length` a nivel de módulo pasa; usar la constante como número, no `.length` de ella (`PREFIJO.length` sobre un número da TS2339).
- **Bucles crudos (`for`):** se cambian por `.filter` / `.map` / `.some` / `.forEach`, y las aserciones sobre listas usan el resultado (`expect(lista).toEqual([])`, con el mensaje en el segundo argumento).
- **Regex literal:** pide un comentario que diga qué acepta, una cadena que casa y otra que no, y un enlace a regex101 con el patrón prellenado. El comentario `//` o `/** */` sirve, pero va **encima de la sentencia que contiene la regex**. Si la regex va inline dentro de una llamada (`.replace(/\s+/g, ' ')`, `.test(...)`, `.matchAll(...)`), el hook la marca aunque haya otro comentario más arriba: sacarla a una constante con su comentario encima. Si no hace falta la regex, es mejor `includes` o una comprobación por caracteres. Las regex de texto de Playwright (`toHaveText(/…/)`) se cambian por cadenas: `getByRole(…, { name: 'texto' })` ya es subcadena sin regex.

**Why:** el hook lo impone el proyecto para TypeScript; sin cumplirlo, cada edición vuelve con bloqueo. Un número en una aserción hace ilegible el motivo del fallo. (Corregido en T-WM-F5 fase 1: un primer intento con `//` falló por la regex inline de otra línea, no por el comentario.)

**How to apply:** al escribir un spec o un test nuevo, aplicar las tres reglas desde el primer borrador. En las pruebas, el mensaje de la aserción dice qué falló (la clave, el idioma, el parámetro), así el fallo no necesita leer el código. Tras cada Write, leer el mensaje del hook: lista línea y columna; la columna de una regex inline cae justo en el `/` de apertura.

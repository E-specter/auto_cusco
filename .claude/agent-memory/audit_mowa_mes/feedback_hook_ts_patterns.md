---
name: hook-ts-patterns-en-pruebas
description: El hook typescript-patterns-enforcer bloquea los Write de .ts en frontend (números mágicos, bucles for, regex sin ejemplo ni enlace al probador); escribir las pruebas ya sin eso
metadata:
  type: feedback
---

Un Write de un archivo TypeScript nuevo en `frontend/` pasa por el hook `typescript-patterns-enforcer`, que rechaza el archivo si tiene:

- números mágicos fuera de una constante (`6`, `360`, `800`, incluso `2` en un `toBeGreaterThanOrEqual(2)`): sacarlos a `const` con nombre;
- bucles `for` o `while`: usar `.forEach` o `.map` (`(['light', 'dark'] as const).forEach(...)`);
- una regex literal con comentario encima sin ejemplo entre comillas y sin enlace a un probador de regex.

**Why:** el hook corre sobre cada Write (PostToolUse) y deja el archivo escrito pero con el error; en T-MM-F14 hubo que reescribir dos veces el spec de Playwright. Las specs existentes del repo tienen números sueltos, pero el hook solo mira lo que uno escribe ahora.

**How to apply:** en una prueba nueva, escribir ya con constantes para los números, `forEach` en vez de `for`, y para buscar texto usar `getByText('...', { exact: false })` en vez de una regex cuando alcanza. Si hace falta regex, poner el ejemplo que acepta y el que rechaza entre comillas, y el enlace al probador. Los `Edit` posteriores sobre el mismo archivo no vuelven a disparar el hook con el resto del archivo, pero cada Write completo sí.

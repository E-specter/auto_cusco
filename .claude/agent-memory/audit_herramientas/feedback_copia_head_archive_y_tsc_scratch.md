---
name: copia-head-archive-y-tsc-scratch
description: Para ver el rojo de pruebas nuevas usa git archive de HEAD a una carpeta fuera del worktree; tsc de specs nuevos con tsconfig en el scratchpad y typeRoots del frontend
metadata:
  type: feedback
---

Para confirmar que las pruebas nuevas fallan sin el código del dev, saca HEAD con `git -C <worktree> archive HEAD backend contratos frontend/src/i18n | tar -x -C <scratch>/<corte>_head`, copia tus archivos `_aceptacion` a su `backend/tests/` y corre pytest desde esa carpeta con el python del repo principal. Antes, comprueba que `app.__file__` cae dentro de la copia. Borra la copia al terminar.

**Why:** en T-HI-B10 el dev ya tenía código en el worktree cuando el audit empezó: 50 pruebas pasaban y no decían nada de si discriminaban. En la copia de HEAD, 42 de 51 fallaron y las 9 que pasaron son de no regresión (comportamiento que ya existía), que es lo esperado.

**How to apply:** en cada corte con worktree compartido, la línea base del rojo es la copia de HEAD, nunca el worktree. Las pruebas de no regresión deben seguir en verde en las dos.

**Tsc de specs nuevos sin turno:** un tsconfig en el scratchpad que extiende el del frontend, con `include` solo de tus specs, `types: ["node"]` y `typeRoots` apuntando a `frontend/node_modules/@types`. Sin `typeRoots`, `node:fs` y `process` dan TS2591. Filtra la salida por el nombre de tus archivos: el error de `import.meta.env` en `src/lib/api.ts` es ajeno y sale porque el scratch no tiene los tipos de astro.

Ver también [[feedback_rojas_por_linea_base_head]].

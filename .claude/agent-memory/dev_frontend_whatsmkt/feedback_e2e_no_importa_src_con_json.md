---
name: e2e-no-importa-src-con-json
description: Un archivo de e2e/ no puede importar en tiempo de ejecución un módulo de src/ que traiga es.json; solo `import type`
metadata:
  type: feedback
---

El cargador de Playwright no lee `import es from '…/es.json'` sin atributo `with { type: 'json' }`: «Module … es.json needs an import attribute» y «No tests found» para TODOS los specs, no solo el nuevo. Pasó al importar `MAXIMO_MACROS` y `numeroDeMacro` de `src/lib/whatsmkt-mensaje-macros.ts` desde `e2e/macros-falsas.ts` (esa lib llega a `i18n`).

**Why:** los módulos de `src/lib` que usan `t()` arrastran los diccionarios.

**How to apply:** en `e2e/` solo `import type` de `src/`, y las reglas puras que la API falsa necesita se escriben en un archivo sin imports de `src/` (aquí `e2e/macros-falsas.ts`); Vitest sí puede importar ese archivo y compararlo con la lib para que no se separen.

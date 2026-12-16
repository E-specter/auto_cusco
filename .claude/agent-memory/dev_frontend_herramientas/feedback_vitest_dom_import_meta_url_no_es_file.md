---
name: vitest-dom-import-meta-url-no-es-file
description: En las pruebas Vitest del proyecto jsdom, new URL(..., import.meta.url) del propio test no es un file: URL; leer archivos del repo con ruta relativa a frontend/
metadata:
  type: feedback
---

Un test de `tests/dom/` que hace `fileURLToPath(new URL('../../src/x.css', import.meta.url))` revienta con «The URL must be of scheme file». Solo funciona dentro de un módulo de ayuda en node (como `marcado-astro.ts`).

**Why:** el entorno jsdom reescribe `import.meta.url` del test; el helper `marcado-astro.ts` lo evita porque no es un test.

**How to apply:** para leer un CSS o fuente en una prueba DOM, `readFileSync('src/styles/x.css', 'utf8')` (Vitest corre con cwd en `frontend/`) y normalizar `\r\n` a `\n` antes de usar regex.

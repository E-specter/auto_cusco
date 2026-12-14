---
name: docs-crlf-al-parsear-tabla
description: Al leer una tabla de docs/*.md desde una prueba, partir por /\r?\n: el worktree guarda CRLF y un $ sin \r no encuentra el final de la fila (T-WM-F13 r3)
metadata:
  type: feedback
---

El barrido de §16.4 (`frontend/tests/nucleo/whatsmkt-cargas-textos-aceptacion.test.ts`) leía 0 filas con `split('\n')` y una regex de fila que termina en `$`. Con `split(/\r?\n/)` leyó las 52.

**Why:** en el worktree los `.md` están en CRLF (`core.autocrlf=true`); la falla fue muda hasta que la prueba exigió `filas.length > 0`.

**How to apply:** en cualquier prueba que parse un documento con regex por línea, usar `/\r?\n/` y exigir un mínimo de filas, para que una tabla vacía falle y no pase en verde.

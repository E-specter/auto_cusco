---
name: hook-bucles-while-y-grep-lookaround
description: El hook de patrones TS rechaza también `while` (no solo `for`) en specs nuevos; la herramienta Grep no admite lookbehind, así que las regex con (?<!) van por Bash con grep -P
metadata:
  type: feedback
---

El hook `typescript-patterns-enforcer` marcó `while` en un spec nuevo (`no-loop-statements`, «raw loop»), no solo `for`/`for...of`. Lo corregí con un filtro sobre `document.querySelectorAll('*')` y `.some(...)`.

**Why:** en T-NUC-F5 (fase 1) escribí una subida por ancestros con `while (nodo)` para comprobar que la tabla se desplaza en su caja a 360 px. El hook lo bloqueó al escribir el archivo.

**How to apply:**
- En specs nuevos de `frontend/e2e/`, ningún tipo de bucle: ni `for`, ni `while`, ni `do`. Recorridos de ancestros o de nodos: `Array.from(...).filter(...).some(...)` dentro del `evaluate`.
- Para buscar un patrón con lookbehind o lookahead (p. ej. la regex `NUMERO` de `test_datos_sinteticos.py`), la herramienta Grep da error («look-around not supported»). Usar `grep -nP '...'` por Bash desde la raíz del worktree.
- Un `ruff format` sobre un archivo Python nuevo reescribe el `assert` con paréntesis: correrlo antes de dar la fase por cerrada, no después de la revisión.

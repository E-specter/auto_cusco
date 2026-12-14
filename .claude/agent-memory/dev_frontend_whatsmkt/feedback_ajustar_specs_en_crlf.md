---
name: ajustar-specs-en-crlf
description: Editar specs/archivos de la copia de trabajo (mezcla CRLF y LF) con un script Python que conserva el fin de línea; Edit multilínea falla
metadata:
  type: feedback
---

La copia de trabajo mezcla CRLF (la mayoría) y LF (p. ej. `tests/nucleo/whatsmkt-campana.test.ts`, `e2e/whatsmkt-seguimiento.spec.ts`). El Edit multilínea no encuentra el texto en los CRLF.

**Why:** en T-WM-F11 perdí varias vueltas con Edit sobre specs CRLF.

**How to apply:** leer con `open(p, newline='')`, detectar `'\r\n' in s`, normalizar a `\n`, sustituir, y volver a CRLF si venía así. Avisar (`print('NO', ...)`) cuando un reemplazo no encuentra su texto. Al final `git diff --check` (los avisos «LF will be replaced» no son error).

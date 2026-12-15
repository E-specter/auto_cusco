---
name: sed-i-quita-crlf
description: sed -i en git bash convierte CRLF a LF en los .py del worktree; editar con scripts de Python que respeten newline
metadata:
  type: feedback
---

No usar `sed -i` sobre archivos del worktree: deja el archivo en LF y el diff lo marca entero.

**Why:** en B11 `mensaje.py` quedo en LF tras un `sed -i` y hubo que restaurar CRLF.
**How to apply:** editar con un script de Python (`open(..., newline="")`, normalizar a `\n`, volver a `\r\n` si venia en CRLF) y revisar con `file <archivo>` al cerrar.

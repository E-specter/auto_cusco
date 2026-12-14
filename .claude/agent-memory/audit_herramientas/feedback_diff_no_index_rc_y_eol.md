---
name: diff-no-index-rc-y-eol
description: git diff --no-index --check sale con rc=1 aunque el archivo esté limpio; mirar la salida. Y el worktree mezcla CRLF y LF en la copia de trabajo, así que se revisa con git ls-files --eol
metadata:
  type: feedback
---

`git diff --no-index --check /dev/null <archivo>` devuelve 1 siempre que el archivo nuevo difiere de /dev/null (es lo esperado con `--no-index`), no solo cuando hay espacios sobrantes. Un rc=1 sin líneas de error de espacios no es un fallo: lo que cuenta es la salida.

**Why:** en T-NUC-F2 el rc=1 pareció fallo de la comprobación de espacios, y solo salió un aviso de fin de línea ("LF will be replaced by CRLF"), que no es un error de espacios.

**How to apply:**
- Revisar la salida de `--check`, no el código de salida, para archivos nuevos.
- El aviso de CRLF aparece cuando el archivo es LF en la copia de trabajo. En este repo conviven ambos: `git ls-files --eol <ruta>` muestra `i/lf` (índice) y `w/lf` o `w/crlf` (copia). Un archivo nuevo en LF es coherente con el índice; no se convierte solo por el aviso.
- No mezclar los dos finales de línea dentro de un mismo archivo.

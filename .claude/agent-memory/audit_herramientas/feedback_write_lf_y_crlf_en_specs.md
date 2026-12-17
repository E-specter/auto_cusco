---
name: write-lf-y-crlf-en-specs
description: Los specs del repo están en CRLF en el worktree; Write deja LF y hay que volver a CRLF. Edit sí casa old_string sin \r en un archivo CRLF
metadata:
  type: feedback
---

En el worktree de T-HI-F22, los `.spec.ts` de `frontend/e2e/` están en CRLF (`core.autocrlf=true`). `Write` crea el archivo con LF, y entonces `git diff --no-index --check` avisa «LF will be replaced by CRLF». `Edit` con un `old_string` de LF sí casó en un archivo CRLF, y el reemplazo queda en CRLF.

**Why:** al escribir `hi-f22-nombre-aceptacion.spec.ts` con `Write` salió en LF. Con `hi-f22-ronda3-aceptacion.spec.ts`, `--check` avisó tras varios `Edit` y `sed`; el recuento de CR luego salió completo, así que el origen exacto no quedó claro: comprobar siempre al final.

**How to apply:**
- Tras `Write` de un spec nuevo: `sed -i 's/\r\?$/\r/' <archivo>` y comparar `grep -c $'\r'` con `wc -l`.
- Un `Edit` posterior a la conversión dejó el archivo en LF (0 CR) en una pasada: comprobar siempre al final, después del último Edit, y volver a convertir si hace falta; `sed -i 's/\r\?$/\r/'` es idempotente.
- `git diff --no-index --check /dev/null <archivo>`: rc=1 es lo normal; lo que importa es que no imprima nada ni el aviso de LF.
- Un `sed -i` que borra líneas no cambia los fines de línea de las que quedan.
- **Pero un `sed -i 's/…/…/'` que cambia texto sí lo puede dejar todo en LF**: en T-HI-F28, tres specs en CRLF salieron con 0 CR tras un `sed -i` de una sola sustitución. Para tocar un CRLF sin riesgo, un script de Python por bytes (leer, reemplazar, `replace('\r\n','\n').replace('\n','\r\n')`, escribir) y comprobar con `file -b`.

Ver también [[hook-patrones-ts-en-specs]] para el formato que exige el hook al escribir el spec.

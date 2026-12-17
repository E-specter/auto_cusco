---
name: sed-i-quita-crlf-y-mutaciones-con-respaldo
description: sed -i sobre un archivo CRLF lo deja en LF; en mutaciones a mano, citar las rutas del cp de respaldo y comprobar que existe antes de mutar
metadata:
  type: feedback
---

`sed -i` en este Git Bash convierte un archivo CRLF a LF (aunque la linea tocada sea una sola). Y un `cp $S/x.bak` con ruta sin comillas (el scratchpad tiene espacios) falla en silencio: la mutacion se aplica y el archivo no se restaura.

**Why:** en T-GES-B2 las mutaciones se encadenaron sin respaldo y hubo que reconstruir `modelos.py` y la migracion a mano, con los finales de linea.

**How to apply:** para mutar, usa `cp "$origen" "$respaldo"` entre comillas y `test -f` antes del primer cambio, o mejor `git stash`-free: copia a un temporal con Python. Tras cualquier `sed -i`, cuenta `\r\n` contra `\n` del archivo y vuelve a la convencion del arbol (CRLF en la copia de trabajo).

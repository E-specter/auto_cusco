---
name: sed-i-en-git-bash-quita-cr
description: sed -i en Git Bash reescribe archivos CRLF a LF; editar con el script Python que conserva el fin de línea
metadata:
  type: feedback
---

`sed -i` (también `s/$/\r/`) desde Git Bash en este repo dejó archivos CRLF en LF sin avisar. El diff de git no lo muestra (autocrlf), pero el árbol de trabajo queda mezclado.

**Why:** en T-WM-F6 tuve que reconvertir con Python dos archivos tocados con `sed -i`.

**How to apply:** nada de `sed -i` sobre fuentes; usar un script Python que lea, cambie y escriba conservando `\r\n`, y al terminar contar `\r\n` contra `\n` en cada archivo tocado.

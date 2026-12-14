---
name: mutacion-copia-tarfile
description: Para mutar una copia del HEAD fuera del worktree, extraer con tarfile desde `git archive -o`; `tar -C` por shell falla con rutas de Windows
metadata:
  type: feedback
---

Copia de mutación: `git archive -o <archivo.tar> HEAD`, después extraer con Python `tarfile.extractall(..., filter="data")`. No usar `tar -C <ruta>` por `shell=True` (cmd): la ruta con espacios de `C:/Users/ASUS 2/...` se parsea mal.

**Why:** la primera corrida de mutaciones (T-WM-F13) falló en la preparación por esto. Restaurar desde el worktree con `shutil.copyfile` y comparar con `filecmp` tras cada mutación.

**How to apply:** en la preparación de cualquier mutación de backend: verificar que `app.__file__` apunta a la copia; al terminar, borrar la copia con `Remove-Item -Recurse -Force` tras confirmar con `Get-ChildItem -Attributes ReparsePoint` que no hay junctions.

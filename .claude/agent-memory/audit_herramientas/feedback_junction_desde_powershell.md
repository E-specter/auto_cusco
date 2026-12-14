---
name: junction-desde-powershell
description: para crear junctions de node_modules en una copia de mutación, usar PowerShell New-Item -ItemType Junction; mklink /J desde Git Bash falla por el quoting
metadata:
  type: feedback
---

`cmd //c mklink /J ...` desde Git Bash devuelve «The filename, directory name, or volume label syntax is incorrect» aunque las rutas sean correctas. Desde PowerShell, `New-Item -ItemType Junction -Path <copia>\frontend\node_modules -Target <repo>\frontend\node_modules` funciona.

Para quitarlas: `cmd /c rmdir "<ruta>"` sin `/s`, y después comprobar que el `node_modules` del repo principal conserva sus entradas (contar antes y después). Luego `git worktree remove --force` de la copia.

**Why:** T-NUC-F4 (2026-12-14), la copia de mutación. Al quitar, un `rmdir` sin `/s` solo quita el enlace; el conteo del repo principal (256 y 32) no cambió.

**How to apply:** al preparar o desmontar una copia de mutación con `node_modules` enlazado, usar PowerShell para crear y `rmdir` sin recursión para quitar; nunca borrar la carpeta con junctions de forma recursiva.

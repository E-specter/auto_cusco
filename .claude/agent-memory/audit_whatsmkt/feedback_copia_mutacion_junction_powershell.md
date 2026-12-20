---
name: copia-mutacion-junction-powershell
description: La junction de node_modules en la copia de mutación se crea con New-Item -ItemType Junction en PowerShell; cmd /c mklink falla con rutas con espacios (T-WM-F5 grupo B)
metadata:
  type: feedback
---

Para la copia desechable de mutación: `git -C <worktree> worktree add --detach <copia> HEAD`, copiar los archivos de `git status --porcelain` del worktree, y enlazar `frontend/node_modules` con `New-Item -ItemType Junction -Path <copia>\frontend\node_modules -Target <worktree>\frontend\node_modules`.

`cmd //c mklink /J` desde Git Bash partió la ruta en «Users» («Invalid switch»): la ruta tiene espacios y `cmd` no la recibe entera.

Para quitarla: `cmd /c rmdir <ruta>` sin `/s`, y solo después `git worktree remove --force`. Antes de borrar, comprobar que el `node_modules` del worktree original sigue en su sitio.

**Why:** un `rmdir /s` o un borrado recursivo sobre la junction vacía los `node_modules` reales del dev.

**How to apply:** siempre PowerShell para crear y quitar la junction; verificar `LinkType` = `Junction` al crear.

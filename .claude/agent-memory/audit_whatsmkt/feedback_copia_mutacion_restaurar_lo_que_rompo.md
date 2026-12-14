---
name: copia-mutacion-restaurar-lo-que-rompo
description: En la copia de mutacion, refrescar desde el worktree tambien los archivos que rompo aunque git status no los marque; junctions de node_modules con New-Item en PowerShell, no mklink desde bash (T-WM-F12 r2)
metadata:
  type: feedback
---

Al preparar la copia de mutacion copie los archivos de `git status --porcelain` del worktree del dev. Luego rompi `frontend/src/lib/whatsmkt.ts`, que el dev no toco: no estaba en esa lista. En la segunda pasada el refresco no lo restauro, la rotura ya no tenia texto y el script aborto. La rotura no se probo con el codigo real.

**Why:** el refresco sigue la lista de cambios del dev, y un archivo que solo rompo el audit queda fuera. El aborto del script (texto en 0 apariciones) evito un falso verde, pero costo una corrida.

**How to apply:** antes de cada rotura, copiar desde el worktree el archivo a romper (`cp` explicito) y comprobar con `cmp`; no confiar en que la lista lo cubra. Junctions de `node_modules` en la copia: `New-Item -ItemType Junction` en PowerShell; `mklink /J` lanzado desde bash fallo con "syntax incorrect" y la corrida se fue a `npx` (que no encontro `@playwright/test`). Quitar los junctions con `cmd /c rmdir` sin `/s`, luego `git worktree remove --force`. Relacionado con [[mutar-con-script-y-restaurar]].

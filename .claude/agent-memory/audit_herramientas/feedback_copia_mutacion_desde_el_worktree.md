---
name: copia-mutacion-desde-el-worktree
description: La copia de mutación se crea desde el worktree del corte (su HEAD), nunca desde el repo principal, que apunta a main
metadata:
  type: feedback
---

La copia desechable de mutación sale del HEAD del worktree del corte: `git -C "<worktree del corte>" worktree add --detach "<worktree del corte>_mut" HEAD`. Luego se superponen los archivos de `git status --porcelain --untracked-files=all` (sin los borrados) y se comprueba con `cmp`.

**Why:** en T-HI-F22 r3 la ejecuté desde el repo principal: `git -C auto_cusco worktree add ... HEAD` tomó `main` (170c70b), no la rama del corte (d86c963). La copia tenía el código viejo y hubo que quitarla y rehacerla. La skill de operación lo dice, pero es fácil equivocarse al copiar el comando.

**How to apply:** antes de superponer, `git -C "<copia>" log --oneline -1` debe dar el HEAD del corte. Quitar una copia mal creada con `git -C <repo principal> worktree remove --force`, sin junctions todavía.

Relacionado: [[feedback_mutar_archivo_sin_commit_respaldo_fuera]].

---
name: copia-mutacion-con-cambios-sin-commit
description: Cómo armar la copia de mutación cuando el dev tiene cambios sin commitear: worktree --detach desde HEAD, copiar lo que lista git status, junctions con PowerShell, y restaurar desde el worktree del dev con cmp
metadata:
  type: feedback
---

Cuando el dev deja cambios sin commitear, `git worktree add --detach <wt>_mut HEAD` da el código sin sus cambios. Hay que copiar encima los archivos modificados y nuevos que lista `git status --porcelain` del worktree del dev, con `cp --parents` o un `mkdir -p` + `cp` por archivo.

Las junctions de `node_modules` se crean con PowerShell (`New-Item -ItemType Junction -Path <mut>\frontend\node_modules -Target <repo>\frontend\node_modules`), que sí funciona. `mklink` desde Git Bash falla.

Para cada mutación: aplicarla con un script que exija **una sola** coincidencia del texto «antes» (si hay dos o cero, no aplica), correr la prueba, restaurar copiando desde el worktree del dev y comprobar con `cmp` que queda igual. Al final, comparar el hash de `git diff` y de los no rastreados con el de antes de empezar: el worktree del dev no debe cambiar.

**Why:** en la fase 2 de T-HI-F23/24/25 el worktree del dev tenía cambios sin commit, y una copia desde HEAD sin esos cambios habría dado una base falsa. Un texto que aparece dos veces (p. ej. el `nombreInvalido` del renombrar) haría mutar la línea equivocada si no se exige una sola coincidencia.

**How to apply:** al cerrar, quitar las junctions con `rmdir` (sin `/s`) antes de `git worktree remove --force`, y no borrar nada recursivamente dentro de `node_modules`.

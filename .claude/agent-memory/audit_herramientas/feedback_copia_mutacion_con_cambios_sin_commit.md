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

**Alcance de la copia (T-HI-B10, fase 2):** `git archive HEAD backend contratos` no basta. Las pruebas de espejo (`test_espejo_i18n`, `test_i18n_*`, `test_contrato_*`, `test_datos_sinteticos`) leen `frontend/src/` y `docs/`, y en la copia dieron rojo de base. Hay que hacer `git archive HEAD` completo y superponer todo lo que liste `git status --porcelain`, carpetas incluidas.

**Worktree compartido con el dev:** si el dev edita el mismo worktree durante el lote, el chequeo «worktree intacto» (estado y md5 de `git diff`) da falso. Comparar solo los archivos propios y el backend, y decir en el informe qué cambió el dev y en qué ventana.

**Turno ocupado:** un lote con espera acotada (30 intentos de 40 s) puede salir `SIN_TURNO` si el playwright del frontend dura más. Relanzarlo al quedar libre; no reducir la espera.

**Specs corregidos después de copiar (T-UX-2-CO-1, fase 2):** la copia se hizo antes de corregir dos specs míos en el worktree. El lote A dio falsos rojos en criterios que las mutaciones no tocaban (360 px, criterio 6) y así parecían muertes. La función de restaurar solo devolvía `src/`, no los specs. Regla: justo antes del primer lote, comparar con `cmp` cada archivo de `git status` contra la copia, y volver a copiar cualquiera que difiera. Un rojo en una prueba que la mutación no toca es señal de copia vieja, no de prueba que mata.

**How to apply:** al cerrar, quitar las junctions con `rmdir` (sin `/s`) antes de `git worktree remove --force`, y no borrar nada recursivamente dentro de `node_modules`.

---
name: captura-dialogo-animado-y-junction
description: Capturas de diálogos: esperar las animaciones del diálogo y de su ::backdrop antes de la foto; en Git Bash, mklink /J con comillas falla, usar New-Item -ItemType Junction
metadata:
  type: feedback
---

Para una captura de un diálogo, `toBeVisible` y `toHaveCSS('opacity','1')` sobre el propio diálogo no bastan: en T-WM-F8 la primera foto salió translúcida. Hay que esperar las animaciones que apunten al diálogo o a su `::backdrop` (`document.getAnimations()` filtrado por `effect.target`, sin las infinitas) y luego tomar la foto con `animations: 'disabled'`.

**Why:** la animación de apertura corría aunque el diálogo ya fuera visible y con opacidad 1 en el elemento; la foto se tomó en plena transición. La versión con la espera salió opaca (verificada con Read).

**How to apply:** en cualquier captura de diálogo o de transición, el helper espera `finished` de esas animaciones y solo después el `screenshot`. Ver también [[turno-sondeo-acotado]].

**Trampa de Windows:** `cmd //c mklink /J "<ruta con espacios>" "<destino>"` desde Git Bash falló con «The filename, directory name, or volume label syntax is incorrect». Funciona `New-Item -ItemType Junction -Path ... -Target ...` en PowerShell. Para quitarla, `cmd /c "rmdir \"<ruta>\""` sin `/s`, antes de `git worktree remove --force`.

**Copia desechable de captura:** `git -C <repo> worktree add --detach <ruta_cap> HEAD`, copiar a ella solo los archivos de `git status --porcelain` del worktree del dev (sin abrirlos), junction de `frontend/node_modules`, el spec de captura escrito fuera del worktree del dev, y al final junction fuera, `worktree remove --force`.

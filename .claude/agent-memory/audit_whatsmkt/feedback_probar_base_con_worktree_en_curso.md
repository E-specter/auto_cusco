---
name: probar-base-con-worktree-en-curso
description: Cómo comprobar que mis pruebas fallan sobre main cuando el dev ya tiene cambios sin commitear en el worktree del corte
metadata:
  type: feedback
---

Cuando el dev ya tiene cambios en su worktree y no puedo leerlos (regla de no mirar la solución), no corro mis pruebas en ese worktree para ver si fallan «antes del arreglo». Armo una copia temporal de main fuera del repo:

- `git -C <repo> archive --format=tar main frontend backend/app/core/entities | tar -x -C <carpeta temporal>`. No registra worktree ni toca el árbol.
- Junction de `frontend/node_modules` al del repo principal, con `cmd //c mklink //J`.
- Copio ahí mis archivos de prueba, corro Vitest o Playwright, y la carpeta temporal se borra al final con `rmdir` sin `/s` en la junction antes de quitar el resto.

**Why:** en el corte T-WM-F7 el worktree `fix-wm-f7` ya tenía el `whatsmkt.ts` modificado por el dev. Correr ahí no probaba el código de main. Main también se movió (`5714351` al empezar, `3f808aa` después), así que tomar la base del corte no basta: se toma el `main` vigente.

**How to apply:** en cualquier corte donde yo escribo la prueba antes del arreglo, verifico con `git status --short` (solo nombres, nunca el diff) si el worktree está limpio; si no lo está, uso la copia de main. Relacionado con [[feedback-specs-hook-patrones]].

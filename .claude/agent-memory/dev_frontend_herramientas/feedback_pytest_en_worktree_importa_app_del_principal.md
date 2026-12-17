---
name: pytest-en-worktree-importa-app-del-principal
description: con el python del repo principal y -I, pytest importa `app` del repo principal, no del worktree; usar PYTHONPATH al backend del worktree y sin -I
metadata:
  type: feedback
---

Para correr los espejos del backend desde un worktree: `PYTHONPATH=<worktree>/backend <python del principal> -m pytest ...` desde `<worktree>/backend`, sin `-I`.

**Why:** el venv del principal tiene `app` instalado en modo editable; con `-I` (que ignora PYTHONPATH y el cwd) pytest importó `app.core.entities.plataformas` del principal, que va desfasado, y `test_codigos_texto_enriquecido.py` falló en la colección con un ImportError ajeno al corte.

**How to apply:** si una prueba del backend falla al importar algo que el worktree sí tiene, es esto, no el cambio.

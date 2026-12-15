---
name: pytest-en-worktree-sin-aislado
description: Los espejos del backend contra el worktree se corren con `python -m pytest` desde backend/ del worktree, sin `-I`; con `-I` importa el `app` del repo principal
metadata:
  type: feedback
---

`"<repo principal>/backend/.venv/Scripts/python.exe" -I -m pytest …` dentro del worktree importa `app` del repo principal (instalación editable), no el del worktree. En T-WM-F5 `test_i18n_texto_enriquecido` falló pidiendo `textoEnriquecido.alcance.whatsmkt.mensaje`, una clave que B11 ya había retirado: leía el backend de `main`.

**Why:** `-I` quita el directorio actual de `sys.path`; sin él, `-m` lo antepone y `app` sale del worktree.

**How to apply:** `cd <worktree>/backend` y `<python del repo principal> -c "import app;print(app.__file__)"` (sin `-I`) para comprobar de dónde sale; luego `-m pytest -p no:cacheprovider …`. `-I` sigue valiendo para scripts que leen archivos por ruta. Con el turno de pytest tomado.

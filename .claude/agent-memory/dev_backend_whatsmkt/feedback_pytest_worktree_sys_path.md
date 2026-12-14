---
name: pytest-worktree-sys-path
description: En un worktree, pytest con el python del repo principal importa `app` del repo principal; insertar el backend del worktree en sys.path y comprobar app.__file__
metadata:
  type: feedback
---

`python -I -m pytest` con el intérprete del repo principal corre `tests/` del worktree pero importa `app` del repo principal (editable install). Mis cambios no se ven: las pruebas fallan o pasan contra código viejo sin avisar.

**Why:** en T-WM-F11 la primera corrida «pasó» casi todo con el código viejo y solo falló una prueba nueva por casualidad.

**How to apply:** lanzar con `python -I -c "import sys; sys.path.insert(0,'<worktree>/backend'); import app, pytest; print(app.__file__); sys.exit(pytest.main(sys.argv[1:]))" <args>` y leer la línea `app desde <worktree>` antes de fiarse del resultado. `scripts/exportar_openapi.py` ya inserta su ruta, así que sí usa el worktree.

Otra: `ruff check --fix` sobre `tests/` completo puede tocar archivos del audit (`test_whatsmkt_rangos_*`); pasar solo los archivos propios.

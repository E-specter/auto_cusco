---
name: pytest-con-I-y-editable-install
description: En un worktree de backend, `python -I -m pytest` importa app desde el repo principal (editable install); insertar el backend del worktree en sys.path y verificar app.__file__
metadata:
  type: feedback
---

El venv del repo principal (`backend/.venv`) tiene un `_editable_impl_auto_cusco_backend.pth` que apunta a `auto_cusco/backend`. Con `-I` el cwd no entra en `sys.path`, así que `app` (y `tests`) pueden salir del repo principal y la prueba corre contra código ajeno al worktree.

**Why:** por eso el encargo pedía comprobar que `app` se importa desde el worktree. `tests/` no tiene `__init__.py`, y el `conftest.py` de `tests/` no fija la ruta.

**How to apply:** lanzar con `python -I -c "import sys; sys.path.insert(0, '<worktree>/backend'); import app, pytest; print(app.__file__); sys.exit(pytest.main([...]))"`, con cwd en `<worktree>/backend`. La salida debe mostrar `app desde <worktree>\...`. En las mutaciones, la copia `_mut` se trata igual.

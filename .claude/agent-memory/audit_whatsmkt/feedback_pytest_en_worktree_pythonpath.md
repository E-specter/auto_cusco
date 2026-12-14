---
name: pytest-en-worktree-pythonpath
description: Para correr pruebas del backend contra el worktree del dev con el python del repo principal, usar PYTHONPATH al worktree sin -I; con -I el paquete `tests` sale del repo principal
metadata:
  type: feedback
---

Con `python -I -m pytest` desde el worktree del corte, `tests` (un paquete de espacio de nombres, sin `__init__.py`) se resuelve en el repo principal: la prueba nueva no aparece y falla con `ModuleNotFoundError: No module named 'tests.<mi archivo>'`. Para que `app` y `tests` salgan del worktree: `PYTHONPATH="<worktree>/backend" python -m pytest …`, sin `-I`. Antes de correr, comprobar `python -c "import app; print(app.__file__)"` con el mismo entorno.

**Why:** en T-WM-F12 (fase 1) el primer intento con `-I` dio un error de colección; con `PYTHONPATH` las pruebas corrieron sobre el worktree y `app.__file__` era el del worktree.

**How to apply:** en cualquier corte donde corro pytest contra un worktree de dev, usar `PYTHONPATH` y no `-I`; la base limpia para el rojo esperado va en una copia `git archive HEAD backend` fuera del repo ([[feedback-probar-base-con-worktree-en-curso]]), con su propio `PYTHONPATH`. Usar `-p no:cacheprovider` para no dejar caché en el worktree.

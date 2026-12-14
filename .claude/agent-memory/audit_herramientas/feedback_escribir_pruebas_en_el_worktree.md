---
name: escribir-pruebas-en-el-worktree
description: Las pruebas de aceptacion del audit se escriben bajo el worktree del corte, nunca en la ruta del repo principal; el hook lo rechaza, pero conviene no intentarlo
metadata:
  type: feedback
---

Al empezar la fase 1 de T-NUC-F7 escribí los archivos de prueba con la ruta del repo principal
(`auto_cusco/backend/tests/...`) en vez de la del worktree del corte (`auto_cusco_wt_nucf7/backend/tests/...`).
El hook lo rechazó: el audit no escribe en el árbol principal.

**Why:** el corte vive en su worktree y el dev trabaja a la vez en el mismo; un archivo en el
árbol principal queda fuera de la rama del corte y fuera de su PR.

**How to apply:** toda ruta de escritura empieza por la ruta del worktree del corte. Los comandos de
`pytest`, `ruff` y `turno.py` pueden seguir usando el intérprete del repo principal, pero los archivos
de prueba van siempre al worktree. Antes de escribir, confirmar que la ruta contiene `_wt_`.

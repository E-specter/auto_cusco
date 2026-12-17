---
name: fixture-de-otra-prueba
description: Para reusar el fixture `cliente` de una prueba @postgres ajena, asignarlo (`cliente = base.cliente`) en vez de importarlo; importarlo da F811 en cada test
metadata:
  type: feedback
---

Reusar un fixture de otra prueba (p. ej. `cliente` de `test_mowa_mes_campanas_postgres.py`) importándolo con `from ... import cliente  # noqa: F401` no basta: ruff marca F811 en cada función que lo recibe como parámetro, y el `noqa` de la línea de import no lo cubre.

**Why:** en T-GES-B1 (fase 1, 2026-12-16) el `ruff check` dio 8 F811 en la prueba de criterios 4 a 8 por esto.

**How to apply:** importar el módulo (`from tests import test_mowa_mes_campanas_postgres as base`) y, después de los imports, `cliente = base.cliente`. Los demás auxiliares (`_crear_campana`, `_importar`, `_reporte`...) sí se importan por nombre, porque no los redefine ningún parámetro. Antes de confiar en ellos, verificar que existen en el commit base (`git show <base>:<ruta>`), no en el worktree del dev, que puede estar editando ese mismo archivo.

Ver también [[no-mirar-worktree-del-dev]].

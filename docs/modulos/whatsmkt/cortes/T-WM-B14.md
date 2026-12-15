# T-WM-B14 — La prueba de la migración de rangos vuelve a `head`

- **Origen:** hallado por leader_architec al verificar T-NUC-F7, 2026-12-14.
- **Complejidad:** baja. Solo una prueba; el producto no cambia.
- **Worktree:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_wmb14`, rama `fix-wm-b14`, desde `main` (`6ee308b`).

## Problema

Después de `backend/tests/test_whatsmkt_rangos_migracion.py`, `auto_cusco_test` queda en `f6a2c9e4b138` (la migración de rangos de T-WM-F11) y no en `head`. Lo que corra después con base ve un esquema viejo: tras una corrida completa, `alembic current` daba `f6a2c9e4b138` y las `@postgres` siguientes fallaban con «no existe la columna carga.parte».

## Causa

El `finally` del fixture `base` terminaba con `command.upgrade(_alembic(), nueva)`, la revisión que se prueba. Cuando se escribió, era la cabeza. Después vinieron otras migraciones (entre ellas `d7b3f9a1e254`, de T-NUC-F7, que agrega `carga.parte`), y la prueba dejó de volver a la cabeza.

## Arreglo

El `finally` termina con `command.upgrade(_alembic(), "head")`, como ya hace `test_whatsmkt_lote_migracion.py`. Dentro de las pruebas, `base.nueva` sigue siendo la revisión a la que se sube para probarla.

Las demás `test_whatsmkt_*_migracion.py` (campañas, informes, mensaje y segmentos) solo generan SQL con `sql=True`, sin tocar la base, y la de lote ya vuelve a `head`.

## Criterios de aceptación

1. Después de correr `test_whatsmkt_rangos_migracion.py` con base, `alembic current` en `auto_cusco_test` da la cabeza.
2. Las pruebas del archivo siguen en verde con base.
3. Sin base, la suite sigue en verde y las `@postgres` del archivo se saltan.

## Verificación

- **dev:** `ruff format`, `ruff check` y la suite sin base, con turno.
- **leader_architec:** `AUTO_CUSCO_DB_TESTS=1` sobre `test_whatsmkt_rangos_migracion.py` y después `alembic current` (criterios 1 y 2).
- Sin audit: la aceptación es esa corrida con base, que solo corre leader_architec.

## Fuera del corte

- Una prueba general de que toda prueba de migración deja la base en `head`.

## Cierre

- **Fecha:** 2026-12-14. Rama `fix-wm-b14`, desde `6ee308b`.
- **Qué entra:** el `finally` del fixture `base` de `backend/tests/test_whatsmkt_rangos_migracion.py` sube a `head` (dev_backend_whatsmkt); este corte y sus filas en `tareas.md` y el README (coordinator_whatsmkt).
- **Verificación:** `ruff format` y `ruff check` limpios; suite sin base con turno: 5498 passed, 431 skipped, 0 failed (criterio 3). leader_architec corrió la suite completa con base en una sola sesión contra `auto_cusco_test`, junto con el arreglo de T-MM-B17: 5929 de 5929, y `alembic current` da `d7b3f9a1e254 (head)` antes y después (criterios 1 y 2).
- **OK del dueño:** 2026-12-15. Solo cambia una prueba, así que no hubo revisión con el túnel.
- **PR:** uno solo con T-MM-B17, cuya aceptación necesita este arreglo.

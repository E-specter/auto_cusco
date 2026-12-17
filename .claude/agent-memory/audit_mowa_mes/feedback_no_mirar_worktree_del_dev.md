---
name: no-mirar-worktree-del-dev
description: Al escribir pruebas de aceptación desde el corte, no buscar helpers ni leer el doble en el worktree del dev; los helpers se buscan en el worktree «antes»
metadata:
  type: feedback
---

Las pruebas de aceptación se escriben sin leer la solución. Si el encargo dice que el dev trabaja en un worktree, ahí solo se hace `ls` y `tsc`; los helpers, los dobles y los nombres de la pantalla se buscan en el worktree «antes».

**Why:** en T-MM-F20 (fase 1, 2026-12-16) hice un `grep` de `contacto` sobre `frontend/e2e/api-falsa-mowa-mes.ts` del worktree `auto_cusco_wt_mm-b19`, que es del dev, y vi sus líneas nuevas (`contacto` y la ruta `GET /contacto`). No cambió las pruebas, que ya estaban escritas desde el corte, pero el encargo pedía no leer sus cambios y hubo que decirlo en el informe.

**How to apply:** buscar con Grep solo en `auto_cusco/.claude/worktrees/hola-3971e5`. En el worktree del dev, para comprobar que existe algo, usar `tsc --noEmit` y filtrar por el nombre del spec propio. Si se ve algo ajeno sin querer, decirlo en el informe. Ver [[referencia-helpers-e2e-mowa-mes]].

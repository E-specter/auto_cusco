---
name: tsc-requiere-astro-sync-en-worktree-nuevo
description: En un worktree recién creado, `tsc --noEmit` falla con «Property env does not exist on ImportMeta» hasta correr `astro sync`; no es un defecto del producto
metadata:
  type: feedback
---

En un worktree nuevo, `node node_modules/typescript/bin/tsc --noEmit -p tsconfig.json` falla en `src/lib/api.ts` (`import.meta.env`) porque los tipos de Astro (`.astro/types.d.ts`) no están generados todavía.

**Why:** en T-NUC-M1 el primer `tsc` dio rc=2 por eso; tras `astro sync` (rc=0) el mismo `tsc` quedó en 0 errores. `npm run tipos` ya corre `astro sync` antes de `tsc`.

**How to apply:** antes del `tsc` de un worktree nuevo, correr `node ./node_modules/astro/bin/astro.mjs sync` desde `frontend/` (sin turno, es liviano), y solo entonces leer el resultado de `tsc`. Anotar el paso en el informe.

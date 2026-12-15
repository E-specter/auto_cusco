---
name: mutacion-en-copia-no-en-worktree
description: Al encargar la fase 2 del audit, pedir las mutaciones en una copia desechable del worktree, no en el worktree del dev con respaldo cp
metadata:
  type: feedback
---

Al encargar a audit_mowa_mes que rompa a propósito, pide la mutación en una copia desechable (`git worktree add --detach <wt>_mut HEAD`, con sus junctions), nunca en el worktree del dev aunque haya respaldo con `cp`.

**Why:** en T-MM-F14 le pedí mutar en el worktree con respaldo; rol-audit lo prohíbe y el audit eligió la copia por su cuenta. Mi encargo contradecía su rol.

**How to apply:** en el encargo de la fase 2, escribir «en una copia desechable» y pedir el sha256 de los archivos del dev antes y después. También pedir en la tabla de mutaciones el detalle de cada una (qué se rompió, qué prueba cayó), para poder escribir el Cierre sin el informe del audit a la vista.

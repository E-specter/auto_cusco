---
name: premisas-desde-head-no-worktree
description: Con el dev escribiendo en el mismo worktree, una premisa de «hoy» se comprueba con git show HEAD o con la copia del HEAD, nunca leyendo el archivo del worktree
metadata:
  type: feedback
---

Cuando el dev trabaja en el mismo worktree del corte, leer un archivo del worktree no dice cómo está la base: puede traer su WIP. En T-HI-F23/24/25 leí `plataformas-texto.ts` y `editor-texto.css` del worktree, que ya estaban modificados, y casi di por cumplida una premisa que en HEAD es falsa.

**Why:** en fase 1 el worktree cambia mientras el audit escribe. Una prueba que pasa «en la base» puede estar pasando por código del dev, y una premisa del corte puede parecer falsa o cierta según qué versión se lea.

**How to apply:**
- Antes de afirmar algo sobre el estado actual, `git status --short` en el worktree: si hay archivos modificados que no son míos, no uso su contenido para premisas.
- Para premisas, `git show HEAD:<ruta>`, o la copia del HEAD fuera del worktree (`git worktree add --detach <wt>_base HEAD`, junctions de node_modules con New-Item, y retirarla con rmdir sin /s y luego `worktree remove --force`).
- La corrida de fase 1 que cuenta como rojo es la de la copia del HEAD. La del worktree solo informa del WIP.
- Relacionado: [[feedback_rojas_por_linea_base_head]].

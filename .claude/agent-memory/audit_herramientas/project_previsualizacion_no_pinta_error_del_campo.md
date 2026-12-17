---
name: previsualizacion-no-pinta-error-del-campo
description: En el editor de HEAD el error de un parámetro sale solo de la validación; un parametro_invalido de la vista previa va a la lista de problemas de la fila, no al campo
metadata:
  type: project
---

En `frontend/src/scripts/editor-texto.ts` (HEAD 7e4fb2a), el texto del error de un parámetro sale de `s.problemas`, que llena solo la validación (`validarTexto`). La vista previa solo guarda `s.vista` y pinta `columna.problemas` en la lista de problemas de la fila (`problemasFila`). El `p.field__error` del parámetro existe pero queda vacío.

**Why:** T-HI-F26, criterio 6, y la regla §2.6 dicen «si el guardado o la previsualización trae un parametro_invalido… se ve su error en el campo, como hoy». Con el código de HEAD, lo de la previsualización no llega al campo. Mi prueba «6 (previsualización)» falla por eso con el WIP del dev, y el criterio contradice el código, no al revés.

**How to apply:** al revisar T-HI-F26 o cualquier aviso de parámetro, no asumir que la previsualización pinta en el campo. Llevar la duda a leader_architec como contradicción entre regla y código, antes de dar la prueba por roja o por verde. Ver [[feedback_premisas_desde_head_no_worktree]] para mirar el HEAD y no el worktree.

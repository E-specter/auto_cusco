---
name: auditar-tablero-archivado
description: Al auditar filas del tablero archivado, las notas son fotos del momento de entrega; verificar con git log --grep y el mensaje del commit
metadata:
  type: feedback
---

Las celdas de notas del tablero archivado (`docs/agents/historial/tasks-hasta-2026-12-10.md`) se escribieron al entregar el dev al coordinador: dicen «sin commit», «sin correr», «pendiente de architec» o «espera al usuario» aunque después todo se cerró. No son pendientes reales.

**Why:** en la auditoría de completitud del 2026-12-10 (mapeador, campos adicionales, filtro de valores) casi todas esas notas estaban resueltas; la prueba estaba en el mensaje del commit («Verificado ... -ConBase ...») y en las revisiones de cierre (`revision-*-c2.md`).

**How to apply:** para cada fila, `git log --oneline -E --grep="<ID>\b"` y leer el cuerpo del commit (`git log -1 --format=%B <hash>`); un pendiente solo cuenta si ni el commit ni la revisión de cierre lo cierran. Los huecos reales suelen estar en la sección «Pruebas mínimas» de los `*-interfaz.md` (axe de un estado concreto, una aserción de «no pide X»), no en las filas.

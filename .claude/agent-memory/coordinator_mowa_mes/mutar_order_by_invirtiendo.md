---
name: mutar-order-by-invirtiendo
description: Para probar un ORDER BY con mutación, invertirlo (DESC) en vez de quitarlo; quitarlo puede sobrevivir por el índice
metadata:
  type: feedback
---

En la lista de mutaciones para leader_architec, un `ORDER BY` se muta a `DESC`, no se quita.

**Why:** en T-GES-B1 el audit propuso quitarlo. Con la clave primaria, PostgreSQL puede devolver el mismo orden, y el mutante sobrevive sin que la prueba sea débil. Para forzarlo agregó una aserción sobre el orden físico de la tabla, que podía fallar sola.

**How to apply:** al revisar la lista de mutaciones con base del audit, y al pedirla. Relacionado: [[mutacion-en-copia-no-en-worktree]].

---
name: mutante-sorted-y-or-none-en-respuesta
description: Un mutante con sorted() compara lista contra tupla y rechaza todo (muere por motivo falso); y un `or None` en una lista de respuesta la vuelve ausente, no vacía
metadata:
  type: feedback
---

Al escribir un mutante, `sorted(x)` devuelve lista: comparada con una tupla siempre es distinta, así que el mutante rechaza todo y "mata" por un motivo ajeno. Usar `tuple(sorted(x))`. Revisar que el mutante deje pasar la base antes de contarlo como muerto (el driver de T-HI-B15 cuenta solo fallos nuevos frente a la base).

**Why:** en T-HI-B15 (fase 2) el mutante F07 murió con 53 fallos, y casi todos eran de casos válidos.

**How to apply:** después de cada corrida, mirar el número de fallos: un mutante que tumba decenas de pruebas no tocadas por su cambio está mal escrito. Y en respuestas con lista opcional, `or None` hace que una lista vacía desaparezca de la respuesta; comprobar si el corte pide la clave con lista vacía.

Relacionado: [[feedback_mutacion_leer_todos_los_fallos]].

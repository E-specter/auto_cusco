---
name: criterio-no-escribe-y-su-espejo
description: Un criterio «no se escribe nada / el campo no cambia» pide tambien el espejo: que escribir si mueve el campo. Sin ese espejo, una mutacion que no toca el campo en el exito sobrevive
metadata:
  type: feedback
---

El criterio 4 de T-HI-B9 («con version base distinta no se escribe nada: sus versiones y su `actualizado_en`») solo prueba el lado del fallo. Una mutacion que deja `actualizado_en` sin mover al guardar una version nueva (M13 en memoria) sobrevivio en fase 2 con todas las pruebas de criterios en verde. Lo mato una asercion en el criterio 2: `actualizado_en` mayor despues del guardado.

**Why:** un «no cambia» que se comprueba solo en el caso negativo no distingue entre «no lo toco» y «lo toco siempre». La mutacion mas barata de un campo de auditoria es dejarlo igual en el caso feliz.

**How to apply:**
- Por cada criterio que diga que algo no cambia, mirar si existe el caso positivo donde si debe cambiar, y afirmarlo en el mismo test feliz.
- Vale para `actualizado_en`, contadores de versiones, y cualquier campo que el corte nombre en un «no se escribe».
- En postgres, la misma aserción se propone al leader (no la corro yo): un `@postgres` que no puedo ejecutar no se agrega sin correrlo.
- Relacionado: [[feedback_muerte_por_el_motivo_y_orden]].

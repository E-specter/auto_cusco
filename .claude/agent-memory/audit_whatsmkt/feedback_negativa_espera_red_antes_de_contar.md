---
name: negativa-espera-red-antes-de-contar
description: Una aserción de «no se guardó nada» tras cerrar un diálogo debe esperar a que termine la red antes de contar; sin espera, la escritura tardía pasa y el mutante sobrevive (T-WM-F5 fase 2)
metadata:
  type: feedback
---

Regla: al comprobar que una acción NO escribió (Escape, «Seguir editando», «Descartar»), esperar a que termine la red (`page.waitForLoadState('networkidle')`) antes de contar las llamadas a la falsa. Contar justo después del cierre deja pasar el guardado que sale un instante después.

**Why:** en T-WM-F5 fase 2, el mutante M10 («Escape guarda antes de cerrar») podía sobrevivir: el guardado sale después del cierre y la lectura de `llamadas.guardar` ya era cero. Se detectó al revisar 12a, 12b y 12c, que contaban de inmediato.

**How to apply:** cualquier prueba negativa con conteo de escrituras tras un cierre o un clic sin efecto visible: añadir la espera de red con un comentario que diga por qué. No sustituir por una espera fija. Confirmar con la mutación que la prueba ahora la atrapa.

Relacionado: [[feedback_carrera_con_puerta_y_llegadas]], [[feedback_validacion_del_editor_origen_usuario]].

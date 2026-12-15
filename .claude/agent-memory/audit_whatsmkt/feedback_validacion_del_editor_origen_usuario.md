---
name: validacion-del-editor-origen-usuario
description: El editor de texto valida 500 ms después de la última edición y esa validación lleva origen «usuario»; si llega tras el resumen de errores, lo vacía y el foco se pierde. Esperar la clase --pendiente antes de guardar (T-WM-F5 fase 2)
metadata:
  type: feedback
---

Hecho del código (editor-texto.ts): `programar()` pone `editor-texto__resultado--pendiente` y valida 500 ms después (`ESPERA = 500`). La validación emite con `origen: s.origen`, y `s.origen` queda en `'usuario'` tras cualquier edición de la persona. En whatsmkt-mensajes.ts, `alEvento` con origen usuario hace `refusados = []` y `pintar()` oculta el resumen (`resumen.hidden = todos.length === 0`).

**Why:** la prueba 14 (seis macros, foco en el resumen) fallaba en varias repeticiones con el foco en el cuerpo. Un clic en Guardar justo tras insertar la última pastilla deja la validación en vuelo; si el resumen toma el foco antes de que termine, la validación lo vacía.

**How to apply:** en pruebas que editan y luego guardan, esperar a que la clase `--pendiente` desaparezca (`toHaveCount(0)` sobre `#wm-mensajes-segmento .editor-texto__resultado--pendiente`) antes del clic. Esperar a que el editor marque un número con `data-macros` no sirve: ese atributo no está en el panel de segmento (lo comprobé: llega vacío).

Ojo: esto es un comportamiento del editor de otro módulo. Si el dueño del editor lo considera un fallo, la prueba se debe mantener con la espera y el hallazgo va al dev de la página, no se oculta.

Relacionado: [[feedback_negativa_espera_red_antes_de_contar]].

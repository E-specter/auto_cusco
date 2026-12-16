---
name: espera-con-reintento-tapa-la-mutacion
description: Una aserción que espera con reintentos (toHaveCount, toHaveAccessibleName) puede pasar una mutación que el producto repone a los 500 ms; leer el estado en el mismo paso que la acción
metadata:
  type: feedback
---

En el editor, `repintarPiezas()` deja las etiquetas de los tramos viejas, y las repone el `comprobar()` con retardo de 500 ms (vista previa). Una aserción con `toHaveCount` o `toHaveAccessibleName` espera hasta 5 s, así que pasa con la mutación. Solo el Vitest síncrono la mataba.

**Why:** en T-HI-F22 r3 la mutación M9 (quitar la actualización de etiquetas en `repintarPiezas`) sobrevivió a la aceptación en el lote 1. Una sonda que leía las etiquetas justo después de la llamada dio «Pieza 1» (sin repintar) contra «Renombrada 1» a los 500 ms. El criterio 63 dice «repintarPiezas() actualiza», es decir, en el momento de la llamada.

**How to apply:** cuando el criterio dice que una función actualiza algo, leer ese estado en el mismo `evaluate` que llama a la función, y comparar fuera del `evaluate`. Confirmar con la mutación que la aserción la mata. Al ver una mutación viva con Vitest que la mata y la aceptación no, sondear antes de decidir: puede ser retardo del producto, no un hueco del aserto.

Relacionado: [[feedback_ausencia_espera_la_respuesta]], [[feedback_contador_sincrono_no_es_senal_de_red]].

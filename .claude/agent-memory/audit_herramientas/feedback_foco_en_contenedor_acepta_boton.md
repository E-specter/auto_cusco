---
name: foco-en-contenedor-acepta-boton
description: Una aserción de foco con un contenedor (`[data-filas] :focus`) también acepta el botón de la fila; para «foco dentro del editor» medir contra el editor, y el control exacto cuando el criterio lo nombra
metadata:
  type: feedback
---

En `hi-f32-aceptacion.spec.ts` la prueba de «Ir al problema» de una expresión comprobaba `[data-filas]` con `:focus` y `toHaveCount(1)`. Ese selector también casa el botón «Cerrar {nombre}» de la fila: un foco que cae en el botón de la fila pasaba como si hubiera llegado al editor.

**Why:** T-HI-F33, fase 1 (2026-12-22). Al revisar la prueba antes de quitar el `fixme`, el criterio 2 pedía el foco dentro de `#columna-editor`, y el contenedor más amplio no lo distinguía del botón de la fila.

**How to apply:**
- Un criterio que dice «dentro del editor» se mide contra el editor: `el.contains(document.activeElement)` por `evaluate`, dentro de `expect.poll`.
- Un criterio que nombra un control (la casilla, el selector de tipo, el primer control del formato) se mide con `toBeFocused` sobre ese control, no sobre su contenedor.
- Al revisar una prueba heredada con `fixme`, mirar también su aserción de foco: un `[contenedor] :focus` con `toHaveCount(1)` es débil.
- Una aserción de texto de error que depende del editor (`variable_desconocida`) no sale si el fake de validación no devuelve ese problema: confirmar con el fake antes de afirmarla.

Relacionado: [[feedback_foco_final_asentar_antes_de_afirmar]], [[feedback_aserto_debil_selector_generico]].

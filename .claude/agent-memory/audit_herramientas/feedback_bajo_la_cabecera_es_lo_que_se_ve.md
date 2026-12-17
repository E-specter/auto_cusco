---
name: feedback_bajo_la_cabecera_es_lo_que_se_ve
description: Para decir que un foco queda bajo una cabecera o barra fija, mirar qué elemento queda encima en puntos del foco, no que las cajas se crucen
metadata:
  type: feedback
---

«Queda bajo» una barra fija es que lo que se ve encima del elemento enfocado es la barra. Eso se mide con `document.elementFromPoint` en varios puntos del elemento (bordes y centro) y comprobando si el punto de arriba está dentro de la barra. No basta con que las cajas se solapen.

**Why:** P-1 criterio 4 («ningún foco bajo la cabecera»). El enlace «Saltar al contenido» cae en `y≈13`, dentro de la cabecera fija, pero tiene `z-index: 50` a propósito, por encima de la cabecera (40), para que quien usa el teclado lo vea. Con la medida geométrica salía como fallo falso. Con los puntos, el enlace queda encima y no cuenta.

**How to apply:** en el helper que recorre con Tab o Mayús+Tab, medir con `elementFromPoint` sobre la barra. Un elemento con z-index por encima de la barra no cuenta como tapado. Cambiar esa medida cambia lo que prueban otros criterios que usan el mismo helper: anotarlo en la tabla del corte.

Relacionado: [[feedback_aserto_debil_selector_generico]].

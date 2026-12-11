---
name: esperar-montaje-antes-de-editar
description: En la configuración de WhatsMKT, editar un mensaje antes de que el panel de mensajes termine su montaje hace que el cambio sintético de su select se tome por una elección y abra la pregunta de cambios sin guardar
metadata:
  type: feedback
---

En la configuración de WhatsMKT, `montarMensajes` termina con `cargarTextos().then(() => elegirSegmento(activo))`. Si el select de texto del segmento no muestra el texto guardado de ese segmento, `elegirSegmento` pone el valor y despacha un `change` sintético. El guardia de `TextosGuardados` (`puedoSoltar`) lo toma por una elección: si el analista ya editó el editor, abre su diálogo «Hay cambios sin guardar» y tapa el enlace de volver.

Lo vi en T-WM-F8 con el caso «un cambio sin guardar en un mensaje del editor»: el clic en el aviso no llegaba a su destino por ese diálogo. Un test que edita el editor justo tras `#wm-definicion` enabled falla por la carrera, no por el corte.

**Why:** el fallo sale solo a veces según la velocidad de la lista de textos; la primera vez parecía un bug de volver. Con la espera del valor del select (`toHaveValue` del texto del segmento activo) la prueba pasó 4 de 4 repeticiones.

**How to apply:** en cualquier spec que cambie un editor o un bloque de la configuración de mensajes, esperar al valor del select del segmento activo (`#wm-mensajes-segmento-texto`) antes del cambio. Al depurar, instrumentar `showModal` y los eventos `change` con su pila; así se vio el origen en el `elegirSegmento`. Como hallazgo para el dev: el cambio sintético al montar puede abrir la pregunta si el analista ya escribió; decirlo en el informe, no arreglarlo desde la auditoría.

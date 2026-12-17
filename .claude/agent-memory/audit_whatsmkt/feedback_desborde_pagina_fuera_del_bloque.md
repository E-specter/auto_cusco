---
name: desborde-pagina-fuera-del-bloque
description: Un criterio de «sin desborde a 360 px» medido sobre la página entera cae por elementos ajenos al bloque; diagnosticar con los elementos cuyo borde derecho pasa del ancho antes de culpar o ajustar
metadata:
  type: feedback
---

Medir `scrollWidth - clientWidth` de toda la página a 360 px falla por cualquier elemento ajeno al bloque que se pasa del ancho, no solo por el bloque. Antes de decidir si es el código o la prueba, listar los elementos con `getBoundingClientRect().right > ancho`.

**Why:** en T-WM-F6 fase 2, la prueba 12 dio 80 px de desborde (exactos: 440 − 360). El culpable era un `p.field__hint` del panel de mensajes con «Mensaje de {segmento}: {nombreCitado}» y un nombre largo sin espacios, clave `whatsmkt.configuracion.mensajeDelSegmento`, de HEAD y fuera del corte. Los botones de tramo también pasaban de 360 px, pero están dentro de un `overflow-x: auto`, así que no cuentan para la página. El bloque no aparecía en la lista. La prueba pasó una vez (216 ms) y luego falló 3 de 3 en el worktree y 4 de 4 en la copia: intermitente sin explicación completa.

**How to apply:** en un criterio de desborde del bloque, medir el bloque (o sus filas) y, aparte, reportar el desborde de página con el elemento culpable. Si el criterio dice «la página», se reporta como falla con la causa ajena al bloque, y el alcance lo decide coordinator, no el auditor. Un diagnóstico se hace en la copia de mutación, nunca en el worktree del dev. Relacionado con [[project-wm-f6-fase2-resultados]].

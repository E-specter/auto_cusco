---
name: pie-fijo-medir-a-360
description: Un pie o barra fija con un botón de texto largo se parte en tres renglones a 360 y tapa el foco; pedir al dev que mida su alto en el peor caso
metadata:
  type: feedback
---

Al encargar una pantalla con `.pie-guardado` o `.acciones--fijas`, pedir al dev el alto medido del pie a 360 en su peor caso: es y en, el botón más largo y el estado «Hay otro panel con cambios sin guardar».

**Why:** en M-3, «Guardar como versión nueva» y «Descartar cambios» no cabían en una fila. El pie llegó a 179 px, con 144 reservados, y tapaba el foco. Costó una vuelta entera, porque el dev solo había medido el panel de Límites.

**How to apply:** en el plan del dev, junto al `scroll-padding-block-end` de P-1. Vale para M-1, que lleva barra de acción fija. Los botones de una fila van con `flex: 1 1 0` y `white-space: normal`, en el CSS de la pantalla.

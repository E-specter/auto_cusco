---
name: evento-con-previa-retenida
description: Para probar que un enlace cambia con la selección y no con la lista que llega después, retener la previa con page.route por pathname y leer el href con expect.poll
metadata:
  type: feedback
---

En la campaña de WhatsMKT, «Configurar el WhatsApp de contacto» se pinta con la lista de problemas, que espera la previa. Al elegir otra selección guardada, el enlace puede cambiar por dos caminos: el repintado del evento de selección (`pintarEnlacesDeConfiguracion`) o la lista que vuelve con la previa nueva. Si la previa responde enseguida, el segundo camino tapa la falta del primero.

**Why:** en la ronda r2 de T-WM-F8, la aserción que leía el `href` una sola vez fallaba a ratos. Para la rotura (el repintado no toca `a[data-enlace-problema]`) la prueba cae de forma fija, en `vuelta del WhatsApp tras elegir otra selección` (esperaba `seleccion=2`, recibió `seleccion=1`), solo con la previa retenida. No medí la versión sin retención en la copia.

**How to apply:** en una prueba de enlace que depende de dos caminos: (1) esperar el enlace visible, es decir, que la lista ya se pintó; (2) `page.route((url) => url.pathname === PREVISUALIZACION, () => undefined)`, con el pathname y no con una regex; (3) cambiar la selección; (4) leer con `expect.poll(async () => leerEnlace(await loc.getAttribute('href')).volver)`. Un `getAttribute` aislado tras el cambio es la trampa. Relacionado con [[stub-de-pagina-por-pathname]], [[esperar-montaje-antes-de-editar]] y [[fuente-calculada-con-sonda]].

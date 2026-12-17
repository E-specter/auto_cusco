---
name: definicion-del-viaje-y-falsas
description: En un viaje con cambio de definición, las falsas de mensajes y campaña responden con la definición 11 por defecto; pasarles otra API dejó la campaña con problemas (T-WM-F14 fase 2)
metadata:
  type: feedback
---

En pruebas de viaje (configuración → Columnas → vuelta), usa como definición del viaje la que ya responden las falsas por defecto (la 11), o pasa la misma API a todas las falsas que se montan después. No cambies `definicion_defecto_id` solo en la configuración.

**Why:** en T-WM-F14, `montarMensajesWhatsmkt(page, mensajes)` sin API responde con la definición 11. Con la API del viaje (definición 1) la campaña mostró «Corrige 2 problemas para crear», y la página de Columnas abrió vacía porque el enlace llevaba `definicion=11`, que la prueba no registraba. Con la 11 los cuatro casos del viaje quedaron en verde.

**How to apply:** antes de cambiar la definición por defecto de una prueba de viaje, mira qué falsas se montan después y con qué API; si una cae al valor por defecto, la prueba solo es coherente con ese valor.

Relacionada: [[feedback_orden_fakes_textos_guardados]].

---
name: orden-fakes-textos-guardados
description: En una spec que monta varias fakes compartidas, la última registrada gana /textos-guardados; la fake de campaña responde deshabilitados=true con solo los deshabilitados y vacía el select de mensajes
metadata:
  type: feedback
---

Las fakes de WhatsMKT (`montarApiWhatsmkt`, `montarMensajesWhatsmkt`, `montarCampanaWhatsmkt`, `montarSeleccion`) registran `page.route('**/api/**')`, y la última registrada es la que responde primero. `montarCampanaWhatsmkt` responde `GET /textos-guardados` con su propia lista, y con `deshabilitados=true` devuelve solo los deshabilitados. El componente de textos del panel de mensajes lista con `deshabilitados=true`, así que, con la fake de campaña registrada después, el select del segmento queda vacío sin ningún error visible («Sin guardar: texto nuevo» y nada más).

**Why:** en T-WM-F11 la opción «Tramo 2» no aparecía y la prueba fallaba en `option[value="102"]` con 0 elementos. El `[data-montado]` ya estaba puesto, así que parecía una carrera de montaje. La causa era el orden de registro, no el tiempo.

**How to apply:** al montar una pantalla que usa textos guardados, registrar la fake de mensajes después de la de campaña (así gana `/textos-guardados`). Antes de culpar al montaje, volcar las opciones del select (`option` con `value` y `textContent`) y la respuesta de `/textos-guardados`. Relacionado con [[esperar-montaje-antes-de-editar]] y [[stub-de-pagina-por-pathname]].

---
name: fake-registrado-despues-no-deja-rastro-en-pedidos
description: Lo que atiende la API falsa de mensajes (registrada después) no entra en api.pedidos del fake base; contar con page.on('request')
metadata:
  type: feedback
---

`api.pedidos` solo registra lo que pasa por `montarApiWhatsmkt`. Una ruta que atiende `montarMensajesWhatsmkt` (registrada después, responde primero) no queda ahí: un `expect(api.pedidos…).toHaveLength(0)` pasa en vacío.

**Why:** en T-WM-F6 mis primeras pruebas de «la página no pide el GET» y «no se lee la otra definición» pasaban sin probar nada.

**How to apply:** para contar o negar lecturas de una ruta de un fake registrado después, `page.on('request')` filtrando método y `pathname` (`/api/...`) y exigir antes que el conteo positivo exista en el caso contrario.

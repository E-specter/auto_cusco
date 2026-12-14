---
name: manejadores-de-api-falsa-van-antes-del-404
description: En e2e/api-falsa.ts las rutas incorporadas responden antes que `manejadores`; un valor por defecto de una ruta nueva va después del bucle de manejadores, o tapa el de la spec
metadata:
  type: feedback
---

`montarApi` prueba sus rutas fijas, luego el bucle `estado.manejadores` y al final responde 404. Un valor por defecto para una ruta nueva (p. ej. `/cargas/{id}/cabeceras` → `null`/`null`) debe ir entre el bucle y el 404.

**Why:** si va antes, el manejador que el audit o una spec agrega nunca se alcanza y la spec ve el valor por defecto.

**How to apply:** al sumar una ruta por defecto a la API falsa, ponerla justo antes del `return json(route, 404, ...)`.

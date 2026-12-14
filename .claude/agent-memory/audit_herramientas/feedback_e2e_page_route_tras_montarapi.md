---
name: e2e-page-route-tras-montarapi
description: En specs con la API falsa, un page.route propio va después de montarApi; montarApi atiende primero sus ramas por nombre y el manejador de la spec no corre
metadata:
  type: feedback
---

Si una spec necesita respuestas asíncronas (retener, grabar llamadas) para una ruta que la API falsa común ya responde, registra `page.route` DESPUÉS de `montarApi`. Playwright atiende la última ruta registrada. `montarApi` despacha sus ramas por nombre antes que `api.manejadores`, así que un manejador de la spec nunca se ejecuta si la rama común ya la atiende.

**Why:** en F3 (T-NUC-F3, 2026-12-11) el manejador de la spec no corría: el hook por defecto `estado.movimientos` atendía primero. Las pruebas veían 3/2 en vez de 120/60 y fallaban sin que el código tuviera culpa.

**How to apply:** al escribir una spec nueva sobre una ruta de `api-falsa.ts`, lee en `montarApi` qué rama la atiende. Para el predicado usa una función de URL (`page.route(url => ...)`), no una regex sin comentario (el hook de patrones la bloquea).

**Delegar lo que no es tuyo:** si tu `page.route` cubre solo un tramo (p. ej. `/api/cargas*`) y el resto lo atiende la API común, responde lo tuyo y llama `route.fallback()` en lo demás. Así no copias ramas de `montarApi` ni tocas su archivo. Ejemplo: `api-falsa-partes-aceptacion.ts` (T-NUC-F8), donde el estado vive en un objeto creado dentro de `montarApiPartes`, para no reasignar un parámetro.

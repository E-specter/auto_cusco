---
name: barreras-en-cascada-cada-una-su-caso
description: Una validación con varias barreras en cascada (min_length, validador, guarda manual) necesita un caso de prueba por cada barrera; y una guarda manual puede no ser equivalente aunque parezca redundante
metadata:
  type: feedback
---

Cuando una validación tiene varias barreras en cascada (p. ej. `min_length=1` + `AfterValidator` + guarda manual del formulario), una prueba con la entrada «vacía» solo prueba la primera. Mutar cada barrera por separado muestra cuál queda sin caso.

**Why:** en T-NUC-F7 la prueba de «parte vacía» (`""`, `"   "`) mataba `min_length` y la guarda multipart, pero la barrera del validador `_con_clave` no se tocaba con esas entradas: quitarla dejaba la prueba en verde. Solo una cadena de marcas combinantes (`"́"`) pasa `min_length` y queda vacía al normalizar. Y la guarda multipart de «parte vacía» que parecía redundante no lo era: FastAPI convierte el campo de formulario vacío en `None`, así que sin ella la parte vacía se acepta.

**How to apply:** al auditar una validación en cascada, mutar cada barrera por separado (no solo todas juntas) y buscar la entrada que solo esa barrera rechaza (marcas combinantes, espacios no separables, etc.). Antes de dar una mutación por «equivalente», correrla: el mismo error puede llegar por otra vía (p. ej. multipart vs JSON).

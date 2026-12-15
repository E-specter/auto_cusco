---
name: esquemas-nuevos-por-alcance
description: Para probar qué esquemas de openapi.json son nuevos en un corte, tomar los que alcanzan solo las rutas nuevas siguiendo $ref; no filtrar por nombre
metadata:
  type: feedback
---

Para comprobar que los esquemas nuevos de un corte llevan su sufijo de módulo, no los filtres por una subcadena del nombre (`"Guardado" in n`). Esa subcadena atrapa esquemas viejos de otro módulo, y un esquema compartido como `ExpresionEntrada` o `HTTPValidationError` no cuenta como nuevo. Un criterio correcto toma los esquemas que alcanzan las rutas nuevas, siguiendo cada `$ref` hasta el final, y resta los que alcanza cualquier otra ruta.

**Why:** en T-WM-B11 fase 2 (criterio 22), el filtro por nombre atrapaba los esquemas de textos guardados. Un modelo anidado no aparece en la ruta, por eso hace falta seguir los `$ref`.

**How to apply:** en `backend/tests/test_api_whatsmkt_guardado_aceptacion.py` están `_referencias` y `_alcanzables`. Reutiliza ese patrón para cualquier corte que añada rutas a `contratos/openapi.json`: separa las rutas por prefijo, calcula el cierre de cada grupo y afirma sobre la diferencia. La regla de nombres repetidos es la de `operacion-multiagente`, sección 4.

---
name: catalogo-en-cache-no-se-retiene
description: El catálogo del editor de /columnas se pide al cargar la página y queda en caché del módulo; retenerlo con page.route después de abrir no retiene el montaje del editor
metadata:
  type: feedback
---

`obtenerCatalogo` (src/lib/api-texto-enriquecido.ts) guarda una promesa por contexto en un Map de módulo. `/columnas` lo pide al cargar (columnas.astro, línea ~2662), así que cuando el editor de una fila se monta, el catálogo ya está resuelto. Registrar `page.route('**/texto-enriquecido/catalogo*')` después de `abrir` no recibe ninguna petición (se comprobó con `page.on('request')`: cero pedidos).

**Why:** en T-HI-F33, criterio 9 («dos pulsaciones sin esperar al montaje»), la retención del catálogo dejó la prueba en espera de un `pausado()` que nunca llegaba.

**How to apply:** para probar que un clic cae durante el montaje, no retengas la red del catálogo. Comprueba en una misma tarea: el primer clic arranca el montaje, y dentro del mismo `evaluate` lees que el editor aún no tiene `[data-pieza]`; el segundo clic llega antes de que se pinten las píldoras. Antes de retener cualquier petición, confirma con `page.on('request')` que la petición llega después de registrar la ruta.

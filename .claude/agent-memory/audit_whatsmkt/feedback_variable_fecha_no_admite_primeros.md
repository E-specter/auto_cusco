---
name: variable-fecha-no-admite-primeros
description: En fixtures de definiciones y expresiones de WhatsMKT, una variable de fecha con primeros() da tipo_incompatible; usar variables de texto
metadata:
  type: feedback
---

En los fixtures de expresiones y definiciones de WhatsMKT no uses una variable de fecha (`fecha_vencimiento_cuota`, `vencimiento_operativo_fecha`, `*_fecha`) con una función de texto como `primeros(8)`. El validador de definiciones la rechaza con `tipo_incompatible`, y eso tumba a todas las pruebas que usan ese fixture, no a una sola.

**Why:** en T-WM-B11 fase 2 el fixture `BASE` de la prueba de API tenía `fecha_vencimiento_cuota` con `primeros(8)`. Tumbó 11 pruebas y la de la carrera. El mismo fixture estaba copiado en el archivo `@postgres`, que el dev no señaló.

**How to apply:** para una macro de prueba usa una variable de TEXTO del catálogo de `app/core/services/contextos_texto.py` (`titular`, `region`, `agencia`, `moneda`, `telefono`, `documento_numero`). Antes de copiar un fixture de otro archivo, busca en `_EJEMPLO_POR_CAMPO` el tipo de cada variable. Si un fixture se copia a varios archivos, cambia todas las copias a la vez.

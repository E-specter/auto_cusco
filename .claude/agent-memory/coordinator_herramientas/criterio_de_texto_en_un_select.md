---
name: criterio-de-texto-en-un-select
description: Antes de exigir que un texto «se lea entero» en un select nativo, calcular si la etiqueta más larga cabe en es y en en, con relleno y flecha
metadata:
  type: feedback
---

Un criterio del tipo «se lee entero» sobre un `select` nativo nombra qué opciones, a qué anchos y en qué idiomas, después de comprobar que es posible.

**Why:** en P-5-6 pedí la etiqueta más larga del catálogo a 360. En inglés necesita 335 px y el control mide 264; un `select` cerrado no parte el texto. El criterio era imposible y costó dos vueltas.

**How to apply:** pedir la medida con un clon del `select` en `max-content`, que ya cuenta relleno y flecha. Lo que no quepa va como duda a leader_designer antes de lanzar, no como criterio. Ver también [[token-no-es-px]].

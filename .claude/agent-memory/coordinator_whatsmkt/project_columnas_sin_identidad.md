---
name: columnas-sin-identidad-entre-versiones
description: sin origen, una columna se reconoce por su contenido (sin nombre ni orden) y solo al final por nombre y posicion; el encabezado por defecto es la posicion, no la identidad
metadata:
  type: project
---

Las columnas de una definicion no tienen id estable. Desde T-HI-B10 el constructor manda el `origen` de cada una. «Guardar los míos» tras un 409 y «Usar como base» mandan todo en `null`.

**Why:** `[$MARCROn$]` se renumera solo, asi que «mismo nombre y posicion» no veia un borrado intermedio. leader_architec lo cambio el 2026-12-16 por la regla D1 de T-WM-B16: contenido en su lugar, contenido movido, nombre y posicion, nueva.

**How to apply:** `orden` es la posicion y queda fuera de la comparacion. El orden de la lista `variantes` si cuenta: dos columnas iguales con variantes reordenadas no comparan igual. No normalizarlo sin preguntar a leader_architec.

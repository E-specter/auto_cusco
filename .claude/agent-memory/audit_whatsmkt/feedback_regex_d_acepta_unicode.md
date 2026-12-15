---
name: regex-d-acepta-unicode
description: En Python, \d en una regex acepta dígitos Unicode; si el corte dice [0-9], la prueba necesita un dígito no ASCII tras el primero (T-WM-B10)
metadata:
  type: feedback
---

Regla: cuando el corte fija un patrón con `[0-9]` (p. ej. `macro[1-9][0-9]*`), una prueba de borde con un dígito no ASCII (`٢`) tiene que ir **después** del primer carácter válido (`macro1٢`). Con `macro٢`, el primer carácter ya lo rechaza `[1-9]` y la prueba no distingue `\d` de `[0-9]`.

**Why:** en T-WM-B10 el dev usó `macro([1-9]\d*)`. La primera versión de mi prueba con `macro٢` pasaba con esa regex, así que no probaba nada. Con `macro1٢` el dev falla: lo convierte en macro. Es un hallazgo de baja severidad, pero es un desvío literal del corte.

**How to apply:** al revisar regex de nombres o de marcadores, mirar si el corte dice `[0-9]` o `\d`. Probar el dígito no ASCII en una posición que no sea la primera. Y citar la línea del `re.compile` en el hallazgo.

Relacionado: [[feedback_orden_mayor_mas_uno_necesita_huecos]].

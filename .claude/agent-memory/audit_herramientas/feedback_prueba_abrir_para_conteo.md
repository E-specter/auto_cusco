---
name: prueba-abrir-para-conteo
description: Un repintado que solo ocurre al abrir un control (pintar() dentro de un click) no lo ejerce una prueba que solo carga la página; hacer clic en el disparador en cada estado
metadata:
  type: feedback
---

En T-NUC-B3, la mutación M2 («contar() pinta el conteo aunque no se sepa») sobrevivió a 13 pruebas de estados: la lista pendiente y la API caída solo afirmaban el texto al cargar, y al cargar `contar()` no se ejecuta. Sobrevivió de verdad; las únicas pruebas que la atraparon fueron las de cambio de idioma, y lo hacían por el defecto del listener, no por la regla. Dos pruebas nuevas que abren el disparador (`liston(page).click()`) en el estado pendiente y en el de API caída la atraparon.

**Why:** `pintar()` se llama al abrir (y al cambiar de idioma), no al cargar. Una regla que solo se ejerce al abrir queda sin prueba si la spec nunca abre.

**How to apply:** por cada estado de un texto que cambia con la acción del usuario (abrir, guardar, cambiar de idioma), una prueba que ejecute esa acción en ese estado y afirme el texto. Confirmar con la mutación antes de dar la prueba por buena; si la mutación sobrevive, la prueba es débil.

Relacionado: [[feedback_listener_i18n_pisa_el_conteo]].

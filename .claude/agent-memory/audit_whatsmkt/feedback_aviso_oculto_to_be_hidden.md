---
name: aviso-oculto-tobehidden
description: Un aviso que se muestra u oculta con el atributo hidden queda en el DOM; en Playwright su ausencia se afirma con toBeHidden, no con toHaveCount(0) (T-WM-F12)
metadata:
  type: feedback
---

El aviso de renumeración de WhatsMKT (`p.field__hint[data-macros-renumeradas]`) existe en el DOM siempre y se oculta con `hidden`. Afirmar «no está» con `toHaveCount(0)` falla aunque la pantalla esté bien.

**Why:** en T-WM-F12, dos pruebas de aceptación fallaron con `Received: 1` cuando el aviso no correspondía. La pantalla estaba bien; mi aserción pedía que no existiera.

**How to apply:** para un aviso o pista condicional, afirmar presencia con `toBeVisible()` y ausencia con `toBeHidden()`. Usar `toHaveCount(0)` solo si el código garantiza que el elemento no se renderiza. Al revisar si un aviso aparece en un lote por segmento, probar el cambio de campaña y no solo el estado inicial.

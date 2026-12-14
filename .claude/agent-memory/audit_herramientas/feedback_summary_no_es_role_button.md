---
name: summary-no-es-role-button
description: En Playwright, el control de un <details> (su <summary>) no es role=button; el selector va al elemento real, no a getByRole('button')
metadata:
  type: feedback
---

El `<summary>` de un `<details>` no tiene rol de botón para `getByRole('button')`. En `cartera.astro`, el «Columnas» es `details[data-columnas] > summary`, y el selector que lo buscaba por rol esperó 30 s y falló por el selector, no por la pantalla.

**Why:** en T-NUC-F5 la primera corrida tuvo 3 fallas que eran del selector mío. Lo detecté porque el error decía que no encontraba el botón, y la pantalla estaba bien.

**How to apply:** antes de culpar a la pantalla, busca el elemento real en la plantilla (`cartera.astro`) y apunta a él (`[data-columnas] > summary`). Si el texto del control está en un `summary`, `details` o un elemento sin rol de botón, no uses `getByRole('button')`. Relacionado: [[feedback_aserto_debil_selector_generico]].

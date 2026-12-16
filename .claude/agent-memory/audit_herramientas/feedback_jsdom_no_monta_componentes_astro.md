---
name: jsdom-marcado-astro-y-capas
description: Vitest jsdom no ve el CSS ni el layout de un .astro; el marcado real se puede montar con una transformación de texto (tests/dom/marcado-astro.ts, del dev de T-HI-F22), pero color, caja y foco visual siguen en Playwright
metadata:
  type: feedback
---

Un componente `.astro` no se renderiza en jsdom, pero T-HI-F22 dejó `frontend/tests/dom/marcado-astro.ts`: lee el `.astro`, quita el frontmatter, cambia cada `<Icon name=…>` por un `svg` vacío y resuelve `id={`${id}-x`}`, `{etiqueta}` y `claveEtiqueta`. Con eso jsdom monta el marcado real, sin copiarlo a mano.

**Why:** en la fase 2 de T-HI-F22 el dev usó esa transformación, así que la premisa de «no se monta nada» ya no vale. Lo que jsdom sigue sin poder decir: los estilos (`getComputedStyle` no aplica las hojas del proyecto), las cajas y alturas (todo mide 0), el recorte por `overflow` y el color de un token. Esas aserciones se hacen con Playwright sobre `/pruebas/...`.

**How to apply:**
- Marcado, atributos, texto, `aria-*` y orden de nodos: Vitest DOM con `marcado-astro.ts`, si el dev lo usa; revisar que la transformación no esconda un cambio del componente (por ejemplo, un `{expresion}` que no se resuelve).
- Color, altura, desbordes, recorte y foco visible: Playwright sobre la página de prueba, con una sonda del token (`getComputedStyle` de un `span` con `var(--…)`), nunca con un valor fijo.
- Lógica pura que el dev extraiga a `src/lib/`: Vitest, sin marcado.
- Si la transformación del dev no cubre un `.astro` nuevo, decirlo al coordinador; no escribir un fixture a mano.

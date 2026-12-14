---
name: orden-en-dom-compare-position
description: Para afirmar que un aviso va después de un bloque y antes de otro, medir el orden en el DOM con compareDocumentPosition sobre ElementHandles; no por clase ni por caja (T-WM-F13 r2)
metadata:
  type: feedback
---

Para «el hint va bajo el `.segmented` y antes de «1. Descarga los archivos»», pasé los handles (`locator.elementHandle()`) como array a `page.evaluate` y comparé con `Node.DOCUMENT_POSITION_FOLLOWING`. Añadí `!selector.contains(hint)` porque un hint anidado dentro del selector también devuelve FOLLOWING (el bit CONTAINED_BY viene con él).

**Why:** el dueño de diseño pidió medir la posición, no buscar el hint por clase. Un test por clase no distingue «encima» de «debajo». En la copia mutada (hint encima del `.segmented`) la prueba cayó con `trasSelector: false`, que es la razón correcta.

**How to apply:** en cualquier aserción de orden entre dos elementos de la pantalla, usar handles y `compareDocumentPosition`; la visibilidad se afirma aparte con `toBeVisible`/`toBeHidden`. Los handles en el array de `evaluate` tipan bien en TS (Playwright los desenvuelve). Relacionado con [[aviso-oculto-tobehidden]].

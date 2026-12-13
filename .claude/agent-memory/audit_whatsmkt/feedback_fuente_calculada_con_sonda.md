---
name: fuente-calculada-con-sonda
description: Para comparar la fuente calculada de un enlace con un token CSS, medirla con una sonda del DOM; la cadena cruda del token no es la que devuelve getComputedStyle
metadata:
  type: feedback
---

El token `--font-primary` se escribe con comillas simples (`'Inter', 'Inter Fallback', ...`), y `getComputedStyle(el).fontFamily` la devuelve con comillas dobles y otra forma (`Inter, "Inter Fallback", ...`). Comparar el valor crudo del token con la fuente calculada no sirve. La mono es `--font-secondary` (JetBrains Mono): no hay token `--font-mono`.

**Why:** en la ronda r2 de T-WM-F8 quería comprobar que el enlace de la fila no cae en la mono de la celda. La rotura que puse (`font-family: var(--font-secondary)`) dio `"JetBrains Mono", ...` como calculado, y la aserción la marcó contra el valor de la sonda.

**How to apply:** en `frontend/e2e/whatsmkt-ir-volver-configuracion.spec.ts`, `fuenteDeVariable(page, '--font-primary')` crea un span con `style.fontFamily = var(--x)`, lee su `getComputedStyle` y lo quita. Comparar el enlace con esa cadena, y con la de `--font-secondary` en negado. No leer el token con `getPropertyValue` para comparar fuentes. Relacionado con [[evento-con-previa-retenida]].

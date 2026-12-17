---
name: aviso-volver-siempre-en-el-dom
description: AvisoVolver se renderiza siempre (hidden) y suma un .notice--info al DOM; los specs que cuentan .notice--info o [data-volver] == 0 se rompen
metadata:
  type: feedback
---

Poner `<AvisoVolver />` en una página deja un `div[data-volver].notice--info` oculto aunque no haya `volver`.

**Why:** en T-HI-F28 rompió 4 pruebas de hi-f27 (`locator('.notice--info')` con strict mode) y dos specs del audit que esperaban `toHaveCount(0)` en `[data-volver]`.

**How to apply:** antes de montar el componente en una página, grep en e2e/ de `.notice--info` y `[data-volver]` para esa ruta; las pruebas propias usan `toBeHidden()`, y lo ajeno se pide ajustar en el informe.

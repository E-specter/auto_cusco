---
name: volver-traversal-y-canal
description: Al probar un volver inválido, incluir una ruta que el navegador normaliza (/whatsmkt/../cartera); una lista de rutas sueltas no prueba la validación de la página
metadata:
  type: feedback
---

Un `volver` inválido que la página rechaza también lo rechaza, por otra capa, el aviso de volver (`montarAvisoVolver` con `canalDeVolver`/`origenDeVolver`, que solo mira el prefijo `/whatsmkt/` o `/mowa-mes/`). Por eso, en T-WM-F8, quitar `volverValido` de la configuración dejó las cuatro rutas inválidas (`//evil.com`, `https://evil.com/whatsmkt/`, `javascript:…`, `/cartera`) en verde.

**Why:** `/cartera` no empieza por ningún prefijo de canal, así que la segunda capa la oculta. Solo `/whatsmkt/../cartera` pasa el prefijo y el navegador lo normaliza a `/cartera`: ahí es donde la validación de `volverValido` (que usa `new URL`) hace falta. Lo descubrí al romper a propósito, no al escribir la prueba.

**How to apply:** al probar una validación de destino, añadir al menos una ruta que empiece bien y que el navegador o `new URL` normalicen hacia fuera (`/prefijo/../x`, `/prefijo/%2e%2e/x`). Y al romper la validación, mirar qué capa cae: si ninguna, la prueba es débil. Relacionado con [[probar-base-con-worktree-en-curso]].

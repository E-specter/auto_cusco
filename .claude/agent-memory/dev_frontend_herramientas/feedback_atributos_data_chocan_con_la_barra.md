---
name: atributos-data-chocan-con-la-barra
description: En una pagina con Shell, [data-panel], [data-pie] y similares ya existen en la barra; un querySelectorAll global agarra lo ajeno
metadata:
  type: feedback
---

`Navegacion.astro` usa `ul[data-panel]` y `[data-disparador]`: un `document.querySelectorAll('[data-panel]')` en una pagina o prueba trae tambien el desplegable y rompe con `null`.

**Why:** en `/pruebas/marco` el guion de P-1 no montaba y `body[data-montado]` nunca aparecia.
**How to apply:** nombres de `data-*` propios de la pagina (`data-panel-prueba`) o acotar el selector a un contenedor. Ademas, `sed -i` en Git Bash quita los CRLF: editar con Python o Edit y comprobar con `file`.

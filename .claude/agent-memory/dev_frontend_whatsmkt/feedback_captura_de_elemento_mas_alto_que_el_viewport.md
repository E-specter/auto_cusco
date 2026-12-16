---
name: captura-de-elemento-mas-alto-que-el-viewport
description: Un screenshot de elemento (locator.screenshot) de un bloque más alto que el viewport sale cortado y pierde «Guardar»; subir el alto del viewport en la spec desechable
metadata:
  type: feedback
---

En las capturas de `/whatsmkt/configuracion` el bloque del mensaje (`#wm-mensajes-segmento`) con el panel de una píldora abierto mide más de 900 px: con un viewport de 1280x900 la captura sale con «Guardar» cortado.

**Why:** el coordinator pide «Guardar» sin cortar en todas las capturas del editor; se tuvo que repetir una ronda.

**How to apply:** viewport de 1280x1300 (360x1900 en angosto) para las capturas del bloque; la confirmación de salida es una captura de página y se toma con 900 de alto (con 1300 el diálogo queda perdido en el centro). Mirar cada PNG antes de entregar.

---
name: no-cortar-corrida-playwright
description: TaskStop a media corrida de Playwright mata el servidor y llena el informe de fallos de 0 ms; esperar a que termine o relanzar entera
metadata:
  type: feedback
---

Cortar una corrida de Playwright con TaskStop mata el `preview` del webServer: las pruebas que siguen fallan en 0 ms y parecen un fallo masivo del cambio. Además el `soltar` del turno, encadenado en el mismo comando, no corre.

**Why:** en T-NUC-F8 corté una corrida de 217 pruebas tras ver 47 fallos esperados; el resumen dijo 216 fallos, y la mitad eran del servidor muerto. Tuve que soltar el turno a mano.

**How to apply:** si ves fallos esperados al inicio, no detengas la corrida: deja que acabe, o ajusta los specs antes de lanzar. Si cortas, suelta el turno (`turno.py soltar`) y no leas los (0ms) como fallos del cambio.

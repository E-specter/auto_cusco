---
name: contador-sincrono-no-es-senal-de-red
description: Si un contador se repinta en la tecla (medirLargo), ya no sirve para esperar a la red; esperar la petición por su cuerpo o la vista previa
metadata:
  type: feedback
---

Un contador que se repinta en la tecla no es señal de que la red se asentó. Antes de leer la vista previa o de soltar una retención, espera la petición de ESA tecla o la vista previa ya pintada.

**Why:** en T-HI-F22 r2 (`medirLargo`), el contador cambia al instante y la vista previa sale 500 ms después (debounce `ESPERA` del editor). Cuatro pruebas esperaban el contador y fallaban: `pausadas('previsualizacion') > 0` justo tras el cambio (0), `asentar()` que daba la red por quieta antes de que saliera la petición, `innerText` de la vista previa antes de que llegara, y `liberar()` antes de que saliera la última petición.

**How to apply:**
- Al retener con `page.route`, guarda `route.request().postData()` además de la URL. Espera con `expect.poll` a `pausadasCon(fragmento, textoDeEsaTecla)`, no a un conteo total: un conteo mezcla peticiones de teclas anteriores.
- Antes de leer `innerText` de la vista previa o de comparar dos vistas, espera a que contenga el texto de esa edición (`toContainText`).
- Antes de `asentar()` tras un cambio, espera la vista previa de esa edición.
- Ver [[feedback_retener_red_para_misma_tecla]] y [[feedback_tohavetext_ya_coincide_sondear_conteo]]: esta es la versión con el contador síncrono.

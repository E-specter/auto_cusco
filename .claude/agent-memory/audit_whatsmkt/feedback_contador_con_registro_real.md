---
name: contador-de-lecturas-con-registro-real
description: Con el registro real de plataformas el revisor pide sus textos a una fábrica de la base; un doble inyectado en el servicio no ve esas lecturas (T-WM-B16 fase 2)
metadata:
  type: feedback
---

Cuando una prueba cuenta "el revisor no lee los textos" usando `montar(...)` con `obtener_registro_plataformas()`, el contador de un doble de textos pasado al servicio NO ve las lecturas del revisor: el revisor pide sus textos a `obtener_servicio_textos_guardados(...)` del módulo de definiciones, es decir, a la base real. El 0 es vacío; con base encendida la prueba pasaría en silencio y sin base fallaría por conexión, no por la regla.

**Why:** criterio 17 de T-WM-B16 tenía `assert vigilia.lecturas == 0` sin ver nunca la lectura; la mutación que siempre lee se habría matado por error de conexión, no por la aserción.

**How to apply:** parchear la fábrica en el módulo que la usa (`monkeypatch.setattr(definiciones_columnas, "obtener_servicio_textos_guardados", lambda *_: servicio_con_el_doble)`) y añadir un control que llame al revisor directamente con un `CambioDeVersion` que borre una columna y exija `lecturas >= 1`. Sin control, un contador que nunca cuenta pasa en verde.

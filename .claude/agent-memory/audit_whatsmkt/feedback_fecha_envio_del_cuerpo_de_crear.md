---
name: fecha-envio-del-cuerpo-de-crear
description: El cuerpo por defecto de crear WhatsMKT pone fecha_envio 2026-11-03; con productos en 0 dias un lote por segmento cae en 1_a_8. Fijar la fecha al corte en pruebas por segmento (T-WM-F13)
metadata:
  type: feedback
---

En las pruebas de la API de WhatsMKT, el cuerpo por defecto de `POST /whatsmkt/campanas`
(`cuerpo()` de `test_api_whatsmkt_campanas_crear.py`) lleva `fecha_envio` 2026-11-03, un dia
despues del corte 2026-11-02. Los dias de atraso se ajustan a la fecha de envio (RF-55): un
producto de 0 dias queda en 1 y cae en `1_a_8`, no en Preventiva. Eso dio un 422 `sin_mensaje`
en una prueba de lote unido, que parecia un fallo del codigo y era del test.

**Why:** en T-WM-F13 cuatro pruebas fallaron por esto, con productos en 0 y 20 dias. El
`previsualizacion` usa 2026-11-02 en su cuerpo, asi que la misma seleccion daba dos segmentos
distintos segun la ruta.

**How to apply:** en cualquier prueba de lote por segmento con la API de crear, pasar
`fecha_envio="2026-11-02"` (el corte) o elegir dias que no crucen un borde. Leer el 422: si el
segmento que nombra no estaba en tu seleccion, es la fecha.

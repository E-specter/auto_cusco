---
name: error-envuelto-que-se-relanza
description: Un error que lleva datos extra (MensajeNoGuardado) pierde esos datos si el manejador de la API relanza la causa; probar un fallo genérico tras una escritura parcial
metadata:
  type: feedback
---

Cuando un servicio escribe una parte y falla en la siguiente, lo habitual es envolver el error con lo que quedó escrito (`MensajeNoGuardado(causa, definicion_guardada)`). Si el manejador de la API traduce solo los errores conocidos y relanza el resto con `raise causa`, la carga extra se pierde y el cliente recibe un 500 genérico. La prueba de «se escribió la parte uno y falló la dos» tiene que usar también un fallo que no sea de dominio, no solo el de dominio que ya se maneja.

**Why:** en T-WM-B11 fase 2, la prueba de `soloDefinicion` usaba `TextoDeshabilitado`, un error de dominio, y pasaba. Una sonda con `RuntimeError` mostró un 500 «Internal Server Error», sin `definicion_guardada`, con la definición ya escrita (2 versiones). La prueba de dominio no lo veía.

**How to apply:** en cada corte con «X se escribió y Y falló», añade un doble que lance `RuntimeError` en la escritura de Y y mira estado, cuerpo y cuántas versiones quedaron. Si el cuerpo no trae lo que el criterio pide, es un hallazgo, no una prueba débil. Relaciona con [[feedback_verde_en_fase_1_no_es_veredicto]]: el dev no lo probó porque su prueba usaba el error de dominio.

---
name: filas-supervision-sin-enlace
description: En campanas de MOWA MES, las filas de supervision no llevan el enlace de WhatsApp; comprobar el enlace solo sobre las filas de producto o sobre los mensajes que traen "wa.me/"
metadata:
  type: feedback
---

Las filas de supervision de una campana (los supervisores) no llevan el enlace `https://wa.me/+51<numero>`, solo las de producto con segmento que lo usa. Una prueba que dice `all(m.endswith(enlace) for m in mensajes)` sobre el archivo entero falla por las filas de supervision aunque el codigo este bien.

**Why:** lo vi al escribir las pruebas de T-MM-B19 (criterios 5 y 6): el primer borrador comprobaba todas las filas y habria dado rojo sin ningun defecto.

**How to apply:** en servicios, filtrar `not fila.supervision` antes del `endswith`; en la API, quedarse con los mensajes que contienen `"wa.me/"` y exigir que la lista no este vacia. Y comprobar siempre que la lista filtrada no sea vacia, para que el filtro no vuelva la prueba vacuamente verde.

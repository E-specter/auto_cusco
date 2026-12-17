---
name: postgres-sin-correr-revisar-a-ojo
description: las @postgres del audit las corre leader_architec, así que el coordinator revisa a ojo sus códigos de estado y conteos antes de entregar, y pide un ensayo en memoria
metadata:
  type: feedback
---

Antes de entregar un corte con pruebas `@postgres`, leer cada aserción de estado y de conteo contra la API real, y pedirle al audit que ensaye la misma secuencia con los repositorios en memoria.

**Why:** en T-WM-B16 las `@postgres` esperaban 200 donde crear una versión responde 201, y 5 columnas donde quedan 6. En local se saltan, así que habrían fallado recién en la corrida del leader.

**How to apply:** en la fase 2 del audit, pedir ese ensayo y que cada cruce de bloqueos tenga un `lock_timeout`. El cruce que prueba un orden inverso necesita que el revisor llegue a leer, es decir, un cambio que mueva una macro en uso.

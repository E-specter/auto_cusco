---
name: barrido-json-por-valor-y-clave
description: un barrido de textos de es/en por valor deja fuera los que hablan de un tema solo por su clave (p. ej. hint de WhatsApp que dice «Número»); filtrar por valor o por clave
metadata:
  type: feedback
---

Un barrido de `mowaMes.*` que pide «los textos que hablan de WhatsApp» filtrando solo por el valor (`/whatsapp/i`) deja fuera el hint de la campaña (`mowaMes.campana.whatsapp.hint`: «Número de 9 dígitos…»). La prueba pasó en verde sin mirarlo, y en la primera corrida falló solo por mi guardia de volumen.

**Why:** en T-MM-F20 el criterio 6 pedía comprobar que ningún texto de WhatsApp de MOWA MES nombre «Plataforma» ni la configuración como origen del número. Filtrar solo por valor habría dejado sin comprobar justo el hint que más lo necesita.

**How to apply:** al barrer textos por tema en es.json y en.json, un texto entra si su clave nombra el tema O si su valor lo nombra. Y fija en la prueba un par de claves concretas del corte, para que el barrido no pueda quedarse corto en silencio. Antes de correr, lee los valores que el filtro devuelve.

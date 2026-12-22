---
name: campo-null-no-distingue
description: En los problemas de una definición, campo null lo mandan el veto de plataforma y también el contenido; separar por codigo y contrastar el encargo con el backend
metadata:
  type: feedback
---

En `ProblemaTextoRespuesta`, `campo: null` no identifica nada por sí solo: llega así en el veto (`regla_de_la_plataforma`) y en los problemas reales del contenido (`mapeo_campos/diagnostico.py`). Los separa el `codigo`.

**Why:** el encargo de T-HI-F33 decía «campo null = veto» y sus pruebas usaban `campo: 'expresion'`, que la API casi nunca manda. Seguido al pie de la letra, habría roto el caso real con todo en verde.

**How to apply:** antes de escribir los criterios, buscar quién construye el problema en el backend (`ProblemaDeDefinicion(`) y pedir pruebas con la forma que manda la API. Ver [[premisa-con-lector-real]].

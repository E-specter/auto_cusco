---
name: columnas-sin-identidad-entre-versiones
description: una version nueva de una definicion de columnas no dice de donde viene cada columna; una regla que compare versiones (B16) no distingue borrar de editar
metadata:
  type: project
---

Las columnas de una definicion no tienen id estable: la version nueva es solo una lista con `orden`, y el encabezado por defecto `[$MARCROn$]` se renumera solo. Comparar por contenido marca como «borrada» una columna editada en su lugar (cambiar el formato de la macro 2), que es justo el uso de RF-WM-52.

**Why:** por eso T-WM-B16 (RF-WM-56) quedo bloqueada el 2026-12-16 esperando un punto de extension del constructor de herramientas.

**How to apply:** antes de partir una regla que compare la version anterior con la nueva, confirmar que herramientas ya manda el origen de cada columna (o las operaciones) junto a `version_base`; si no, pedirlo por leader_architec en vez de inferirlo por contenido. El uso de cada macro ya existe en `uso_macros.py` (T-WM-B15).

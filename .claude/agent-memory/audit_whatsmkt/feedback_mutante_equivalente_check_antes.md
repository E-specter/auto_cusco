---
name: mutante-equivalente-check-antes
description: en la migracion de T-WM-B17, poner el CHECK antes de llenar la columna es mutante equivalente en comportamiento si el CHECK de origen tiene la misma regex
metadata:
  type: feedback
---

Con el mismo CHECK (`^9[0-9]{8}$`) en la columna y en `contacto`, crear el CHECK antes de llenar la columna no cambia ningun resultado en la base: todo valor que `contacto` admite pasa el CHECK. Ninguna prueba de comportamiento lo mata; solo la prueba de orden del SQL offline (`test_whatsmkt_sin_whatsapp_migracion.py`, `ADD COLUMN < UPDATE < ADD CONSTRAINT`).

**Why:** lista de mutaciones P de T-WM-B17. Un mutante que no cambia el resultado no debe contarse como prueba debil de comportamiento, pero tampoco como matado por la base.

**How to apply:** al armar la lista de mutantes, marca como equivalente el que no altera el resultado y di que lo mata solo una prueba estructural. Si la regex de los dos lados cambia algun dia, deja de ser equivalente y hay que probarlo en la base con un valor que uno admite y el otro no.

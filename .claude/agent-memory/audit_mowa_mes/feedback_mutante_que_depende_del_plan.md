---
name: mutante-que-depende-del-plan
description: un ORDER BY quitado puede no matar la mutacion con base si el plan ya devuelve el orden; marcarlo como dependiente del plan
metadata:
  type: feedback
---

Quitar un `ORDER BY` solo cambia el resultado si el plan no devuelve ya ese orden. La tabla
`mowa_mes_fila_cargada` tiene PK (campana_id, posicion), y un `WHERE campana_id = :c` puede leer por
indice: entonces el `ORDER BY posicion` es redundante y el mutante sobrevive aunque la prueba sea
buena.

**Why:** T-GES-B1 (2026-12-17). Los mutantes de `ORDER BY posicion` (migracion y repositorio) y el de
`ORDER BY r.mes_id, f.fila` dependen del plan; no se pudieron confirmar sin base.

**How to apply:**
- Al listar mutaciones que solo se ven con base, marcar las que dependen del plan y pedir a leader la
  corrida real antes de darlas por muertas.
- En la prueba, para forzar el desorden fisico de un helper, usar `SET LOCAL enable_indexscan`,
  `enable_bitmapscan` y `enable_indexonlyscan` a off, y un `UPDATE` sin cambio de valor que reescriba
  la fila al final; despues afirmar que el orden fisico es el esperado, para que la prueba no pase en
  vacio.
- El plan que usa la migracion no se puede forzar desde la prueba: es el de PostgreSQL con su
  configuracion.

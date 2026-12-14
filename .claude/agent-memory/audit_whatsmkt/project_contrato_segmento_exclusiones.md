---
name: contrato-segmento-en-exclusiones
description: El segmento de cada exclusion de WhatsMKT (D10 de T-WM-F13) ya viaja en la API y en la BD; la prueba que lo cubre pasa desde la fase 2
metadata:
  type: project
---

En T-WM-F13 la columna «Segmento» de §15.2 y §15.4 necesita `segmento` en cada exclusión. Decisión D10 del coordinator: `ExclusionWhatsmktRespuesta.segmento` (`str | None`), guardado en `whatsmkt_exclusion.segmento` dentro de la migración `c4e8a1d7f362`.

**Estado (fase 2, 2026-12-14):** resuelto por el dev. Cubierto sin base por `test_criterio_15_la_api_da_el_segmento_de_cada_exclusion` (previsualización) y `test_criterio_15_el_detalle_da_el_segmento_de_las_exclusiones_de_la_campana_y_de_fuera` (detalle), en `backend/tests/test_whatsmkt_lote_campana_aceptacion.py`. La persistencia y la lectura en PostgreSQL están en `test_criterio_15_cada_exclusion_guarda_su_segmento...` en `backend/tests/test_whatsmkt_lote_campana_postgres_aceptacion.py`, que corre leader_architec con `-ConBase`.

**Why:** la copia anterior de esta nota decía que el criterio 15 fallaba a propósito; ya no es así. Se conserva la lección: la columna «Segmento» de la campaña unida es la única que lo necesita, y la de una campaña de un solo segmento no la muestra.

**How to apply:** al auditar una exclusión nueva, comprobar primero el modelo y la migración. Una exclusión de campaña global debe dar `segmento` nulo, y una de fuera del lote, el segmento de su producto.

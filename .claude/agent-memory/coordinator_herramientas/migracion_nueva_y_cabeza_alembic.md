---
name: migracion-nueva-y-cabeza-alembic
description: toda migración nueva rompe pruebas de aceptación de otros módulos que comparan la cabeza de Alembic con su propia revisión; avisarlo en el plan y escalarlo
metadata:
  type: feedback
---

Un corte con migración nueva hace fallar `test_whatsmkt_lote_campana_aceptacion.py::test_criterio_21_…`. Esa prueba exige que la única cabeza de Alembic sea la migración de WhatsMKT, así que cualquier migración posterior la rompe.

**Why:** pasó en T-NUC-F7 (2026-12-14). El audit confirmó que la migración nueva estaba bien encadenada: la falla venía de la prueba, no de la migración. La prueba es de whatsmkt, y este módulo no puede tocarla.

**How to apply:** en el plan de todo corte con migración, pedir al audit que confirme que la falla viene de la prueba y no de la cadena de `down_revision`. Dejarlo en el informe como bloqueante del PR, para que leader_architec lo derive a whatsmkt.

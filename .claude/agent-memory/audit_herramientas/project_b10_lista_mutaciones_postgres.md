---
name: b10-lista-mutaciones-postgres
description: Lista unificada de mutaciones del repositorio Postgres de T-HI-B10 (gancho y 409 bajo el bloqueo) con la prueba que mata cada una; las corre leader_architec, no el audit
metadata:
  type: project
---

Fase 2 de T-HI-B10 (2026-12-16). Las `@postgres` no las corre el audit: las corre leader_architec con `AUTO_CUSCO_DB_TESTS=1` contra `auto_cusco_test`. Esta lista es lo que se espera de cada mutación.

- **P1** el revisor corre antes de tomar el bloqueo → mata 19a (mía: `revisor.llamadas == []` con el bloqueo tomado) y la del dev «el guardado espera el bloqueo».
- **P2** la versión base se compara sin `FOR UPDATE` → mata 19a (no espera), 19b (dos ganadores) y 19c (201 con base vieja); y la del dev «espera el bloqueo» y «409 si otra conexión guarda».
- **P3** el `base` del gancho sale de una lectura previa al bloqueo → la mata solo la del dev «sin versión base, el revisor recibe la base leída bajo el bloqueo». 19b es débil: la versión 1 no cambia entre los dos guardados.
- **P4** el revisor corre después de insertar y el veto no revierte → mata el veto (mía y del dev: versiones y `actualizado_en` iguales).
- **P5** el revisor corre antes de comparar la versión base → mata 19c (revisor sin llamadas con 409) y la del dev «409 sin revisor».
- **P6** el veto mueve `actualizado_en` → mata el veto (mía y del dev).
- **P7** el bloqueo se libera antes de insertar → mata 19b (`[1, 2]`). **Sin confirmar en PostgreSQL real.**
- **D1** el repositorio no llama `bajo_bloqueo` → matan «revisor sin problemas guarda y corre una vez» (mía) y «sin problemas guarda con la base y el revisor ve el cambio» (dev).
- **D2** `origen` medido contra la base leída antes del bloqueo → la mata solo la prueba nueva `test_criterio_19_sin_version_base_el_origen_se_mide_contra_la_base_de_bajo_el_bloqueo` (mía, sin correr). La del dev no la mata: su `origen=0` vale contra las dos bases.

**Why:** el audit no corre `@postgres` y la lista se perdió en T-HI-B9; esto deja la lista y el hueco D2 a la vista de quien corra la base.

**How to apply:** al cerrar la fase 2 de T-HI-B10, leader_architec corre estas pruebas con la base y las mutaciones P1–P7 y D1–D2. Si P7 no mata, dilo en el informe. Si la prueba nueva D2 falla en la base sin mutar, revisar antes que la mutación.

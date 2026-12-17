---
name: sql-offline-se-prueba-con-tabla-temporal
description: Para probar contra PostgreSQL la rama `--sql` de una migración, sacar el INSERT de upgrade(sql=True), sombrear la tabla con TEMP y hacer rollback; afirmar el SQLSTATE, no el texto
metadata:
  type: feedback
---

La rama sin conexión de una migración (`context.is_offline_mode()`) nunca corre en una prueba online, así que su subconsulta queda razonada pero no ejecutada. Para probarla contra PostgreSQL sin tocar la base:

1. Generar el SQL con `command.upgrade(cfg, "<anterior>:<nueva>", sql=True)` sobre `cfg.output_buffer = io.StringIO()` y extraer la línea `INSERT INTO <tabla> ...` con una regex multilínea (`^INSERT INTO ... ;$`, `re.MULTILINE`). Así se prueba el SQL real y no una copia.
2. Dentro de una transacción de `engine.connect()` que se deshace con `rollback()` en el `finally`: `CREATE TEMP TABLE <tabla>` con las mismas columnas (la temporal sombrea a la real dentro de la sesión), `UPDATE` o `DELETE` de las configuraciones según el caso, y luego el INSERT extraído.
3. Para el caso de números distintos, afirmar el SQLSTATE `21000` (cardinality violation) en `orig.sqlstate` o `orig.pgcode`. El texto del error puede salir en español según `lc_messages`, así que no sirve para afirmar.

**Why:** en T-HI-B11 el dev razonó la rama `--sql` con un `UNION` y nadie la corrió; el `UNION ALL` (dos filas iguales dan error) solo se ve con la base. La prueba textual sola no lo mata.

**How to apply:** al revisar una migración con rama offline, pedir una prueba `@postgres` que ejecute esa subconsulta con 0, 1, 2 valores iguales y 2 distintos. Y una prueba textual (sin base) que afirme la forma del SQL (`UNION SELECT`, ausencia de `UNION ALL`, número de filtros). Relacionada: [[feedback_premisa_con_lector_real]].

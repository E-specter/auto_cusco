---
name: sqlalchemy-subconsulta-misma-tabla
description: Una subconsulta escalar sobre la misma tabla que la consulta externa se correlaciona sola; usar un alias
metadata:
  type: feedback
---

`select(max(carga.c.x)).scalar_subquery()` dentro de una consulta sobre `carga` se auto-correlaciona y deja la subconsulta sin FROM.

**Why:** al escribir `corte_anterior` (T-NUC-F7) sin poder correr `@postgres`, lo vi compilando la sentencia con `compile(dialect=postgresql.dialect(), compile_kwargs={"literal_binds": True})`.
**How to apply:** alias de la tabla para la subconsulta (`_CARGA.alias("otra")`). Sin base disponible, compilar y leer el SQL antes de entregar (literal_binds no sirve con JSONB).

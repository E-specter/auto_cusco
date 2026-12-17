---
name: error-sql-con-eco
description: Al probar un RAISE de PostgreSQL, el texto del error repite el SQL; mirar sqlstate y diag.message_primary, no str(error)
metadata:
  type: feedback
---

En una prueba de migracion o de SQL, buscar el mensaje de la regla en `str(error)` pasa en vacio: SQLAlchemy anade el SQL al texto del error (`[SQL: ...]`), y ese SQL ya contiene las palabras que se buscan (p. ej. «MOWA MES», «Datos de contacto»).

**Why:** en T-MM-B19 (fase 2), los chequeos de mensaje de la subida fallida habrian pasado aunque la excepcion fuera otra (una columna que no existe, por ejemplo). Lo vi leyendo el codigo de la prueba, no corriendo contra la base.

**How to apply:** en `pytest.raises`, leer `getattr(error, "orig", error)`: el `sqlstate` (P0001 para un RAISE sin codigo) y `diag.message_primary`. Comprobar que el numero no sale en el mensaje primario, no en el texto completo. Probado en el venv con psycopg 3.3.5: `sqlstate` y `diag.message_primary` existen.

Ver tambien [[feedback_mutador_varios_cambios_por_archivo]].

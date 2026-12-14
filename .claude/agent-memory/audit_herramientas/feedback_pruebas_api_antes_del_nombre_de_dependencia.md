---
name: pruebas-api-antes-del-nombre-de-dependencia
description: En la fase 1, si el dev aún no fijó el nombre de la dependencia del servicio, la prueba de API va con un sustituto y un import perezoso marcado con TODO, para que el archivo siga recolectándose
metadata:
  type: feedback
---

Cuando el corte no fija el nombre de la dependencia del servicio nuevo, no adivines el nombre en un import de cabecera: el archivo entero dejaría de recolectarse y las pruebas de PostgreSQL (que no necesitan el sustituto) tampoco correrían.

**Cómo aplicarlo:**
- Import de la dependencia dentro de una función `_dependencia_del_servicio()` con su `# TODO fase 2`, y `# noqa: PLC0415` si hace falta. Así solo fallan las pruebas que la usan.
- Sustituto con `__getattr__`: cualquier método responde con el error configurado (p. ej. `SinVersionVigente`) o registra la llamada y falla. Sirve para 422 («no llegó al servicio», `llamadas == []`) y para 404, sin conocer la forma del resultado.
- Las respuestas de éxito de la API se prueban con la cadena real sobre PostgreSQL, no con el sustituto. Así el TODO queda en un solo punto.
- En fase 2, al saber el nombre, cambiar el import y reemplazar `__getattr__` por los métodos reales.

**Why:** en T-NUC-F3 la regla de la API no nombraba el servicio. Adivinar el nombre habría roto la colección y, con ella, las pruebas de integración que sí eran válidas en fase 1.

**Cómo se vio:** `backend/tests/test_movimientos_cartera_aceptacion.py` (T-NUC-F3, 2026-12-11).

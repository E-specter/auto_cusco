---
name: regla-de-migracion-tambien-en-sql
description: Una migración que decide con datos leídos necesita la misma regla en su rama offline (--sql); revisarla a mano al cruzar informes
metadata:
  type: feedback
---

Si una migración lee datos para decidir o para fallar, su rama offline (`--sql`) tiene que aplicar la misma regla dentro del SQL generado.

**Why:** en T-HI-B11 la subida con conexión fallaba con dos números distintos, pero la rama `--sql` usaba `COALESCE` y elegía uno sin avisar. Pasó todas las pruebas y solo salió al leer el código.

**How to apply:** en el corte, escribir la regla también para `--sql`. Una subconsulta escalar con `UNION` falla sola si hay dos valores. Pedir al audit una `@postgres` que ejecute ese SQL. Ver [[migracion-nueva-y-cabeza-alembic]].

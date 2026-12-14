---
name: mutacion-valores-no-texto
description: en mutaciones sobre conversiones a texto, incluir un valor que no sea texto y uno con espacios; una copia de mutación sin frontend/ da fallos falsos de i18n
metadata:
  type: feedback
---

Cuando el código convierte valores a texto (`str()`, `strip()`, `es_vacio`), las pruebas tienen que traer al menos un valor que no sea texto (p. ej. el entero `2026`) y uno con espacios alrededor (p. ej. `"  Titular "`). Sin ellos, quitar `str()` o agregar `strip()` deja mutantes vivos.

Una copia de mutación hecha fuera del repo y sin `frontend/` da 4 fallos falsos en las pruebas de i18n del backend, que leen `frontend/src/i18n/`.

**Why:** en T-NUC-B2, las 11 primeras pruebas del audit no atrapaban ni `str()` ni `strip()`; hizo falta una prueba 12 con esos dos valores.

**How to apply:** al armar las pruebas de un corte que guarda o compara texto leído, suma esos dos valores. En la copia de mutación, incluye `frontend/src/i18n/`, o deja fuera de la corrida las pruebas de i18n y dilo.

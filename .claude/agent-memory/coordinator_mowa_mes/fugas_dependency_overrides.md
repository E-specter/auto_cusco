---
name: fugas-dependency-overrides
description: Fugas de app.dependency_overrides entre pruebas se arreglan en conftest.py, no archivo por archivo; parchear local no alcanzó en T-MM-B17
metadata:
  type: feedback
---

Si una falla depende del orden de las pruebas y huele a estado compartido de la app (`app.dependency_overrides`), el arreglo va en la raíz: el `autouse` `restaurar_dependencias` de `backend/tests/conftest.py`. No se parchea archivo por archivo.

**Why:** en T-MM-B17, la primera vuelta parchó `conciliacion_v2` y `speech_v2`, y las 37 `@postgres` siguieron fallando. Había más helpers de otro archivo (`_campanas_api` de adicionales, que usa `archivados_campana`) que ponen sustituciones sin heredar el `autouse` de su módulo. leader_architec lo encontró registrando qué prueba terminaba con overrides puestos.

**How to apply:** ante una fuga parecida, primero comprobar que el fixture de conftest sigue ahí. Si el estado compartido es otro, buscarlo con un registro temporal por prueba, antes de grepear archivo por archivo. Un grep de `dependency_overrides[` no ve los helpers importados.

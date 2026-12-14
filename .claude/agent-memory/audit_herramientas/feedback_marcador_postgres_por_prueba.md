---
name: marcador-postgres-por-prueba
description: En un archivo de aceptacion que mezcla pruebas con dobles y pruebas @postgres, el marcador y el skipif van por prueba (decorador), nunca como pytestmark del modulo
metadata:
  type: feedback
---

En `test_cartera_segmento_calculado_aceptacion.py` (T-NUC-F1) primero puse `pytestmark = [pytest.mark.postgres, skipif(...)]` a nivel de modulo para la parte de base real. Habria marcado y saltado tambien las pruebas de API con TestClient, que no necesitan base.

**Why:** el marcador de modulo afecta a todas las pruebas del archivo. Un archivo de aceptacion que cubre varias capas quedaria con las pruebas de API saltadas en silencio, y el resumen diria «skipped» sin que se note que la API no corrio.

**How to apply:** en el archivo de aceptacion, `@pytest.mark.postgres` y `@requiere_postgres` (un `skipif` guardado en una variable) como decoradores de cada prueba de base real. Nunca `pytestmark` de modulo si el archivo tiene pruebas sin base. Antes de entregar, contar en la salida que las pruebas de API no aparecen como skipped.

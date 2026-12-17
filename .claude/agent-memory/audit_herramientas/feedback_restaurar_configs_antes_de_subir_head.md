---
name: restaurar-configs-antes-de-subir-head
description: En un fixture que baja, siembra y sube a head, restaurar las configuraciones ANTES del upgrade de cierre; si la migración falló, el upgrade vuelve a fallar
metadata:
  type: feedback
---

Un fixture de migración que baja a una revisión, siembra datos en tablas de configuración y sube a `head` en su `finally` no puede subir primero. Si la prueba dejó el estado que hace fallar la migración (por ejemplo, dos números distintos que la regla rechaza), el `upgrade head` del `finally` también falla y el resto del `finally` (devolver las configuraciones a su valor original) nunca corre. La base queda con los datos sembrados y en una revisión anterior.

**Why:** en la primera versión de `bases` de T-HI-B11 (`test_contacto_migracion_aceptacion.py`), la prueba «números distintos paran la migración» dejaba MOWA y WhatsMKT con números distintos y la base en `d7b3`; el `upgrade head` del cierre lanzaba el mismo error y las configuraciones de `auto_cusco_test` se quedaban con los valores de la prueba. Lo detecté al leer el `finally`, no con una corrida: las `@postgres` no las corro yo.

**How to apply:** en el `finally`, primero restaurar las tablas de configuración (existen en la revisión anterior y en `head`), luego `upgrade head`, y al final la tabla que la migración crea. Un `finally` que puede lanzar debe ir al final de la secuencia de restauración de lo que no depende de él. Relacionada: [[feedback_mutar_archivo_sin_commit_respaldo_fuera]].

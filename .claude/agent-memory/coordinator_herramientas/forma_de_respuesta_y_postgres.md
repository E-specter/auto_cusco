---
name: forma-de-respuesta-y-postgres
description: al sumar campos a un modelo de respuesta, pedir al dev grep de las @postgres que comparan el objeto entero; y en worktree pytest -I carga app del repo principal
metadata:
  type: feedback
---

Cuando un corte suma campos a un modelo de respuesta (por ejemplo, `desde` y `hasta` en `GrupoRespuesta`, en T-NUC-F1), el plan del dev tiene que pedir un grep de las pruebas `@postgres` que comparan el objeto entero (`grupos == [{...}]`).

**Why:** los dev no corren las `@postgres`. En T-NUC-F1, `test_generacion_cargas_postgres.py` comparaba un grupo completo y solo falló en la corrida de leader_architec, al cerrar, lo que costó una vuelta más.

**How to apply:** en todo cambio de forma de un endpoint, sumar al plan: «grep en backend/tests de comparaciones completas del modelo, sobre todo en archivos `@postgres`».

Un aviso más para los dev: en un worktree, `python -I -m pytest` puede importar el `app` del repo principal y fallar la colección. El dev de backend lo resolvió con un runner que agrega `.` al `sys.path`. El audit lo comprobó con `APP DESDE`. Pide que confirmen desde dónde se cargó `app`.

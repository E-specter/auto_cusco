---
name: campos-por-fila-en-el-contrato
description: al fijar la interfaz pública de un corte, revisar que cada dato que la pantalla del §interfaz muestra por fila (exclusiones, filas) exista en la respuesta Y en la tabla
metadata:
  type: feedback
---

Al escribir la interfaz pública de un corte, recorre cada columna o dato que el §interfaz pide mostrar (por ejemplo, la columna «Segmento» de las exclusiones) y comprueba que viaja en el modelo de respuesta **y** que la tabla lo guarda, si se lee del seguimiento.

**Why:** en T-WM-F13 la entidad `ExclusionContacto` ya traía `segmento`, pero ni `ExclusionWhatsmktRespuesta` ni `whatsmkt_exclusion` lo tenían. Lo atrapó el audit (criterio 15) y costó dos vueltas del dev de backend: primero la API y después una columna en la migración.

**How to apply:** antes de lanzar a los dev, haz grep del campo en `backend/app/api/whatsmkt_*.py` y en `modelos.py`. Si falta, ponlo en la interfaz pública (D-n) desde el principio.

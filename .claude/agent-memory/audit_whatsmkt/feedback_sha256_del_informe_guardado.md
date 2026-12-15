---
name: sha256-del-informe-guardado
description: Guardar en el informe los sha256 de los archivos del dev; sin ellos, una re-auditoría no puede confirmar que solo cambió lo esperado (T-WM-B10 r2)
metadata:
  type: feedback
---

Regla: al cerrar una auditoría, anotar en el informe (y en la nota de la ronda) el sha256 de cada archivo del dev. La siguiente ronda compara contra esos valores, no contra la memoria de la conversación.

**Why:** en la re-auditoría de T-WM-B10 me pidieron confirmar que solo habían cambiado `macros.py` y `test_whatsmkt_macros.py`. Mis hashes de la primera ronda no quedaron guardados; solo pude apoyarme en las fechas de modificación (los otros cinco archivos tenían mtime de 04:01 a 04:05, y los dos cambiados, 04:15) y en el hash final, igual al de la comparación.

**How to apply:** al terminar la fase 2 de una auditoría, calcular sha256 de los archivos del dev y escribirlos en el informe. En la siguiente ronda, lo primero es comparar contra esa lista. Si no hay lista, decirlo en el informe y apoyarse en mtime y `git status`, no afirmar «confirmado».

Relacionado: [[feedback_mutacion_copia_tarfile]], [[feedback_verde_en_fase_1_no_es_veredicto]].

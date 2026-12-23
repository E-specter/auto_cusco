---
name: turno-soltar-solo-el-propio
description: Nunca ejecutar `turno.py soltar` si `tomar` fue rechazado; soltar libera el turno de quien lo tenga, aunque se llame igual
metadata:
  type: feedback
---

Si `turno.py tomar --quien audit_herramientas` es rechazado porque otro agente con el mismo nombre tiene el turno, no encadenes `soltar` después con `;` ni con `&&` ni en el bloque de limpieza. Ese `soltar` libera el turno del otro (T-NUC-F2, 2026-12-11: el turno lo tenía un audit_herramientas de playwright desde 21:16 y lo quité sin querer).

**Why:** `soltar` se identifica solo por `--quien`. No distingue quién tomó el turno, así que una limpieza ciega libera una corrida ajena que sigue en marcha.

**How to apply:** el patrón correcto es `tomar && { corrida; RC=$?; soltar; }`, así `soltar` solo corre si `tomar` concedió el turno. Si `tomar` rechaza, espera o informa; no sueltes. Antes de reintentar mira `turno.py estado`.

Sintaxis (2026-12-23): `soltar` acepta solo `--quien`; con `--tipo pytest` falla con «unrecognized arguments» y el turno queda tomado. Usa `turno.py soltar --quien audit_herramientas` y confirma con `estado`. Para esperar, bucle `for` con `tomar` y `sleep 60`, y solo dentro del `if` que lo concede corre la prueba y el `soltar`.

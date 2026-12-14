---
name: turno-soltar-solo-el-propio
description: Nunca ejecutar `turno.py soltar` si `tomar` fue rechazado; soltar libera el turno de quien lo tenga, aunque se llame igual
metadata:
  type: feedback
---

Si `turno.py tomar --quien audit_herramientas` es rechazado porque otro agente con el mismo nombre tiene el turno, no encadenes `soltar` después con `;` ni con `&&` ni en el bloque de limpieza. Ese `soltar` libera el turno del otro (T-NUC-F2, 2026-12-11: el turno lo tenía un audit_herramientas de playwright desde 21:16 y lo quité sin querer).

**Why:** `soltar` se identifica solo por `--quien`. No distingue quién tomó el turno, así que una limpieza ciega libera una corrida ajena que sigue en marcha.

**How to apply:** el patrón correcto es `tomar && { corrida; RC=$?; soltar; }`, así `soltar` solo corre si `tomar` concedió el turno. Si `tomar` rechaza, espera o informa; no sueltes. Antes de reintentar mira `turno.py estado`.

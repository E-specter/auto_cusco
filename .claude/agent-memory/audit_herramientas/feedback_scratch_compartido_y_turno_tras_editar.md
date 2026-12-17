---
name: scratch-compartido-y-turno-tras-editar
description: El scratchpad de la sesion es compartido con otros agentes: trabajar en una subcarpeta propia y no tocar sus archivos. Y una prueba editada tras la corrida con turno se vuelve a correr con turno, aunque tarde 0,5 s
metadata:
  type: feedback
---

En fase 2 de T-HI-B9 el scratchpad ya tenia `mut/` (una copia de otro audit), `fase2_*.sh` y logs de T-WM-B15. No eran mios: no los use ni los borre. Mis scripts y salidas van en `audit_herramientas_b9/`, y la copia de mutacion tambien.

Tambien corri 17 pruebas en el worktree, sin turno, despues de editar un archivo de prueba: fueron 0,5 s, pero el turno no se pide segun el tiempo. Lo dije en el informe.

**Why:** un archivo ajeno con el mismo nombre que el mio puede pisarse o leerse por error; y el turno es la unica forma de que dos agentes no se pisen la maquina.

**How to apply:**
- Al empezar, crear `scratchpad/<agente>_<corte>/` y poner ahi todo: scripts, copias, logs.
- Una edicion de prueba cuenta como cambio de corrida: la re-corrida va con `tomar`, `&&` y `soltar`, igual que la primera. Lo que sea sin turno son solo ruff, tsc, astro check y grep.
- Relacionado: [[feedback_turno_soltar_solo_el_propio]], [[feedback_lote_mutacion_un_turno]].

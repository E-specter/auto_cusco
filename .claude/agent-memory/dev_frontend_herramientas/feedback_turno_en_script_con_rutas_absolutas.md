---
name: turno-en-script-con-rutas-absolutas
description: un script de corrida que hace cd a frontend/ debe soltar el turno con la ruta absoluta de turno.py; con la relativa no lo suelta
metadata:
  type: feedback
---

En un script que toma el turno y luego hace `cd frontend`, el `trap ... soltar` con `backend/scripts/turno.py` relativo falla ("can't open file") y el turno queda tomado.

**Why:** la primera corrida de P-5-6 terminó con el turno retenido y otros equipos esperando; se soltó a mano.

**How to apply:** ruta absoluta de `turno.py` en `tomar` y en `soltar`, y mirar `turno.py estado` al terminar cada corrida.

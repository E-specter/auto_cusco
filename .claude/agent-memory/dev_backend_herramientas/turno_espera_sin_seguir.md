---
name: turno-espera-sin-seguir
description: un bucle de espera del turno de maquina no debe dejar correr pytest si nunca lo tomo
metadata:
  type: feedback
---

Al esperar el turno con un bucle (`for ... tomar && break; sleep`), correr pytest solo si `tomar` tuvo exito: guardar un indicador (`ok=1`) y, si se agoto, imprimir "SIN TURNO" y no correr.

**Why:** un bucle que sale por agotarse y sigue con la corrida deja pytest sin turno (paso en T-HI-B11; el `soltar` posterior lo delato con "El turno es de otro").

**How to apply:** esperas largas (hay Playwright/Vitest de otros agentes): `if tomar; then ok=1; break; fi`, y la corrida dentro de `if [ $ok = 1 ]`.

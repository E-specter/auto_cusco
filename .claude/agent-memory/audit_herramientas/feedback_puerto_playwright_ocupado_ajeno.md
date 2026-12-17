---
name: puerto-playwright-ocupado-ajeno
description: Si PLAYWRIGHT_PUERTO ya escucha un proceso ajeno, la corrida aborta con "is already used" antes de correr nada; elegir un puerto libre y no matar lo ajeno
metadata:
  type: feedback
---

Con `PLAYWRIGHT_PUERTO=4343`, la corrida falló al arrancar con «http://localhost:4343 is already used», sin ejecutar ninguna prueba. El proceso que lo ocupaba no era mío (`Get-NetTCPConnection -LocalPort 4343 -State Listen`).

**Why:** el puerto es compartido por la máquina, y otro agente o sesión puede tener un `preview` vivo. Matar ese proceso sería tocar algo que no lancé.

**How to apply:** antes de tomar el turno, mira el puerto con `Get-NetTCPConnection` y elige uno libre (4344, 4345…). Usa un puerto distinto por copia de trabajo. Si la corrida reporta «already used», es ajena al cambio: cambia de puerto y dilo en el informe, no la relances en el mismo puerto.

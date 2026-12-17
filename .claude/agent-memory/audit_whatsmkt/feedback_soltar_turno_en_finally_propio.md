---
name: soltar-turno-en-finally-propio
description: En un script que toma turno y restaura una copia, el soltar va en su propio finally; si la restauración lanza error antes, el turno queda tomado (T-WM-F6 fase 2)
metadata:
  type: feedback
---

Al correr mutantes con turno, el `soltar` no puede ir después de la restauración dentro del mismo `finally`: si la restauración lanza (una ruta mal armada, un archivo bloqueado), el `soltar` no se ejecuta y el turno queda tomado por el auditor.

**Why:** en T-WM-F6 fase 2, `restaurar()` comparaba contra `WT/{rel}` sin el prefijo `frontend/`. El `FileNotFoundError` cayó dentro del `finally`, antes del `soltar`, y el turno de `audit_whatsmkt` quedó tomado hasta soltarlo a mano. El script murió en M1 y el resto de mutantes no corrió.

**How to apply:** en cada rotura, `try: restaurar ... finally: soltar_turno()` anidados, para que el soltar siempre corra aunque la restauración falle. Y antes de relanzar un script que falló, mirar `turno.py estado` y soltar si el turno es nuestro. Relacionado con [[mutar-con-script-y-restaurar]] y [[turno-encadenado-sin-exit]].

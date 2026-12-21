---
name: turno-trap-antes-de-salir
description: Un lote de turno que sale antes de fijar su trap deja el turno tomado; comprobar el turno con la salida de tomar, no con el texto de estado
metadata:
  type: feedback
---

En un lote que toma turno y luego muta archivos, fijar el `trap ... EXIT` (restaurar y soltar) antes de cualquier `exit`.

**Why:** en T-HI-F23 r2 el lote salió tras un `tomar` concedido porque el `grep` del `estado` no coincidió con la frase («Turno de audit_herramientas (...)»). Como el trap no estaba puesto, el turno quedó tomado por mí y hubo que soltarlo a mano.

**How to apply:** el `tomar` ya dice si lo concedió; usar su código de salida como condición. Poner el trap justo después de tomar y antes de copiar o mutar. Antes de relanzar, mirar `turno.py estado` y los hashes de los archivos.

---
name: turno-bucle-no-ejecutar-al-agotar
description: Un bucle de reintento de `tomar` con `break` al agotar los intentos sigue con la corrida y corre SIN turno; usar una bandera TOMADO y ejecutar solo si vale 1 (T-WM-F5 ronda 2)
metadata:
  type: feedback
---

Regla: en un reintento de turno, la corrida va dentro de `if [ "$TOMADO" = "1" ]`. Nunca tras un `break` por agotamiento, ni con `&&` después de un bucle que puede salir sin turno.

**Why:** en la ronda 2 escribí `until tomar; do ...; break si 60 intentos; done; aplicar && correr`. Al agotarse el bucle, la mutación se aplicaba y Playwright corría sin turno. Lo paré con TaskStop antes de que llegara a ejecutarse; si el turno hubiera quedado libre a mitad del agotamiento, habría corrido sin el turno.

**How to apply:** patrón fijo: `TOMADO=0; for i in $(seq 1 80); do if tomar; then TOMADO=1; break; fi; sleep 30; done; if [ "$TOMADO" = "1" ]; then ... soltar; else echo "SIN TURNO"; fi`. Soltar siempre dentro del bloque. Relacionado: [[feedback_turno_encadenado_sin_exit]].

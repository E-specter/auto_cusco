---
name: feedback_log_vacio_mientras_espera_turno
description: con_turno.sh no escribe nada en su log mientras espera el turno; un log de 0 bytes no es una corrida muerta
metadata:
  type: feedback
---

Un log de `con_turno.sh` queda vacío mientras la corrida espera el turno de máquina: Playwright solo escribe cuando arranca. En la fase 2 de T-UX-2 la regresión t2 tuvo 0 bytes varios minutos, y las mutaciones que la seguían en la cola pasaron antes.

**Why:** el script hace `tomar` en bucle (20 s entre intentos) y redirige la salida al log de la corrida; nada se imprime hasta que la corrida arranca. Confundir ese silencio con un fallo lleva a relanzar y a duplicar la cola.

**How to apply:** antes de relanzar, mirar la tarea de fondo (`tasks/<id>.output`) o `turno.py estado`. Si el turno lo tiene otro agente, la corrida sigue en cola. El orden de la cola no es el de lanzamiento: lo que se lanzó después puede salir antes.

---
name: esperas-monitor-y-ping
description: Un Monitor con until-loop vuelve al instante y reinyecta cada evento como notificación; para esperar una corrida larga, un bucle de Bash con `ping -n 61 127.0.0.1` y un tope de tiempo
metadata:
  type: feedback
---

En T-NUC-M1, `Monitor` con `until grep -q ...; do sleep 30; done` devolvía «Monitor started» de inmediato y después llenaba el contexto con una notificación por cada evento (y por cada monitor viejo que terminaba). Esperar así no bloquea.

**Why:** el Monitor no bloquea la sesión: solo notifica. Las notificaciones repetidas gastan contexto sin avanzar.

**How to apply:** para esperar un archivo de estado (`lote.log`, `final.rc`), usar Bash en primer plano con un bucle acotado: `for i in $(seq 1 9); do [ -f <rc> ] && break; ping -n 61 127.0.0.1 >/dev/null; done` con `timeout` de 600000 ms. `sleep` suelto en primer plano está bloqueado; `ping` como espera funcionó. Para una corrida larga en segundo plano, usar `run_in_background` y esperar su notificación de salida, sin monitores encadenados.

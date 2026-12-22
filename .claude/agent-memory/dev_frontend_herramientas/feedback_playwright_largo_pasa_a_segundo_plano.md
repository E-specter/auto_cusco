---
name: playwright-largo-pasa-a-segundo-plano
description: Un comando de más de 180 s pasa solo a segundo plano; esperar con un for de menos de 180 s, no con until
metadata:
  type: feedback
---

Las tandas de Playwright de más de 180 s pasan solas a segundo plano aunque se pida primer plano; un `until` que espera su salida también.

**Por qué:** con `until` quedan dos tareas de fondo y avisos duplicados.

**Cómo aplicar:** esperar con `for i in $(seq 1 17); do grep -q soltado "$F" && break; sleep 10; done; cat "$F"`, con timeout 179000, y repetir.

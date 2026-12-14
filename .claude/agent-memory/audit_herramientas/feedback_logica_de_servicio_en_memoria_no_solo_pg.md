---
name: logica-de-servicio-en-memoria-no-solo-pg
description: Al separar pruebas sin base y @postgres, la lógica del servicio (reglas, orden de llamadas, bloqueos) va también sin base sobre el repositorio en memoria; @postgres queda para el SQL
metadata:
  type: feedback
---

Cuando un corte pone casi todas sus pruebas de aceptación bajo `@postgres`, la lógica del servicio (vigencia, bloqueos, qué se llama y en qué orden) queda sin ninguna prueba que corra en un worktree sin base. Hay que cubrir la lógica sobre el repositorio en memoria y dejar en `@postgres` solo lo que depende del SQL.

**Why:** en T-NUC-F7 los criterios de V-13 (13 a 18) y de V-3 por parte estaban todos en `@postgres`. Las pruebas sin base (21) no tocaban V-13 ni la vigencia por parte, así que las mutaciones sobre `asignar_vigente` y sobre el id vigente por parte no tenían ninguna prueba sin base que las atrapara. Solo se cubrieron agregando cinco pruebas en memoria (la primera de una parte, el 409, la propia parte, fijar sin tocar la otra, bloqueo que se limpia).

**How to apply:** al encargar o auditar un corte, por cada regla del servicio preguntar: ¿hay una prueba sin base que falle si se rompe? Si la respuesta es no, agregarla sobre el repositorio en memoria. Al mutar, el resultado esperado de cada mutación del servicio debe verse en una prueba sin base; las que solo afectan al SQL se anotan para leader_architec.

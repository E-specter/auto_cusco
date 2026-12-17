---
name: muerte-por-el-motivo-y-orden-de-aserciones
description: Una mutación «matada» puede morir por una aserción anterior y no por la que se añadió para ella: al agregar una aserción que debe explicar una mutación, ponerla antes que la que también la mataría, y leer el mensaje del fallo
metadata:
  type: feedback
---

En T-HI-F22 (fase 4), para que M33 (aviso vacío con `display: none`) muriera por una razón explícita, añadí una aserción `display !== 'none'`. Pero la aserción de altura (`boundingBox()?.height` igual a 0) iba antes y ya fallaba con `boundingBox` nulo, así que la nueva nunca se ejecutaba. La mutación seguía «matada», pero por otra razón. El harness solo lista títulos de prueba, no el mensaje del fallo, y eso lo ocultó.

**Why:** en una prueba con varias aserciones en secuencia, la primera que falla corta. Una aserción añadida después de otra que cae con la misma mutación es código muerto para esa mutación, aunque la prueba siga en rojo.

**How to apply:**
- Al añadir una aserción pensada para una mutación concreta, ponerla antes de las que también fallarían con ella, y confirmar que se ejecuta mirando el mensaje del fallo (`error-context` o el log), no solo el título.
- Tras cada mutación nueva, leer el mensaje de la aserción que falló. Si el motivo no es el que la mutación debe disparar, la prueba la mata por accidente.
- Relacionado: [[feedback_mutacion_linea_base_roja_no_cuenta]] (la muerte debe venir de un criterio que estaba verde) y [[feedback_como_hoy_quitar_el_elemento]].

Segundo caso, T-HI-B10 (fase 2, frontend): la mutación M6 (aviso del 409 siempre visible con `role="alert"`) moría en «el aviso se va», que cae antes, y la aserción «dos `role="alert"` visibles» nunca corría. Al poner primero `[role="alert"]:visible` con `toHaveCount(1)`, el fallo pasó a `Expected: 1, Received: 2`: la muerte correcta.

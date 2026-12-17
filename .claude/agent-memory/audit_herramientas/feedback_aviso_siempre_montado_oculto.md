---
name: aviso-siempre-montado-oculto
description: Un aviso que el componente deja siempre en el DOM con hidden: su ausencia se afirma con toBeHidden, y los selectores de otros avisos se acotan por el contenedor; toHaveCount(0) falla con el oculto presente
metadata:
  type: feedback
---

Un componente de aviso que se monta siempre y se muestra solo con `montarAvisoVolver` (`AvisoVolver.astro`, `hidden` hasta tener un `volver` válido) está en el DOM aunque no se vea. Dos consecuencias en T-HI-F28:

- «No muestra el aviso» se afirma con `toBeHidden()`, no con `toHaveCount(0)`. `toHaveCount(0)` falla con el oculto presente, y `toBeHidden()` pasa si no existe o si está oculto.
- Un selector genérico de otra prueba (`.notice--info`, en `hi-f27-contacto-aceptacion.spec.ts`) empieza a casar el aviso oculto: strict mode o un conteo que sale de más. Se acota por el contenedor real (`[data-aviso] .notice--info`), sin debilitar lo que la prueba mira.

**Why:** en T-HI-F28 el coordinator fijó la decisión (el aviso va siempre en el DOM, oculto). Las pruebas con `toHaveCount(0)` se cambiaron a `toBeHidden()` antes de correrlas, así que no se vio el fallo en vivo; por lógica, `toHaveCount(0)` falla con el elemento presente aunque esté oculto.

**How to apply:** al añadir un componente que se monta oculto, buscar las pruebas viejas que cuentan ese selector (`grep` del `class` o del `data-`) y revisar cada `toHaveCount(0)`. La espera de la respuesta antes de afirmar la ausencia sigue siendo [[feedback_ausencia_espera_la_respuesta]].

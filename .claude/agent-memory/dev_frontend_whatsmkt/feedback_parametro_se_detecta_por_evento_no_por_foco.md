---
name: parametro-se-detecta-por-evento-no-por-foco
description: En el editor común, distinguir «escribir un parámetro» de «agregar una función» por el evento input/change del campo, no por document.activeElement
metadata:
  type: feedback
---

Para avisar un parámetro «al salir de su campo» hay que marcar la edición con un escucha en captura de `input`/`change` sobre `[data-control-parametro]` (y quitar la marca en un escucha de burbuja), no mirar si el foco está en un campo de parámetro.

**Why:** al agregar una función el editor enfoca el campo del parámetro nuevo ANTES de emitir el cambio (`cambiarCadena`), así que mirar `document.activeElement` trata «agregar función» como si fuera escribir un parámetro y retrasa su aviso hasta salir del campo. Lo atrapó una e2e propia.

**How to apply:** el aviso de un cambio de funciones va al instante; el de un parámetro espera al `focusout` y se decide con `setTimeout(0)` mirando dónde quedó el foco (un repintado del panel puede disparar `focusout`). Al montar/remontar el editor, `controlador` sigue siendo el viejo: usar una marca `montado` y no `controlador === undefined` para ignorar lo que emite al montar.

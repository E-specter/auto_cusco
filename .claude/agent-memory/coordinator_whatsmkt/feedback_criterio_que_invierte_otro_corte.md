---
name: criterio-que-invierte-otro-corte
description: si un criterio nuevo cambia un comportamiento que fijó una prueba de aceptación de un corte anterior, nombrarla en el corte y asignarla al audit
metadata:
  type: feedback
---

Cuando un criterio del corte cambia un comportamiento que ya fija una prueba `*-aceptacion*` de otro corte, el corte nombra esa prueba y dice que la actualiza el audit (son sus archivos), en la fase 2.

**Why:** en T-WM-F6 el criterio 14 (la píldora sin definición conserva «Teléfono») invertía dos aserciones de F5 en `whatsmkt-guardado-aceptacion` y `whatsmkt-macros-editor-aceptacion`. El dev no puede tocarlas y las dejó fallando; costó una ronda de aclaración.

**How to apply:** al escribir el corte, grep en `frontend/e2e/*-aceptacion*` del comportamiento que cambia, y lista las pruebas afectadas en «Reparto» para el audit.

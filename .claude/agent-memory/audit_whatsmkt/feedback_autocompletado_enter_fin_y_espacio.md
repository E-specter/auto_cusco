---
name: autocompletado-enter-fin-y-espacio
description: Al insertar una variable con [@...: Enter elige la primera opción (a menudo una macro del archivo), el clic cae en el centro del tramo y insertarAlFinal escribe un espacio (T-WM-F5 grupo B)
metadata:
  type: feedback
---

Para insertar una variable en el editor de WhatsMKT, `[@busqueda` abre una lista donde las macros del archivo que contienen la búsqueda van antes que la variable («MACRO1 · Nombres del titular» antes que «Titular»). Enter elige la primera, no la que buscas.

Tres trampas que juntas dieron fallos falsos:
- `locator.click()` sobre un tramo cae en su centro: el cursor queda a mitad del texto. Tras el clic, `keyboard.press('End')`.
- `[@busqueda` deja un espacio antes de la píldora: un texto «Hola » más una variable mide «Hola  [$MACRO5$]», con dos espacios. Las expectativas de largo deben contar ese espacio.
- Las opciones de la lista llevan texto extra en el nombre accesible (el valor de ejemplo), así que `exact` no sirve. Elegir por el prefijo, con `new RegExp('^' + texto)` y el comentario con ejemplo que exige el hook.

**Why:** el primer `Titular` insertado fue «Nombres del titular» por el orden de la lista; el largo de «Tel: » salió como «Tel [$MACRO5$]: » por el clic al centro. Son fallos de la prueba, no del dev.

**How to apply:** en insertarAlFinal, clic + End + escribir; elegir la opción por prefijo; contar el espacio en los largos.

---
name: falsa-completa-filas-y-corchete-no-abre-panel
description: La API falsa de mensajes de WhatsMKT completa la fila de ejemplo con las columnas que le faltan; el buscador con `[@` no abre el panel de la píldora, el botón «Insertar variable» sí
metadata:
  type: project
---

`e2e/api-falsa-whatsmkt-mensajes.ts` (`filaCompleta`) rellena cada fila de la previsualización con el valor de ejemplo del catálogo para las columnas que `estado.filas` no cubre (una compuesta o una recién guardada); sin eso la vista previa muestra `[$MACRO3$]` tal cual.

**Why:** los specs de B-12 y las capturas con más de dos columnas veían el marcador y no el valor de la fila.

**How to apply:** si un spec necesita un valor propio, ponlo en `mensajes.filas`; lo que ya cubre la fila no se toca. Y al probar el panel de una píldora insertada con `[@`, hay que hacerle clic: solo el botón «Insertar variable» la deja con el panel abierto (y, en una compuesta, con el foco en su enlace).

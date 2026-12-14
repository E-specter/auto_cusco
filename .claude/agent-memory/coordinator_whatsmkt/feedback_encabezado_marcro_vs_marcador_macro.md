---
name: encabezado-marcro-vs-marcador-macro
description: En WhatsMKT el encabezado por defecto de una macro es [$MARCROn$] (errata a propósito) y el marcador del mensaje es [$MACROn$]; revisar que la regla de interfaz y las APIs falsas no los mezclen
metadata:
  type: feedback
---

El encabezado de columna por defecto es `[$MARCRO{n}$]` (`ENCABEZADO_MACRO`, RF-WM-11, S-WM-5), y el marcador del texto es `[$MACROn$]` (RF-WM-17). Son dos cosas distintas.

**Why:** en T-WM-F12 (2026-12-13), el §14 de la interfaz y la API falsa del frontend usaron `[$MACRO3$]` como encabezado, mientras que el backend da `[$MARCRO3$]`. Lo detectó el audit al final, y quedó como reserva del corte.

**How to apply:** en un corte que toque encabezados de macro, el criterio nombra la constante, y antes de lanzar al frontend se cruza la regla de interfaz con `ENCABEZADO_MACRO`.

---
name: calamine-float-celdas-enteras
description: El lector de hojas (python-calamine) entrega float para una celda numerica entera, aunque se escriba como entero; verificado con un xlsx sintetico de openpyxl
metadata:
  type: project
---

`LectorCalamine().leer_hoja` devuelve `1234567.0` (float) para una celda numerica escrita como entero con openpyxl, y tambien para la escrita como `1234567.0`. Comprobado el 2026-12-16 en T-NUC-B4 con datos sinteticos. No se probo con xlsb, que es el formato real de las sabanas.

**Why:** el corte T-NUC-B4 da por hecho que un documento de 7 digitos llega como float. Sin mirar el lector real, la premisa podia venir solo de un doble.

**How to apply:** para una prueba de ingesta que reproduzca el float real, basta una celda entera en el xlsx sintetico y pasar por el lector real. Con el lector falso `LectorPorContenido` el float se pasa directo en `FilaCruda`, y eso tambien reproduce el caso. Comprobar primero con el lector real si la premisa importa para el criterio.

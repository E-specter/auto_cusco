---
name: parametros-de-codigos-whatsmkt
description: Al revisar o encargar un código whatsmkt.codigo.* con parámetros, comprobar que el helper que lo pinta llena TODOS sus {placeholders}
metadata:
  type: feedback
---

Un código del módulo con parámetros (`{ancho}`, `{alto}`, `{peso}`...) puede pasar por un helper genérico que solo llena algunos: `t()` deja el `{placeholder}` literal si falta el parámetro, y ninguna prueba lo atrapa si la spec no ejercita ese código por esa ruta.

**Why:** en la auditoría de completitud del 2026-12-10 se halló que `textoDeErrorAdjunto` (lib/whatsmkt.ts) solo pasa peso, maximo y tipo, así que `foto_medidas` al «Subir una foto» desde la campaña sale con «{ancho} × {alto}». El §11 de whatsmkt-interfaz.md pedía «la foto con sus tres errores» y ninguna spec lo cubría.

**How to apply:** en cada corte que sume o mueva un código con parámetros, el criterio de aceptación nombra el código, la pantalla y la ruta (subida, crear, previsualización), y el audit prueba el texto final sin llaves. Al auditar, cruzar los parámetros de la clave i18n con lo que pasa el helper.

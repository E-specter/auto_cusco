---
name: select-por-opcion-en-idioma
description: En WhatsMKT el label de un select cambia con el idioma; para elegir una opcion en es y en en, ubicar el select por la opcion que contiene (T-WM-F12)
metadata:
  type: feedback

---

`page.getByLabel('Selección guardada').selectOption(...)` funciona en español y agota el tiempo en inglés, porque la etiqueta se traduce.

**Why:** la prueba de inglés de T-WM-F12 esperó 30 s en `selectOption` y el fallo parecía de la pantalla. Era el texto del label.

**How to apply:** en una prueba que cambie de idioma, elegir el select por su contenido: `page.locator('select', { has: page.locator('option', { hasText: '<texto de la opción>' }) })`. Así la prueba no depende de la traducción del label.

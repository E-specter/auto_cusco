---
name: nombre-accesible-segmented-y-boton-lote
description: En WhatsMKT el selector de cargas es un group con nombre accesible y «Ver solo la campaña N» es un botón con ese nombre; localizarlos por rol, no por texto (T-WM-F13 r3)
metadata:
  type: feedback
---

El `.segmented` «Cargas de la campaña» se encuentra con `getByRole('group', { name, exact: true })`, y el enlace del número de lote con `getByRole('button', { name: 'Ver solo la campaña 12', exact: true })`. Con `getByText` no aparecen: el texto visible es solo «12» o las etiquetas de cada opción.

**Why:** dos pruebas de la aceptación r3 fallaron por el localizador, no por el texto. El snapshot de `test-results/*/error-context.md` mostró `group "Cargas de la campaña"` y `button "Ver solo la campaña 12": "12"`.

**How to apply:** antes de culpar a un texto, mirar el snapshot del error-context: el nombre accesible es lo que cuenta en pantallas con `.segmented`, columnas de número y botones de solo número.

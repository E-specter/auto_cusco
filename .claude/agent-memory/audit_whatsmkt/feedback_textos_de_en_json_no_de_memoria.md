---
name: textos-de-en-json-no-de-memoria
description: Copiar los textos esperados de en.json/es.json, no escribirlos de memoria; un titulo de seccion en ingles fallo por «for» en vez de «of» (T-WM-B17)
metadata:
  type: feedback
---

En la spec de contacto escribi de memoria el nombre de la seccion en ingles («Message for each segment»). `en.json` dice «Message of each segment» (`whatsmkt.configuracion.mensajesSegmento`). Dos pruebas fallaron por mi error, no por el codigo.

**Why:** la region se busca por nombre accesible exacto; un error de una palabra la deja sin encontrar y la falla parece de la pantalla.

**How to apply:** al escribir una aserción de texto en `TEXTOS` de una spec, leer la clave en `src/i18n/en.json` o `es.json` y copiar el valor. Si falla el nombre accesible, mirar primero el DOM del `error-context.md` (`test-results/`) antes de culpar a la pantalla.

Tambien: al editar archivos CRLF con Python, cambiar solo subcadenas de una linea; un docstring partido con `\r\n` no casa con un texto de una linea y el `assert` de conteo lo frena (sin escribir nada).

---
name: hook-ts-patterns-en-specs-nuevos
description: El hook ts-patterns revisa solo los .ts que escribo con Write/Edit (no los que parcheo con Python); un spec nuevo va con constantes, forEach y sin regex desde el primer borrador
metadata:
  type: feedback
---

Un spec o helper nuevo de `frontend/e2e/` escrito con Write dispara el hook y vuelve con bloqueo: cada número distinto de 0 y 1 (también `nth(2)`, anchos, ids, y los de un objeto a nivel de módulo como `{ width: 1280 }`), bucles `for`, regex sin comentario con ejemplo, y parámetros mutados (`segmento.texto_guardado_id = ...` dentro de un `forEach`).

**Why:** en T-WM-F13 `whatsmkt-lote-unido.spec.ts` tardó tres escrituras: primero los números, luego los anchos dentro de un objeto.

**How to apply:** constantes con nombre (`const ESCRITORIO = 1280; const TAMANO = { width: ESCRITORIO, ... }`), `.forEach` para registrar tests, `allTextContents()` + `filter` en vez de `hasText: /^x$/`, y `api.segmentos = api.segmentos.map(...)` en vez de mutar el parámetro. Los parches a archivos existentes con el script Python de CRLF no pasan por el hook, pero el archivo nuevo sí. Un script desechable (capturas) puede quedar con avisos si se borra antes de entregar.

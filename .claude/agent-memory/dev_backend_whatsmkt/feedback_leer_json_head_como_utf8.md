---
name: leer-json-head-como-utf8
description: al diffear openapi.json contra HEAD, leer el JSON de HEAD desde un archivo en utf-8; por pipe sale cp1252 y inventa cambios
metadata:
  type: feedback
---

`git show HEAD:contratos/openapi.json` por pipe en Windows se decodifica en cp1252 y el diff de esquemas muestra cambios falsos. Guardarlo a archivo y leer con `encoding="utf-8"`.

**Why:** en B11 parecia que habian cambiado muchos esquemas; solo cambio `CodigoWhatsmkt`.
**How to apply:** comparar `components.schemas` por nombre desde dos archivos utf-8.

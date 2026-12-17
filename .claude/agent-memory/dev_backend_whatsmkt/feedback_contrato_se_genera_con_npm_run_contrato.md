---
name: contrato-se-genera-con-npm-run-contrato
description: contrato-api.d.ts se regenera con `npm run contrato`; `npm run tipos` solo comprueba tsc y lista lo que rompe en la pantalla
metadata:
  type: feedback
---

Al quitar un campo del API, `exportar_openapi.py` actualiza openapi.json y `npm run contrato` (en frontend/) escribe `contrato-api.d.ts`. `npm run tipos` es solo `astro sync` y `tsc`: no genera nada, pero su lista de errores dice que archivos del frontend (e2e, scripts, tests) tiene que ajustar el dev de frontend.

**Why:** en T-WM-B17 el encargo decia «npm run tipos» para regenerar; generar es `contrato`.
**How to apply:** correr `contrato` y luego `tipos`, y poner en el informe los archivos del frontend que quedan en rojo. Un worktree nuevo no trae node_modules: junctions con `New-Item -ItemType Junction` a `frontend/node_modules` y `frontend/herramientas/contrato/node_modules` del repo principal.

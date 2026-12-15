---
name: codigo-nuevo-cambia-contrato
description: Un código nuevo en CodigoWhatsmkt cambia contratos/openapi.json (sale como enum) y pide npm run tipos, aunque no cambie ningún endpoint
metadata:
  type: feedback
---

Sumar un valor a `CodigoWhatsmkt` cambia el contrato: el enum sale en `contratos/openapi.json`, así que `test_contrato_openapi` falla hasta regenerarlo, y el frontend necesita `npm run tipos`. Además, `test_codigos_whatsmkt` exige la clave `whatsmkt.codigo.<codigo>` en es/en.json, que escribe leader_designer.

**Why:** en T-WM-B10 el corte decía «no cambia el contrato» y le costó una vuelta al dev.

**How to apply:** en todo corte que sume un código, el corte pide regenerar `openapi.json`, avisa al leader de `npm run tipos` y pide la clave i18n a leader_designer antes de lanzar al dev.

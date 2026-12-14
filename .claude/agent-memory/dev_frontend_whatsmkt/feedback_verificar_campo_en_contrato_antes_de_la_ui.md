---
name: verificar-campo-en-contrato-antes-de-la-ui
description: Antes de implementar una columna o un hint que depende de un campo de la API, grep del campo en contrato-api.d.ts; el encargo puede decir que existe y no estar
metadata:
  type: feedback
---

En T-WM-F13 el encargo decía «las exclusiones traen el `segmento` de su producto», pero `ExclusionWhatsmktRespuesta` (previsualización y detalle) no lo tenía en `contrato-api.d.ts` ni en la API. La columna «Segmento» quedó hecha contra un campo opcional y la API falsa lo inventó, y hubo que pedir el campo al backend en el informe.

**Why:** una columna que lee un campo ausente muestra guiones en producción, y la API falsa tipada con intersección lo oculta (tsc pasa).

**How to apply:** al empezar un corte, `grep` de cada campo nuevo del encargo en `frontend/src/lib/contrato-api.d.ts` (y en el `BaseModel` de `backend/app/api/`). Si falta, decirlo en el informe como bloqueo; no darlo por entregado aunque la spec con la API falsa pase.

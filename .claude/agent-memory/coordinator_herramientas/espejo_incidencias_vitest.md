---
name: espejo-incidencias-vitest
description: el espejo de codigos de incidencia contra es/en.json es Vitest (i18n-incidencias.test.ts), no test_codigos_incidencia.py; y un campo nuevo de respuesta queda requerido en contrato-api.d.ts
metadata:
  type: feedback
---

Al sumar un codigo de incidencia, `backend/tests/test_codigos_incidencia.py` solo compara el catalogo con lo emitido; la clave `incidencia.<codigo>` de es/en.json la revisa `frontend/tests/nucleo/i18n-incidencias.test.ts` (Vitest).

**Why:** en T-NUC-F6 el dev de backend esperaba un rojo del pytest que nunca llego.

**How to apply:** en el plan del dev de frontend, pedir esa prueba Vitest. Ademas, un campo `X | None = None` en un `ModeloRespuesta` sale requerido en `contrato-api.d.ts`: avisar que las fixtures e2e (o `api-falsa.ts`) deben traerlo.

---
name: codigo-nuevo-sin-tocar-frontend
description: Un valor nuevo de CodigoTexto exige su texto es/en en dos espejos; en un corte solo de backend, el código nuevo va en codigo_contexto
metadata:
  type: feedback
---

Cada valor de `CodigoTexto` pide su clave en `es.json` y `en.json`: lo exigen `test_i18n_texto_enriquecido.py` y el espejo de Vitest. En un corte que no puede tocar `frontend/`, el código nuevo va en `codigo_contexto`, con `codigo: definicion_invalida`.

**Why:** en T-HI-B15 el encargo pedía códigos nuevos y a la vez prohibía `frontend/`. leader_architec aprobó esta salida el 2026-12-22.

**How to apply:** al fijar la interfaz de un corte de backend, decidir dónde va cada código antes de lanzar, y anotar qué corte de pantalla trae los textos. Relacionado: [[espejo-incidencias-vitest]].

---
name: contexto-mensaje-rompe-fixture-frontend
description: cambiar el contexto whatsmkt.mensaje exige regenerar frontend/e2e/datos/catalogo-whatsmkt-mensaje.json y avisar a F5; y quitar claves i18n sobrantes
metadata:
  type: feedback
---

Un cambio de forma en `contexto_mensaje_texto` (funciones, variables, `clave_alcance`) rompe `test_whatsmkt_catalogo_fixture_frontend`: se regenera el JSON con `regenerar()`. El Vitest `whatsmkt-mensaje-catalogo-real.test.ts` y `api-falsa-whatsmkt-mensajes.ts` siguen con la forma vieja: avisar al coordinador para F5.

**Why:** B11 paso el contexto a admite_funciones=True y quito `clave_alcance`; `test_i18n_texto_enriquecido` ademas exigio quitar la clave `textoEnriquecido.alcance.whatsmkt.mensaje` de es/en.
**How to apply:** tras tocar un contexto de texto, correr la suite completa y buscar con grep la clave de alcance en frontend/.

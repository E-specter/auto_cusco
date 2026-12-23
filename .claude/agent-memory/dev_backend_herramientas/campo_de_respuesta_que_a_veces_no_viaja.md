---
name: campo-de-respuesta-que-a-veces-no-viaja
description: Campo nuevo de respuesta que viaja solo a veces - usar tipo opcional con defecto None (no true/false) y sumarlo a la lista del test de contrato
metadata:
  type: feedback
---

Un campo de respuesta con `exclude_if` se declara `X | None = Field(default=None, exclude_if=...)`, con `json_schema_serialization_defaults_required=False` en el modelo, y se suma a `OPCIONALES_PORQUE_A_VECES_NO_VIENEN` en `backend/tests/test_contrato_openapi.py`.

**Why:** en T-HI-B15, un `bool` con defecto `True`/`False` salio obligatorio en `contrato-api.d.ts` (openapi-typescript) y `npm run tipos` fallo en fixtures del frontend que el corte no podia tocar. Y sin la entrada en la lista, falla `test_todo_campo_de_una_respuesta_es_obligatorio`.

**How to apply:** cada vez que una respuesta suma una clave que solo viaja a veces; correr `npm run tipos` despues de regenerar el contrato.

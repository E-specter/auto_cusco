---
name: fastapi-form-vacio-es-ausente
description: Un campo Form opcional con cadena vacia llega como ausente (default); si "" debe ser 422, leer request.form()
metadata:
  type: feedback
---

En FastAPI, `x: str | None = Form(default=None)` toma `x=""` del multipart como AUSENTE y entrega el default.

**Why:** en T-NUC-F7 la `parte` vacia debia ser 422 y no «Completa»; la prueba con `parte=""` dio 202.
**How to apply:** si el vacio debe rechazarse, en el handler comprobar `"campo" in await request.form()` cuando el valor llego None y lanzar `RequestValidationError([...])` (Starlette cachea el form). En un modelo JSON, `StringConstraints(min_length=1)` si funciona.

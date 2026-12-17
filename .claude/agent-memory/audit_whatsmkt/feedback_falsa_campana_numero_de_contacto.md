---
name: falsa-campana-numero-de-contacto
description: La falsa de campaña de WhatsMKT toma el número compartido de GET /contacto (null por defecto); una prueba que espera enlace con número debe fijar api.contacto (W-1 fase 2)
metadata:
  type: feedback
---

Desde W-1, `frontend/e2e/api-falsa-whatsmkt-campana.ts` ya no inventa el número del enlace (`https://wa.me/+51900000123`): lee el número compartido de `GET /contacto` (null de base) y arma el enlace con `enlaceDe(numero)`. Sin número, la muestra deja `[whatsapp]` sin sustituir y «Crear» queda apagado con el aviso `sin_whatsapp`.

**Why:** el corte exige que haga falta un número para crear con el enlace; la falsa vieja daba uno por hecho y las pruebas antiguas lo heredaban.

**How to apply:** en una prueba e2e que espere el enlace o que pueda crear con un mensaje que lleva `[whatsapp]`, fijar `api.contacto = { whatsapp: '900000123' }` en el escenario (como hace `apiConfigurada()` en `whatsmkt-macros-archivo-aceptacion.spec.ts`), o un número propio en el formulario. Al ver `[whatsapp]` en la muestra o «Crear» apagado en una prueba antigua, mirar primero esto.

Relacionado: [[feedback_definicion_del_viaje_y_falsas]].

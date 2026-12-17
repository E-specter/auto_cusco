---
name: fake-con-regla-nueva-rompe-specs-viejos
description: si la falsa e2e gana una regla del backend (sin_whatsapp sin número), todos los specs que crean lote necesitan el dato; buscarlos con grep de montarCampanaWhatsmkt
metadata:
  type: feedback
---

Al hacer que la falsa de la campaña responda `sin_whatsapp` cuando no hay número, 5 specs viejos (campana, crear, lote-unido, macros-archivo, ir-volver, accesibilidad) dejaron de poder crear.

**Why:** la falsa fiel al backend bloquea «Crear»; los specs no ponían `contacto.whatsapp`.
**How to apply:** tras tocar la falsa, correr TODOS los specs de `grep -l montarCampanaWhatsmkt e2e/*.ts`, no solo los tres del encargo. Si un `beforeEach` compartido sirve a una pantalla que necesita contacto vacío (configuración), no lo cambies: añade `page.route('**/api/contacto', ...)` solo en los tests de campaña. La falsa de la campaña se entera del contacto con `page.on('response')` sobre `GET /contacto`, porque no ve el estado de la otra falsa.

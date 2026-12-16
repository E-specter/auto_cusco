---
name: largo-guardado-literal-whatsapp
description: largoGuardado cuenta un «[whatsapp]» escrito a mano en un tramo de texto como 26, igual que el backend; la prueba del audit lo esperaba como 10
metadata:
  type: project
---

`largoGuardado` termina en `largoDelMensaje(texto)`, que cuenta cada `[whatsapp]` del texto como el enlace (26), también el escrito a mano en un nodo de texto. Es lo que hace `largo_del_mensaje` del backend (`mensaje.py`). La prueba `whatsmkt-largo-guardado-aceptacion.test.ts` del audit (2026-12-15) espera 10 para ese caso y falla.

**Why:** el texto guardado con `[whatsapp]` literal se reemplaza por el enlace al enviarse, así que mide 26 contra el tope; el contador no debe decir menos que el backend.

**How to apply:** si el audit reclama, no cambiar `largoGuardado` para que dé 10; el coordinator decide si se ajusta la prueba. Verificar contra `largo_del_mensaje` antes de tocar nada.

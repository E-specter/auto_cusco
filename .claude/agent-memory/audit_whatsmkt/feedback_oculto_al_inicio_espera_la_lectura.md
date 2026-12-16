---
name: oculto-al-inicio-espera-la-lectura
description: Un bloque que empieza oculto cumple toBeHidden antes de su primera lectura; para probar «no se muestra tras un fallo», esperar el contador de lecturas antes (T-WM-F6 fase 1)
metadata:
  type: feedback
---

Un bloque que nace con `hidden` cumple `toBeHidden()` en el primer instante, antes de que llegue su `GET`. Una aserción negativa así no prueba nada: pasa aunque el bloque nunca se muestre o se muestre mal.

**Why:** en T-WM-F6 el criterio 11 (el `GET` responde 500 o no llega) y el criterio 6 (sin definición, la página no pide el `GET`) se habrían cumplido en vacío. La falsa cuenta las lecturas para tener algo que esperar.

**How to apply:** en criterios «no se muestra si falla X»: primero `expect.poll(() => contador).toBeGreaterThan(0)` (o, si el criterio es «no se pide», esperar `networkidle`), luego `toBeHidden()` y `toHaveCount(0)` sobre el texto que no debe existir. Contar las lecturas en el propio fake antes de responder, para que un fallo también cuente. Ver [[feedback_negativa_espera_red_antes_de_contar]] y [[feedback_aviso_oculto_to_be_hidden]].

---
name: aviso-sin-compatibles-gana-al-tipo
description: En un parámetro con variable guardada, el aviso depende de si hay compatibles del tipo pedido; sin compatibles dice «No hay variables de tipo…» aunque la guardada exista
metadata:
  type: feedback
---

Regla §2.6 de motor-texto-enriquecido-interfaz.md: sin ninguna variable compatible, el aviso es «No hay variables de tipo {tipoPedido}. Usa un valor fijo.», aunque haya una variable guardada de otro tipo. El aviso «Este valor pide una variable de tipo…» solo sale cuando hay al menos una compatible en el catálogo.

**Why:** en T-HI-F26 escribí el caso «tipo pedido sin clave» esperando el aviso «pide una variable de tipo moneda», con una variable de fecha guardada y ninguna de moneda en el catálogo. La página mostró «No hay variables de tipo moneda…», que es lo que dice la regla. El fallo fue mío, no de la página.

**How to apply:** antes de escribir la aserción del aviso de un parámetro con variable guardada, mira en el catálogo del caso si hay compatibles del tipo pedido; de eso sale el texto. Para el aviso «pide» hace falta una compatible en el catálogo. Un caso del aviso «pide» con tipo sin clave necesita una variable de ese tipo en el catálogo.

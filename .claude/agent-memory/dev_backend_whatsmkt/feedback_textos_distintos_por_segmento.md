---
name: textos-distintos-por-segmento-en-pruebas
description: desde T-WM-F13 segmentos con el mismo texto se unen en una campana; las pruebas de un lote por segmento necesitan un texto distinto por rango
metadata:
  type: feedback
---

Una prueba que quiere una campana por segmento debe dar a cada rango un texto con contenido distinto; con el mismo texto para todos, el lote sale en una sola campana.

**Why:** T-WM-F13 (RF-WM-54): los segmentos con el mismo contenido de mensaje se unen siempre. Casi todas las pruebas viejas daban `texto 10` a todos los rangos y se rompieron.

**How to apply:** usar `textos_por_segmento(textos, contenido)` y `MENSAJES_POR_SEGMENTO` / `pedidos_por_segmento()` de `tests/ayudas/previa_whatsmkt_falsos.py` (ids 20 a 25, un espacio mas cada uno). Los supervisores van solo en la primera campana del lote.

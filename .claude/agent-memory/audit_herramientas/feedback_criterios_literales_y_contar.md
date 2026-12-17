---
name: criterios-literales-y-contar
description: Al escribir pruebas desde los criterios de un corte, leer el texto literal de cada criterio y cerrar contando 1..N; de memoria se perdieron los criterios 13 a 15 de P-5-6
metadata:
  type: feedback
---

Antes de escribir specs de un corte, copiar el texto literal de cada criterio desde el archivo del corte, no desde un resumen. Al terminar, recorrer el 1..N uno por uno y anotar qué prueba lo cubre (archivo y nombre del test).

**Why:** en la fase 1 de P-5-6 escribí de memoria desde un resumen. Dejé fuera los criterios 13 a 15 (barra a 768 y 1280, foco tapado, resultado dentro de la barra a 1280 × 400) y el 12 y el 16 quedaron con un alcance más corto que el texto (la descripción accesible, la llegada con Tab). Se vio al releer el corte literal, no al correr nada.

**How to apply:** al cerrar la fase 1, tabla criterio → archivo:test. Un criterio sin prueba va a «no cubierto» con su motivo, nunca callado. Si el criterio dice «con Tab» o «accesible», la prueba mide eso y no un proxy (un `focus()` no prueba que se llegue con Tab).

En la fase 2 llegaron aclaraciones del coordinator con la forma de criterios nuevos («Suma al criterio 16: cuando la línea dice lo que se generará, no lleva field__hint»). Ese caso no tenía prueba: la fase 1 solo cubría la clase con motivo. Cada aclaración que llega se trata como criterio: se busca su prueba y, si no la hay, se escribe antes de dar el veredicto.

Relacionado: [[feedback_muerte_por_el_motivo_y_orden]], [[feedback_lista_mutaciones_al_cerrar_fase]], [[feedback_select_fecha_corte_y_defecto]].

---
name: encabezado-por-defecto-marcro
description: El encabezado por defecto de una columna WhatsMKT es [$MARCROn$] (errata de S-WM-5, con MARCRO) y el marcador del mensaje es [$MACROn$]; en pruebas de D1 usar defecto() para renumerar al reordenar o borrar
metadata:
  type: feedback
---

El encabezado por defecto de una columna WhatsMKT es `[$MARCROn$]`, según su posición, y se renumera al reordenar o borrar (RF-WM-11, S-WM-5). La errata «MARCRO» en los encabezados viene del archivo que funcionó y del pedido del usuario; el marcador del mensaje es `[$MACROn$]`, sin errata. No mezclarlos: un encabezado `[$MACRO3$]` no es el encabezado por defecto de la columna 3.

En las pruebas de la regla de D1 sin `origen`, la base y el pedido deben llevar esos encabezados para reproducir el caso real: `defecto(*columnas)` renumera todas menos la primera (`número`), y `mundo_por_defecto()` crea la base así. Un «otro nombre» se pone explícito después con `reemplazar`, porque `defecto` renombraría la columna otra vez.

**Why:** con nombres que no cambian al borrar, el paso 3 de D1 nunca se ejerce con renumeración, y el caso real (10b, 10c) queda sin prueba.

**How to apply:** en cualquier prueba de encabezados por defecto de WhatsMKT, usar `defecto()`. Ver también [[orden-de-lista-es-la-definicion]].

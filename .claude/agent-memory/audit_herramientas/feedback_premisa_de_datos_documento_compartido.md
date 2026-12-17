---
name: premisa-de-datos-documento-compartido
description: Un caso que afirma «este dato no sale» debe comprobar que ninguna otra carga vigente lo trae; un fixture de sabana base comparte documentos entre pagares y cargas
metadata:
  type: feedback
---

Un caso que dice «el documento de la version reemplazada no resuelve nada» puede estar en contradiccion con el propio fixture: la sabana base (`PRODUCTOS` de `test_mowa_mes_campanas_postgres`) trae el mismo documento para cada pagare, y la segunda carga vigente la copiaba entera. Asi el documento viejo seguia resolviendo el pagare por la otra carga vigente, y la aserción sobre la campana de MOWA MES habria fallado.

**Why:** en T-GES-B2 la prueba `test_el_documento_se_resuelve_con_la_carga_vigente_no_con_la_reemplazada` afirmaba que las gestiones del pagare 3 no salian; la vigencia de `FECHA_OTRA` lo traia. Se vio al leer el fixture, no al correr (las `@postgres` no corren sin base).

**How to apply:** antes de afirmar que un dato NO sale por vigencia, comprobar en el fixture que ninguna carga vigente comparte ese valor (un `SELECT` de la premisa dentro de la prueba, como `_pagares_del_documento(...) == set()`). Y al escribir una carga extra, cambiar tambien los valores que el caso usa en las demas cargas. Relacionado: [[feedback_premisa_con_lector_real]].

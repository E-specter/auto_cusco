---
name: escenario-union-mismo-texto
description: En un lote por segmento, dos rangos con el mismo texto guardado son UNA campana; al escribir el escenario, fijar textos distintos si se quieren dos campanas
metadata:
  type: feedback
---

Dos segmentos con el mismo texto (aunque sean textos guardados con ids distintos, con el mismo contenido) se unen en una sola campaña, y cuentan como una en el archivo y en la respuesta de crear. Solo los segmentos con productos incluidos cuentan (D3): un rango sin productos no crea campaña, aunque comparta texto.

**Why:** en T-WM-F13 (fase 2) mi prueba de la API esperaba dos campañas con «Preventiva» y «31 a 60» con el mismo texto, y la respuesta trajo una. Lo tomé primero por fallo del dev. Era mi escenario: la unión es el comportamiento que pide el corte (D1, criterio 5).

**How to apply:** al armar un lote de varios rangos en una prueba, leer la tabla de textos de cada segmento antes de contar campañas. Para dos campañas, poner textos distintos (`"Hola [$MACRO1$]"` y `"Otro [$MACRO1$]"`). Para una unida, el mismo texto. Revisar también que el rango tenga productos incluidos.

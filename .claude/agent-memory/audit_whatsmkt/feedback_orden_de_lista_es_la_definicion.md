---
name: orden-de-lista-es-la-definicion
description: El servicio de definiciones guarda las columnas en el orden de la lista y la posición es el índice; barajar la lista cambia la definición, así que «el orden no importa» se prueba con ambigüedad, no con permutaciones (T-WM-B16 10h)
metadata:
  type: feedback
---

En `DefinicionesColumnasService` la posición de una columna es su índice en la lista. El campo `orden` no reordena nada: el servicio conserva la lista tal como llega. Barajar la lista cambia posiciones y, con ellas, la decisión (el paso 1 de D1 compara la misma posición). Por eso una prueba que baraje la lista mide un cambio de definición, no la independencia del recorrido.

Para probar que el resultado no depende del orden en que se recorren las columnas, usar dos columnas nuevas de igual contenido que reclaman la misma columna de la base (la ambigüedad del paso 2 de D1) y correr los dos órdenes de nombre. Así se prueba lo que el corte pide sin cambiar la definición.

**Why:** en T-WM-B16 (10h) planeé barajar la lista con `orden` fijo; el servicio no ordena, así que la prueba habría cambiado la definición y no la independencia pedida.

**How to apply:** antes de escribir una prueba de «el orden no importa», comprobar si el orden es parte de la definición. Si lo es, probar la ambigüedad. Ver también [[encabezado-por-defecto-marcro]].

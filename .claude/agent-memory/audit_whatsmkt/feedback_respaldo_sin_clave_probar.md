---
name: feedback-respaldo-sin-clave-probar
description: Una traducción con respaldo (traducirPorPrefijo) necesita una prueba con un código SIN clave; con solo códigos que tienen clave, quitar el respaldo sobrevive (T-WM-F5 ronda 3)
metadata:
  type: feedback
---

Cuando el código traduce con respaldo (`traducirPorPrefijo(prefijo, codigo, respaldo)`), las pruebas tienen que cubrir las dos ramas: un código con clave en el constructor, y un código sin clave que debe mostrar el respaldo. En T-WM-F5 ronda 3 las pruebas 18a y 18b solo usaban `referencia_vacia` y `funcion_desconocida`, que tienen clave; quitar el respaldo (pasar `''` en lugar de `problema.detalle`) no las rompió. Lo atrapó solo la prueba nueva 18c, con un código inventado sin clave.

**Why:** el criterio 18 pide «el texto del constructor, con la frase del servidor como respaldo». Sin una prueba con un código sin clave, el respaldo puede borrarse sin que ninguna prueba falle.

**How to apply:** en cualquier criterio con respaldo, escribir una prueba para cada rama: el caso con clave y el caso sin clave (con un código que no existe en `textoEnriquecido.codigo.*`). Al mutar, romper el respaldo y comprobar que falla esa prueba concreta. Un `plataforma_*` con parámetro (`{nombre}`) también merece su prueba: si la rama de plataforma se pasa a `traducirPorPrefijo`, el `{nombre}` sale sin rellenar y solo lo ve la prueba de la rama de plataforma (18d). Relacionado: [[project_wm_f5_ronda3_veredicto]].

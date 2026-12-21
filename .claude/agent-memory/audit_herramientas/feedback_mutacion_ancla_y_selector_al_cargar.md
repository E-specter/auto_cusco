---
name: mutacion-ancla-y-selector-al-cargar
description: Al mutar con un script, anclar el patrón con su contexto (la primera coincidencia puede ser otra función) y no mutar un selector que el código evalúa una sola vez al cargar
metadata:
  type: feedback
---

Al escribir la mutación de un archivo ajeno con un script de reemplazo, el patrón de una línea tuvo coincidencias fuera de la función que quería romper. Dos veces: `estado.problemas = []` apareció en otra función (la mutación «no limpia el resumen» quedó viva por error), y `estado.avisoDesactualizada = false;` apareció tres veces (el script se negó). Un script que no encuentra un único punto tiene que fallar, y luego conviene comprobar la mutación con `diff` contra el original antes de correr la suite.

**Why:** En T-HI-F32 una mutación viva que no mide nada parece «prueba débil», cuando en realidad la mutación cayó en otro sitio. Una prueba que mata la mutación equivocada tampoco demuestra nada.

**How to apply:** Anclar el patrón con el comentario o la función que lo contiene (`indexOf` de `async function guardar` y reemplazo después), y rechazar con error si el conteo no es 1. Después de cada mutación, `diff` contra el archivo del dev.

Segunda lección del mismo corte: un selector que se resuelve una sola vez al cargar (`$('[data-resumen]')` en el objeto `el`) no cambia cuando aparece un elemento nuevo después, como el editor de una fila abierta. Esa mutación sobrevive aunque parezca un fallo real. Para matarla hay que mutar la búsqueda que se hace al pintar, y la prueba tiene que abrir la fila antes de guardar.

**How to apply:** Antes de dar una mutación de selector por viva, mirar si el selector se evalúa al cargar o al pintar. Si es al cargar, marcarla como equivalente en el informe y sumar la mutación dinámica con su prueba. Ver [[feedback_mutacion_linea_base_roja_no_cuenta]] y [[feedback_lote_mutacion_un_turno]].

---
name: uso-derivado-del-estado-de-la-falsa
description: Un GET que resume datos guardados se responde desde el estado de la falsa de mensajes, no con una respuesta escrita a mano; así sigue a los guardados sin escribir nada (T-WM-F6 fase 1)
metadata:
  type: feedback
---

El `GET /whatsmkt/mensajes/uso-macros` de T-WM-F6 se calcula en cada lectura desde `mensajes.textos.textos` (última versión de cada texto del contexto `whatsmkt.mensaje`, sus `[$MACROn$]` y `deshabilitado_en`). Así, un guardado con columnas o una deshabilitación que hace la falsa cambian la siguiente respuesta sin que la prueba la escriba. Las filas extra (un `n` sin columna) y los fallos (500, red) se fuerzan con un control aparte.

**Why:** los criterios 8 y 9 piden que el bloque se actualice sin recargar. Con una respuesta fija, la prueba tendría que repetir a mano lo que hace el guardado, y el criterio dejaría de depender del guardado real de la falsa.

**How to apply:** registrar esa ruta DESPUÉS de `montarMensajesWhatsmkt`, porque Playwright atiende primero la última registrada; si no, la falsa del dev contesta antes. En la prueba, no hacer `route.fallback()` en el `GET`. Si la falsa cambia cómo escribe los `[$MACROn$]` o los textos deshabilitados, la derivación se rompe: revisar `usoDeLosMensajes` en `api-apoyo-uso-macros-aceptacion.ts`. Ver [[feedback_tsc_incluye_specs_y_orden_de_rutas]] y [[feedback_guion_con_fallback_a_la_falsa]].

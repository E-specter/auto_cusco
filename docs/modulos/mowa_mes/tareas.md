# Tareas del módulo mowa_mes

Estados: `pendiente`, `en progreso`, `bloqueado`. Una fila hecha se mueve a `historial/tareas-hechas.md` en el mismo commit que la cierra.

| ID | Qué | Rol | Depende de | Estado | Notas |
|---|---|---|---|---|---|
| T-MM-B16 | Dos pendientes de las revisiones C10 y C11 sin fila: D-4, los códigos `mensaje_excede_150` y `mensaje_excede_160` con el número escrito (`es.json:442-443` y `508-509`), y la fragilidad de `_motivo` al leer el reporte (`lector_reporte_mowa_mes.py:63-73`) | dev_backend | — | pendiente | Auditoría del 2026-12-10. Si D-4 cambia textos, los da leader_designer |
| T-MM-B18 | `frontend/e2e/mowa-mes-campana.spec.ts:169` usa como DNI un número de 8 dígitos con forma real, no del patrón sintético `00100000x` de las demás muestras. No aparece en los datos de MOWA MES de la base de trabajo, pero no hay certeza de que sea inventado: cambiarlo por uno claramente sintético | dev_frontend | — | pendiente | Hallado por leader_designer en las capturas de T-NUC-F6, 2026-12-12 |
| T-GES-B1 | Guardar por fila cargada si se envió: columna `enviado` en `mowa_mes_fila_cargada` (nula sin reporte), escrita al importar el reporte, y la migración que la llena para los ya importados (`docs/gestiones.md` §4) | dev_backend, audit | — | en progreso | Base del historial de gestiones |
| T-MM-F21 | La configuración pregunta antes de salir con cambios sin guardar, con las tres pruebas que pide `interfaz-comun.md` §3.8 | dev_frontend | T-MM-F20 | pendiente | Va en el pulido. Aprobada por leader_designer el 2026-12-16 |
| T-MM-F15 | Partir por bloques `mowa-mes/configuracion.astro` (1448 líneas) y `campana.astro` (1778), como pedía P-5 de la recapitulación C9 | dev_frontend | — | pendiente | Auditoría del 2026-12-10. Prioridad baja; conviene antes de un cambio grande en esas pantallas |
| T-MM-D1 | Documentos: `plan.md` pasa a histórico (dice «lunes a viernes» y «pendiente de la consulta C-1»), y `mowa-mes.md` anota que `GET /mowa-mes/speech/{id}` es solo API | coordinator | — | pendiente | Auditoría del 2026-12-10 |
| T-MM-S1 | Dos pendientes de C10 y C11 que esperan un dato: D-2, el tope de 32 MB del reporte de MES, y D-3, cómo tratar `\v`, `\f` y U+0085 en la descripción | — | Dato de MES o decisión del usuario | bloqueado | Auditoría del 2026-12-10 (`revision-c10.md:143-151`, `revision-c11.md:130-141`) |

# Tareas del módulo mowa_mes

Estados: `pendiente`, `en progreso`, `bloqueado`. Una fila hecha se mueve a `historial/tareas-hechas.md` en el mismo commit que la cierra.

| ID | Qué | Rol | Depende de | Estado | Notas |
|---|---|---|---|---|---|
| T-MM-B16 | Dos pendientes de las revisiones C10 y C11 sin fila: D-4, los códigos `mensaje_excede_150` y `mensaje_excede_160` con el número escrito (`es.json:442-443` y `508-509`), y la fragilidad de `_motivo` al leer el reporte (`lector_reporte_mowa_mes.py:63-73`) | dev_backend | — | pendiente | Auditoría del 2026-12-10. Si D-4 cambia textos, los da leader_designer |
| T-MM-B18 | `frontend/e2e/mowa-mes-campana.spec.ts:169` usa como DNI un número de 8 dígitos con forma real, no del patrón sintético `00100000x` de las demás muestras. No aparece en los datos de MOWA MES de la base de trabajo, pero no hay certeza de que sea inventado: cambiarlo por uno claramente sintético | dev_frontend | — | pendiente | Hallado por leader_designer en las capturas de T-NUC-F6, 2026-12-12 |
| T-MM-B19 | MOWA MES lee el WhatsApp de contacto compartido y pierde su columna ([corte](cortes/T-MM-B19.md)) | dev_backend | T-HI-B11 | en progreso | T-UX-3, D-2 |
| T-MM-F20 | La configuración sin el campo de WhatsApp, con el aviso que enlaza a Datos de contacto ([corte](cortes/T-MM-F20.md)) | dev_frontend | T-MM-B19, T-HI-F28 | en progreso | T-UX-3, D-2 |
| T-MM-F15 | Partir por bloques `mowa-mes/configuracion.astro` (1448 líneas) y `campana.astro` (1778), como pedía P-5 de la recapitulación C9 | dev_frontend | — | pendiente | Auditoría del 2026-12-10. Prioridad baja; conviene antes de un cambio grande en esas pantallas |
| T-MM-D1 | Documentos: `plan.md` pasa a histórico (dice «lunes a viernes» y «pendiente de la consulta C-1»), y `mowa-mes.md` anota que `GET /mowa-mes/speech/{id}` es solo API | coordinator | — | pendiente | Auditoría del 2026-12-10 |
| T-MM-S1 | Dos pendientes de C10 y C11 que esperan un dato: D-2, el tope de 32 MB del reporte de MES, y D-3, cómo tratar `\v`, `\f` y U+0085 en la descripción | — | Dato de MES o decisión del usuario | bloqueado | Auditoría del 2026-12-10 (`revision-c10.md:143-151`, `revision-c11.md:130-141`) |

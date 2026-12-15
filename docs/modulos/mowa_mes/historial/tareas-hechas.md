# Tareas hechas del módulo mowa_mes

Las filas que salen de [tareas.md](../tareas.md) al cerrarse, en el mismo commit que las cierra. Las anteriores al 2026-12-10 están en el [tablero archivado](../../../agents/historial/tasks-hasta-2026-12-10.md), en las filas `T-MM`.

| ID | Qué | Rol | Cerrada | Corte | Notas |
|---|---|---|---|---|---|
| T-MM-F14 | La configuración sin el aviso de transición «Los supervisores y el calendario laboral ahora tienen su propia pantalla» (sale su clave `mowaMes.config.pantallasNuevas` y su estilo). En el mismo corte, el panel Plataforma deja de desbordar 2 px a 360: su grilla usa `minmax(min(18rem, 100%), 1fr)` | dev_frontend, audit | 2026-12-15 | [T-MM-F14](../cortes/T-MM-F14.md) | Decisión de leader_designer; el desborde lo pidió al revisar la r1 |
| T-MM-F16 | Sin dos claves sin uso: `mowaMes.campana.previsualizacion.pendiente` y `mowaMes.plataforma.whatsapp.invalido` | dev_frontend, audit | 2026-12-15 | [T-MM-F14](../cortes/T-MM-F14.md) | Auditoría del 2026-12-10. Fue en el corte de T-MM-F14 |
| T-MM-B17 | Las `@postgres` de MOWA MES (campañas, descartadas y conciliación v2) fallaban en la misma sesión que la suite sin base: pruebas que usan un helper de otro archivo dejaban puestas sus `app.dependency_overrides`. Un fixture `autouse` de `backend/tests/conftest.py` las restaura después de cada prueba | dev_backend | 2026-12-15 | [T-MM-B17](../cortes/T-MM-B17.md) | Hallado por leader_architec al verificar T-NUC-F6. Va en el mismo PR que T-WM-B14 |

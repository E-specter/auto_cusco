# Tareas hechas del módulo mowa_mes

Las filas que salen de [tareas.md](../tareas.md) al cerrarse, en el mismo commit que las cierra. Las anteriores al 2026-12-10 están en el [tablero archivado](../../../agents/historial/tasks-hasta-2026-12-10.md), en las filas `T-MM`.

| ID | Qué | Rol | Cerrada | Corte | Notas |
|---|---|---|---|---|---|
| T-MM-B17 | Las `@postgres` de MOWA MES (campañas, descartadas y conciliación v2) fallaban en la misma sesión que la suite sin base: pruebas que usan un helper de otro archivo dejaban puestas sus `app.dependency_overrides`. Un fixture `autouse` de `backend/tests/conftest.py` las restaura después de cada prueba | dev_backend | 2026-12-15 | [T-MM-B17](../cortes/T-MM-B17.md) | Hallado por leader_architec al verificar T-NUC-F6. Va en el mismo PR que T-WM-B14 |

# Tareas hechas del módulo whatsmkt

Las filas que salen de [tareas.md](../tareas.md) al cerrarse, en el mismo commit que las cierra. Las anteriores al 2026-12-10 están en el [tablero archivado](../../../agents/historial/tasks-hasta-2026-12-10.md), en las filas `T-WM`.

| ID | Qué | Rol | Cerrada | Corte | Notas |
|---|---|---|---|---|---|
| T-WM-F7 | **Error:** el texto de la foto con medidas incorrectas salía con las llaves sin llenar («La foto mide {ancho} × {alto} píxeles»). `textoDeErrorAdjunto` pasa ahora `ancho` y `alto`, y si el servidor no manda un parámetro muestra su `detail` en vez de una llave. El audit sumó las specs de los errores de la foto y de `adjunto_peso` al subir desde la campaña y desde la biblioteca, y el cruce de parámetros de las claves contra el helper | dev_frontend, audit | 2026-12-10 | [T-WM-F7](../cortes/T-WM-F7.md) | Auditoría del 2026-12-10. Hallazgo fuera del corte: la ruta de «Crear» pasa los parámetros crudos a `textoDeCodigo` (`whatsmkt-campana.ts:833`) |

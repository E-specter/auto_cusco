# Tareas del módulo whatsmkt

Estados: `pendiente`, `en progreso`, `bloqueado`. Una fila hecha se mueve a `historial/tareas-hechas.md` en el mismo commit que la cierra.

| ID | Qué | Rol | Depende de | Estado | Notas |
|---|---|---|---|---|---|
| T-WM-D2 | Especificación de interfaz de la fase B: la píldora con su macro, el aviso al insertar, el aviso de la sexta macro, el resumen antes de guardar y el 409 | leader_designer | Plan §6 en main | pendiente | — |
| T-WM-B10 | Núcleo puro `resolver_macros(definicion, expresion)`: texto plano, columnas nuevas y reusadas; tope de 5 macros en los validadores del mensaje | dev_backend | Plan §6 en main | pendiente | En paralelo con D2 |
| T-WM-B11 | API `POST …/mensajes/resumen-guardado` (sin escribir) y `POST …/mensajes/{id}/guardar-con-columnas` (definición y después mensaje, con versión base y 409) | dev_backend | B10 | pendiente | Complejidad alta: contrato y concurrencia |
| T-WM-F5 | El editor del mensaje con funciones: `[$MACROn$]` como la expresión de su columna, los avisos, el resumen y el guardado conjunto con reintento ante el 409 | dev_frontend | D2, B11 | pendiente | Puede pedir un gancho al editor común (herramientas) |
| T-WM-F6 | La configuración marca qué mensajes usan cada macro (RF-WM-50), junto al enlace al constructor (RF-WM-52) | dev_frontend | D2, B11 | pendiente | Después de F5, con el mismo dev |
| T-WM-C1 | Revisión de cierre, RF por RF, y campaña piloto real | coordinator | Todo lo anterior | pendiente | La campaña real la hace el usuario |

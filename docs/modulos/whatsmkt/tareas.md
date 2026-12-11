# Tareas del módulo whatsmkt

Estados: `pendiente`, `en progreso`, `bloqueado`. Una fila hecha se mueve a `historial/tareas-hechas.md` en el mismo commit que la cierra.

| ID | Qué | Rol | Depende de | Estado | Notas |
|---|---|---|---|---|---|
| T-WM-F8 | Ir y volver a la configuración desde la campaña: «Editar en la configuración» y «Configurar el WhatsApp de contacto» son enlaces simples (`campana.astro:129`, `whatsmkt-campana.ts:760`), y la regla pide ir y volver (§3.4 y §7). La configuración acepta `?volver=` con su aviso | dev_frontend | — | pendiente | Regla en `whatsmkt-interfaz.md` §5, “Llegar desde la campaña” (`3f808aa`) |
| T-WM-D3 | Poner al día `whatsmkt-interfaz.md`: §5.1, §9 y §11 describen el editor anterior a A3 (apuntar a §13.7 del motor); DU-WM-1 y DU-WM-11 ya no son provisionales, y hay 14 DU-WM, no 11. Decidir el destino de 8 claves sin uso (`whatsmkt.campana.enConstruccion`, `whatsmkt.seguimiento.enConstruccion`, `whatsmkt.configuracion.pronto`, `whatsmkt.mensaje.insertarMacro`, `whatsmkt.mensaje.insertarWhatsapp`, `whatsmkt.mensaje.pasoElTope`, `whatsmkt.previa.calculando`, `whatsmkt.seccion.base`) y de las claves `mowaMes.*` que usa WhatsMKT | leader_designer | — | pendiente | Auditoría del 2026-12-10. Las claves que se borren las quita dev_frontend, con los espejos del backend |
| T-WM-B12 | La lista del seguimiento pide como máximo 500 campañas y filtra en el cliente: con más, las viejas no salen (`whatsmkt-seguimiento.ts:6-8`). Filtro por segmento y meses en `GET /whatsmkt/campanas`, y páginas en el frontend | dev_backend, dev_frontend | — | pendiente | Auditoría del 2026-12-10. Prioridad baja: deuda conocida desde F3a |
| T-WM-D2 | Especificación de interfaz de la fase B: la píldora con su macro, el aviso al insertar, el aviso de la sexta macro, el resumen antes de guardar y el 409 | leader_designer | — | pendiente | — |
| T-WM-B10 | Núcleo puro `resolver_macros(definicion, expresion)`: texto plano, columnas nuevas y reusadas; tope de 5 macros en los validadores del mensaje | dev_backend | — | pendiente | En paralelo con D2 |
| T-WM-B11 | API `POST …/mensajes/resumen-guardado` (sin escribir) y `POST …/mensajes/{id}/guardar-con-columnas` (definición y después mensaje, con versión base y 409) | dev_backend | B10 | pendiente | Complejidad alta: contrato y concurrencia |
| T-WM-F5 | El editor del mensaje con funciones: `[$MACROn$]` como la expresión de su columna, los avisos, el resumen y el guardado conjunto con reintento ante el 409 | dev_frontend | D2, B11 | pendiente | Puede pedir un gancho al editor común (herramientas) |
| T-WM-F6 | La configuración marca qué mensajes usan cada macro (RF-WM-50), junto al enlace al constructor (RF-WM-52) | dev_frontend | D2, B11 | pendiente | Después de F5, con el mismo dev |
| T-WM-C1 | Revisión de cierre, RF por RF, y campaña piloto real | coordinator | Todo lo anterior | pendiente | La campaña real la hace el usuario |

# Tareas del módulo herramientas

Estados: `pendiente`, `en progreso`, `bloqueado`. Una fila hecha se mueve a `historial/tareas-hechas.md` en el mismo commit que la cierra.

| ID | Qué | Rol | Depende de | Estado | Notas |
|---|---|---|---|---|---|
| T-JSON-1 | `none_as_null` en las columnas JSONB NOT NULL que no lo tienen: `seleccion.filtros` e `.indicadores`, `definicion_carga_version.contenido`, `borrador_carga_archivo.opciones` y `.analisis`, y `carga.opciones_lectura` | dev_backend | — | pendiente | Viene del tablero archivado |
| T-CI-1 | Reloj fijo en `frontend/e2e/calendario.spec.ts:15` (año de Node) y versiones fijas de las acciones y de la imagen del runner | dev_frontend | — | pendiente | Prioridad baja |
| T-HI-F17 | Pulido de interfaz a 360 px: (1) la barra de navegación con cada sección en su fila, sin divisor ni puntos bajo 48rem, y sin que el desplegable abierto tape enlaces; (2) los botones de las procedencias en Supervisores, desalineados; (3) el texto de ejemplo del nombre de versión, cortado | dev_frontend | — | pendiente | Regla en [interfaz-comun.md](../../interfaz-comun.md), §1 y §2. La cabecera deja de ser fija debajo de 48rem: lo ve el usuario en las capturas |
| T-HI-B8 | Función Sí/No para los campos de sí o no en textos compuestos | dev_backend, dev_frontend | Decisión del usuario | bloqueado | Hoy esos campos se ocultan en el speech. Hay una propuesta, sin decidir |
| T-HI-F16 | Editor de párrafos real en el editor común | dev_frontend | Decisión del usuario | bloqueado | Pedido abierto del usuario |
| T-HI-S1 | Campos de la sábana que faltan en el catálogo | — | El usuario dirá cuáles | bloqueado | — |

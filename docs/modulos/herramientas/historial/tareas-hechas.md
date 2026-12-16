# Tareas hechas del módulo herramientas

Las filas que salen de [tareas.md](../tareas.md) al cerrarse, en el mismo commit que las cierra. Las anteriores al 2026-12-10 están en el [tablero archivado](../../../agents/historial/tasks-hasta-2026-12-10.md).

| ID | Qué | Rol | Cerrada | Corte | Notas |
|---|---|---|---|---|---|
| T-HI-B9 | `version_base` opcional en `agregar_version` y su repositorio (`VersionVigenteCambio` si la vigente cambió, comprobado bajo el bloqueo), y `validar_version`, público | dev_backend, audit | 2026-12-16 | [T-HI-B9](../cortes/T-HI-B9.md) | Entrega de integración. leader_architec corrió las `@postgres` y las mutaciones P2 a P7 (todas mueren) y sumó al criterio 8 la aserción que mata P7. La API la cambia T-HI-B10 |
| T-HI-F23 | Columnas de carga muestra los problemas que no son `plataforma_*` con el texto de `textoEnriquecido.codigo.*` por su código | dev_frontend, audit | 2026-12-16 | [T-HI-F23](../cortes/T-HI-F23.md) | Entrega de integración |
| T-HI-F24 | `repintarPiezas()` conserva el foco en el panel, y la línea del editor topa en `max(10 líneas, 50dvh)` con lo insertado a la vista: (1) y (3) | dev_frontend, audit | 2026-12-16 | [T-HI-F24](../cortes/T-HI-F24.md) | El (2) pasó a T-HI-F26 |
| T-HI-F25 | El nombre vacío de un texto nuevo muestra `textosGuardados.nombreInvalido` y no la frase general | dev_frontend, audit | 2026-12-16 | [T-HI-F25](../cortes/T-HI-F25.md) | leader_architec ajustó `whatsmkt-macros-editor-aceptacion.spec.ts`, que esperaba la frase vieja |
| T-HI-F17 | Pulido de interfaz a 360 px: la barra con cada sección en su fila, sin divisor ni puntos y con objetivos de 44 px bajo 48rem; el desplegable abierto empuja en vez de tapar; la cabecera deja de ser fija bajo 48rem; las acciones de Supervisores a la misma altura; el nombre de la versión del speech con ayuda visible en vez de placeholder | dev_frontend, audit | 2026-12-11 | [T-HI-F17](../cortes/T-HI-F17.md) | Primer corte de [interfaz-comun.md](../../../interfaz-comun.md). Hallazgos fuera del corte: T-HI-F20 y T-HI-F21 |

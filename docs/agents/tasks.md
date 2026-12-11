# Tablero general

Cada módulo tiene su tablero. Aquí solo van el índice y las tareas que no son de un módulo.

| Tablero | Abiertas |
|---|---|
| [herramientas](../modulos/herramientas/tareas.md) | T-JSON-1, T-CI-1, T-HI-F17, T-HI-F18, T-HI-F19, T-HI-D1; bloqueadas por decisión del usuario: T-HI-B8, T-HI-F16, T-HI-S1, T-HI-S2 |
| [whatsmkt](../modulos/whatsmkt/tareas.md) | Arreglos: T-WM-F7, F8, D3, B12; fase B: T-WM-D2, B10, B11, F5, F6; cierre: T-WM-C1 |
| [mowa_mes](../modulos/mowa_mes/tareas.md) | T-MM-F14, F16, B16, F15, D1; bloqueada: T-MM-S1 |

## Tareas fuera de los módulos

Estados: `pendiente`, `en progreso`, `bloqueado`. Las lleva leader_architec.

El núcleo (ingesta y versionado, cartera, selección y generación) no tiene coordinator. Hasta que el usuario decida si tendrá uno, sus cortes de código los lleva coordinator_herramientas, que ya es dueño del mapeador y de las cargas desde borrador.

| ID | Qué | Rol | Depende de | Estado | Notas |
|---|---|---|---|---|---|
| T-ORG-1 | Piloto de la organización nueva con la fase B de WhatsMKT: medir tokens y la calidad de las pruebas del audit, y ajustar modelos o esfuerzo en `roles.md` | leader_architec | — | pendiente | Decisión del 2026-12-10 |
| T-NUC-B1 | **Error:** si el backend se reinicia mientras procesa una sábana, al arrancar la versión vuelve a la cola (`backend/app/main.py:58`) pero nada la procesa, y la consola muestra «Procesando» para siempre. Lo mismo pasa con las que ya estaban en cola. Al arrancar, procesarlas, con una prueba del arranque (`lifespan`) | dev_backend | — | hecho | Auditoría del 2026-12-10. Corte `docs/modulos/herramientas/cortes/T-NUC-B1.md`, con su acta; OK del dueño del 2026-12-11 |
| T-NUC-S1 | Lo que la Fase 1 y la supervisión dan por hecho y quedó a medias: (1) el archivo repetido se avisa después de procesar, no antes (V-6); (2) no hay comparación de versiones ni detalle de cabeceras (V-4, V-9); (3) faltan N-2, equivalencias de `TipoProducto`, y N-8, cuadre con la hoja `Td`; (4) las altas y salidas entre cortes no se listan (RF-03); (5) Generar carga no agrega registros de supervisión (RF-37); (6) las métricas cuentan por `segmento_financiero`, que el usuario declaró mal cargado (RF-26) | — | Decisión del usuario | bloqueado | Auditoría del 2026-12-10. Cada punto: implementarlo o recortar el documento |
| T-NUC-D1 | Documentos del núcleo: `planning.md` (cabecera de septiembre; RF-70, 71 y 74; WhatsApp ya no está bloqueado), `modules.md` (estado de los módulos 1 a 5 y 8 a 10), `requirements.md` (secciones desde la 12 y WhatsMKT), `consulta-cartera.md` §8, `sabana-schema.md` (`.xlsb`, campos adicionales, N-7, N-9 y P-7) y la nota vencida de S-MM-4 en `calendario/reglas.py:8` | leader_architec | — | pendiente | Auditoría del 2026-12-10 |
| T-NUC-R1 | Respaldo de la base de trabajo: `backend/scripts/respaldar.py` (pg_dump fuera del repo, nombre con fecha y revisión de Alembic, comprobado con `pg_restore --list`) y su procedimiento de respaldo y restauración en `docs/setup.md` §6.2 | leader_architec | — | hecho | Pedido del usuario del 2026-12-11. El último respaldo era del 2026-11-05 |
| T-ORG-3 | Control de cambios y versiones: candado de commits, acta por corte, ramas y PR con `main` protegido, versiones y `CHANGELOG.md` (`docs/control-de-cambios.md`) | leader_architec | — | hecho | Decisión del usuario del 2026-12-10. `main` protegido en GitHub el 2026-12-11, con OK del dueño: PR con los cinco checks, sin push directo ni force-push, también para administradores; solo merge commit |
| T-ORG-2 | Hook que impida a cada rol escribir fuera de su alcance (`.claude/hooks/alcance.py`) | leader_architec | — | hecho | Aprobado por el usuario el 2026-12-10. Cubre Edit, Write y NotebookEdit; lo escrito por Bash lo revisa el leader antes del commit |
| T-ORG-4 | Push por leader_architec y commits y PR solo en nombre del dueño: sin `Co-Authored-By` de Claude, sin `Claude-Session` ni el pie «Generated with Claude Code». El candado rechaza esas líneas | leader_architec | — | hecho | Decisión del usuario del 2026-12-11. `Agente:` se mantiene |

## Historial

El tablero hasta el 2026-12-10, con todas sus filas hechas, está en [historial/tasks-hasta-2026-12-10.md](historial/tasks-hasta-2026-12-10.md). No se edita.

Sus notas de estado son de la entrega, y el cierre está en el commit. La auditoría de completitud del 2026-12-10 lo comprobó fila por fila: toda fila `hecho` tiene su commit en main, y T-WM-B4, que quedó `pendiente`, está cubierta por B4a a B4c.

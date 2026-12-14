# Tablero general

Cada módulo tiene su tablero. Aquí solo van el índice y las tareas que no son de un módulo.

| Tablero | Abiertas |
|---|---|
| [herramientas](../modulos/herramientas/tareas.md) | T-JSON-1, T-CI-1, T-HI-F18, T-HI-F19, T-HI-D1; bloqueadas por decisión del usuario: T-HI-B8, T-HI-F16, T-HI-S1, T-HI-S2 |
| [whatsmkt](../modulos/whatsmkt/tareas.md) | Pulido y arreglos: T-WM-P1, P2, F9, F10, B12, D3; fase B: T-WM-D2, B10, B11, F5, F6; cierre: T-WM-C1 |
| [mowa_mes](../modulos/mowa_mes/tareas.md) | T-MM-F14, F16, B16, B17, B18, F15, D1; bloqueada: T-MM-S1 |

## Tareas fuera de los módulos

Estados: `pendiente`, `en progreso`, `bloqueado`. Las lleva leader_architec.

El núcleo (ingesta y versionado, cartera, selección y generación) no tiene coordinator. Hasta que el usuario decida si tendrá uno, sus cortes de código los lleva coordinator_herramientas, que ya es dueño del mapeador y de las cargas desde borrador.

| ID | Qué | Rol | Depende de | Estado | Notas |
|---|---|---|---|---|---|
| T-ORG-1 | Piloto de la organización nueva con la fase B de WhatsMKT: medir tokens y la calidad de las pruebas del audit, y ajustar modelos o esfuerzo en `roles.md` | leader_architec | — | pendiente | Decisión del 2026-12-10 |
| T-NUC-B1 | **Error:** si el backend se reinicia mientras procesa una sábana, al arrancar la versión vuelve a la cola (`backend/app/main.py:58`) pero nada la procesa, y la consola muestra «Procesando» para siempre. Lo mismo pasa con las que ya estaban en cola. Al arrancar, procesarlas, con una prueba del arranque (`lifespan`) | dev_backend | — | hecho | Auditoría del 2026-12-10. Corte `docs/modulos/herramientas/cortes/T-NUC-B1.md`, con su acta; OK del dueño del 2026-12-11 |
| T-NUC-S1 | Lo que la Fase 1 y la supervisión dan por hecho y quedó a medias: (1) el archivo repetido se avisa después de procesar, no antes (V-6); (2) no hay comparación de versiones ni detalle de cabeceras (V-4, V-9); (3) faltan N-2, equivalencias de `TipoProducto`, y N-8, cuadre con la hoja `Td`; (4) las altas y salidas entre cortes no se listan (RF-03); (5) Generar carga no agrega registros de supervisión (RF-37); (6) las métricas cuentan por `segmento_financiero`, que el usuario declaró mal cargado (RF-26) | leader_architec | — | hecho | Auditoría del 2026-12-10. Decidido por el usuario el 2026-12-11: se implementan el 1 (T-NUC-F2), el 2 solo con la lista de cabeceras (T-NUC-F4), el 4 (T-NUC-F3) y el 6 (T-NUC-F1); se recortan del documento el resto del 2, el 3 y el 5 |
| T-NUC-F1 | Cartera cuenta y agrupa por defecto por el segmento calculado (RF-26, RF-50): rangos sobre los días de atraso de la sábana a la fecha de corte, sin ajustar a hoy, y lo que no cae en un rango aparte. Hoy usa `segmento_financiero` (`repositorio_cartera_postgres.py:60`, `cartera.astro:192`) | coordinator_herramientas | Regla de interfaz de leader_designer | hecho | Punto 6 de T-NUC-S1. PR #8, 2026-12-13 |
| T-NUC-F2 | Aviso de archivo repetido **antes** de registrar (V-6): `409 archivo_identico` con las versiones idénticas y reintento con confirmación, al subir y desde un borrador | coordinator_herramientas | Regla de interfaz de leader_designer | hecho | Punto 1 de T-NUC-S1. PR #9, 2026-12-13 |
| T-NUC-F3 | Altas y salidas entre cortes (RF-03): listado calculado contra la vigente de la última fecha anterior con vigente, con conteos y exportación | coordinator_herramientas | Regla de interfaz de leader_designer | hecho | Punto 4 de T-NUC-S1. PR #11, 2026-12-13 |
| T-NUC-F4 | Cabeceras agregadas, quitadas y renombradas en el diálogo de la versión (V-9), contra la vigente del mismo día y la de la fecha anterior, con `cabeceras_originales` y `mapeo` ya guardados | coordinator_herramientas | Regla de interfaz de leader_designer | en progreso | Punto 2 de T-NUC-S1, parcial. Faltan la verificación del audit y el OK del dueño |
| T-NUC-F5 | La tabla de productos de Cartera muestra por defecto el segmento calculado en lugar de `segmento_financiero`, que se sigue pudiendo elegir; el listado trae el segmento por fila | coordinator_herramientas | T-NUC-F1 y la regla de interfaz de leader_designer | hecho | Propuesta de leader_designer en la revisión de F1; opción A del dueño, 2026-12-11. PR #10, 2026-12-13 |
| T-NUC-B2 | La ingesta guarda una cabecera vacía en medio de la fila como el texto `"None"` (`str(c)` en `ingesta_sabana/servicio.py`): la huella la ignora, pero la comparación de cabeceras de T-NUC-F4 la cuenta como real. Guardar `""` y revisar las versiones ya registradas | coordinator_herramientas | T-NUC-F4 | pendiente | Hallado por coordinator_herramientas en F4, 2026-12-11 |
| T-NUC-B3 | En inglés, el botón «Campos adicionales (0)» de `/cargas` sigue en español: `cargas.astro` lo tiene fijo (líneas 47 y 83 en `feat-nuc-f2`), sin `data-i18n` o con un conteo que pisa la clave | coordinator_herramientas | — | pendiente | Hallado por leader_designer en la revisión de T-NUC-F3, 2026-12-11 |
| T-NUC-F6 | El segmento calculado se llama «Segmento Financiero» en todo el sistema (RF-50 y RF-26), y el campo de la sábana con un nombre que lo distinga; la ingesta avisa por producto cuando `Dias Atraso Hoy` no coincide con la fecha de corte menos `Vencimiento Cuota` (RF-02), sin cambiar el segmento | coordinator_herramientas | T-NUC-F5 y los textos de leader_designer | hecho | Decisión del dueño, 2026-12-12; en el 29/10 cuadraban 14 993 de 15 013 productos. PR #12, 2026-12-13 |
| T-NUC-E1 | Prueba de estrés con al menos dos sábanas sintéticas grandes, de fechas seguidas, cargadas solo en `auto_cusco_test`: tiempos de ingesta, Cartera, entradas y salidas y generación de cargas | coordinator_herramientas | `scripts/generar_sabana_sintetica.py` | pendiente | Pedido del dueño, 2026-12-12: estrés con sintéticas; la revisión manual, con bases reales |
| T-NUC-D1 | Documentos del núcleo: `planning.md` (cabecera de septiembre; RF-70, 71 y 74; WhatsApp ya no está bloqueado), `modules.md` (estado de los módulos 1 a 5 y 8 a 10), `requirements.md` (secciones desde la 12 y WhatsMKT), `consulta-cartera.md` §8, `sabana-schema.md` (`.xlsb`, campos adicionales, N-7, N-9 y P-7) y la nota vencida de S-MM-4 en `calendario/reglas.py:8` | leader_architec | — | pendiente | Auditoría del 2026-12-10 |
| T-NUC-R1 | Respaldo de la base de trabajo: `backend/scripts/respaldar.py` (pg_dump fuera del repo, nombre con fecha y revisión de Alembic, comprobado con `pg_restore --list`) y su procedimiento de respaldo y restauración en `docs/setup.md` §6.2 | leader_architec | — | hecho | Pedido del usuario del 2026-12-11. El último respaldo era del 2026-11-05 |
| T-ORG-3 | Control de cambios y versiones: candado de commits, acta por corte, ramas y PR con `main` protegido, versiones y `CHANGELOG.md` (`docs/control-de-cambios.md`) | leader_architec | — | hecho | Decisión del usuario del 2026-12-10. `main` protegido en GitHub el 2026-12-11, con OK del dueño: PR con los cinco checks, sin push directo ni force-push, también para administradores; solo merge commit |
| T-ORG-2 | Hook que impida a cada rol escribir fuera de su alcance (`.claude/hooks/alcance.py`) | leader_architec | — | hecho | Aprobado por el usuario el 2026-12-10. Cubre Edit, Write y NotebookEdit; lo escrito por Bash lo revisa el leader antes del commit |
| T-ORG-4 | Push por leader_architec y commits y PR solo en nombre del dueño: sin `Co-Authored-By` de Claude, sin `Claude-Session` ni el pie «Generated with Claude Code». El candado rechaza esas líneas | leader_architec | — | hecho | Decisión del usuario del 2026-12-11. `Agente:` se mantiene |

## Historial

El tablero hasta el 2026-12-10, con todas sus filas hechas, está en [historial/tasks-hasta-2026-12-10.md](historial/tasks-hasta-2026-12-10.md). No se edita.

Sus notas de estado son de la entrega, y el cierre está en el commit. La auditoría de completitud del 2026-12-10 lo comprobó fila por fila: toda fila `hecho` tiene su commit en main, y T-WM-B4, que quedó `pendiente`, está cubierta por B4a a B4c.

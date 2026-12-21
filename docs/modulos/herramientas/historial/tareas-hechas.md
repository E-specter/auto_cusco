# Tareas hechas del módulo herramientas

Las filas que salen de [tareas.md](../tareas.md) al cerrarse, en el mismo commit que las cierra. Las anteriores al 2026-12-10 están en el [tablero archivado](../../../agents/historial/tasks-hasta-2026-12-10.md).

| ID | Qué | Rol | Cerrada | Corte | Notas |
|---|---|---|---|---|---|
| T-HI-F17 | Pulido de interfaz a 360 px: la barra con cada sección en su fila, sin divisor ni puntos y con objetivos de 44 px bajo 48rem; el desplegable abierto empuja en vez de tapar; la cabecera deja de ser fija bajo 48rem; las acciones de Supervisores a la misma altura; el nombre de la versión del speech con ayuda visible en vez de placeholder | dev_frontend, audit | 2026-12-11 | [T-HI-F17](../cortes/T-HI-F17.md) | Primer corte de [interfaz-comun.md](../../../interfaz-comun.md). Hallazgos fuera del corte: T-HI-F20 y T-HI-F21 |
| T-HI-F31 | Un clic en el blanco del recuadro del editor común pone el cursor en el tramo más cercano. Antes solo respondía el ancho del texto, 24 px si estaba vacío, y no se podía empezar un mensaje | leader_architec | 2026-12-19 | — | Lo encontró el dueño en «Mensajes globales» de WhatsMKT. Venía de la primera versión del editor y afectaba también a Columnas de carga y al speech de MOWA. Regla en §13.5 de `motor-texto-enriquecido-interfaz.md` |
| T-HI-B9 | `version_base` opcional al agregar una versión de una definición de columnas, comparada con la vigente bajo el bloqueo (`VersionVigenteCambio`), y `validar_version`, que valida sin escribir | dev_backend, audit | 2026-12-21 | [T-HI-B9](../cortes/T-HI-B9.md) | Pedido de T-WM-B11. La API no cambia: el 409 de Columnas llega con T-HI-B10, y WhatsMKT lo adopta con T-WM-B16 |

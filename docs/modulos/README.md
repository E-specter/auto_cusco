# Módulos

Cada módulo con coordinator tiene aquí su carpeta. Es la memoria del módulo en el repo: quien lo retome, sea un agente o una persona, empieza por el `README.md` de esa carpeta.

| Módulo | Qué es | Coordinator |
|---|---|---|
| [herramientas](herramientas/README.md) | Piezas compartidas por los conectores: motor de texto, constructor de columnas, archivos de carga, mapeador, campos adicionales, filtro de valores, textos y selecciones guardados | `coordinator_herramientas` |
| [whatsmkt](whatsmkt/README.md) | Conector de campañas de WhatsApp por WhatsMKT | `coordinator_whatsmkt` |
| [mowa_mes](mowa_mes/README.md) | Conector de SMS por MOWA MES | `coordinator_mowa_mes` |

## Qué hay en cada carpeta

| Archivo | Para qué | Quién lo actualiza |
|---|---|---|
| `README.md` | Índice del módulo: qué es, dónde está su código y sus documentos, **dónde quedó y qué sigue** | El coordinator, en cada corte; leader_architec, al commitear |
| `tareas.md` | El tablero del módulo, solo con lo abierto. Estados: `pendiente`, `en progreso`, `bloqueado`. Lo hecho se mueve a `historial/tareas-hechas.md` en el commit que lo cierra | El coordinator |
| `plan.md` | El plan vigente del módulo | El coordinator, con OK de leader_architec |
| `cortes/<ID>.md` | Un archivo por corte: objetivo, RF, interfaz pública, criterios de aceptación, complejidad y resultado | El coordinator lo crea; el audit y el dev no lo cambian |
| `tecnico/` | Notas técnicas del módulo que escriben sus dev: decisiones de implementación, formatos, límites | Los dev del módulo; las valida su coordinator |
| `historial/` | Lo que ya no está vivo: los perfiles y documentos de trabajo de las sesiones anteriores al 2026-12-10, y las tareas hechas | Nadie; solo se agrega |

- **Fuera de aquí:** las reglas de interfaz siguen en `docs/*-interfaz.md` y los requerimientos en `docs/`, donde los enlaza el `README.md` de cada módulo.
- **Las lecciones de cada agente** van en su memoria (`.claude/agent-memory/<agente>/`), no en esta carpeta.

# Registro de documentación del proyecto (`/docs`)

> Índice vivo de todo lo que existe bajo `/docs`. Cualquier agente que agregue
> o descubra una ruta nueva debe añadir/actualizar una fila aquí en la misma
> sesión en que lo detecta (protocolo de autoactualización; desde el 2026-12-10, skill
> `operacion-multiagente`, sección 8). No borrar filas salvo que la ruta
> haya sido eliminada del proyecto y el usuario lo confirme.

| Ruta | Tipo | Propósito | Agente/rol que la creó o mantiene | Última actualización |
|---|---|---|---|---|
| /docs/README.md | Doc | Índice de la documentación y estado del proyecto | architec (docs) | 2026-09-13 |
| /docs/planning.md | Doc | Plan general, fases y avance | architec (arquitectura) | 2026-10-19 |
| /docs/modules.md | Doc | Mapa de módulos, responsabilidades, RF y dependencias | architec (arquitectura), designer (ui, módulo 10) | 2026-09-12 |
| /docs/requirements.md | Doc | Resumen de contexto de requerimientos y requerimientos no funcionales (RNF); enlaza a los RF | architec (requisitos) | 2026-09-13 |
| /docs/atomics-requirements.md | Doc | Requerimientos funcionales numerados (RF), fuente de verdad funcional | usuario; architec (requisitos) | 2026-09-13 |
| /docs/setup.md | Doc | Instalación, entorno, dependencias y base de datos | architec (docs) | 2026-09-11 |
| /docs/architecture.md | Doc | Mapa técnico, puertos/adaptadores con vertical slicing, stack y decisiones | architec (arquitectura) | 2026-09-11 |
| /docs/testing.md | Doc | Protocolo de pruebas y corrección de errores por nivel | architec (qa), designer (qa frontend) | 2026-09-12 |
| /docs/control-de-cambios.md | Doc | Control de cambios y versiones: candado de commits, acta por corte, ramas y PR, versiones y CHANGELOG | leader_architec | 2026-12-10 |
| /docs/sabana-schema.md | Doc | Esquema formal de la sábana diaria y reglas de normalización | architec (requisitos) | 2026-09-11 |
| /docs/versionado-sabanas.md | Doc | Versionado de sábanas por fecha de corte | architec (arquitectura) | 2026-09-11 |
| /docs/consulta-cartera.md | Doc | Contrato de selección, filtros, métricas y resumen del top n | architec (arquitectura) | 2026-09-12 |
| /docs/gestiones.md | Doc | Historial de gestiones de todos los canales: la vista `gestion`, sus estados, quién la usa y sus cortes (T-GES-0; RF-07, buscador y Fase 5) | leader_architec | 2026-12-16 |
| /docs/mapeo-campos.md | Doc | Motor de reglas de mapeo y expresión de campos (RF-12) | architec (arquitectura) | 2026-09-12 |
| /docs/mapeador-encabezados.md | Doc | Diseño técnico del mapeador de encabezados reutilizable (RF-57 a RF-63): formatos, estados, similitud, validación, mapeos recordados, API, componente y cortes | architec (arquitectura) | 2026-10-24 |
| /docs/mapeador-encabezados-interfaz.md | Doc | Reglas de interfaz vinculantes del mapeador de encabezados (T-MAP-F1): montaje del componente `MapeadorEncabezados`, resumen y filtro, estados, campo de carga, problemas, opciones de lectura, pantalla de cargas, accesibilidad, textos y pruebas mínimas | designer (ui) | 2026-10-27 |
| /docs/campos-adicionales-interfaz.md | Doc | Reglas de interfaz vinculantes de los campos adicionales (T-CA-F0, RF-64 a RF-66): crear un campo desde el mapeo (referencia, formulario, errores), cómo se distingue un adicional en las listas de Cartera, el editor, el constructor y el mapeador, y renombrar, archivar y reactivar | designer (ui) | 2026-10-27 |
| /docs/filtro-valores-interfaz.md | Doc | Reglas de interfaz vinculantes del filtro de valores tipo etiqueta y del orden de los filtros (T-FV-F0, RF-67 y RF-68): la lista con cantidades, «(vacío)», incluir o excluir, búsqueda, el valor marcado sin productos, la cascada y su recálculo, y reordenar con arrastre, «Subir»/«Bajar» y anuncio; marca lo que cambia en la campaña de MOWA MES | designer (ui) | 2026-10-28 |
| /docs/interfaz-comun.md | Doc | Reglas de interfaz comunes a todas las pantallas: la barra de navegación (debajo de 48rem cada sección en su fila, sin divisores, desplegable en el flujo, cabecera no fija) y los criterios a 360 px (acciones de fila, placeholders sin información) | leader_designer (ui) | 2026-12-10 |
| /docs/herramientas-interfaz.md | Doc | Reglas de interfaz de Supervisores, Calendario laboral y Datos de contacto (D-2): estructura, estados, textos es/en, 360 px, accesibilidad y pruebas mínimas (T-UX-1) | leader_designer (ui) | 2026-12-16 |
| /docs/portada-interfaz.md | Doc | Reglas de interfaz de la portada: «Hoy», los pasos del día con enlace, las cifras y el diagrama plegado (T-UX-1, PO-1 a PO-3) | leader_designer (ui) | 2026-12-16 |
| /docs/generar-carga-interfaz.md | Doc | Reglas de interfaz de Generar carga: estructura completa, la selección vacía (pendiente de D-3), barra de acción fija, textos es/en, errores, 360 px y pruebas mínimas (T-UX-1) | leader_designer (ui) | 2026-12-16 |
| /docs/cargas-interfaz.md | Doc | Reglas de interfaz de /cargas: el aviso de archivo repetido antes de registrar (T-NUC-F2, V-6), las entradas y salidas entre cortes (T-NUC-F3, RF-03) las cabeceras que cambiaron (T-NUC-F4, V-9) la advertencia de días de atraso que no cuadran (T-NUC-F6, RF-02) y las partes de la asignación (T-NUC-S3, V-11 a V-14) | leader_designer (ui) | 2026-12-11 |
| /docs/cartera-interfaz.md | Doc | Reglas de interfaz de /cartera: el segmento calculado en la segmentación (T-NUC-F1, RF-26) y en la tabla de productos (T-NUC-F5), y su nombre, «Segmento Financiero», en todo el sistema (T-NUC-F6, RF-50) | leader_designer (ui) | 2026-12-11 |
| /docs/generacion-cargas.md | Doc | Generación y exportación de archivos de carga (RF-09, RF-13, RF-15) | architec (arquitectura) | 2026-09-12 |
| /docs/contrato-api.md | Doc | Contrato OpenAPI entre la API y el frontend | architec (arquitectura), designer (ui) | 2026-09-13 |
| /docs/selecciones-guardadas.md | Doc | Selecciones de cartera guardadas y compartidas | architec (arquitectura) | 2026-09-12 |
| /docs/design_ui/ | Carpeta | Guía de diseño de interfaz y marca | usuario; designer (ui) | 2026-09-07 |
| /docs/design_ui/T-UX-1-propuesta.md | Doc | Propuesta de experiencia y estructura de todas las pantallas (T-UX-1): hallazgos por pantalla con prioridad, decisiones del dueño, piezas comunes y patrón común de canal, para la entrega de pulido | leader_designer (ui) | 2026-12-16 |
| /docs/design_ui/brand_guide.json | Doc | Tokens y reglas de marca, fuente de verdad visual | usuario | 2026-09-07 |
| /docs/design_ui/home_flecto.webp | Imagen | Referencia visual para la interfaz | usuario | 2026-09-07 |
| /docs/design_ui/home_orderful.webp | Imagen | Referencia visual para la interfaz | usuario | 2026-09-07 |
| /docs/skills/ | Carpeta | Catálogo de skills reutilizables del proyecto | usuario | 2026-09-13 |
| /docs/skills/coordinador-multiagente.skill | Skill (paquete comprimido) | Coordinación multiagente y estructura de `/docs` | usuario | 2026-09-13 |
| /docs/skills/actualizar-requerimientos-rf.skill | Skill (paquete comprimido) | Integrar requerimientos informales al documento de RF | usuario | 2026-09-13 |
| /docs/agents/ | Carpeta | Organización multiagente: roles, tablero general, registro e historial | leader_architec | 2026-12-10 |
| /docs/agents/README.md | Doc | Convención multiagente: AGENTS.md, firma e informe de commits | architec (docs), designer | 2026-09-12 |
| /docs/agents/_registry.md | Doc | Este registro | architec (docs) | 2026-09-13 |
| /docs/agents/tasks.md | Doc | Tablero general: índice de los tableros por módulo y tareas fuera de los módulos | leader_architec | 2026-12-10 |
| /docs/agents/roles.md | Doc | Roles, alcances, modelo y esfuerzo, skills, MCP y CLI por rol y por módulo; nombres anteriores | leader_architec | 2026-12-10 |
| /docs/agents/historial/ | Carpeta | Lo anterior al 2026-12-10: el tablero completo (`tasks-hasta-2026-12-10.md`) y los documentos de `architec` | leader_architec | 2026-12-10 |
| /docs/modulos/ | Carpeta | Un módulo con coordinator por carpeta: `README.md` (índice y estado), `tareas.md`, `plan.md`, `cortes/`, `tecnico/` (notas de los dev, validadas por el coordinator) e `historial/` | leader_architec | 2026-12-10 |
| /docs/modulos/herramientas/ | Carpeta | Módulo de piezas compartidas (motor de texto, columnas, cargas, mapeador…) | coordinator_herramientas | 2026-12-10 |
| /docs/modulos/whatsmkt/ | Carpeta | Módulo del conector WhatsMKT | coordinator_whatsmkt | 2026-12-10 |
| /docs/modulos/mowa_mes/ | Carpeta | Módulo del conector MOWA MES | coordinator_mowa_mes | 2026-12-10 |
| /docs/agents/historial/architec/profile.md | Doc | Perfil del agente `architec` (arquitectura, requisitos, coordinación general) | architec | 2026-09-13 |
| /docs/modulos/mowa_mes/historial/coordinador/profile.md | Doc | Perfil del coordinador del módulo `mowa_mes` | architec; coordinador_modulo_mowa_mes | 2026-09-13 |
| /docs/modulos/mowa_mes/historial/dev_backend/profile.md | Doc | Perfil del desarrollador backend del módulo `mowa_mes` (E2E y calidad de código) | architec; dev_backend_modulo_mowa_mes | 2026-09-13 |
| /docs/modulos/mowa_mes/historial/dev_frontend/profile.md | Doc | Perfil del desarrollador frontend del módulo `mowa_mes` (pruebas unitarias, coordinación con designer) | architec; dev_frontend_modulo_mowa_mes | 2026-09-13 |
| /docs/modulos/mowa_mes/plan.md | Doc | Plan de ejecución del módulo `mowa_mes` (T-MM-C1): diseño confirmado, secuencia, criterio de listo y consultas escaladas | coordinador_modulo_mowa_mes | 2026-09-13 |
| /docs/modulos/mowa_mes/historial/coordinador/briefs-agregados.md | Doc | Encargos listos para enviar de los agregados RF-MM-23 a 26 (F6-A, B8 y F6-B), con las reglas de interfaz de `designer` | coordinador_modulo_mowa_mes | 2026-09-28 |
| /docs/modulos/mowa_mes/historial/coordinador/revision-c3.md | Doc | Revisión de los agregados RF-MM-23 a 26 (T-MM-C3): commits, trazabilidad, decisiones, rendimiento y pasada manual | coordinador_modulo_mowa_mes | 2026-09-28 |
| /docs/modulos/mowa_mes/historial/coordinador/revision-c4.md | Doc | Revisión de GSM-7 (RF-MM-27, RF-MM-19 ampliado), M3 (RF-MM-17) y la parte de MOWA MES de RF-55 (T-MM-C4): commits, trazabilidad, decisiones, rendimiento y lo que encontró la revisión | coordinador_modulo_mowa_mes | 2026-10-24 |
| /docs/modulos/mowa_mes/historial/coordinador/revision-c5.md | Doc | Revisión de los extendidos de GSM-7 transliterados (RF-MM-27 ampliado, cierra S-MM-9; T-MM-C5): cortes, trazabilidad, constantes que cambian, decisiones, verificación y lo que encontró la revisión | coordinador_modulo_mowa_mes | 2026-10-27 |
| /docs/modulos/mowa_mes/historial/coordinador/revision-c6.md | Doc | Revisión de la descripción de campaña de hasta 100 caracteres y el botón «Copiar» (RF-MM-04 ampliado, cierra S-MM-3; T-MM-C6): cortes, trazabilidad, decisiones, verificación y lo que encontró la revisión | coordinador_modulo_mowa_mes | 2026-10-27 |
| /docs/modulos/mowa_mes/historial/coordinador/revision-c7.md | Doc | Revisión de la descripción de campaña de una sola línea (RF-MM-04, T-MM-C7): cortes, trazabilidad, decisiones, atajos aceptados, verificación y lo que encontró la revisión | coordinador_modulo_mowa_mes | 2026-10-27 |
| /docs/modulos/mowa_mes/historial/coordinador/revision-c2.md | Doc | Revisión integral del módulo `mowa_mes` (T-MM-C2): commits, trazabilidad de RF con pruebas, decisiones y pendientes | coordinador_modulo_mowa_mes | 2026-09-19 |
| /docs/motor-texto-enriquecido.md | Doc | Diseño técnico del motor de texto enriquecido y del constructor de columnas dinámicas (RF-42 a RF-54): estado actual, migración de MOWA MES, contratos, catálogo de funciones, riesgos | architec (arquitectura) | 2026-09-29 |
| /docs/textos-guardados.md | Doc | Textos guardados y versionados por contexto (RF-69, T-HI-B4): modelo, contextos registrables por cada módulo, API y decisiones (deshabilitar y habilitar, nombre ocupado, listado sin deshabilitados) | dev_backend_herramientas_implementadas | 2026-11-03 |
| /docs/motor-texto-enriquecido-interfaz.md | Doc | Reglas de interfaz vinculantes del motor de texto enriquecido y del constructor de columnas (T-MTE-F1): editor de piezas en línea, previsualización, errores en su lugar, variantes por segmento y reparto de componentes compartidos; §14, los ganchos para un canal: decorar las píldoras, aviso, segundo contador, ir a la píldora y antesDeGuardar (T-WM-F5) | designer (ui) | 2026-12-15 |
| /docs/mowa-mes-interfaz.md | Doc | Reglas de interfaz vinculantes de MOWA MES (T-MM-D11, RF-MM-36 y T-MM-C11): catálogo de iconos concepto → icono, tamaños, alineación, color y cuándo no va un icono; el medidor del límite mensual; campañas descartadas y pendientes de reporte; versiones de speech deshabilitadas; el panel «Para subir a MES»; las confirmaciones; y los textos en es y en | designer (ui) | 2026-10-30 |
| /docs/modulos/herramientas/historial/coordinador/profile.md | Doc | Perfil del coordinador del motor de texto enriquecido | architec; coordinador_herramientas_implementadas | 2026-09-29 |
| /docs/modulos/herramientas/plan.md | Doc | Plan de ejecución del motor de texto enriquecido (T-MTE-C1): contraste del diseño con el código, ajustes D1 a D12, cortes y orden | coordinador_herramientas_implementadas | 2026-09-29 |
| /docs/modulos/herramientas/historial/dev_backend/profile.md | Doc | Perfil del desarrollador backend del motor de texto enriquecido | architec; dev_backend_herramientas_implementadas | 2026-09-29 |
| /docs/modulos/herramientas/historial/dev_frontend/profile.md | Doc | Perfil del desarrollador frontend del motor de texto enriquecido (bajo las reglas de designer) | architec; dev_frontend_herramientas_implementadas | 2026-09-29 |
| /docs/modulos/herramientas/historial/dev_frontend/plan-f3-f4.md | Doc | Plan de F3 (constructor de columnas) y F4 (speech v2 en MOWA MES): pantallas, estados, escenarios de Playwright, pruebas y preguntas de contrato | dev_frontend_herramientas_implementadas | 2026-10-01 |
| /docs/modulos/herramientas/historial/dev_frontend/dudas-designer.md | Doc | Dudas de F3 y F4 para `designer` (frontera de variantes, montaje de componentes, navegación, claves i18n) | dev_frontend_herramientas_implementadas | 2026-10-01 |
| /docs/modulos/herramientas/historial/dev_frontend/plan-f5.md | Doc | Plan de F5, la pantalla «Generar carga» (`/generar-carga`): flujo, estados, contrato y pruebas, aprobado por `designer` | dev_frontend_herramientas_implementadas | 2026-10-16 |
| /docs/modulos/whatsmkt/historial/coordinador/profile.md | Doc | Perfil del coordinador del módulo `whatsmkt` | architec | 2026-11-02 |
| /docs/modulos/whatsmkt/historial/dev_backend/profile.md | Doc | Perfil del desarrollador backend del módulo `whatsmkt` | architec | 2026-11-02 |
| /docs/modulos/whatsmkt/historial/dev_frontend/profile.md | Doc | Perfil del desarrollador frontend del módulo `whatsmkt` | architec | 2026-11-02 |
| /docs/modulos/whatsmkt/historial/tareas-hechas.md | Doc | Tareas cerradas del módulo `whatsmkt` desde el 2026-12-10, con su corte | coordinator_whatsmkt | 2026-12-10 |
| /docs/modulos/mowa_mes/historial/tareas-hechas.md | Doc | Tareas cerradas del módulo `mowa_mes` desde el 2026-12-10, con su corte | leader_architec | 2026-12-15 |
| /docs/modulos/herramientas/historial/tareas-hechas.md | Doc | Tareas cerradas del módulo `herramientas` desde el 2026-12-10, con su corte | leader_architec | 2026-12-11 |
| /docs/modulos/whatsmkt/cortes/ | Carpeta | Un archivo por corte del módulo `whatsmkt` (`<ID>.md`): objetivo, interfaz pública, criterios de aceptación y capas | coordinator_whatsmkt | 2026-12-10 |
| /docs/modulos/mowa_mes/cortes/ | Carpeta | Un archivo por corte del módulo `mowa_mes` (`<ID>.md`): objetivo, interfaz pública, criterios de aceptación y capas | coordinator_mowa_mes | 2026-12-14 |
| /docs/modulos/herramientas/historial/coordinador/revision-c2.md | Doc | Revisión integral del motor de texto enriquecido (T-MTE-C2): trazabilidad de RF-42 a RF-54, hallazgos, límites, lecciones y commits | coordinador_herramientas_implementadas | 2026-10-19 |
| /docs/requerimientos-mowa-mes.md | Doc | Requerimientos del conector SMS MOWA MES (RF-MM-01 a RF-MM-22), decisiones y evidencia de los ejemplos | architec (requisitos) | 2026-09-13 |
| /docs/requerimientos-whatsmkt.md | Doc | Requerimientos del conector de WhatsApp WhatsMKT (RF-WM-01 a RF-WM-44): plataforma, programación, archivo desde el constructor, mensaje por segmento, adjuntos, ficha y conciliación; decisiones, evidencia agregada, supuestos S-WM y dudas DU-WM | coordinador_modulo_whatsmkt | 2026-11-02 |
| /docs/whatsmkt-interfaz.md | Doc | Reglas de interfaz vinculantes de las pantallas de WhatsMKT (campaña, seguimiento y configuración): orden de secciones, campos condicionales, lote por segmento, fichas «Para subir a WhatsMKT», errores por código, textos es/en, 360 px, accesibilidad y pruebas mínimas; §13, los seis rangos del Segmento Financiero (T-WM-F11); §14, las macros del archivo de cada campaña (T-WM-F12); §15, el lote es una campaña (T-WM-F13); §16, la campaña y sus cargas (T-WM-F13); §17, la fase B: el mensaje con variables y funciones (T-WM-D2) | designer | 2026-12-15 |

## Pendientes de incorporar formalmente a la skill

Rutas o convenciones que aún no encajan en la sección 1 de
`coordinador-multiagente/SKILL.md`. Se listan aquí hasta que el usuario pida
una actualización formal de la skill.

| Ruta | Propósito (inferido) | Detectada por | Fecha |
|---|---|---|---|
| /docs/atomics-requirements.md | La skill da `requirements.md` como documento RF canónico, pero en este proyecto los RF numerados viven aquí y `requirements.md` es su resumen con los RNF | architec | 2026-09-13 |
| /docs/*.md de contrato por módulo (`consulta-cartera.md`, `mapeo-campos.md`, `generacion-cargas.md`, `contrato-api.md`, `selecciones-guardadas.md`, `sabana-schema.md`, `versionado-sabanas.md`, `testing.md`, `architecture.md`) | Documentos técnicos por módulo o transversales, fuera de las siete rutas base de la skill | architec | 2026-09-13 |
| /docs/skills/*.skill | Las skills se distribuyen como paquetes comprimidos (`.skill`), no como carpetas con `SKILL.md` legibles directamente | architec | 2026-09-13 |

# CLAUDE.md

@AGENTS.md

Instrucciones específicas para Claude Code (además de lo anterior):

- Al trabajar dentro de `frontend/`, respeta también `frontend/AGENTS.md`.
- La documentación completa de arquitectura, requerimientos, módulos y planificación vive en `docs/`. Léela antes de proponer cambios estructurales.
- Este workspace corre en Windows (PowerShell). Usa las herramientas dedicadas (Read/Edit/Grep/Glob) en vez de comandos de shell equivalentes.
- **Si eres la sesión principal** (no un subagente), eres leader_architec, en Opus 5.5 con esfuerzo `xhigh`. Al empezar, invoca la skill `operacion-multiagente`. Al resto de los agentes los ejecutas como subagentes, definidos en `.claude/agents/` (ver `docs/agents/roles.md`).
- **Si la sesión se llama `leader_designer_auto_cusco`,** eres leader_designer y no leader_architec: sigue `.claude/agents/leader_designer.md` y no lances subagentes de módulo. Con leader_architec (`leader_architec_auto_cusco`) te comunicas por SendMessage.
- **Si eres un subagente,** tu rol, tu modelo y tu esfuerzo los fija tu archivo en `.claude/agents/`. Las líneas de este archivo sobre la sesión principal no son para ti.
- **Corte de complejidad alta.** Si lanzas un `dev_backend_*` o un `dev_frontend_*` para un corte marcado así, pásale `effort: high` en la herramienta Agent. Para el resto, no fijes ni el modelo ni el esfuerzo al lanzar: los define el archivo del agente.
- **No fijes `CLAUDE_CODE_EFFORT_LEVEL`:** pisa el esfuerzo de todos los agentes.
- **En este repo no se usa la skill de usuario `coordinador-multiagente`.** La reemplaza `operacion-multiagente`, que conoce las rutas reales: `docs/atomics-requirements.md`, `docs/modulos/` y `docs/*-interfaz.md`.

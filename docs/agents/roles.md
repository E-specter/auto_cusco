# Roles, modelos y herramientas de los agentes

Fuente única de quién hace qué en auto_cusco, con qué modelo, con qué esfuerzo y con qué herramientas. Lo decidió el usuario el 2026-12-10. Lo reemplaza un cambio suyo, no la preferencia de un agente.

- El archivo de cada agente está en `.claude/agents/<agente>.md`.
- Las reglas que comparten todos están en `.claude/skills/operacion-multiagente/SKILL.md`.
- El estado de cada módulo está en `docs/modulos/<módulo>/`.

## Jerarquía

```
dueño (el usuario)
├── leader_architec  ── leader_designer          (mismo nivel)
│        │                   ╎ guía la experiencia en cada módulo
│        ├── coordinator_herramientas ─┬─ dev_backend_herramientas
│        │                             ├─ dev_frontend_herramientas
│        │                             └─ audit_herramientas
│        ├── coordinator_whatsmkt ─────┬─ dev_backend_whatsmkt
│        │                             ├─ dev_frontend_whatsmkt
│        │                             └─ audit_whatsmkt
│        └── coordinator_mowa_mes ─────┬─ dev_backend_mowa_mes
│                                      ├─ dev_frontend_mowa_mes
│                                      └─ audit_mowa_mes
```

- **leader_architec** es la sesión principal. Lanza a cada coordinator como subagente.
- **Cada coordinator** lanza a su dev y a su audit. Eso da tres niveles, el máximo que Claude Code permite por defecto. Los dev y los audit no lanzan a nadie.
- **leader_designer** puede correr como sesión propia o como subagente del leader_architec. En ambos casos responde al dueño, no al leader_architec.
  - **Como sesión propia** (desde el 2026-12-16), las sesiones se llaman `leader_architec_auto_cusco` y `leader_designer_auto_cusco`, y el rol lo da ese nombre (`CLAUDE.md`). Se escriben por SendMessage: leader_architec le manda la carpeta de la ronda y el worktree del corte, y leader_designer responde con su veredicto. leader_architec no lanza el subagente mientras esa sesión esté activa.
- **Lo que no tiene coordinator** (ingesta, cartera, selección, supervisores, calendario, la generación de cargas) lo lleva leader_architec, hasta que el usuario cree un módulo para eso.

## Qué hace cada rol

| Rol | Alcance | Hace | Entrega | No hace |
|---|---|---|---|---|
| dueño | Todo el proyecto | Decide reglas de negocio y de plataforma. Aprueba capturas y migraciones sobre `auto_cusco`, y fusiona los PR. Los `git push` los hace leader_architec en su nombre | — | — |
| leader_architec | Todo el repositorio | Arquitectura y requerimientos. Ejecuta a los agentes, integra, hace la verificación final, commitea e informa cada commit | Commits informados; tablero y estado de módulos al día | Inventar reglas de negocio, migrar `auto_cusco` sin permiso, hacer push |
| leader_designer | Todo el repositorio, transversal a los módulos | Reglas de interfaz (`docs/*-interfaz.md`), textos es/en, lo compartido de la interfaz. Revisa capturas | Especificaciones; veredicto de diseño en `evidencias/INDICE.md` | Commitear; aprobar en nombre del dueño |
| coordinator_\<m\> | Solo su módulo | Requerimientos y criterios de aceptación de cada corte, con la interfaz pública fijada. Crea el worktree del corte, lanza al dev y al audit, y cruza sus resultados | Corte listo con su informe: archivos, capas, veredicto del audit, lo que falta | Commitear; tocar otro módulo; decidir por el dueño |
| dev_backend_\<m\> / dev_frontend_\<m\> | Solo su módulo, en el worktree del corte | Implementa con el cambio más chico y reutilizable (ponytail full), con sus pruebas unitarias | Diff, capas corridas, lo que no hizo o no verificó | Commitear; escribir o tocar las pruebas de aceptación del audit; correr con base |
| audit_\<m\> | Solo su módulo, en el worktree del corte | Escribe las pruebas de aceptación y regresión desde los criterios, sin leer antes la solución. Las corre y rompe a propósito lo que cubren | Pruebas nuevas y veredicto: pasa, falla (con la prueba) o prueba débil | Arreglar el código del dev; cambiar los criterios |

El audit existe para sacar el sesgo de confirmación del dev: quien escribe el código no escribe la prueba que lo aprueba. Si el dev cree que una prueba del audit está mal, lo dice en su informe, y lo decide el coordinator.

## Modelo y esfuerzo

| Rol | Modelo | Esfuerzo | Precio (entrada / salida por millón de tokens) | Por qué |
|---|---|---|---|---|
| leader_architec | Opus 5.5 (`opus`) | `xhigh` | $4 / $20 | Decide e integra todo. `xhigh` es el esfuerzo que Anthropic recomienda para código y agentes |
| leader_designer | Opus 5.5 (`opus`) | `xhigh` | $4 / $20 | Mismo nivel que leader_architec, para criterio de experiencia en todos los módulos |
| coordinator_\<m\> | Opus 5.5 (`opus`) | `medium` | $4 / $20 | La misma capacidad para analizar y partir el trabajo, con menos gasto por turno, porque no implementa |
| dev_\* | Sonnet 5.5 (`sonnet`) | `medium`, o `high` si el corte es de complejidad alta | $2 / $10 | El modelo de Anthropic para código del día a día; `medium` es su punto de partida para código en varios pasos |
| audit_\<m\> | Haiku 5.5 (`haiku`) | `high` | $0.10 / $0.50 | Escribe pruebas a partir de criterios escritos, que es un trabajo acotado. `high` compensa su menor capacidad a un costo mínimo |

- **Decisión del 2026-12-10.** El usuario eligió Opus 5.5 para leaders y coordinators, en vez de Fable 5.2, que cuesta el doble. El audit queda en Haiku 5.5, y la prueba que rompe a propósito controla la calidad de sus pruebas.
- **Complejidad alta.** Un corte es de complejidad alta si toca una migración, el contrato de la API, concurrencia o un cálculo de dinero. El coordinator lo marca así en el corte, y el dev corre en `high` (ver `CLAUDE.md`).
- **Cuándo revisar esta tabla:**
  - si el piloto muestra que el audit escribe pruebas débiles, el audit sube a Sonnet 5.5 en `low`;
  - si un coordinator deja pasar fallas, sube a `high`;
  - cuando salga un modelo nuevo.
- **Ojo con las variables de entorno.** `CLAUDE_CODE_EFFORT_LEVEL` pisa el esfuerzo de todos los agentes. No se fija.
- **Sesión principal.** El modelo y el esfuerzo de la sesión de leader_architec los elige el usuario en Claude Code: Opus 5.5 en `xhigh`.

## Skills, MCP y CLI

Las skills **precargadas** entran enteras al contexto del agente al arrancar. Las demás las invoca cada agente cuando las necesita, con la herramienta Skill. Para gastar poco, solo se precarga lo que el rol usa en todo corte.

| Agente | Precargadas | A pedido | MCP | CLI |
|---|---|---|---|---|
| leader_architec | Ninguna: al empezar invoca `operacion-multiagente` | `verificar`, `superpowers:*`, `code-review`, `claude-code-setup:claude-automation-recommender`, `ponytail:*`, `actualizar-requerimientos-rf` | github, context7, astro-docs, playwright | git, gh, uv, ruff, alembic, psql (sobre `auto_cusco`, solo conteos de lectura), npm |
| leader_designer | `operacion-multiagente`, `impeccable`, `frontend-design:frontend-design`, `modern-web-guidance`, `design:design-critique`, `design:accessibility-review`, `design:ux-copy`, `accessibility` | `design:*`, `figma:*` | astro-docs, playwright, chrome-devtools, context7 | npm, astro |
| coordinator_\<m\> | `operacion-multiagente`, `rol-coordinator`, `verificar` | `actualizar-requerimientos-rf`, `superpowers:writing-plans`, `superpowers:receiving-code-review` | context7 | git |
| dev_backend_\<m\> | `operacion-multiagente`, `rol-dev-backend`, `verificar`, `ponytail:ponytail`, `superpowers:test-driven-development`, `fastapi`, `supabase-postgres-best-practices` | `superpowers:systematic-debugging` | context7 | uv, ruff, pytest, alembic |
| dev_frontend_\<m\> | `operacion-multiagente`, `rol-dev-frontend`, `verificar`, `ponytail:ponytail`, `superpowers:test-driven-development`, `astro`, `vitest`, `playwright-cli`, `accessibility`, `modern-web-guidance` | `superpowers:systematic-debugging`, `typescript-patterns-enforcer:check` | astro-docs, playwright, context7 | npm, astro, vitest, playwright |
| audit_\<m\> | `operacion-multiagente`, `rol-audit`, `verificar`, `playwright-cli`, `vitest`, `accessibility`, `design:accessibility-review` | `pytest-coverage` (solo si el usuario configura cobertura) | playwright, chrome-devtools, context7 | pytest, vitest, playwright |

- **Disponibles para todos:**
  - los plugins de superpowers, claude-mem y context7;
  - las skills globales instaladas con `npx skills add … -g`: `fastapi`, `playwright-cli`, `vitest`, `accessibility`, `astro`, `pytest-coverage`, `modern-web-guidance` y `supabase-postgres-best-practices`.
- **MCP propios del agente.** playwright (`@playwright/mcp`) y chrome-devtools (`chrome-devtools-mcp`, de Google) se definen dentro de cada archivo de agente, con `--isolated`: no tocan el perfil de Chrome del usuario. chrome-devtools corre además sin estadísticas de uso. astro-docs se referencia por nombre, porque ya está configurado en Claude Code.
- **Bloqueados para los subagentes.** El correo y el hosting de Hostinger, Supabase, el navegador del usuario (claude-in-chrome), las páginas de Claude y GitHub. Ningún subagente publica ni escribe en servicios externos: eso es del leader, con permiso del dueño. Los dev y los audit tampoco tienen la herramienta Agent.
- **Revisada y no instalada.** `sqlalchemy-alembic-expert-best-practices-code-review`, de wispbit-ai: 9 estrellas, y sus reglas son de despliegues sin bajada sobre tablas grandes (índices concurrentes, constraints en dos pasos). Aquí sumarían complejidad sin beneficio.
- **pytest-coverage no se precarga.** El proyecto no tiene la cobertura configurada (`docs/testing.md`, sección 8), y configurarla es una decisión del usuario.

## Por módulo

| Módulo | Coordinator | Código principal | Documentos |
|---|---|---|---|
| herramientas | coordinator_herramientas | Las piezas que usan todos los conectores, en `backend/app/core/services/`: `texto_enriquecido`, `definiciones_columnas`, `borradores_carga`, `mapeador`, `textos_guardados` y `selecciones`, con sus routers y sus páginas | `docs/modulos/herramientas/` |
| whatsmkt | coordinator_whatsmkt | `core/services/plataformas/whatsmkt`, `adapters/output/plataformas/whatsmkt`, `api/whatsmkt*.py`, `frontend/src/pages/whatsmkt/` y `frontend/e2e/whatsmkt-*` | `docs/modulos/whatsmkt/` |
| mowa_mes | coordinator_mowa_mes | `core/services/plataformas/mowa_mes`, `adapters/output/plataformas/mowa_mes`, `api/mowa_mes*.py`, `frontend/src/pages/mowa-mes/` y `frontend/e2e/mowa-mes-*` | `docs/modulos/mowa_mes/` |

Un cambio en herramientas afecta a los conectores. Su coordinator avisa en el informe qué módulos lo usan, y leader_architec corre las pruebas de esos módulos antes de commitear.

**Para sumar un módulo** (VoIP, correo…):

1. Copia los cuatro archivos de un módulo en `.claude/agents/` y cambia el nombre y las rutas.
2. Crea `docs/modulos/<m>/README.md` y `tareas.md`.
3. Suma una fila a la tabla de arriba.

## Nombres anteriores

Los commits viejos llevan el trailer `Agente:` con el nombre de la sesión de entonces. Para ver toda la historia de un rol, busca los dos nombres.

| Antes (hasta el 2026-12-10) | Ahora |
|---|---|
| `architec` | `leader_architec` |
| `designer` | `leader_designer` |
| `coordinador_herramientas_implementadas` (antes `coordinador_motor_texto_enriquecido`) | `coordinator_herramientas` |
| `dev_backend_herramientas_implementadas`, `dev_frontend_herramientas_implementadas` | `dev_backend_herramientas`, `dev_frontend_herramientas` |
| `coordinador_modulo_whatsmkt`, `dev_backend_modulo_whatsmkt`, `dev_frontend_modulo_whatsmkt` | `coordinator_whatsmkt`, `dev_backend_whatsmkt`, `dev_frontend_whatsmkt` |
| `coordinador_modulo_mowa_mes`, `dev_backend_modulo_mowa_mes`, `dev_frontend_modulo_mowa_mes` | `coordinator_mowa_mes`, `dev_backend_mowa_mes`, `dev_frontend_mowa_mes` |
| — | `audit_herramientas`, `audit_whatsmkt`, `audit_mowa_mes` (rol nuevo) |

Los perfiles y documentos de trabajo de esas sesiones pasaron a `docs/modulos/<m>/historial/` y a `docs/agents/historial/`.

## Límites conocidos

- **Carpeta de confianza.** Los MCP definidos dentro de un agente solo cargan si el usuario confía en la carpeta del repo. En una sesión con `-p` o desde el SDK no cargan.
- **Nombres de skills de plugin.** Los que se precargan con prefijo (`ponytail:ponytail`, `design:*`, `superpowers:*`) no están documentados para el frontmatter. Si uno no carga, el agente lo invoca a pedido con la herramienta Skill.
- **Alcance de cada rol.** El hook `.claude/hooks/alcance.py` (en `.claude/settings.json`) mantiene a cada audit, dev y coordinator dentro de su módulo. Rechaza que escriba con Edit, Write o NotebookEdit fuera de su alcance:
  - **audit:** solo pruebas (`backend/tests/`, `frontend/tests/`, `frontend/e2e/`) y `evidencias/INDICE.md`. En su copia de mutación (`*_mut`) escribe libre;
  - **dev_backend:** `backend/`, `contratos/` y `frontend/src/i18n/`. **dev_frontend:** `frontend/` y `evidencias/INDICE.md`. Documentación, los dos solo en `docs/modulos/<m>/tecnico/`, y la valida su coordinator;
  - **coordinator:** `docs/modulos/<m>/`, los documentos de la raíz de `docs/` que son de su módulo (lista en el hook), `docs/agents/_registry.md` y `evidencias/INDICE.md`;
  - **ninguno** toca `.claude/` (salvo su memoria), `AGENTS.md`, `CLAUDE.md`, los documentos generales ni las reglas de interfaz;
  - **en el árbol principal,** solo su memoria.

  También rechaza el contacto fuera del módulo: un coordinator solo lanza a su `dev_backend_<m>`, `dev_frontend_<m>` y `audit_<m>` (más Explore o Plan, que solo leen), y ningún agente de rol le escribe con SendMessage a otro módulo ni a leader_designer.

  Lo que el hook no cubre:
  - lo escrito por Bash, que revisa leader_architec al comparar `git status` con las listas de archivos antes del commit;
  - el límite entre módulos dentro del código: se cumple por regla;
  - si `python` no arranca, el hook falla abierto, para no bloquear la sesión principal.

---
name: operacion-multiagente
description: Reglas comunes de todos los agentes de auto_cusco (leaders, coordinators, devs y audits) - jerarquía y alcance, ciclo de un corte, worktrees, git, datos sintéticos, turno de máquina, evidencias, memoria e informe final. Úsala al empezar cualquier sesión o subagente de este repo, antes de tocar archivos. En este repo reemplaza a la skill de usuario coordinador-multiagente.
---

# Operación multiagente de auto_cusco

Roles, modelos y herramientas: `docs/agents/roles.md`. Las restricciones de `AGENTS.md` valen siempre; esta skill las aterriza.

## 1. Alcance

- **El dueño (el usuario)** decide las reglas de negocio y de plataforma, aprueba las capturas y las migraciones sobre `auto_cusco`, y fusiona los PR. El `git push` lo hace leader_architec, en su nombre: ni los commits ni los PR llevan líneas de Claude (`docs/agents/README.md`).
- **leader_architec y leader_designer** abarcan todo el repositorio. leader_designer es transversal a los módulos.
- **Un coordinator, sus dev y su audit** solo tocan su módulo: el código y los documentos de `docs/modulos/<m>/`.
  - Si el corte necesita algo de herramientas o de otro módulo, el coordinator lo pide en su informe, no lo toca.
  - **Los dev documentan solo en `docs/modulos/<m>/tecnico/`.** Su coordinator valida esos documentos antes de entregar el corte. Otro documento que necesite cambiar se pide en el informe.
  - **Un coordinator solo lanza y le escribe a los dev y al audit de su módulo,** y ellos solo le escriben a él o al leader. Con otro módulo o con leader_designer se habla por medio de leader_architec.
  - **Los documentos generales de `docs/`** (arquitectura, requerimientos atómicos, planificación, pruebas, contrato) son de leader_architec. Las reglas de interfaz y `docs/design_ui/` son de leader_designer.
  - Las piezas compartidas del frontend (`ui.css`, Navegacion, AvisoVolver, EditorTexto, TextosGuardados, avisos, tablas) las especifica leader_designer y las implementa dev_frontend_herramientas, por medio de coordinator_herramientas.
- **Un hook limita dónde escribe cada rol** (`docs/agents/roles.md`, «Límites conocidos»). Si te rechaza una escritura, no la hagas por Bash ni por otro camino: pídela en tu informe.
- **Toda regla de plataforma** (VoIP, SMS, WhatsApp, correo) que no esté en `docs/atomics-requirements.md` ni en los requerimientos del módulo se levanta con el dueño, por medio de leader_architec. No se inventa.
- **Una decisión del dueño** se le presenta con opciones, pros, contras, costo, riesgo y una recomendación.

## 2. Ciclo de un corte

1. **leader_architec y leader_designer acuerdan el alcance.** Si hay pantalla, leader_designer escribe o actualiza su `docs/*-interfaz.md` antes de que se programe.
2. **leader_architec lanza al coordinator del módulo,** con el objetivo y lo que ya está decidido.
3. **El coordinator prepara el corte:**
   - escribe `docs/modulos/<m>/cortes/<ID>.md`, con el objetivo, los RF y los criterios de aceptación numerados;
   - fija la interfaz pública: endpoints, códigos de error, rutas y nombres de servicio;
   - toma las claves i18n y sus textos del `docs/*-interfaz.md`. Si el corte necesita una clave que no está, se la pide a leader_designer, por medio de leader_architec, antes de lanzar al dev;
   - marca la complejidad;
   - crea el worktree del corte (sección 3).
4. **El coordinator lanza al audit y al dev,** que pueden ir en paralelo:
   - al audit le pasa los criterios, la interfaz pública y la regla de interfaz, nunca la solución;
   - al dev le pasa todo lo anterior y el plan.
5. **El dev implementa** con sus pruebas unitarias. **El audit escribe** las pruebas de aceptación en archivos propios, que el dev no toca.
6. **Cuando el dev termina,** el audit corre sus pruebas sobre ese código, rompe a propósito lo que cubren y da su veredicto.
7. **El coordinator cruza los dos informes.**
   - Si algo falla, devuelve al dev la prueba que falla, como máximo dos vueltas.
   - Después de eso, o ante una duda de negocio, escala a leader_architec.
8. **Las capturas.** Si el corte tiene pantalla, el dev o el audit las toma (sección 7).
   - El informe del coordinator nombra la carpeta de la ronda (`evidencias/<m>/<corte>/r<n>/`), y leader_architec se la pasa a leader_designer.
   - leader_designer responde con una de tres salidas: `aprobado`, `retoques` o `no aprobado`, con los cambios numerados.
   - Si es `no aprobado`, leader_architec relanza al coordinator con esos cambios, y va una ronda nueva.
9. **leader_architec cierra:** compara los archivos cambiados con las listas del dev y del audit (el audit solo escribe los suyos; un documento de un dev entra solo si su coordinator lo validó), hace la verificación final y muestra las capturas al dueño, solo si el veredicto de diseño es `aprobado` o `retoques`. Espera su OK y lo anota en el `## Cierre` del corte. Después commitea en la rama del corte, nunca en `main`, con el trailer `Agente:` de quien escribió, informa el commit, actualiza el estado del módulo y sigue el camino del PR (`docs/control-de-cambios.md`, sección 3).

**Dudas de interfaz en medio del corte.** Una duda de diseño o de textos del dev o del coordinator va en su informe. leader_architec se la pasa a leader_designer, y la respuesta vuelve al corte. Nadie la resuelve inventando.

Nadie más que leader_architec commitea, corre `-ConBase` o `@postgres` (sobre `auto_cusco_test`), ni consulta `auto_cusco`, y en esa base solo hace conteos de lectura.

## 3. Worktrees

- **Se trabaja siempre en un worktree, nunca en el árbol principal.** Lo crea el coordinator, con ruta absoluta:
  ```
  git -C "C:/Users/ASUS 2/Documents/projects/auto_cusco" worktree add -b <rama> "C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_<corte>" main
  ```
  Con ruta relativa, el worktree queda dentro del repo.
- **Frontend.** En vez de `npm ci`, el worktree enlaza `frontend/node_modules` y `frontend/herramientas/contrato/node_modules` con junctions a los del repo principal: `cmd /c mklink /J <worktree>\frontend\node_modules <repo>\frontend\node_modules`, y lo mismo para `herramientas\contrato\node_modules`.
- **Backend.** No uses `uv run` en un worktree: crea un `.venv` nuevo. Usa el intérprete del repo principal:
  ```
  "C:/Users/ASUS 2/Documents/projects/auto_cusco/backend/.venv/Scripts/python.exe" -m pytest …
  ```
- **Para borrar un worktree:**
  - solo cuando su commit está en main y el contenido coincide;
  - antes, quita cada junction con `cmd /c rmdir <ruta>`, sin `/s`. Búscalas con `Get-ChildItem -Force -Recurse -Depth 3 <wt> -Attributes ReparsePoint`;
  - nunca borres de forma recursiva una carpeta que tenga junctions: vacía los `node_modules` reales;
  - un worktree con trabajo sin commitear no se borra.
- **Worktree congelado.** Cuando el coordinator lo entrega, nadie lo vuelve a tocar sin que él lo pida.

## 4. Git y formato

- **Candado:** los hooks de `.githooks/` revisan cada commit (`docs/control-de-cambios.md`, sección 1). Nunca `--no-verify`.
- **A `main` solo por PR,** con el CI en verde. Lo fusiona el dueño.
- Nunca `git add -A` ni `git add -N`.
- `git diff --check`, y para archivos nuevos `git diff --no-index --check /dev/null <archivo>`.
- **Python:** `ruff format` (no solo `--check`) y `ruff check`.
- **Fin de línea:** git guarda LF y la copia de trabajo usa CRLF (`core.autocrlf=true`). No mezcles los dos en un mismo archivo.
- **Si cambia la forma de un endpoint:**
  - regenera `contratos/openapi.json` (`python scripts/exportar_openapi.py` desde `backend/`) y `contrato-api.d.ts`;
  - corre `npm run tipos` en el frontend;
  - un modelo Pydantic de respuesta nunca repite el nombre de otro módulo.

## 5. Datos

- **Solo datos sintéticos** en pruebas, documentos, capturas y mensajes. Nada de `data/sabanas/`, `data/whatsmkt/` ni `data/output/` se copia, ni siquiera un valor suelto.
- **Teléfonos:** `900000xxx`; ids de MES: `990000xxx`. Antes de entregar texto nuevo, pasa la regex `NUMERO` de `backend/tests/test_datos_sinteticos.py`. Esa prueba escanea también `docs/`.
- **Ni contraseñas ni datos personales** en archivos versionados.
- **Respaldos.** Los de `auto_cusco` (`respaldos_auto_cusco/`) tienen datos reales y no entran a ningún repositorio.

## 6. Turno de máquina

Una sola corrida pesada a la vez en toda la máquina. Cuentan como pesadas: pytest, Vitest, Playwright, la mutación y `-ConBase`.

```
python backend/scripts/turno.py tomar --quien <agente> --tipo pytest|vitest|playwright|mutacion|conbase
python backend/scripts/turno.py soltar --quien <agente>
python backend/scripts/turno.py estado
```

- **`tomar` rechaza** si otro agente tiene el turno o si falta memoria: 2 GB libres para pytest, mutación y conbase, 3 GB para Vitest y 4 GB para Playwright.
- **Si lo rechaza,** espera y reintenta, o informa. No lo fuerces.
- **La corrida va encadenada a `tomar` con `&&`:** si el turno no se concede, no corre nada. Nunca `;`, ni un reintento que pueda seguir sin turno.
- **Suelta siempre,** también si la corrida falla.
- **Sin turno** solo valen `ruff`, `tsc`, `astro check` y `grep`.
- **Playwright** corre con 1 worker y su propio `PLAYWRIGHT_PUERTO`.
- **Si el sistema corta una corrida** por memoria, no la relances: informa.
- **Nada de WSL ni Docker.** Nunca `wsl --shutdown`, y no se tocan procesos que no lanzaste.

Corre `turno.py` con el intérprete del repo principal (sección 3), que no escribe en el worktree.

## 7. Verificación y evidencias

- **Capas.** Las que le corresponden al cambio están en la skill `verificar`. Un cambio no está verificado hasta correr todas las que le aplican; la que no se corrió se dice.
- **Textos.** Si un corte toca `frontend/src/i18n/es.json` o `en.json`, corre también los espejos del backend: `backend/tests/test_i18n_*.py`, `test_codigos_*` y `test_datos_sinteticos.py`.
- **Capturas.**
  - Van a `C:/Users/ASUS 2/Documents/projects/auto_cusco/evidencias/`, del repo principal. Las del worktree se pierden al borrarlo.
  - Siguen la convención de `evidencias/INDICE.md`: módulo, corte, ronda, pantalla, estado, tema, ancho e idioma.
  - Los PNG van al `evidencias/` del repo principal, que está fuera de git.
  - La **fila** del índice va en el `evidencias/INDICE.md` del worktree del corte, y entra con su commit. Quien captura escribe la fila, leader_designer completa «Diseño» en esa misma fila del worktree, y leader_architec completa «Usuario» y «Commit» al commitear. Nadie edita el índice del árbol principal.
  - Siempre con datos sintéticos, contra la API falsa de los e2e o `auto_cusco_test`.

## 8. Memoria

- **Tu memoria de agente** (`.claude/agent-memory/<agente>/`) guarda lecciones del rol en el módulo: una corrección, una trampa o una convención que no está en el código ni en `docs/`.
  - `MEMORY.md` es solo un índice, con una línea por archivo.
  - Cada lección va en su propio archivo, con el qué, el porqué y cómo aplicarla.
  - Nunca guarda datos, secretos ni estado pasajero.
  - Se guarda en el `.claude/agent-memory/` del árbol principal, aunque trabajes en un worktree. La commitea leader_architec, con el corte.
- **El estado del módulo** (dónde quedó y qué sigue) va en `docs/modulos/<m>/README.md`. Las tareas van en `docs/modulos/<m>/tareas.md`, y cada corte en `docs/modulos/<m>/cortes/<ID>.md`. Así, quien retome el módulo lee primero el README.
- **Si creas una ruta nueva en `docs/`,** suma su fila en `docs/agents/_registry.md` en el mismo cambio.
- **Lo que vale para todos** no va a una memoria: va a esta skill o a `AGENTS.md`, y lo cambia leader_architec.

## 9. Informe final

Todo subagente termina con un informe a quien lo lanzó. Es lo único que vuelve, así que tiene que bastar por sí solo:

1. **Qué hiciste:** los archivos, el worktree y la rama.
2. **Capas:** las que corriste, con su resultado, y las que no corriste, con el motivo.
3. **Qué no hiciste o no verificaste,** en una o dos líneas.
4. **Decisiones abiertas** para el coordinator, el leader o el dueño.
5. **Memoria:** lo que guardaste en tu memoria y lo que hay que anotar en el estado del módulo.

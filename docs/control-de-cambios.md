# Control de cambios y versiones

Decisión del usuario del 2026-12-10. Todo cambio entra a `main` por cuatro controles:

1. el **candado** revisa cada commit antes de crearlo;
2. cada corte cierra con su **acta**;
3. el cambio entra a `main` por **PR**, con el CI en verde;
4. las **versiones** se cortan con etiqueta y `CHANGELOG.md`.

## 1. Candado de commits

Los hooks de `.githooks/` corren `backend/scripts/control_commit.py` en cada commit, también en los worktrees.

- **El mensaje** (`commit-msg`):
  - el asunto empieza con `tipo(módulo): `. Los tipos son `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `perf`, `ci`, `build`, `style` y `revert`;
  - el asunto nombra su tarea, por ejemplo `(T-WM-F7)`. Un cambio sin tarea primero se anota en su tablero;
  - lleva al menos un trailer `Agente:` con un nombre de rol (`docs/agents/README.md`). Para lo que commitea el usuario, `dueño`;
  - no lleva `Co-Authored-By` de Claude ni `Claude-Session`: los commits van solo en nombre del dueño;
  - no se revisan los merges ni los commits de versión (`chore(version): vX.Y.Z`).
- **Lo que entra** (`pre-commit`):
  - espacios sobrantes y marcas de conflicto, también en los archivos nuevos;
  - nada de `data/`, `.env` ni capturas de `evidencias/`, salvo `.gitkeep`, `.env.example` y `evidencias/INDICE.md`;
  - ningún teléfono que no sea sintético (`900000xxx`, o `990000xxx` para ids de MES). El aviso no muestra el número completo;
  - `ruff format --check` y `ruff check` sobre los `.py`.
- **Activación,** una vez por clon:
  ```
  git config core.hooksPath .githooks
  ```
  En la máquina del dueño apunta a la ruta absoluta del repo principal. Así lo usan también los worktrees que salieron de un commit anterior al candado.
- **Nunca `--no-verify`.** Si el candado rechaza algo correcto, se corrige el script, con su prueba en `backend/tests/test_control_commit.py`.
- **El CI repite los mismos chequeos** sobre los commits y el diff de cada PR y de cada push a `main` (workflow `control`). Así, lo que se commitea sin los hooks igual queda revisado.

## 2. Acta de cambio por corte

Cada `docs/modulos/<m>/cortes/<ID>.md` cierra con esta sección:

```
## Cierre

- **Archivos del dev:** …
- **Archivos del audit:** …
- **Documentos técnicos validados:** … (o «ninguno»)
- **Capas corridas:** … **No corridas:** … (con el motivo)
- **Audit:** veredicto, mutaciones y pruebas débiles
- **Diseño:** aprobado en `r<n>` (si hay pantalla)
- **OK del dueño:** <fecha>, <qué aprobó>
```

- **El coordinator** la escribe completa, salvo la última línea.
- **leader_architec:**
  - antes de commitear, compara los archivos con `git status`;
  - escribe el OK del dueño.
- **El commit y la versión no se escriben a mano:**
  - el commit sale de `git log --oneline -- <archivo del corte>`;
  - la versión sale de `CHANGELOG.md`.
- **Un cambio fuera de un corte** (organización, documentos) no lleva acta. Nombra su tarea del tablero.

## 3. Ramas y PR

1. **El corte va en su worktree y su rama,** por ejemplo `fix-wm-f7` (`operacion-multiagente`, sección 3).
2. **leader_architec commitea en la rama, nunca en `main`,** y lo informa.
3. **leader_architec sube la rama:** `git push -u origin <rama>`. Desde el 2026-12-11 los push los hace él, en nombre del dueño.
4. **leader_architec abre el PR:** `gh pr create --base main --head <rama>`. En la descripción va el acta.
5. **El CI corre** los workflows backend, frontend y control.
6. **Con todo en verde, el dueño fusiona el PR con «Create a merge commit».** Así se conservan los hashes ya informados y las firmas de cada commit. No se usa squash ni rebase.
7. **leader_architec trae `main`** (`git pull --ff-only origin main`) y borra el worktree y la rama.

`main` está protegido en GitHub:
- nadie hace push directo ni force-push;
- la rama no se puede borrar;
- el PR solo se fusiona con estos checks en verde: «Formato, lint y pruebas», «Migraciones e integracion con PostgreSQL», «Contrato, build y pruebas de nucleo», «Pruebas de extremo a extremo» y «Control de cambios».

Un arreglo urgente sigue el mismo camino.

## 4. Versiones

- **Una sola versión para el producto:** backend, frontend y contrato, con forma `vX.Y.Z`.
- **Cuándo se corta:**
  - al cerrar una fase de `docs/planning.md`, o cuando el dueño lo pida;
  - sube la `Y` por fase o entrega, y la `Z` si la versión solo trae arreglos;
  - la `1.0.0` es la del paso a producción, y la decide el dueño.
- **Cómo se corta:**
  1. en una rama `version-vX.Y.Z`, `python backend/scripts/versionar.py X.Y.Z`:
     - sube el número en `pyproject.toml`, `uv.lock`, `app/main.py`, `contratos/openapi.json`, `package.json` y `package-lock.json`;
     - agrega a `CHANGELOG.md` los commits desde la etiqueta anterior, agrupados por tipo;
  2. se revisa la entrada y se commitea `chore(version): vX.Y.Z`;
  3. va por PR como cualquier cambio;
  4. ya en `main`, leader_architec etiqueta el merge: `git tag -a vX.Y.Z -m "auto_cusco vX.Y.Z"`;
  5. leader_architec sube la etiqueta: `git push origin vX.Y.Z`.
- **Base:** la `v0.1.0` es el estado del 2026-12-10, el commit que trae este procedimiento.

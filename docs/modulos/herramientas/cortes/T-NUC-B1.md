# T-NUC-B1 — Procesar al arrancar las versiones que quedaron en cola

Corte del núcleo (ingesta de sábanas) que lleva coordinator_herramientas mientras el núcleo no tenga coordinator. Corrige un error de la auditoría de completitud del 2026-12-10.

## Objetivo

Hoy, al arrancar, `lifespan` (`backend/app/main.py`) llama a `recuperar_interrumpidas()`, que pasa a `en_cola` las versiones que estaban en `procesando`. Nada las vuelve a procesar: `procesar_carga` solo se llama desde la tarea en segundo plano de una subida. La versión queda en cola para siempre y la consola muestra «Procesando» sin fin. Lo mismo pasa con las que ya estaban `en_cola` cuando se cortó el proceso. El error viene de `2f62fa2`.

Después del corte, al arrancar, se procesan las versiones devueltas a la cola y las que ya estaban en cola, en segundo plano, de a una, de la más vieja a la más nueva.

- **RF:** RF-33 (reprocesar) y el flujo de carga de `docs/versionado-sabanas.md` §4.4 y §4.5.
- **Complejidad:** `alta` (segundo plano y concurrencia).
- **Pantalla:** no. Sin capturas ni claves i18n.

## Lo decidido (leader_architec)

- Sigue valiendo la suposición de **un solo proceso** de la aplicación.
- Una versión que falla termina en su estado de error, como en el flujo normal, y las demás siguen.
- El arranque de la API no espera a que termine el procesamiento.

## Concurrencia con una subida nueva

Revisado en el código de `main`:

- `tomar_para_procesar` es un `UPDATE … WHERE estado = 'en_cola' RETURNING`: de dos `procesar_carga` sobre la misma versión, solo uno la toma; el otro recibe `CargaNoProcesable`.
- El guardado de dos versiones de la misma fecha se serializa con `bloquear_fecha` (`pg_advisory_xact_lock`), que también protege la asignación de la vigente.
- Por eso dos subidas seguidas ya pueden procesarse a la vez sin daño. El corte solo tiene que **no empeorarlo**: el procesamiento del arranque corre en un hilo propio, una versión a la vez, y una subida nueva sigue con su propia tarea en segundo plano. Si el arranque encuentra una versión que ya tomó otro (o que se eliminó entretanto), la salta sin tratarlo como error (criterio 5).

## Interfaz pública

- **Puerto** (`backend/app/core/ports/repositorio_cargas_port.py`), en `SesionCargasPort`:
  `ids_en_cola() -> list[int]`: ids de las versiones en estado `en_cola`, de la más vieja a la más nueva (por `id` ascendente).
- **Servicio** (`IngestaSabanaService`, `backend/app/core/services/ingesta_sabana/servicio.py`):
  `procesar_en_cola() -> list[int]`: procesa con `procesar_carga`, de a una y en ese orden, todas las versiones que estén en cola al llamarla. Devuelve los ids que procesó (terminadas o fallidas). Una versión que lanza una excepción no corta el recorrido: se registra en el log solo con el tipo de la excepción, nunca con su mensaje. Una versión que ya no está en cola o ya no existe se salta y no figura en la lista.
- **Arranque** (`backend/app/main.py`, `lifespan`): primero `recuperar_interrumpidas()`, como hoy. Después lanza `procesar_en_cola()` en un hilo en segundo plano (daemon) y cede el control sin esperarlo. El servicio sale de `app.main.crear_servicio_ingesta`, que las pruebas pueden sustituir con `monkeypatch`. Si `procesar_en_cola` falla por completo (por ejemplo, sin base), se registra un aviso con el tipo de la excepción y la API sigue arriba.
- Sin endpoints nuevos ni cambios en `contratos/openapi.json`.

## Criterios de aceptación

1. Al arrancar la aplicación (`with TestClient(app)`), una versión que estaba en `procesando` termina procesada (`terminada`) sin que nadie llame a `procesar_carga` a mano.
2. Al arrancar, una versión que ya estaba en `en_cola` también termina procesada.
3. Las versiones en cola se procesan de a una (nunca dos `procesar_carga` del arranque a la vez) y de la más vieja a la más nueva (por `id`).
4. Si una versión falla, sea por un archivo ilegible (queda `fallida`, como en el flujo normal) o por una excepción inesperada dentro de `procesar_carga`, las siguientes se procesan igual.
5. Si una versión de la lista ya no está en cola cuando le toca (la tomó una subida o se eliminó), se salta sin error y el recorrido sigue.
6. El arranque no se bloquea: con un `procesar_carga` que tarda (o queda esperando), la API ya responde (por ejemplo, `GET /health`) dentro del contexto de `TestClient`.
7. Si la base no responde al arrancar, la API arranca igual y solo queda un aviso en el log, sin datos de la sábana.
8. Sin versiones en cola, el arranque no procesa nada y no falla.
9. Los logs del recorrido no incluyen mensajes de excepción ni valores de la sábana: solo ids, estados y tipos de excepción.

## Capas de verificación

- **Núcleo** con dobles (repositorio en memoria): `procesar_en_cola`. Lo escribe el dev en `backend/tests/test_ingesta_*`.
- **API/arranque** con `TestClient` como contexto y el servicio sustituido: criterios 1 a 8. Lo escribe el audit en un archivo propio (`backend/tests/test_ingesta_arranque_aceptacion.py`).
- **Integración `@postgres`** del adaptador (`ids_en_cola` contra PostgreSQL: estado y orden). La escribe el dev o el audit, pero **la corre solo leader_architec**, igual que `-ConBase` y la suite completa.
- Formato y lint: `ruff format` y `ruff check`.
- No aplican: extremo a extremo, accesibilidad, regresión visual, contrato (no cambia la API).

## Fuera del corte

- Un sistema de colas o varios procesos de la aplicación.
- Un endpoint o botón para reprocesar a mano.
- Que una excepción inesperada dentro de `procesar_carga` deje la versión en `procesando` hasta el próximo arranque: es el comportamiento actual del flujo normal y no cambia aquí (queda anotado como decisión abierta).

## Cierre

- **Archivos del dev:**
  - `backend/app/main.py`, `backend/app/core/ports/repositorio_cargas_port.py`, `backend/app/core/services/ingesta_sabana/servicio.py` y `backend/app/adapters/persistence/repositorio_cargas_postgres.py`;
  - `backend/migrations/env.py` (segunda ronda: el logging de Alembic ya no apaga los loggers de la app);
  - `backend/tests/test_ingesta_servicio.py` y `backend/tests/test_repositorio_cargas_postgres.py`.
- **Archivos del audit:**
  - `backend/tests/test_ingesta_arranque_aceptacion.py`, con 12 pruebas para los criterios 1 a 9 y la `@postgres` de `ids_en_cola`;
  - su memoria en `.claude/agent-memory/audit_herramientas/`.
- **Corrección de leader_architec:** en la prueba `@postgres` del audit, `tomar_para_procesar` e `ids_en_cola` se llaman dentro de `repo.transaccion()`, porque son de la sesión y no del repositorio. La aserción no cambia.
- **Documentos técnicos validados:** ninguno. El coordinator actualizó `docs/versionado-sabanas.md`.
- **Capas corridas** (leader_architec, todas en verde):
  - `ruff format` y `ruff check`;
  - la suite completa (4856);
  - `alembic upgrade head` y `alembic check` en `auto_cusco_test`;
  - la integración `@postgres` (302).
- **No corridas:** extremo a extremo, accesibilidad y contrato. No aplican, porque la API no cambia.
- **Audit:** aprobado. Rompió el servicio y el arranque, y las pruebas fallaron. Esas roturas fueron en el worktree del dev, con respaldo y restauración comprobada, porque la regla de la copia `_mut` todavía no existía. leader_architec rompió además el filtro de `ids_en_cola`, y la prueba `@postgres` falló.
- **Diseño:** no aplica, porque no hay pantalla.
- **OK del dueño:** 2026-12-11, el commit en la rama.

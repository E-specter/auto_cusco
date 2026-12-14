# T-NUC-F7 — Varias vigentes por fecha, una por parte (backend)

Corte del núcleo (ingesta de sábanas) que lleva coordinator_herramientas mientras el núcleo no tenga coordinator. Aplica las decisiones del dueño del 2026-12-14 (PR #20): `docs/versionado-sabanas.md` §4.6, reglas V-11 a V-14, y RF-75 a RF-77, RF-03 y RF-04 ampliados en `docs/atomics-requirements.md`. Este corte no las reinterpreta: fija la forma exacta de la API, que §4.6 deja al corte.

## Objetivo

La asignación de una fecha puede llegar en varias sábanas, cada una de una **parte** con nombre. Cada parte tiene como máximo una vigente, y la asignación de la fecha es la suma de las vigentes de sus partes. Después del corte:

- cada versión tiene su parte; la de las existentes es «Completa»;
- V-3, V-4, V-7 y V-8 se aplican dentro de la parte;
- una versión que comparte pagarés con la vigente de otra parte de la misma fecha no puede quedar vigente (V-13);
- Cartera, la selección, entradas y salidas, y lo que cuelga de ellas (campañas, métricas, historial) trabajan sobre la suma; la comparación de cabeceras, por parte (V-14).

La consola de `/cargas` no cambia: sin `parte`, todo va a «Completa» y se comporta como hoy. La pantalla de partes es T-NUC-F8.

- **RF y reglas:** RF-75, RF-76, RF-77, RF-03 y RF-04 ampliados; V-3, V-4, V-7, V-8, V-9 y V-11 a V-14.
- **Complejidad:** `alta` (migración, contrato de la API y concurrencia).
- **Pantalla:** no. El frontend solo se adapta al contrato si hace falta para que compile (sin pantalla nueva ni textos nuevos).

## Interfaz pública

### Normalización del nombre de una parte

`parte_clave = normalizar_parte(parte)`:

1. descomposición Unicode (NFKD) y sin marcas combinantes (tildes, diéresis; «ñ» pasa a «n»);
2. en minúsculas (`casefold`);
3. los espacios (cualquier blanco) colapsados a uno y sin espacios al principio ni al final.

El nombre que se guarda en `carga.parte` es el de la **primera versión existente** de esa clave (sin espacios al principio ni al final). Si ya hay versiones con esa clave, la nueva hereda ese nombre aunque se haya escrito distinto. Si todas las versiones de una clave se eliminan, la próxima vuelve a fijar el nombre.

**Validación** (en el borde HTTP, `422` de FastAPI con el cuerpo de validación de siempre):
- sin `parte` (campo ausente), la parte es «Completa»;
- una `parte` vacía o solo de espacios es `422`;
- una `parte` de más de 40 caracteres (después de quitar los espacios de los extremos) es `422`.

### `POST /cargas` (multipart)

Suma el campo de formulario opcional `parte` (texto). Lo demás no cambia: `202` con `CargaCreadaRespuesta`, `409 archivo_identico` (V-6). V-6 sigue siendo por fecha, sin importar la parte.

### `POST /cargas/desde-borrador` (JSON)

`ConfirmacionEntrada` suma `parte: str | None = None`, con la misma validación.

### `GET /cargas` y `GET /cargas/{carga_id}`

`VersionRespuesta` suma dos campos:

```json
{
  "parte": "Preventiva",
  "bloqueo": [{ "parte": "Vencida", "pagares": 12 }]
}
```

- `parte` (texto, siempre presente): el nombre guardado.
- `bloqueo` (lista o `null`): solo lo trae una versión **terminada** que, al terminar de procesarse, habría quedado vigente sola (V-3) y V-13 lo impidió. Una entrada por cada otra parte con cuya vigente comparte pagarés, con el nombre de esa parte y la cantidad de pagarés compartidos, de la que más comparte a la que menos (empate: por nombre de parte). Es la foto del momento en que terminó de procesarse: dice **por qué la versión no quedó vigente al terminar (V-3)**, no si hoy comparte pagarés. Puede envejecer: si después la otra parte cambia o elimina su vigente, la foto sigue igual. La descripción del campo `bloqueo` en el contrato lo dice así. El `409` de V-13 nunca se lee de la foto: se calcula en vivo (aceptado por leader_architec, 2026-12-14). Vuelve a `null` cuando la versión pasa a ser vigente (V-7). Toda otra versión trae `null`.
- `GET /cargas` suma el filtro opcional `parte` (texto): solo las versiones de esa parte, comparando por `parte_clave`.

`VersionIdenticaRespuesta` (409 de V-6) suma `parte`.

### `GET /cargas/partes`

Nuevo. `200` con la lista de partes que tienen al menos una versión, cada una una vez, de la usada más recientemente a la más antigua (por la versión de mayor `id` de cada parte):

```json
[{ "parte": "Vencida", "versiones": 3 }, { "parte": "Completa", "versiones": 14 }]
```

Esquema `ParteCargaRespuesta` (`parte`: el nombre guardado; `versiones`: cuántas versiones tiene, de cualquier estado). Lista vacía si no hay versiones. La ruta va antes que `/{carga_id}` para que `partes` no se lea como id.

### `POST /cargas/{carga_id}/vigente` (V-4, V-7)

- Reemplaza solo la vigente de **su parte** (la retira y audita como hoy). Las vigentes de las otras partes no cambian.
- Si la versión comparte pagarés con la vigente de **otra** parte de la misma fecha, responde `409` y no cambia nada:

```json
{
  "detail": "…",
  "codigo": "pagare_en_otra_parte",
  "fecha_corte": "2099-01-05",
  "partes": [{ "parte": "Vencida", "pagares": 12 }]
}
```

  Esquema `PagareEnOtraParteRespuesta`; `codigo` es un valor nuevo de `CodigoErrorCarga`; `partes`, con la forma y el orden de `bloqueo`. La vigente de su propia parte, que reemplazaría, no cuenta.
- El `409` que ya existe (versión no terminada, V-5) sigue con su cuerpo de hoy (`detail`). El contrato documenta los dos cuerpos del `409`.
- Una versión que ya es la vigente de su parte responde `200` sin cambiar nada (como hoy).

### `DELETE /cargas/{carga_id}` (V-8)

Sin cambio de forma. `dejar_fecha_sin_vigente` conserva su nombre, pero ahora confirma que **la parte** quede sin vigente; eliminar la vigente de una parte no toca las de las otras.

### `GET /cargas/{carga_id}/cabeceras` (V-9, V-14)

Sin cambio de forma. Compara dentro de la parte:
- `frente_dia`: la vigente de la misma fecha **y la misma parte**; `null` si esa parte no tiene vigente en la fecha o si la consultada es esa vigente;
- `frente_anterior`: la vigente de la misma parte en la mayor fecha anterior en que **esa parte** tenga vigente; `null` si no hay.

### Lecturas sobre la asignación (V-14)

Sin cambio de forma en `GET /cartera*`, `GET /cartera/movimientos*` ni las campañas:
- **Cartera y la selección** (`seleccion_cartera`, su caché de valores y lo que la usa: generar carga, borradores, WhatsMKT, MOWA MES y supervisión) leen la suma de las filas de todas las vigentes de la fecha. La clave de la caché de valores usa el conjunto de ids vigentes, así que cambiar la vigente de cualquier parte la invalida. Sin ninguna vigente en la fecha, el `404 sin_version_vigente` de hoy.
- **Entradas y salidas** comparan los pagarés de la unión de las vigentes de la fecha con los de la unión de las vigentes de la última fecha anterior que tenga **alguna** vigente.
- **Qué partes forman la asignación** (pedido de `docs/cargas-interfaz.md` §5, para «Asignación: Preventiva (versión 3) y Vencida (versión 4).»): sale de `GET /cargas?fecha_corte=…`, las versiones con `vigente: true`, cada una con `parte` y `version`. Cartera no cambia de forma. Decisión de coordinator_herramientas, 2026-12-14: no hace falta un campo nuevo.

### Núcleo y persistencia

- Migración Alembic nueva: `carga.parte` y `carga.parte_clave` (`TEXT NOT NULL`, lo existente en «Completa» / «completa»), `carga.bloqueo_vigencia` (`JSONB NULL`) e índice `uq_carga_vigente_por_fecha` sobre `(fecha_corte, parte_clave) WHERE vigente`. El `downgrade` falla con un mensaje claro si alguna fecha tiene dos vigentes; si no, vuelve al índice por fecha y quita las tres columnas.
- `normalizar_parte` en el núcleo, función pura.
- El chequeo de V-13 (al terminar de procesar y en `asignar_vigente`) corre dentro de la transacción y después de `bloquear_fecha`, y cuenta los pagarés de la versión que están en la vigente de cada otra parte de la fecha (índice `(pagare, carga_id)`).
- `asignar_vigente` lanza una excepción propia del dominio para V-13 (nombre a elección del dev), distinta de `VigenciaNoPermitida`.
- Los métodos del puerto que hoy devuelven un id de vigente por fecha pasan a devolver los ids de las vigentes de la fecha (o de la parte, donde la regla es por parte). Nombres a elección del dev; los documenta en su informe.

## Criterios de aceptación

### Partes y nombre (V-11, V-12)

1. Una versión subida sin `parte` (por `POST /cargas` y por `/desde-borrador`) queda en la parte «Completa», y `GET /cargas/{id}` trae `"parte": "Completa"` y `"bloqueo": null`.
2. Subir con `parte: "Vencida"` y después con `"  VENCIDA "` y con `"véncida"` deja las tres versiones en la misma parte, todas con `parte` «Vencida» (el nombre de la primera).
3. `parte` vacía, solo de espacios o de más de 40 caracteres responde `422` y no crea nada.
4. `GET /cargas/partes` lista cada parte una vez, de la que tiene la versión más reciente a la más antigua, con su cantidad de versiones; sin versiones, `[]`. Subir una versión nueva a una parte vieja la pasa al primer lugar.
31. `GET /cargas?fecha_corte=<fecha>` con dos partes vigentes trae las dos con `vigente: true`, cada una con su `parte` y su `version`, y sin `bloqueo` (`null`): con eso la consola arma la asignación de la fecha. El máximo del nombre de una parte es 40 caracteres (criterio 3) y el contrato de las dos entradas lo documenta (`maxLength: 40` o la descripción del campo).
5. `GET /cargas?parte=vencida` trae solo las versiones de esa parte, comparando sin mayúsculas, tildes ni espacios.
6. El número de versión sigue siendo correlativo por fecha, sin importar la parte (v1 «Preventiva», v2 «Vencida», v3 «Preventiva»).

### Vigencia por parte (V-3, V-4, V-7, V-8)

7. La primera versión terminada de una parte queda vigente sola aunque otra parte de la misma fecha ya tenga vigente, si no comparten pagarés: la fecha queda con dos vigentes.
8. Una versión nueva de una parte que ya tiene vigente queda terminada y sin vigencia (V-4), aunque otra parte no tenga vigente.
9. `POST /cargas/{id}/vigente` sobre una versión de la parte A retira solo la vigente de A; la vigente de la parte B sigue.
10. Eliminar la vigente de A sin `dejar_fecha_sin_vigente` responde `409` aunque B tenga vigente; con la confirmación, A queda sin vigente y B sigue vigente.
11. Después de eliminar con confirmación la vigente de una parte, la próxima versión terminada de esa parte queda vigente sola (V-3 por parte).
12. La base impide dos vigentes en la misma fecha y la misma parte (índice único), y permite una por parte.

### Pagaré en dos partes (V-13)

13. Una versión que habría quedado vigente sola (V-3) y comparte pagarés con la vigente de otra parte queda `terminada`, `vigente: false` y con `bloqueo` = `[{ "parte": <nombre de la otra parte>, "pagares": <cuántos comparte> }]`; la vigente de la otra parte no cambia.
14. Con dos otras partes que comparten pagarés, `bloqueo` trae una entrada por parte, de la que más comparte a la que menos.
15. `POST /cargas/{id}/vigente` de una versión que comparte pagarés con la vigente de otra parte responde `409` con `codigo: "pagare_en_otra_parte"`, `fecha_corte` y `partes`, y no cambia ninguna vigente (ni la de su parte ni la de la otra).
16. La vigente de la **propia** parte no cuenta: una versión que comparte todos sus pagarés con la vigente de su misma parte puede reemplazarla (`200`), tanto al terminar (V-4 sigue preguntando, sin `bloqueo`) como al elegirla.
17. Comparar contra una versión **no vigente** de otra parte no bloquea: solo cuentan las vigentes.
18. Una versión con `bloqueo` que pasa a vigente (después de que la otra parte cambió de vigente) queda con `bloqueo: null`.
32. El `409` se calcula en vivo, nunca desde la foto: una versión queda con `bloqueo` al terminar; se elimina (con confirmación) la vigente de la otra parte; `POST /cargas/{id}/vigente` sobre la bloqueada responde `200`, queda vigente y su `bloqueo` vuelve a `null`. Y al revés: una versión sin `bloqueo` (por ejemplo, de V-4) que comparte pagarés con la vigente de otra parte recibe el `409`.
33. La descripción de `bloqueo` en `contratos/openapi.json` dice que es la razón por la que no quedó vigente al terminar de procesarse y que puede no reflejar las vigentes de hoy.
19. Dos `asignar_vigente` simultáneos de versiones de partes distintas de la misma fecha que comparten pagarés no dejan las dos vigentes (el chequeo corre bajo el bloqueo por fecha).

### Lo derivado sobre la asignación (V-14)

20. Con dos partes vigentes la misma fecha, `GET /cartera` (conteo y listado) y los grupos de Cartera suman los productos de las dos; con una sola vigente, solo los de esa.
21. La selección (filtros, `GET /cartera/valores`, `/metricas` y `/resumen`) trabaja sobre la suma; cambiar la vigente de **una** parte cambia la lista de valores en el pedido siguiente (la caché no devuelve la lista vieja).
22. Entradas y salidas comparan unión contra unión: un pagaré que pasó de la parte A de la fecha anterior a la parte B de la fecha no entra ni sale; uno que solo está en la parte B de la fecha entra; uno que solo estaba en alguna parte de la fecha anterior sale.
23. Para entradas y salidas, la fecha anterior es la última con **alguna** vigente, aunque sea de otra parte.
24. `GET /cargas/{id}/cabeceras` compara `frente_dia` contra la vigente de la misma parte y fecha (no contra la de otra parte), y `frente_anterior` contra la vigente de la misma parte en la última fecha anterior en que esa parte tenga una, saltando fechas que solo tienen otras partes.
25. Si la parte no tiene vigente en el día, `frente_dia` es `null`; si no tiene vigente en ninguna fecha anterior, `frente_anterior` es `null`, aunque otras partes sí tengan.

### Migración

26. Después de `upgrade`, toda versión existente tiene `parte` «Completa», `parte_clave` «completa» y `bloqueo_vigencia` `NULL`, y su vigencia no cambia.
27. `downgrade` con alguna fecha con dos vigentes falla con un mensaje que lo dice y no cambia nada; sin fechas así, baja (índice por fecha, sin las tres columnas) y vuelve a subir (`upgrade`, `downgrade -1`, `upgrade`).
28. `alembic check` no encuentra deriva entre los modelos y las migraciones.

### Contrato

29. `contratos/openapi.json` y `frontend/src/lib/contrato-api.d.ts` regenerados: `parte` en las dos entradas, `parte` y `bloqueo` en `VersionRespuesta`, `parte` en `VersionIdenticaRespuesta`, `GET /cargas/partes` con `ParteCargaRespuesta`, el filtro `parte` de `GET /cargas` y el `409` de `pagare_en_otra_parte`; `test_contrato_openapi` pasa; ningún esquema nuevo repite el nombre de otro módulo.
30. El frontend compila (`tsc --noEmit`, `astro check`) y sus pruebas siguen en verde con una sola parte.

## Capas de verificación

- **Núcleo** con el repositorio en memoria: V-3, V-4, V-7, V-8 y V-13 por parte, y `normalizar_parte` con casos de borde (dev).
- **API** con `TestClient` (dev; audit, en archivos propios).
- **Integración `@postgres`** (dev y audit las escriben; **las corre leader_architec** contra `auto_cusco_test`): criterios 2, 4 a 26 que tocan la base, la concurrencia (19) y la cadena completa (subir dos partes, Cartera y entradas y salidas).
- **Migración:** `upgrade`, `downgrade -1` con y sin dos vigentes, `upgrade`, y `alembic check` (leader_architec).
- **Contrato:** `test_contrato_openapi`, `npm run tipos`, `tsc --noEmit`, `astro check`.
- **Frontend:** Vitest (núcleo y DOM) si se toca una fixture o `src/lib/`; Playwright de `/cargas` si se toca la API falsa de los e2e.
- **Rendimiento:** con dos sábanas sintéticas de ~23 000 filas como dos partes frente a una de ~46 000 en una parte, en `auto_cusco_test`: el conteo y el listado de Cartera, la lista de valores (sin caché) y entradas y salidas no empeoran notablemente (p95). El script lo escribe el dev y lo corre leader_architec.
- **Ruff:** `ruff format` y `ruff check`.
- **No aplican:** regresión visual y accesibilidad (sin pantalla); propiedades (el proyecto no las tiene: `normalizar_parte` lleva casos de borde a mano).

## Fuera del corte

- La pantalla de partes (selector al subir, versiones agrupadas, V-4 por parte, aviso de V-13, cabeceras por parte): T-NUC-F8, después de la regla de leader_designer (T-NUC-S3).
- Recalcular `bloqueo` en vivo: es la foto del procesamiento.
- Avisar V-13 en el resultado del procesamiento de una versión que pide V-4: el aviso llega con el `409` al elegirla.
- Cambiar la parte de una versión (V-12: se elimina y se vuelve a subir).
- T-NUC-B2 (`cabeceras_originales` en `servicio.py`, PR #19) y T-NUC-P1 (API falsa de `/cargas`): no se traen.
- Los documentos generales (`docs/versionado-sabanas.md`, `docs/atomics-requirements.md`, `docs/agents/tasks.md`): son de leader_architec.

## Cierre

- **Worktree y rama:** `auto_cusco_wt_nucf7`, `feat-nuc-f7`, desde `main` `ba9117c`.
- **Cambios de alcance durante el corte (leader_architec, 2026-12-14, por `docs/cargas-interfaz.md` §5):** el nombre de una parte tiene como máximo 40 caracteres (criterio 3); la asignación de la fecha sale de `GET /cargas?fecha_corte=…` (criterio 31); `carga.bloqueo_vigencia` aceptada como foto, con el `409` calculado en vivo (criterios 32 y 33).
- **dev_backend_herramientas:** modelo, migración `d7b3f9a1e254`, V-11 a V-14, contrato y `scripts/medir_partes.py`. Sin base: 5467 pasan.
- **dev_frontend_herramientas:** `parte` y `bloqueo` en las fixtures `e2e/api-falsa.ts` y `e2e/api-falsa-carga-mapeada.ts`. `tsc` y `astro check` en 0 errores; Vitest 1751 en verde. Playwright no corrió: el turno lo rechazó por falta de memoria.
- **audit_herramientas:** aprobado con observaciones. 27 pruebas sin base y 28 `@postgres`. 16 mutaciones, todas atrapadas. Además actualizó dos pruebas de aceptación de cortes anteriores (criterio 29).
- **Observaciones:**
  - `test_whatsmkt_lote_campana_aceptacion.py::test_criterio_21_…` falla porque supone que la cabeza de Alembic es la migración de WhatsMKT. Es del módulo whatsmkt.
  - La regla «el nombre de la primera» de `listar_partes` no tiene una prueba `@postgres` con dos ortografías.
  - `downgrade` y el criterio 27 solo se comprueban a mano.
- **Límite conocido (decidido por leader_architec el 2026-12-14):** si dos subidas simultáneas crean una parte nueva con la misma clave en fechas distintas, pueden guardar ortografías distintas, porque el bloqueo es por fecha. `listar_partes` y la herencia del nombre usan la de menor `id`. No se agrega un bloqueo por clave.
- **Prueba de whatsmkt:** `test_whatsmkt_lote_campana_aceptacion.py::test_criterio_21_…` la arregló leader_architec; ya no exige que `c4e8` sea la cabeza.
- **Vuelta 1 del audit:** 4 pruebas de `test_partes_aceptacion_postgres.py` esperaban números de versión fijos, contra V-11 (la versión es correlativa por fecha). Cambió solo esas 4 aserciones para usar el `version` de cada subida. El código no cambió.
- **Capas con base (leader_architec, `auto_cusco_test`, worktree sobre `main` `1c6b0de`):**
  - migración: `upgrade head`, `alembic check` sin diferencias, `downgrade -1` y vuelta a subir;
  - criterio 27: con dos vigentes, el `downgrade` falla con un `RuntimeError` que nombra la fecha y no cambia nada; sin ellas vuelve a `(fecha_corte) WHERE vigente` y quita las tres columnas;
  - criterio 26: una versión anterior queda en `('Completa', 'completa', NULL, vigente True)`, con el índice `(fecha_corte, parte_clave) WHERE vigente`;
  - `test_partes_postgres.py`: 10 de 10. `test_partes_aceptacion_postgres.py`: 30 de 30;
  - suite completa con base: 5892 pasan y 37 fallan, todas de MOWA MES (campañas 24, descartadas 11, conciliación v2 2). Pasan solas y fallan igual en `main` sin F7 (5771 pasan). F7 suma 121 pruebas y ninguna falla. Ya está como T-MM-B17;
  - fuera de F7: `test_whatsmkt_rangos_migracion.py` deja la base en `f6a2`; está como T-WM-B14.
- **Mutaciones de las dos pruebas de ortografía (leader_architec):** las dos se atrapan. Una hace que la lista tome la ortografía de mayor `id`; la otra, que `parte_guardada` tome la de mayor `id`.
- **Rendimiento** (`medir_partes.py --filas 46000 --repeticiones 30`): todo «ok». p50/p95 en ms, una parte contra dos:
  - Cartera sin filtro: 8.1/10.6 contra 14.7/17.0;
  - Cartera con filtro: 15.3/19.2 contra 15.9/19.6;
  - lista de valores de `region`: 56.2/159.7 contra 54.2/161.3;
  - listado completo de entradas y salidas: 184.4/282.3 contra 103.5/106.7.

  La ingesta de la segunda parte (23 000 filas, con V-13) tarda de 3.4 a 3.5 s, igual que la primera.
- **Playwright** (puerto 4337, 1 worker): `consola-cargas`, `cargas-archivo-identico`, `cargas-cabeceras`, `carga-mapeada` y `cargas-movimientos`, 151 de 151.
- **Cambios de leader_architec en el worktree:**
  - lo llevó a `main` `1c6b0de`, con T-NUC-B2 y el PR #20, y resolvió el conflicto de `servicio.py` dejando los dos lados;
  - arregló las pruebas de whatsmkt que suponían que su migración era la última;
  - sumó `bloqueo_vigencia` y la forma de la API a `docs/versionado-sabanas.md` §4.6, y la fila T-WM-B14;
  - `revisar_wt.sh` limpio; pruebas de documentos, 453.
- **Veredicto final del audit:** aprobado con observaciones; las observaciones quedaron resueltas (whatsmkt, la prueba de las dos ortografías y la vuelta 1).
- **OK del dueño:** 2026-12-14, sobre `auto_cusco_revision` migrada a `d7b3f9a1e254`. Todavía no hay pantalla de partes, que llega en T-NUC-F8. Sus palabras: «Commitéalo, abre el PR y sigamos con F8».

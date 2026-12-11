# T-NUC-F1 — Cartera cuenta y agrupa por defecto por el segmento calculado

Corte del núcleo (consulta de cartera) que lleva coordinator_herramientas mientras el núcleo no tenga coordinator. Es el punto 6 de T-NUC-S1, decidido por el usuario el 2026-12-11.

## Objetivo

Hoy las métricas de Cartera cuentan por el campo `segmento_financiero` de la sábana (`repositorio_cartera_postgres.py`, `CAMPO_SEGMENTO`), que llega mal cargado, y el panel «Segmentación» de `/cartera` abre agrupando por ese campo.

Después del corte:

- `cuentas_por_segmento` cuenta por el **segmento calculado**: la tabla de rangos de RF-50 (`TABLA_RANGOS_POR_DEFECTO`, `backend/app/core/entities/segmentacion.py`) aplicada a `dias_atraso` **tal como viene en la sábana a la fecha de corte**, sin ajustarlo a hoy;
- la segmentación acepta una clave reservada que agrupa por ese segmento, y el panel de `/cartera` abre con ella;
- lo que no cae en un rango se cuenta aparte, en dos grupos: más de 120 días y sin dato;
- `segmento_financiero` sigue siendo un campo más, que se puede elegir y agrupa como hoy.

- **RF:** RF-26 (texto del 2026-12-11), RF-50, RF-06, RF-28. `docs/sabana-schema.md` N-7.
- **Regla de interfaz:** `docs/cartera-interfaz.md` §1 (leader_designer).
- **Complejidad:** `alta` (cambia la forma de la respuesta de un endpoint: `contratos/openapi.json`).
- **Pantalla:** sí, `/cartera`, panel «Segmentación».

## Interfaz pública

### Clave reservada

`@segmento_calculado`. Empieza con `@`, que ningún nombre de campo (base ni adicional `ad_*`) puede tener, así que no choca con el catálogo.

### Grupos del segmento calculado

Con `dias_atraso` del producto (columna entera; vacío o no numérico en la sábana llega como nulo):

| `valor` del grupo | Cubre | `desde` | `hasta` |
|---|---|---|---|
| `preventiva` | hasta 0, negativos incluidos | `null` | `0` |
| `1_a_8` | 1 a 8 | `1` | `8` |
| `9_a_30` | 9 a 30 | `9` | `30` |
| `31_a_60` | 31 a 60 | `31` | `60` |
| `61_a_90` | 61 a 90 | `61` | `90` |
| `91_a_120` | 91 a 120 | `91` | `120` |
| `mas_de_120` | 121 o más | `null` | `null` |
| `sin_dato` | `dias_atraso` nulo | `null` | `null` |

Las claves y los límites de los seis rangos son los de `TABLA_RANGOS_POR_DEFECTO`; no se copian en otra tabla del backend.

### Endpoints (`backend/app/api/cartera.py`)

- `GET /cartera/resumen?…&segmento=@segmento_calculado` y `GET /cartera/segmentacion?…&campo=@segmento_calculado` devuelven una `SegmentacionRespuesta` con `campo: "@segmento_calculado"` y los `grupos`:
  - siempre los seis rangos, en el orden de la tabla, también con `cuentas: 0` y `capital: "0"` (mismo formato de monto que hoy);
  - después, `mas_de_120` y luego `sin_dato`, **cada uno solo si tiene al menos una cuenta** en ese bloque;
  - en `/resumen`, la misma regla en el bloque `universo` y en el bloque `seleccion` (cada uno con sus propios productos).
- **`GrupoRespuesta` suma dos campos:** `desde: int | null` y `hasta: int | null`, con los valores de la tabla de arriba. Para un grupo de un campo cualquiera son `null` los dos. No se crea ningún modelo nuevo de respuesta.
- `segmento` / `campo` con un campo del catálogo funcionan como hoy (incluido `segmento_financiero`). Un nombre que no es campo ni la clave reservada sigue dando `400`.
- **`MetricasRespuesta.cuentas_por_segmento`** (en `/cartera/metricas` y en cada bloque de `/resumen`) pasa a contar por el segmento calculado: las seis claves de rango siempre, con su cuenta o `0`, y `mas_de_120` / `sin_dato` solo si tienen al menos una cuenta. La forma (`dict[str, int]`) no cambia. Deja de usarse `segmento_financiero` y desaparece la clave `(sin segmento)`.

### Frontend (`frontend/src/pages/cartera.astro`)

- `select[data-segmento]`: la opción `value="@segmento_calculado"` («Segmento por días de atraso») es la segunda, justo después de «Sin segmentar» (`value=""`), fuera de todo `optgroup`, y es la elegida al abrir.
- Hint: un `.field__hint` con id propio, visible solo con la clave reservada elegida y nombrado en el `aria-describedby` del `select` solo entonces.
- Etiquetas de las filas por `valor`, nunca del texto del backend: `preventiva` → `cartera.segmentos.rango.preventiva`; los otros cinco rangos → `cartera.segmentos.rango.dias` con `{desde}` y `{hasta}` del grupo; `mas_de_120` → `cartera.segmentos.fuera.masDe120`; `sin_dato` → `cartera.segmentos.fuera.sinDato`.
- Las filas salen del bloque `universo`, en el orden en que llegan; las columnas de selección se buscan por `valor`, como hoy.

## Claves i18n (de `docs/cartera-interfaz.md` §1.5)

| Clave | es | en |
|---|---|---|
| `cartera.segmentos.calculado` | Segmento por días de atraso | Segment by days overdue |
| `cartera.segmentos.calculado.hint` | Según los días de atraso de la sábana a la fecha de corte. Las cargas usan los mismos rangos, con los días ajustados a su fecha de envío. | By the days overdue in the source file on the cut-off date. Loads use the same ranges, with the days adjusted to their send date. |
| `cartera.segmentos.rango.preventiva` | Preventiva | Preventive |
| `cartera.segmentos.rango.dias` | {desde} a {hasta} días | {desde} to {hasta} days |
| `cartera.segmentos.fuera.masDe120` | Más de 120 días | More than 120 days |
| `cartera.segmentos.fuera.sinDato` | Sin dato de días de atraso | Days overdue missing |

Cambia de texto: `cartera.segmentos.vacio` → «Elige un segmento o un campo para ver cuentas y capital por cada valor.» / "Choose a segment or a field to see accounts and capital for each value."

## Criterios de aceptación

Backend:

1. `GET /cartera/resumen?segmento=@segmento_calculado` devuelve, en `universo.segmentacion`, `campo == "@segmento_calculado"` y los seis rangos en el orden `preventiva`, `1_a_8`, `9_a_30`, `31_a_60`, `61_a_90`, `91_a_120`, con `desde` y `hasta` de la tabla.
2. Un rango sin productos aparece con `cuentas == 0` y capital cero.
3. Límites: 0 días → `preventiva`; un negativo → `preventiva`; 1 → `1_a_8`; 8 → `1_a_8`; 9 → `9_a_30`; 120 → `91_a_120`; 121 → `mas_de_120`; nulo → `sin_dato`.
4. `mas_de_120` y `sin_dato` van al final, en ese orden, y solo si tienen al menos una cuenta en ese bloque; sin productos así, no aparecen.
5. Con `cantidad` (bloque `seleccion`), la segmentación de la selección sigue la misma regla sobre sus propios productos, y sus cuentas suman las cuentas de la selección.
6. `GET /cartera/segmentacion?campo=@segmento_calculado` devuelve los mismos grupos que el bloque `universo` de `/resumen` con los mismos filtros.
7. El segmento se calcula sobre `dias_atraso` de la sábana tal como está guardado, sin ajustarlo a la fecha de hoy: el resultado no cambia con la fecha del sistema.
8. `cuentas_por_segmento` (en `/metricas` y en cada bloque de `/resumen`) tiene las seis claves de rango con su cuenta (o 0), más `mas_de_120` y `sin_dato` solo cuando tienen cuentas; no tiene claves de `segmento_financiero` ni `(sin segmento)`, y la suma de sus valores es `cuentas`.
9. `segmento=segmento_financiero` sigue agrupando por los valores de ese campo, como antes, y sus grupos traen `desde` y `hasta` nulos.
10. Un `segmento` o `campo` que no es un campo ni la clave reservada sigue dando `400`.
11. `contratos/openapi.json` refleja `desde` y `hasta` en `GrupoRespuesta`, y la prueba de contrato del backend pasa.

Frontend (`/cartera`, contra la API falsa de los e2e):

12. Al abrir, el `select` «Segmentar por» tiene elegida «Segmento por días de atraso», y es la segunda opción, tras «Sin segmentar», fuera de los `optgroup`.
13. La tabla muestra los seis rangos en orden, con «Preventiva» y «{desde} a {hasta} días», también los de 0 cuentas.
14. Con productos de más de 120 días y sin dato en el universo, aparecen «Más de 120 días» y «Sin dato de días de atraso», al final y en ese orden; sin ellos, no aparecen.
15. Con la opción calculada, el hint se ve y su id está en el `aria-describedby` del `select`; con otro campo o «Sin segmentar», el hint no se ve y su id no está.
16. Elegir `segmento_financiero` agrupa por ese campo como hoy; volver a la opción calculada vuelve a los rangos.
17. Textos por clave en es y en; `cartera.segmentos.vacio` con el texto nuevo.
18. axe sin violaciones en el estado nuevo, en claro, oscuro y 360 px.
19. A menos de 48rem de ancho, el control «Segmentar por» va bajo el título del panel, a todo el ancho, con el label arriba del `select`, como cualquier `.field`. A 48rem o más queda como hoy, a la derecha del título. (leader_designer, 2026-12-11. La fila «Sin dato de días de atraso» en dos líneas a 360 está bien y no se toca.)
20. El hint `#segmento-hint` queda dentro del margen del cuerpo del panel, alineado a la izquierda con el título y con la tabla, no pegado al borde del panel.

## Capas de verificación

- **Núcleo** con dobles: la lógica de grupos (orden, ceros, fuera de rango) en el servicio de cartera.
- **API** con `TestClient`: criterios 1 a 11 (los de forma).
- **Integración `@postgres`** del repositorio (el `CASE` contra PostgreSQL, límites y nulos, métricas): la escribe el dev o el audit; **la corre solo leader_architec**, igual que `-ConBase`.
- **Contrato:** `contratos/openapi.json` regenerado (`python scripts/exportar_openapi.py` desde `backend/`, con el python del repo principal), `contrato-api.d.ts` y `npm run tipos`.
- **Frontend:** `astro check`, `tsc --noEmit`, Vitest si se toca `src/lib/`, Playwright de `/cartera` (1 worker, `PLAYWRIGHT_PUERTO` propio) y axe en `frontend/e2e/accesibilidad.spec.ts`.
- **Espejos i18n del backend:** `test_i18n_*`, `test_codigos_*`, `test_datos_sinteticos`.
- Formato y lint: `ruff format`, `ruff check`.
- **No aplican:** migraciones (no cambia el esquema), propiedades (no hay Hypothesis; los límites se cubren a mano en el criterio 3), regresión visual (no está configurada; la cubren las capturas).
- **Rendimiento:** la consulta agrega un `CASE` sobre la cartera completa; sin medición con volumen en este corte (queda anotado).

## Fuera del corte

- Una tabla de rangos configurable por el usuario para Cartera: se usa `TABLA_RANGOS_POR_DEFECTO` tal cual.
- Ajustar los días a hoy o a una fecha de envío.
- Quitar `segmento_financiero` de las columnas por defecto de la tabla de productos.
- Los archivos de `/cargas` (corre en paralelo T-NUC-F2).
- `docs/consulta-cartera.md`: lo actualiza leader_architec.

## Cierre

**Estado:** cerrado el 2026-12-11.

- **Audit:** aprobado, criterios 1 a 20.
  - Su spec da 15 de 15; el backend sin base, 114 pasan.
  - El 3, el 7 y la parte con base real del 8 los cubren las `@postgres` de leader_architec.
- **Diseño:** aprobado sin retoques (leader_designer, r1). La primera celda de `.segmentos__tabla` a `--space-4` entra en el criterio 20.
- **Archivos del dev de backend:**
  - `backend/app/adapters/persistence/repositorio_cartera_postgres.py`, `backend/app/api/cartera.py`, `backend/app/core/entities/cartera.py` y `backend/app/core/services/seleccion_cartera/servicio.py`;
  - `contratos/openapi.json` y `frontend/src/lib/contrato-api.d.ts`;
  - `backend/tests/test_api_cartera.py`, `backend/tests/test_cartera_servicio.py`, `backend/tests/test_repositorio_cartera_postgres.py` y `backend/tests/test_generacion_cargas_postgres.py` (en esta segunda vuelta, la expectativa de `grupos` con `desde` y `hasta`);
  - `backend/tests/test_repositorio_cartera_segmento_sql.py` (nuevo).
- **Archivos del dev de frontend:**
  - `frontend/src/pages/cartera.astro` y `frontend/src/styles/cartera.css`;
  - `frontend/src/i18n/es.json` y `frontend/src/i18n/en.json`;
  - `frontend/e2e/api-falsa.ts`, `frontend/e2e/cartera.spec.ts` y `frontend/e2e/accesibilidad.spec.ts`;
  - la fila T-NUC-F1 r1 de `evidencias/INDICE.md`.
- **Archivos del audit:**
  - `backend/tests/test_cartera_segmento_calculado_aceptacion.py` y `frontend/e2e/cartera-segmento-calculado-aceptacion.spec.ts` (nuevos);
  - su memoria en `.claude/agent-memory/audit_herramientas/`.
- **Archivos del coordinator:** este corte y `docs/modulos/herramientas/README.md`.
- **Capturas:** `evidencias/nucleo/T-NUC-F1/r1/`. Se retomaron tras la segunda vuelta, con el control apilado a menos de 48rem y el hint alineado.
- **Documentos técnicos validados:** ninguno.
- **Capas corridas:**
  - backend sin base:
    - la suite completa: 4994 pasan;
    - la aceptación del audit: 114 pasan;
    - tras corregir la expectativa, sus tres archivos: 47 pasan;
    - `ruff format` y `ruff check`;
  - `@postgres` contra `auto_cusco_test` (leader_architec): 307 pasan y 1 falla, una expectativa de `test_generacion_cargas_postgres.py` que ya se corrigió. Con la expectativa corregida, todas: 308 pasan;
  - Playwright de leader_architec sobre el código final, con 1 worker: todas las specs que usan la API falsa compartida (`api-falsa.ts`) y la aceptación del audit, 1049 pasan;
  - frontend:
    - `astro check`, `tsc` y `contrato:comprobar`;
    - Vitest: 1656;
    - Playwright de cartera y mowa-mes-editar-en-cartera: 54;
    - accesibilidad de cartera: 8;
    - la spec del audit: 15;
  - espejos i18n del backend.
- **Mutaciones:**
  - backend: B1 a B7 atrapadas. B6, B6b y B7 caen también en las `@postgres`, sobre el comportamiento real. B8 es equivalente;
  - frontend: F1 a F4 y M1 y M2 (la regla de 48rem y el padding del hint) atrapadas.
- **No corridas:**
  - las migraciones de `-ConBase`: el corte no cambia el esquema;
  - el Playwright de las specs que no usan `api-falsa.ts`: lo corre el CI del PR;
  - el rendimiento del `CASE` con volumen;
  - la regresión visual, que no está configurada.
- **OK del dueño:** 2026-12-11, con las capturas de `r1`, y el commit en la rama.

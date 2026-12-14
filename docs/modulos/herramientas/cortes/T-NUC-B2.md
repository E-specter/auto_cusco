# T-NUC-B2 — Una cabecera vacía se guarda como `""`, no como `"None"`

Corte del núcleo (ingesta de sábanas) que lleva coordinator_herramientas mientras el núcleo no tenga coordinator. Fila T-NUC-B2 de `docs/agents/tasks.md`, hallada en T-NUC-F4.

## Objetivo

Hoy la ingesta guarda `cabeceras_originales=[str(c) for c in hoja.cabeceras]` (`backend/app/core/services/ingesta_sabana/servicio.py`, en el camino normal y en el del mapeo guardado inválido). Una celda vacía de la fila de cabeceras llega como `None` y se guarda como el texto `"None"`.

- La huella de formato (`huella_formato`) ya trata esa celda como `""` con `es_vacio`, así que no cambia.
- La comparación de cabeceras de T-NUC-F4 (`comparar_formatos`) recibe `"None"`, que para `es_vacio` no está vacío: muestra una cabecera «None» agregada, quitada o renombrada que no existe.

Después del corte, toda cabecera que `es_vacio` da por vacía (`None`, texto en blanco o el literal `NULL`) se guarda en `cabeceras_originales` como `""`, en los dos caminos. Las demás se guardan como hoy, con `str()`.

- **RF:** V-9 (`docs/versionado-sabanas.md`), el detalle de cabeceras de T-NUC-F4.
- **Complejidad:** `baja`. Sin migración, sin cambio de contrato, sin pantalla.

## Lo decidido (leader_architec)

- **Sin migración ni corrección de datos.** leader_architec verificó el 2026-12-14, solo leyendo: `auto_cusco` y `auto_cusco_revision` tienen 25 versiones cada una; ninguna tiene `"None"` ni `""` en `cabeceras_originales`, ni `"None"` en `mapeo` ni en `asignaciones`; ninguno de los 65 `mapeo_recordado` de cada base tiene `"None"`. La parte de la fila que dice «revisar las versiones ya registradas» queda cerrada con eso.
- **Sin cambio de contrato** (`contratos/openapi.json` no cambia) y **sin pantalla nueva**.

## Los otros `str()` sobre una cabecera (revisados por el coordinator)

| Lugar | ¿Puede llegar `"None"` a algo guardado o devuelto? | Decisión |
|---|---|---|
| `comparacion_cabeceras.py:17` y `:26` | No: los dos están detrás de `es_vacio`. El problema era la entrada, `"None"` ya guardado | Sin cambio |
| `mapeador/analisis.py:138` | No: los encabezados vacíos se saltan antes (`if vacio(cabecera): continue`) y no se listan. La pantalla no muestra «None» | Sin cambio, sin duda de interfaz |
| `mapeo_explicito.py:52` | No: está detrás de `not es_vacio(cabecera)` | Sin cambio |
| `mapeo_explicito.py:42` y `:76` | Una asignación nunca apunta a una columna vacía: el mapeador no lista las vacías y `validar` rechaza índices fuera del análisis. **Excepción (H1, del audit):** si al confirmar la columna tenía el texto «None» y en el archivo releído viene vacía, `_verificar` compara `"none"` con `"none"` y la acepta; con «No cargar» queda `ignoradas = {n: "None"}`. Es anterior al corte y no lo causa | Sin cambio; H1 queda para leader_architec |

**`mapeo_desde_asignaciones` y `MapeoGuardadoInvalido`:** el arreglo cambia solo la lista que se guarda en `FormatoCarga.cabeceras_originales`. `mapeo_desde_asignaciones`, `mapear_cabeceras` y `huella_formato` siguen recibiendo `hoja.cabeceras` tal como se leyó. Por eso un mapeo guardado no puede volverse inválido por este corte: la verificación de cada columna (`_verificar`) compara contra lo leído, no contra lo guardado. Aunque una asignación apuntara a una columna vacía, seguiría comparando `"none"` contra lo que guardó el borrador, igual que hoy.

## Interfaz pública

- `IngestaSabanaService.procesar_carga(carga_id)` (`backend/app/core/services/ingesta_sabana/servicio.py`): el `FormatoCarga` que guarda (`guardar_formato` / la versión) trae en `cabeceras_originales` `""` en cada posición vacía, con el mismo largo y orden que la fila de cabeceras leída.
- `huella_formato(cabeceras)` (`ingesta_sabana/cabeceras.py`): sin cambio.
- `comparar_formatos(consultada, comparada)` (`ingesta_sabana/comparacion_cabeceras.py`) y `GET /cargas/{carga_id}/cabeceras`: sin cambio de forma.

## Criterios de aceptación

1. Una sábana sintética con una cabecera vacía intercalada y otra al final guarda `""` en esas dos posiciones de `cabeceras_originales`; las demás guardan su texto como hoy, en el mismo orden y con el mismo largo.
2. Una cabecera en blanco (`"   "`) o con el literal `NULL` también se guarda como `""`.
3. Una cabecera que de verdad se llama `None` (el texto) se guarda como `"None"`: solo cambia lo que `es_vacio` da por vacío.
4. El camino del mapeo guardado inválido (`MapeoGuardadoInvalido`, versión fallida) guarda también `""` en las posiciones vacías.
5. La `huella_formato` guardada de una sábana con cabeceras vacías es la misma que antes del corte (la de `huella_formato(hoja.cabeceras)` con `None` en esas posiciones).
6. Una versión procesada desde un borrador con mapeo guardado (asignaciones) sobre una sábana con una cabecera vacía sigue terminando como antes: el corte no la vuelve `MapeoGuardadoInvalido`.
7. La comparación de F4 entre dos versiones procesadas, una con la columna de cabecera vacía y otra sin esa columna, no muestra ninguna cabecera «None» ni `""` en agregadas, quitadas ni renombradas.
8. Hay una prueba de regresión que falla con el código de `main` (`ba9117c`) y pasa con el arreglo.

## Capas

- Núcleo, con dobles (pytest sin base completo).
- `ruff format` y `ruff check`.
- `test_contrato_openapi` (el contrato no cambió) y `test_datos_sinteticos`.
- Mutación a mano (el audit rompe lo que cubre).
- No aplican: extremo a extremo, accesibilidad, regresión visual (sin pantalla); migraciones (sin migración); propiedades (no hay regla nueva de normalización, se reutiliza `es_vacio`).
- `@postgres`: si el dev o el audit agregan alguna, la corre leader_architec contra `auto_cusco_test`.

## Fuera del corte

- Corregir datos ya guardados: no hay ninguno afectado (ver «Lo decidido»).
- Cambiar `mapeo_explicito.py`, `mapeador/analisis.py` o `comparacion_cabeceras.py`.

## Cierre

- **Archivos del dev:** `backend/app/core/services/ingesta_sabana/servicio.py` (función `_cabeceras_guardadas`, usada en los dos `FormatoCarga`) y `backend/tests/test_ingesta_cabeceras_vacias.py` (8 pruebas; 6 fallaban en `main`).
- **Archivos del audit:** `backend/tests/test_ingesta_cabecera_vacia_aceptacion.py` (12 pruebas; 8 fallan en `main`).
- **Archivos del coordinator:** este corte y la línea de estado en `docs/modulos/herramientas/README.md`.
- **Hallazgo sobre la premisa:** los lectores reales (`lector_calamine.py` para xlsx, xlsb, xls y ods, y `lector_csv.py`) ya entregan `""` en una celda vacía, no `None`. El `"None"` solo llegaba desde un lector que entregue `None`. Lo que el corte sí cambia con los lectores reales: una cabecera en blanco (`"   "`) o `NULL` se guarda como `""` y no como su texto. Concuerda con la revisión de las bases: ninguna versión tiene `"None"`.
- **Capas corridas** (dev y audit, en verde): pytest sin base completo (5405 passed, 391 skipped); las pruebas del corte (20); `test_contrato_openapi` (8) y `test_datos_sinteticos` (3); `ruff format` y `ruff check`; `git diff --check`.
- **No corridas:** `@postgres` (el corte no agrega ninguna), extremo a extremo, accesibilidad y regresión visual (sin pantalla), migraciones (no hay).
- **Audit:** aprobado con observaciones. Mutaciones atrapadas: revertir cada camino por separado, `es_vacio` por `is None`, vaciar el texto «None», no vaciar `NULL`, quitar `str()`, agregar `strip()`, huella sin vaciar. Vivas: huella con la lista ya vaciada (equivalente por construcción) y `mapeo_desde_asignaciones` con la lista vaciada (solo importa en H1).
- **Diseño:** no aplica, no hay pantalla.
- **Capas de leader_architec:** las 15 pruebas de ingesta, cabeceras, contrato y datos sintéticos del worktree, con base contra `auto_cusco_test`: 199 pasan. `ruff` y la revisión de espacios, fin de línea y teléfonos, limpios.
- **H1, sin fila en el tablero:** solo se da si el lector entrega `None`, y los lectores reales entregan `""`. Decisión de leader_architec, 2026-12-14.
- **OK del dueño:** 2026-12-14, tras revisarlo a mano contra `auto_cusco_revision`, con túnel. No hay cambio visible en pantalla.

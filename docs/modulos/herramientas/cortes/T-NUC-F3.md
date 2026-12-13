# T-NUC-F3 — Entradas y salidas de cuentas entre cortes

Corte del núcleo que lleva coordinator_herramientas mientras el núcleo no tenga coordinator. Es el punto 4 de T-NUC-S1, decidido por el dueño el 2026-12-11.

## Objetivo

En `/cargas`, un panel «Entradas y salidas» lista los pagarés que entraron y los que salieron entre la vigente de la fecha activa y la vigente de la última fecha anterior que tenga versión vigente, con sus conteos, paginado, y con una descarga .xlsx o .csv de las dos listas.

- **RF:** RF-03 (identificar y omitir productos según las sábanas cargadas). Antecedentes: `docs/sabana-schema.md` §7 y `docs/versionado-sabanas.md` §3.2 (unos 291 ms por par de días).
- **Complejidad:** `alta`, porque cambia el contrato de la API.
- **Pantalla:** sí. Regla de interfaz: `docs/cargas-interfaz.md` §2 (worktree `auto_cusco_designer_nuc`, rama `designer-nuc-s1`).
- **Base:** la rama `feat-nuc-f2` (T-NUC-F2, PR #9). En paralelo corre T-NUC-F4 sobre la misma base; el que entre segundo rebasa.

## Lo decidido (no se reabre)

- **El listado se calcula y no se guarda.** Entraron: pagarés en la vigente de la fecha activa que no están en la vigente de la fecha anterior. Salieron: los que estaban en la anterior y ya no están.
- **La fecha anterior** es la última fecha anterior a la activa que tenga versión vigente, no el día calendario anterior.
- **Cambiar la vigente** lo recalcula sin reprocesar nada. Elegir otra versión en la lista no lo cambia.
- **El motivo de la salida** no viene en la sábana y no se muestra.
- **La exportación** usa los exportadores que ya existen (`app.adapters.output.exportadores`).

## Interfaz pública

Un router nuevo, `backend/app/api/movimientos_cartera.py`, con prefijo `/cartera` y etiqueta `cartera`, registrado en `app/main.py`. No se tocan `api/cargas.py` ni `api/cartera.py`, para no chocar con T-NUC-F4 y T-NUC-F5.

### `GET /cartera/movimientos`

Parámetros de consulta:

| Parámetro | Tipo | Por defecto | Validación |
|---|---|---|---|
| `fecha_corte` | fecha `AAAA-MM-DD` | obligatorio | — |
| `lista` | `entraron` \| `salieron` | `entraron` | otro valor: 422 |
| `limite` | entero | 50 | 1 a 500; fuera: 422 |
| `desplazamiento` | entero | 0 | ≥ 0; fuera: 422 |

Respuesta 200, modelo `MovimientosCarteraRespuesta`:

```json
{
  "fecha_corte": "2026-01-12",
  "fecha_anterior": "2026-01-09",
  "entraron": 3222,
  "salieron": 3567,
  "lista": "entraron",
  "limite": 50,
  "desplazamiento": 0,
  "filas": [
    {"pagare": "P000001", "dias_atraso": 12, "saldo_capital_pendiente": 1500.5, "monto_cuota": 250.0}
  ]
}
```

- `entraron` y `salieron` son los conteos totales de cada lista, sin importar `lista`, `limite` ni `desplazamiento`.
- `filas` es la página de la lista pedida, ordenada por `pagare` ascendente. Fila: modelo `FilaMovimientoCarteraRespuesta`, con `pagare` (texto), `dias_atraso` (entero o nulo), `saldo_capital_pendiente` y `monto_cuota` (número o nulo).
- Las filas de `entraron` llevan los datos de la vigente de `fecha_corte`; las de `salieron`, los de la vigente de `fecha_anterior`.
- **Sin corte anterior:** 200 con `fecha_anterior: null`, `entraron: 0`, `salieron: 0` y `filas: []`.
- **La fecha no tiene versión vigente:** 404 con el cuerpo común `{"detail": …}` (`SinVersionVigente`, como en `/cartera`).

### `GET /cartera/movimientos/archivo`

| Parámetro | Tipo | Validación |
|---|---|---|
| `fecha_corte` | fecha | obligatorio |
| `formato` | `xlsx` \| `csv` | obligatorio; otro valor: 422 |

- 200 con el archivo y `Content-Disposition: attachment; filename="entradas-salidas-<fecha_corte>-frente-<fecha_anterior>.<formato>"`, fechas en `AAAA-MM-DD`.
- Un solo archivo con las dos listas: primero todas las entradas, después todas las salidas, cada grupo por `pagare` ascendente.
- Cabeceras, en este orden y en español sea cual sea el idioma de la pantalla: `Movimiento`, y las etiquetas en español del catálogo (`frontend/src/i18n/es.json`, `campo.<nombre>`) de `pagare`, `dias_atraso`, `saldo_capital_pendiente` y `monto_cuota`.
- `Movimiento` vale `Entró` o `Salió`. Las salidas llevan sus datos del corte anterior.
- Con las dos listas vacías, el archivo trae solo la cabecera.
- 404 (`{"detail": …}`) si la fecha no tiene vigente o no hay corte anterior.

### Contrato

- `contratos/openapi.json` regenerado y `frontend/src/lib/contrato-api.d.ts` al día. Ningún modelo nuevo repite el nombre de otro esquema.

## Textos

Las 13 claves `console.movimientos.*` de la regla §2.6, en es y en, tal cual. Las etiquetas de las columnas salen del catálogo (`etiquetaEnCatalogo`): no hay claves nuevas para ellas. Ninguna otra clave nueva; si falta una, se pide a leader_designer.

## Criterios de aceptación

### Backend

1. `entraron` cuenta y lista los pagarés de la vigente de la fecha que no están en la vigente de la fecha anterior; `salieron`, los de la anterior que no están en la de la fecha. Un pagaré presente en las dos no aparece en ninguna lista.
2. La fecha anterior es la última fecha anterior con versión vigente: con tres fechas cuya del medio no tiene vigente (solo versiones no vigentes, o ninguna), la última se compara con la primera y `fecha_anterior` lo dice. Una fecha posterior a la activa nunca cuenta.
3. Se compara la versión **vigente** de cada fecha: una versión no vigente de cualquiera de las dos fechas no influye. Cambiar la vigente de la fecha activa o de la anterior (`POST /cargas/{id}/vigente`) cambia la respuesta siguiente, sin reprocesar.
4. Las filas de `salieron` llevan los valores del corte anterior; las de `entraron`, los del corte activo. Valores nulos viajan como `null`.
5. `filas` va ordenada por `pagare` ascendente y paginada: con más de 50, `limite` y `desplazamiento` devuelven la porción correcta, y los conteos no cambian con la página ni con `lista`.
6. Sin corte anterior: 200, `fecha_anterior` nulo, conteos 0 y `filas` vacía. Sin vigente en la fecha: 404 con `detail`. `lista`, `limite`, `desplazamiento` o `formato` inválidos: 422.
7. La descarga .xlsx y .csv trae las dos listas, entradas primero, con la columna `Movimiento` (`Entró`/`Salió`) y las cabeceras en español del catálogo, y el nombre `entradas-salidas-<fecha>-frente-<anterior>.<ext>`. Una prueba de contrato lee las etiquetas de `es.json`, no una copia.
8. La descarga devuelve 404 sin vigente o sin corte anterior.
9. Nada de lo anterior registra en el log valores de la sábana.
10. **Rendimiento:** con dos cortes de unas 45 000 filas cada uno (sintéticos, en `auto_cusco_test`) y unas 3 000 entradas y 3 500 salidas, `GET /cartera/movimientos` responde en menos de 1 s y la descarga .xlsx en menos de 5 s. Lo mide un script, `backend/scripts/medir_movimientos.py`, con la mediana de 5 corridas.

### Frontend (`/cargas`)

11. El panel «Entradas y salidas» va después de «Incidencias». Bajo el título, la línea `console.movimientos.frente` nombra la fecha activa y la anterior con `formatDate`.
12. El `.segmented` con `aria-label` `console.movimientos.ver` muestra «Entraron (n)» y «Salieron (n)» con `formatNumber`; «Entraron» empieza elegido (`aria-pressed`). Bajo él, el hint de la lista elegida; el de «Salieron» nombra la fecha anterior.
13. La tabla tiene las columnas `pagare`, `dias_atraso`, `saldo_capital_pendiente` y `monto_cuota`, en ese orden y con las etiquetas del catálogo (hoy «Pagaré», «Días de atraso», «Saldo de capital pendiente» y «Monto de la cuota»); números a la derecha con `formatNumber` y `formatMonto`; pagaré en mono; `.table--apilable` a 360.
14. Con más de 50 filas, el paginador de «Incidencias» («Anteriores», «Siguientes» y el rango) recorre la lista.
15. Cambiar la vigente de la fecha activa recalcula el panel; elegir otra versión no vuelve a pedirlo ni lo cambia. Cambiar la fecha activa sí.
16. Estados: cargando con `common.loading`; sin vigente, solo el `.empty` `console.movimientos.sinVigente`, sin `.segmented` ni botones; sin anterior, solo el `.empty` `console.movimientos.sinAnterior`; lista vacía, el `.empty` `ningunoEntro` o `ningunoSalio` con el `.segmented` y su «(0)»; error, el error común de los paneles de `/cargas`.
17. «Descargar .xlsx» y «Descargar .csv» (`.btn--sm`, en la cabecera del panel) piden el archivo del formato y lo descargan con el nombre de la regla. Mientras tanto el botón lleva `data-loading`; si falla, el error va bajo los botones con `role="alert"`. Con las dos listas vacías, los dos botones quedan inactivos.
18. Textos es y en por clave; axe sin violaciones en claro, oscuro y a 360 con la tabla apilada.

## Capas de verificación

- **Núcleo** con dobles: el servicio (fecha anterior, sin anterior, sin vigente). Dev.
- **Adaptador** de exportación: el armado de la tabla con `Movimiento`. Dev.
- **API** con `TestClient` y el servicio sustituido: criterios 5 a 8. Dev (unitarias) y audit (`backend/tests/test_movimientos_cartera_aceptacion.py`).
- **Integración `@postgres`**: criterios 1 a 5 contra la consulta real. La escriben dev y audit; **la corre solo leader_architec**.
- **Rendimiento**: `backend/scripts/medir_movimientos.py`, lo escribe el dev y lo corre leader_architec contra `auto_cusco_test` (criterio 10).
- **Contrato**: `openapi.json`, `contrato-api.d.ts`, `npm run contrato:comprobar` y `npm run tipos`.
- **Espejos i18n del backend**: `test_espejo_i18n.py`, `test_i18n_*`, `test_codigos_*` y `test_datos_sinteticos.py`, porque cambian `es.json` y `en.json`.
- **Frontend**: Vitest de la lógica nueva (dev); Playwright de los criterios 11 a 18 con axe (audit, `frontend/e2e/cargas-movimientos.spec.ts`); `astro check` y `tsc`.
- **Formato y lint**: `ruff format`, `ruff check`.
- No aplican: migraciones (no hay), regresión visual (el proyecto no la tiene; la cubren las capturas).

## Fuera del corte

- Guardar el listado o un historial de presencia; reportes de rotación sobre rangos largos (`docs/versionado-sabanas.md`, riesgo de rotación).
- El motivo de la salida.
- Orden configurable, filtros o más columnas.
- Las cabeceras que cambiaron entre versiones (T-NUC-F4).

## Cierre

**Estado:** cerrado el 2026-12-12.

- **Archivos del dev de backend:** `backend/app/core/entities/movimientos_cartera.py`, `backend/app/core/ports/repositorio_movimientos_cartera_port.py`, `backend/app/core/services/movimientos_cartera/` (`__init__.py`, `servicio.py`, `tabla.py`), `backend/app/adapters/persistence/repositorio_movimientos_cartera_postgres.py`, `backend/app/api/movimientos_cartera.py`, `backend/app/main.py`, `backend/scripts/medir_movimientos.py`, `contratos/openapi.json`, `backend/tests/test_movimientos_cartera_servicio.py`, `backend/tests/test_api_movimientos_cartera.py` y `backend/tests/test_movimientos_cartera_postgres.py`.
- **Archivos del dev de frontend:** `frontend/src/pages/cargas.astro`, `frontend/src/styles/console.css`, `frontend/src/i18n/es.json` y `en.json`, `frontend/src/lib/movimientos.ts`, `frontend/src/lib/api-movimientos.ts`, `frontend/src/lib/contrato-api.d.ts`, `frontend/e2e/api-falsa.ts`, `frontend/tests/nucleo/movimientos.test.ts` y las filas r1 y r2 de `evidencias/INDICE.md`.
- **Archivos del audit:** `backend/tests/test_movimientos_cartera_aceptacion.py` y `frontend/e2e/cargas-movimientos.spec.ts`.
- **Coordinator:** este archivo.
- **Capas corridas por los dev, en verde:**
  - backend sin base: suite completa, 5041 pruebas;
  - `ruff format` y `ruff check`;
  - `contrato:comprobar`, `npm run tipos` y `astro check`;
  - Vitest: 1674 pruebas;
  - Playwright de consola-cargas, archivo-identico y accesibilidad: 136 pruebas;
  - espejos i18n del backend: 55 pruebas.
- **Capas corridas por leader_architec:**
  - `@postgres` de todo el worktree contra `auto_cusco_test`: 346 en verde;
  - medición del criterio 10 (`medir_movimientos.py`, mediana de 5): la página tarda 96 ms, con 1000 ms de presupuesto, y el xlsx 462 ms (170 KiB), con 5000 ms. Los conteos dieron 3000 y 3500;
  - Playwright sobre el código final, con 1 worker: todas las specs que usan `api-falsa.ts`, más `cargas-movimientos`, `cargas-archivo-identico`, `consola-cargas` y `carga-mapeada`, 1073 pasan.
- **No corridas:**
  - las migraciones de `-ConBase`: el corte no cambia el esquema;
  - el Playwright de las demás specs: lo corre el CI del PR;
  - la regresión visual, que no está configurada.
- **Diseño, r1:** retoques. Están aprobados el panel, las descargas, los controles, la tabla, la vista a 360, el estado sin corte anterior y el tema oscuro, y también las etiquetas del catálogo y el error al cargar.
  - Retoque 1: la línea «frente» pasa a `--text-sm`.
  - Retoque 2: retomar la captura en × 1280 sin `:hover`.
  - r2: `evidencias/nucleo/T-NUC-F3/r2/`.
- **Diferencias y límites conocidos (decididos por leader_architec el 2026-12-11):**
  - `/cartera/movimientos` manda los montos como número; `/cartera`, como texto. Con 2 decimales no se pierde nada, y el xlsx los escribe como número.
  - Un pedido hace 4 lecturas, sin una transacción común. Si la vigente cambia en medio del pedido, la respuesta puede salir mezclada. Se acepta porque la vigente solo la cambia el usuario.
  - El CSV va en UTF-8 sin BOM, como los demás exportes. Para abrirlo en Excel está el xlsx.
  - Las etiquetas de las columnas son las del catálogo (criterio 13).
- **Audit:** aprobado con observaciones.
  - Pruebas: la spec `cargas-movimientos.spec.ts`, 27/27 con el CSS final; las pruebas sin base de `test_movimientos_cartera_aceptacion.py`, 23 en verde.
  - Roturas: 14, en una copia `_mut`, ya borrada; el turno quedó suelto. Las 3 de SQL (la fecha anterior como día calendario, «Salieron» tomado del corte activo y el orden por pagaré) solo las atrapan las `@postgres`, y leader_architec las corre con base. El resto las atrapa la spec o la API.
  - Observación 3 (el error al cargar): resuelta por diseño, porque el patrón de Incidencias es lo que pide la §2.5.
  - Las 3 roturas de SQL, corridas por leader_architec contra `auto_cusco_test` con `test_movimientos_cartera_postgres.py` y `test_movimientos_cartera_aceptacion.py`:

    | Rotura | Pruebas que fallan | Entre ellas |
    |---|---|---|
    | G1: `corte_anterior` sin exigir `vigente` | 13 | `test_la_fecha_anterior_salta_la_que_no_tiene_vigente_e_ignora_las_posteriores` |
    | G2: «Salieron» leídas de la versión activa | 10 | `test_entraron_llevan_datos_de_la_activa_y_salieron_los_de_la_anterior` |
    | G3: orden por pagaré invertido | 12 | `test_filas_ordenadas_por_pagare_y_paginadas_sin_mover_los_conteos` |

    En las tres el código se restauró byte a byte, con el hash comprobado y sin marcas «MUTACION».
  - Observación 1 (las roturas de SQL solo las ven las `@postgres`): cerrada con la tabla de arriba.
  - Observación 2: resuelta, porque las `@postgres` pasan.
  - Las otras 11 roturas, del informe del audit:

    | Rotura | Dónde | La atrapa |
    |---|---|---|
    | Salidas antes que entradas | `tabla.py` | 2 sin base (xlsx con entradas primero; csv con las dos listas) |
    | Desplazamiento sin mínimo (sin `ge=0`) | router | 1 (422 con desplazamiento -1) |
    | Límite máximo 1000 | router | 1 (422 con límite 501) |
    | Límite por defecto 25 | router | 1 (el servicio recibe límite 50) |
    | Etiqueta del monto cambiada | `tabla.py` | 2 sin base |
    | CSV con BOM (`utf-8-sig`) | router | 1 (csv sin BOM) |
    | Sin recálculo al cambiar la vigente | `cargas.astro` | 1 e2e |
    | Elegir versión vuelve a pedir el panel | `cargas.astro` | 1 e2e |
    | Botones activos con las listas vacías | `cargas.astro` | 1 e2e |
    | Sin `data-loading` al descargar | `cargas.astro` | 1 e2e |
    | La paginación desplaza uno | `cargas.astro` | 1 e2e |
- **Capturas:** `evidencias/nucleo/T-NUC-F3/r1/`, 6 PNG, que cubren la regla §2.8.
- **Diseño:** r2, aprobado (leader_designer). La línea «frente» queda en `--text-sm`: el título del panel se distingue por la franja de la cabecera, las mayúsculas y el peso, como en los demás paneles.
- **OK del dueño:** 2026-12-12, con las capturas de r1 y r2, y el commit en la rama. El panel se extenderá más adelante.

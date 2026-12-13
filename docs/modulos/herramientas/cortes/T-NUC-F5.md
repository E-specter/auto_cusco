# T-NUC-F5 — La tabla de productos de Cartera muestra por defecto el segmento calculado

Corte del núcleo (consulta de cartera) que lleva coordinator_herramientas mientras el núcleo no tenga coordinator. Se apoya en T-NUC-F1 (rama `feat-nuc-f1`, commit `74318ae`): el `CASE` `_segmento_calculado`, la clave reservada `@segmento_calculado` y las etiquetas por clave.

## Objetivo

Hoy la tabla «Productos de la selección» de `/cartera` abre con la columna `segmento_financiero`, que llega mal cargada. Después del corte abre con el **segmento calculado** de F1 en su lugar. Decisión del dueño del 2026-12-11 (opción A).

- **RF:** RF-26 (texto del 2026-12-11), RF-50, RF-05.
- **Regla de interfaz:** `docs/cartera-interfaz.md` §2 (leader_designer).
- **Complejidad:** `normal`. No cambia la forma del contrato: `PaginaRespuesta.productos` ya es `list[dict[str, Any]]`, y el corte le suma una clave a cada producto. Ni migración, ni concurrencia, ni dinero.
- **Pantalla:** sí, `/cartera`, tabla «Productos de la selección» y su menú «Columnas».

## Interfaz pública

### Backend: `GET /cartera`

- Cada producto de `productos` trae una clave más, `"@segmento_calculado"`, con la **clave del rango** de F1, calculada con el mismo `CASE` (`_segmento_calculado`, sobre `dias_atraso` tal como está guardado, sin ajustarlo a hoy):

  | `dias_atraso` | `"@segmento_calculado"` |
  |---|---|
  | nulo | `"sin_dato"` |
  | 0 o negativo | `"preventiva"` |
  | 1 a 8 | `"1_a_8"` |
  | 9 a 30 | `"9_a_30"` |
  | 31 a 60 | `"31_a_60"` |
  | 61 a 90 | `"61_a_90"` |
  | 91 a 120 | `"91_a_120"` |
  | 121 o más | `"mas_de_120"` |

- Nunca un texto para mostrar: solo la clave.
- El resto del producto no cambia. `orden=@segmento_calculado` y `filtro=@segmento_calculado:…` siguen dando `400`: la clave no es un campo del catálogo ni entra a «Ordenar por».
- `contratos/openapi.json` no cambia.
- Lo que más usa `consultar` (el recorrido de las cargas y la previsualización con un producto real) puede ver la clave nueva en la fila. No debe cambiar lo que produce.

### Frontend: `frontend/src/pages/cartera.astro`

- `COLUMNAS_POR_DEFECTO`: `pagare`, `@segmento_calculado`, `dias_atraso`, `saldo_capital_pendiente`, `monto_cuota`.
- Elección guardada en `localStorage` `cartera:columnas`: se respeta tal cual, incluido `segmento_financiero`; sin migración. `@segmento_calculado` guardado se respeta igual (no es un campo del catálogo, pero es válido).
- Cabecera: `cartera.segmentos.calculado`. Celda: la etiqueta de F1 según la clave de la fila (`preventiva` → `cartera.segmentos.rango.preventiva`; un rango con días → `cartera.segmentos.rango.dias` con `{desde}` y `{hasta}`; `mas_de_120` → `cartera.segmentos.fuera.masDe120`; `sin_dato` → `cartera.segmentos.fuera.sinDato`). Alineada a la izquierda, sin color ni icono.
- «Columnas»: la casilla `value="@segmento_calculado"`, con la etiqueta `cartera.segmentos.calculado`, es la segunda, tras «Pagaré», sin marca de «Adicional» ni de «Archivado». `segmento_financiero` sigue en su lugar de siempre, desmarcada por defecto y elegible.
- «Ordenar por» no ofrece `@segmento_calculado`.

## Claves i18n

Ninguna nueva. Se usan las de F1 (`docs/cartera-interfaz.md` §1.5): `cartera.segmentos.calculado`, `cartera.segmentos.rango.preventiva`, `cartera.segmentos.rango.dias`, `cartera.segmentos.fuera.masDe120` y `cartera.segmentos.fuera.sinDato`.

## Criterios de aceptación

Backend:

1. `GET /cartera` devuelve en cada producto la clave `"@segmento_calculado"` con la clave de rango de la tabla de arriba.
2. Bordes: 0 → `preventiva`; un negativo → `preventiva`; 8 → `1_a_8`; 9 → `9_a_30`; 120 → `91_a_120`; 121 → `mas_de_120`; nulo → `sin_dato`.
3. El valor no depende de la fecha del sistema: es el de `dias_atraso` guardado.
4. `orden=@segmento_calculado` y `filtro=@segmento_calculado:igual:preventiva` dan `400`.
5. `contratos/openapi.json` no cambia, y la prueba de contrato del backend pasa.
6. Las cargas y la previsualización de texto con un producto real producen lo mismo que antes del corte.

Frontend (`/cartera`, contra la API falsa de los e2e):

7. Sin elección guardada, las cabeceras de la tabla son, en orden, «Pagaré», «Segmento por días de atraso», «Días de atraso», «Saldo de capital pendiente» y «Monto de la cuota», y no hay columna de `segmento_financiero`.
8. Cada celda del segmento corresponde a los días de su fila: 0 «Preventiva», 8 «1 a 8 días», 9 «9 a 30 días», 120 «91 a 120 días», 121 «Más de 120 días», un negativo «Preventiva», vacío «Sin dato de días de atraso».
9. La celda del segmento va alineada a la izquierda (no lleva la clase numérica).
10. Con una elección guardada en `cartera:columnas` que incluye `segmento_financiero` (y no `@segmento_calculado`), la tabla muestra esa elección tal cual.
11. En «Columnas», la casilla del segmento calculado es la segunda, tras «Pagaré», marcada y sin marca de «Adicional» ni «Archivado»; la de `segmento_financiero` está desmarcada y se puede marcar.
12. Desmarcar el segmento calculado lo quita de la tabla, y al recargar sigue quitado; volver a marcarlo lo pone segundo.
13. «Ordenar por» no tiene una opción `@segmento_calculado`.
14. Textos por clave en es y en, también los valores de las celdas.
15. axe sin violaciones con la tabla por defecto, en claro, oscuro y 360 px. A 360 la tabla se desplaza dentro de su caja y la página no.

## Capas de verificación

- **API** con `TestClient` y dobles: criterios 1, 4 y 5.
- **Integración `@postgres`** del repositorio: criterios 1 a 3 contra PostgreSQL, y las pruebas que comparan productos enteros. **La corre solo leader_architec.**
- **Núcleo / adaptadores** de cargas y previsualización: criterio 6, sin base.
- **Contrato:** `contrato:comprobar` (no debe cambiar nada).
- **Frontend:** `astro check`, `tsc --noEmit`, Vitest si se toca `src/lib/`, Playwright de `/cartera` y de las specs que usan `api-falsa.ts` y `cartera:columnas` (1 worker, `PLAYWRIGHT_PUERTO` propio), axe en `frontend/e2e/accesibilidad.spec.ts`.
- **Espejos i18n del backend** solo si se toca `es.json` o `en.json` (no debería).
- `ruff format` y `ruff check`.
- **No aplican:** migraciones, propiedades (sin Hypothesis; bordes a mano), regresión visual (no configurada; la cubren las capturas). Rendimiento: un `CASE` más por fila en una página de hasta 5000; sin medición con volumen.

## Fuera del corte

- Migrar las elecciones guardadas que tengan `segmento_financiero`.
- Ordenar o filtrar por el segmento calculado.
- Las columnas de carga de `/cargas` y de las definiciones.
- `docs/consulta-cartera.md`: lo actualiza leader_architec.

## Cierre

**Estado:** cerrado el 2026-12-12.

- **Audit:** aprobado, los 15 criterios, 6 con observaciones.
  - Su pytest sin base: 52 pasan; su `@postgres` la corre leader_architec.
  - Roturas: M1 (la etiqueta del rango, `.label`) la atrapa su prueba sin base; M2 (`<=` por `<` en el `CASE`), 4 `@postgres`; F1 a F7, de pantalla, todas atrapadas. F3 (la clase `num`) cayó después de que el audit endureció su aserción.
  - Ajustó el selector de su spec a `[data-columnas] > summary` y relajó el orden del criterio 12.
  - Borró su copia `_mut`.
- **Diseño:** r1, retoques (1): la captura de 360 empezaba en la navegación. r2, aprobado (leader_designer), con el panel desde su borde superior.
- **Archivos del dev de backend:** `backend/app/adapters/persistence/repositorio_cartera_postgres.py`, `backend/tests/test_api_cartera.py` y `backend/tests/test_repositorio_cartera_postgres.py`.
- **Archivos del dev de frontend:** `frontend/src/pages/cartera.astro`, `frontend/e2e/api-falsa.ts`, `frontend/e2e/cartera.spec.ts`, `frontend/e2e/accesibilidad.spec.ts` y las filas T-NUC-F5 r1 y r2 de `evidencias/INDICE.md`.
- **Archivos del audit:** `backend/tests/test_cartera_columna_segmento_aceptacion.py` y `frontend/e2e/cartera-columna-segmento-aceptacion.spec.ts` (nuevos), y su memoria.
- **Archivos del coordinator:** este corte y `docs/modulos/herramientas/README.md`.
- **Capturas:** `evidencias/nucleo/T-NUC-F5/r1/` (4 PNG) y `r2/` (claro × 360 × es).
- **Documentos técnicos validados:** ninguno.
- **Capas corridas:**
  - backend sin base: suite completa, 4998 pasan y 309 se saltan; `ruff format` y `ruff check`; `openapi.json` sin cambios;
  - frontend: `astro check`, `tsc` y `contrato:comprobar`; Vitest, 1656; Playwright con 1 worker, 391 en 10 specs;
  - `@postgres` de todo el worktree contra `auto_cusco_test` (leader_architec): 310 pasan. La rotura B6 (`<=` por `<` en `_segmento_calculado`) hace fallar 4, y el código se restauró byte a byte;
  - Playwright de leader_architec sobre el código final, con 1 worker: todas las specs que usan `api-falsa.ts` y las dos aceptaciones (`cartera-segmento-calculado` y `cartera-columna-segmento`), 1071 pasan.
- **No corridas:**
  - las migraciones de `-ConBase`: el corte no cambia el esquema;
  - el Playwright de las specs que no usan `api-falsa.ts`: lo corre el CI del PR;
  - el rendimiento con volumen;
  - la regresión visual, que no está configurada.
- **OK del dueño:** 2026-12-12, con las capturas de r1 y r2, y el commit en la rama. Pidió además que el segmento calculado se llame «Segmento Financiero» en todo el sistema y una segunda validación de los días con «Vencimiento Cuota»: van en un corte aparte.

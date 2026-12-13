# T-NUC-F6 — «Segmento Financiero» en todo el sistema y coherencia de los días de atraso

Corte del núcleo que lleva coordinator_herramientas mientras el núcleo no tenga coordinator. Se apoya en T-NUC-F1 y T-NUC-F5 (rama `feat-nuc-f5`): la clave reservada `@segmento_calculado`, el `CASE` sobre `dias_atraso` y sus etiquetas por clave.

## Objetivo

Dos decisiones del dueño del 2026-12-12:

1. **Nombre.** El segmento calculado por días de atraso se llama **«Segmento Financiero»** en todo el sistema: Cartera (segmentación y tabla de productos), las cargas (constructor de columnas y generar carga) y cualquier otra pantalla o archivo exportado. El campo de la sábana `segmento_financiero` (cabecera `SEGMENTO FINACIERO`) se muestra con un nombre que lo distinga.
2. **Segunda validación en la ingesta.** En cada fila con `dias_atraso` y `fecha_vencimiento_cuota`, se compara `dias_atraso` con `fecha_corte − fecha_vencimiento_cuota`, en días. Si no coinciden, la fila lleva una advertencia. La carga no se rechaza y el segmento se sigue calculando con `dias_atraso`.

- **RF:** RF-02 (coherencia de los días de atraso), RF-26 y RF-50 (nombre), texto del 2026-12-12. `docs/sabana-schema.md`, filas 10 (`Dias Atraso Hoy` → `dias_atraso`) y 15 (`Vencimiento Cuota` → `fecha_vencimiento_cuota`), y regla N-8.
- **Complejidad:** `normal`. Sin migración ni concurrencia. El contrato suma un campo opcional (`parametros`) a `IncidenciaRespuesta`.
- **Pantalla:** sí. `/cartera` (segmentación, tabla y «Columnas»), `/columnas` (criterio de segmentación), `/generar-carga` si nombra el segmento, y la lista de incidencias de una versión en `/cargas`.

## Interfaz pública

### Backend: la incidencia nueva

- **Código:** `dias_atraso_no_cuadra`, en `CODIGOS_INCIDENCIA` (`backend/app/core/entities/incidencias.py`), en el grupo «Consistencia entre campos (regla N-8)».
- **Dónde se emite:** al normalizar cada fila de una versión (`procesar_carga`), con la `fecha_corte` de esa versión.
- **Cuándo:** `dias_atraso` y `fecha_vencimiento_cuota` normalizados (no nulos) y `dias_atraso != (fecha_corte - fecha_vencimiento_cuota).days`. La resta puede dar negativa (faltan días para vencer) y se compara igual.
- **Cuándo no:** si falta uno de los dos (vacío o inválido), no se compara, no se emite y no se agrega ninguna incidencia nueva por eso (leader_architec, 2026-12-12: el supuesto de que un vacío ya tiene su advertencia era falso y salió de RF-02).
- **Forma de la incidencia:**
  - `fila`: el número de fila en la hoja, como las demás;
  - `columna`: `"dias_atraso"`;
  - `severidad`: `advertencia`;
  - `valor_original`: el `dias_atraso` del archivo, como texto (por ejemplo `"5"` o `"-3"`);
  - `detalle`: una frase en español con los dos valores, por ejemplo `dias_atraso 5; a la fecha de corte van 6 dias`. Es el respaldo si la pantalla no tiene el texto;
  - **`parametros`** (campo nuevo de `IncidenciaRespuesta`): `{"calculados": <fecha_corte − vencimiento, entero>}` para este código, y `null` para todos los demás. El frontend lo pasa al texto i18n y nunca saca números del `detalle`.
- **Cómo llega `parametros` sin migración** (decisión del coordinator, 2026-12-12): la tabla de incidencias no tiene dónde guardarlo. El backend escribe el `detalle` con una función y lo lee con su inversa, las dos en el mismo módulo del núcleo; la API arma `parametros` con esa inversa. Si el `detalle` no se puede leer, `parametros` es `null`. Alternativa descartada por ahora: una columna JSON nueva con migración (complejidad alta).
- **Efectos que no cambian:** la fila se guarda igual, `dias_atraso` queda como vino, y el segmento calculado (`@segmento_calculado`, métricas, segmentación y cargas) usa `dias_atraso`.
- **Costo:** una resta de fechas y una comparación por fila; ninguna consulta nueva.
- **Contrato:** cambia. `IncidenciaRespuesta` suma `parametros: dict[str, int] | null`. Se regeneran `contratos/openapi.json` y `frontend/src/lib/contrato-api.d.ts`, y se corre `npm run tipos`.

### Frontend

Reglas de leader_designer (commit `e91e6e0`, rama `designer-nuc-s1`): `docs/cartera-interfaz.md` §3 (pruebas §3.4, capturas §3.5) y `docs/cargas-interfaz.md` §4 (pruebas §4.3, capturas §4.4).

- **Nombres:** cambian las cinco claves de la tabla de abajo. `frontend/src/pages/columnas.astro` deja de tener el texto fijo del criterio calculado: sale de `columnas.segmentacion.calculado` con `data-i18n`. El texto estático de respaldo de un `.astro` dice lo mismo que `es.json`.
- **No cambian:** el «Segmento» genérico (`variantes.*`, `columnas.previa.segmento`, «Por segmento»), las etiquetas de los rangos, `@segmento_calculado` y las columnas «Segmento» de WhatsMKT, que usa otra tabla de rangos.
- **Advertencia en Incidencias (`/cargas`):** severidad Advertencia; entra en el filtro y en el conteo «Advertencias» del resumen, sin nada nuevo en pantalla. Columna: la de días de atraso, como las demás incidencias de esa columna. Valor: el `valor_original`. Detalle: `incidencia.dias_atraso_no_cuadra` con `{calculados}` de `parametros`. `detalleDe` pasa los `parametros` a `t()`. Si el código no tiene texto, o si el texto tiene un marcador y `parametros` no lo trae, se muestra el `detalle` del servidor: nunca un `{calculados}` sin llenar.

### Textos (de leader_designer)

| Clave | es | en |
|---|---|---|
| `cartera.segmentos.calculado` | Segmento Financiero | Financial Segment |
| `cartera.segmentos.calculado.hint` | Se calcula con los días de atraso de la sábana a la fecha de corte; no es el campo «Segmento financiero de la sábana». Las cargas usan los mismos rangos, con los días ajustados a su fecha de envío. | Calculated from the days overdue in the source file on the cut-off date; it is not the "Financial segment from the source file" field. Loads use the same ranges, with the days adjusted to their send date. |
| `columnas.segmentacion.calculado` | Segmento Financiero | Financial Segment |
| `mowaMes.campana.muestra.col.segmento` | Segmento Financiero | Financial Segment |
| `campo.segmento_financiero` | Segmento financiero de la sábana | Financial segment from the source file |
| `incidencia.dias_atraso_no_cuadra` (nueva) | No cuadra con el vencimiento de la cuota: a la fecha de corte van {calculados} días. El Segmento Financiero usa el valor del archivo. | Does not match the instalment due date: {calculados} days by the cut-off date. The Financial Segment uses the value in the file. |

## Criterios de aceptación

Backend (ingesta):

1. Una fila con `dias_atraso` igual a `fecha_corte − fecha_vencimiento_cuota` no lleva `dias_atraso_no_cuadra`.
2. Una fila con `dias_atraso` distinto lleva exactamente una incidencia `dias_atraso_no_cuadra`, con `columna == "dias_atraso"`, severidad `advertencia`, `valor_original` igual al `dias_atraso` del archivo y los dos valores en `detalle`; en la API, `parametros == {"calculados": <fecha_corte − vencimiento>}`.
3. Días negativos: vencimiento posterior a la fecha de corte. Con `dias_atraso` igual a la resta negativa, no hay incidencia; con uno distinto, sí, con `parametros.calculados` negativo.
4. Diferencia de un día en cualquiera de los dos sentidos (`+1` y `−1`) emite la incidencia: no hay tolerancia.
5. Sin `dias_atraso` (vacío o no entero), o sin `fecha_vencimiento_cuota` (vacía o inválida), o sin las dos, no se emite `dias_atraso_no_cuadra` ni ninguna incidencia nueva. Las incidencias que ese valor ya tenía siguen como hoy.
6. La versión con filas que no cuadran termina procesada (`terminada`): la advertencia no rechaza la carga ni la fila, y el producto se guarda con su `dias_atraso` tal como vino.
7. El segmento calculado de un producto con la advertencia sale de su `dias_atraso`, no de la diferencia de fechas (`GET /cartera`, `"@segmento_calculado"`).
8. La comparación usa la `fecha_corte` de la versión que se procesa, no la fecha del sistema.
9. `dias_atraso_no_cuadra` está en `CODIGOS_INCIDENCIA`, y `incidencia.dias_atraso_no_cuadra` existe en `es.json` y en `en.json`: pasan `test_codigos_incidencia.py` y los espejos i18n.
10. `GET /cargas/{carga_id}/incidencias` devuelve la incidencia nueva con su forma y `parametros`; las demás incidencias traen `parametros: null`. `contratos/openapi.json` refleja el campo y la prueba de contrato pasa.

Frontend (contra la API falsa de los e2e):

11. En `/cartera`, la opción calculada de «Segmentar por», la cabecera de su columna en la tabla de productos y su casilla en «Columnas» dicen «Segmento Financiero» / "Financial Segment"; el hint, su texto nuevo.
12. En `/cartera`, el campo `segmento_financiero` aparece en «Segmentar por», «Columnas» y «Ordenar por» como «Segmento financiero de la sábana» / "Financial segment from the source file".
13. En `/columnas`, el criterio calculado dice «Segmento Financiero», sale de la clave (`data-i18n`) y cambia con el idioma. En la muestra de una campaña de MOWA MES, la columna del segmento dice «Segmento Financiero».
14. En Incidencias de una versión (`/cargas`), una `dias_atraso_no_cuadra` muestra la severidad «Advertencia», el Valor del archivo y el detalle con `{calculados}` lleno; cuenta en «Advertencias» y entra en su filtro.
15. Sin `parametros` (o con `parametros` sin `calculados`), el detalle muestra el `detalle` del servidor: nunca un `{calculados}` literal.
16. Ninguna pantalla muestra ya «Segmento por días de atraso», «Segmento financiero calculado por días de atraso» ni «Segmento financiero» a secas como nombre del campo de la sábana.
17. Las pruebas de `docs/cartera-interfaz.md` §3.4 y `docs/cargas-interfaz.md` §4.3 (rama `designer-nuc-s1`).
18. axe sin violaciones en los estados nuevos (Cartera con la segmentación por defecto y la lista de incidencias con la advertencia), en claro, oscuro y 360 px.

## Capas de verificación

- **Núcleo** con dobles: la regla en la normalización de filas (criterios 1 a 5 y 8), y la función del detalle con su inversa. La escribe el dev en `backend/tests/test_sabana_normalizador.py` o junto a él.
- **Servicio de ingesta** con repositorio en memoria: criterios 6 y 8.
- **API** con `TestClient`: criterios 7 y 10.
- **Contrato:** `test_codigos_incidencia.py`; `openapi.json` regenerado, `contrato-api.d.ts`, `npm run tipos` y `contrato:comprobar`.
- **Espejos i18n del backend:** `test_i18n_*`, `test_codigos_*`, `test_espejo_i18n.py` y `test_datos_sinteticos.py`.
- **Integración `@postgres`:** el procesamiento real de una versión con la incidencia, y las pruebas `@postgres` que cuentan o comparan incidencias de una versión. **La corre solo leader_architec.**
- **Frontend:** `astro check`, `tsc --noEmit`, Vitest si se toca `src/lib/`, Playwright de `/cartera`, `/columnas`, `/cargas` y la muestra de campaña de MOWA MES (1 worker, `PLAYWRIGHT_PUERTO` propio) y axe en `frontend/e2e/accesibilidad.spec.ts`.
- `ruff format` y `ruff check`.
- **No aplican:** migraciones (no cambia el esquema); propiedades (sin Hypothesis; los bordes van a mano en los criterios 3 a 5); regresión visual (no configurada; la cubren las capturas).
- **Rendimiento:** una resta por fila, sin medición con volumen.

## Capturas

`evidencias/nucleo/T-NUC-F6/r1/`, en el `evidencias/` del repo principal, con datos sintéticos:

- `/cartera` con el nombre nuevo en la segmentación, la tabla de productos y «Columnas»;
- la lista de incidencias de una versión con la advertencia nueva;
- en es y en; claro × 1280 y claro × 360.

La fila del índice va en el `evidencias/INDICE.md` del worktree.

## Fuera del corte

- Corregir `dias_atraso` con la diferencia de fechas, o usarla para el segmento.
- Una tolerancia configurable en la comparación.
- Cambiar la clave reservada `@segmento_calculado`, las claves de rango o el nombre técnico `segmento_financiero`.
- Migrar elecciones guardadas en `localStorage`.
- `docs/sabana-schema.md` (N-8) y `docs/consulta-cartera.md`: los actualiza leader_architec.

## Cierre

**Estado:** cerrado el 2026-12-13. El audit aprobó con observaciones en sus tres fases, el diseño aprobó en r3, leader_architec corrió todas las capas y el dueño dio su OK.

- **Límite conocido (decisión de leader_architec, 2026-12-12):** `parametros` se reconstruye a partir del `detalle`, sin migración. La función que lo escribe y su inversa, `calculados_de_detalle`, están juntas en `backend/app/core/entities/incidencias.py`, con el comentario `shortcut:` y las pruebas de ida y vuelta. Si otro código necesita parámetros, pasar a una columna JSON con migración.
- **Límite conocido del generador:** con la misma semilla, `generar_sabana_sintetica.py` ya no produce la misma sábana que antes de F6, porque los días se sortean antes que el resto de la fila. Solo lo usan los scripts `medir_*` y su propia prueba, y ninguna prueba depende de sus valores exactos (leader_architec, 2026-12-12).
- **Cambio de texto en mowa_mes:** `mowaMes.campana.muestra.col.segmento` pasa a «Segmento Financiero». Solo toca `es.json`, `en.json` y `frontend/e2e/mowa-mes-campana.spec.ts`, no el código de mowa_mes.
- **Archivos del dev de backend:**
  - código: `backend/app/core/entities/incidencias.py`, `backend/app/core/services/ingesta_sabana/normalizador.py`, `backend/app/core/services/ingesta_sabana/servicio.py` y `backend/app/api/cargas.py`;
  - generador: `backend/scripts/generar_sabana_sintetica.py`, con `--fecha-corte`, por defecto 2026-09-26;
  - contrato: `contratos/openapi.json` y `frontend/src/lib/contrato-api.d.ts`;
  - retoque 1 de diseño r2: `backend/app/api/mowa_mes_campanas.py`, donde `SegmentoConteoRespuesta` de la previsualización de una campaña suma `desde` y `hasta` desde `RANGOS_SEGMENTO`. Es un cambio de contrato, con su prueba en `backend/tests/test_api_mowa_mes_campanas.py`;
  - pruebas: `backend/tests/test_sabana_normalizador.py`, `test_ingesta_servicio.py`, `test_api_cargas.py`, `test_ingesta_mapeo_explicito.py` y `test_generar_sabana_sintetica.py` (nuevo).
- **Archivos del dev de frontend:**
  - i18n: `frontend/src/i18n/es.json` y `en.json`;
  - páginas: `frontend/src/pages/cargas.astro`, `cartera.astro` y `columnas.astro`;
  - e2e: `frontend/e2e/api-falsa.ts`, `cartera.spec.ts`, `columnas.spec.ts`, `consola-cargas.spec.ts`, `mowa-mes-campana.spec.ts` y `accesibilidad.spec.ts`;
  - segunda ronda, con los retoques R1 y R2 de diseño r1: `frontend/src/styles/cartera.css`, con «Columnas» en una columna a menos de 48rem, y la tabla de incidencias apilable en `frontend/src/pages/cargas.astro`, con pruebas suyas en `cartera.spec.ts` y `consola-cargas.spec.ts`;
  - tercera ronda, con el retoque 1 de diseño r2: en `frontend/src/pages/mowa-mes/campana.astro`, las celdas de la muestra llevan las etiquetas de rango con `desde` y `hasta` de `productos_por_segmento`. Lo acompañan `frontend/e2e/api-falsa-mowa-mes.ts` y una prueba suya en `mowa-mes-campana.spec.ts`, con 48 de 48 en verde;
  - las filas T-NUC-F6 r1, r2 y r3 de `evidencias/INDICE.md`.
- **Audit, fase 1 (backend):** `backend/tests/test_ingesta_dias_atraso_aceptacion.py` (nuevo), con 20 pruebas: 19 sin base y 1 `@postgres`, la de los criterios 6 y 7 contra la base real.
  - **Contra el HEAD del corte (`4320276`):** 18 fallan por el motivo correcto. Faltan el código en el catálogo, las claves i18n y `parametros` en el contrato y en la API, y no se emite la incidencia. 1 pasa: la del criterio 7, que es una prueba de paso.
  - **Contra el código del dev:** 19 pasan y 1 se salta, la `@postgres`, que corre leader_architec. Pasan los criterios 1 a 10.
  - **Débiles:** el criterio 7 sin base, porque la clave la pone el repositorio falso; lo prueba de verdad la `@postgres`. El criterio 5 con celdas vacías se resolvió con la decisión del 2026-12-12: basta el control de que no se emite.
  - **Roturas:** en la fase 2.
- **Audit, fase 2:** aprobado con observaciones, los criterios 1 a 18 y los retoques R1 y R2.
  - Corridas:
    - su pytest y `test_codigos_incidencia.py`: 21 pasan y 1 se salta, la `@postgres`;
    - espejos i18n: 55;
    - Playwright de sus tres specs, con 1 worker: `nuc-f6-aceptacion.spec.ts` 36 de 36, y sus dos specs de F1/F5, puestas al día, en verde;
    - `tsc`.
  - Corrigió su `@postgres`: ahora usa `sesion.listar_incidencias` dentro de `repo.transaccion()`. leader_architec la vuelve a correr.
  - **Roturas de backend, 8, todas atrapadas:**

    | Rotura | Qué cambia | Fallos |
    |---|---|---|
    | B1 | `==` por `!=` | 12 |
    | B2 | la resta de fechas al revés | 8 |
    | B3 | no compara negativos | 1 |
    | B4 | tolerancia de un día | 6 |
    | B5 | compara sin `dias_atraso` | 2 |
    | B6 | `parametros` siempre nulo | 1 |
    | B7 | la inversa devuelve `None` | 1 |
    | B8 | la inversa con el signo cambiado | 1 |

  - **Roturas de frontend:** en la fase 3.
  - **Débiles:**
    - B3 la sostiene una sola prueba;
    - el criterio 7 y el segmento de la fila de §4.3 dependen de la `@postgres`;
    - con F1, el respaldo del detalle esconde un `t()` sin parámetros;
    - el criterio 16 cubre `/cartera`, `/columnas` y `/cargas`, pero no generar carga, el mapeador ni WhatsMKT.
- **Audit, fase 3 (frontend):** completa.
  - Reescribió la prueba de la muestra de MOWA MES, que en la fase 2 solo contaba celdas:
    - en español, «Preventiva» y «9 a 30 días»;
    - en inglés, «Preventive» y «9 to 30 days»;
    - un caso con límites del mapa distintos a la clave: «10 a 45 días», y «—» para un segmento nulo.
  - Corridas, con 1 worker: `nuc-f6-aceptacion.spec.ts` 38 de 38 y `mowa-mes-campana.spec.ts` 46 de 46; `tsc`.
  - **Roturas de frontend, 7, todas atrapadas:**

    | Rotura | Qué cambia | Fallos | La atrapa |
    |---|---|---|---|
    | F1 | `detalleDe` sin parámetros, con respaldo | 2 | criterio 14, en es y en |
    | F2 | sin respaldo al detalle del servidor | 3 | criterio 15 (2) y §4.3 |
    | F3 | las dos cosas | 3 | las mismas de F2 |
    | F4 | la clave de la incidencia con el texto viejo | 5 | criterios 14 y 15, §3.4 y §4.3 |
    | F5 | la clave del calculado con el texto viejo | 5 | criterio 11 (3), criterio 16 y §3.4 |
    | F6 | la celda de la muestra vuelve a la clave | 3 | criterio 13, en es, en y con límites del mapa |
    | F7 | el rango sale de partir la clave | 1 | criterio 13, la de límites del mapa |

  - **Débiles:** F7 la atrapa una sola prueba, y F1 solo las dos del criterio 14.
  - Borró su copia de mutación, quitando antes las junctions; los `node_modules` del repo principal quedaron intactos.
- **Archivos del audit:**
  - `backend/tests/test_ingesta_dias_atraso_aceptacion.py` y `frontend/e2e/nuc-f6-aceptacion.spec.ts`, los dos nuevos;
  - `frontend/e2e/cartera-columna-segmento-aceptacion.spec.ts` y `frontend/e2e/cartera-segmento-calculado-aceptacion.spec.ts`, con los textos nuevos;
  - su memoria.
- **Archivos del coordinator:** este corte.
- **Capturas:** `evidencias/nucleo/T-NUC-F6/r1/`, 12 PNG en claro, a 1280 en es y en, y a 360 en es; y `r2/`, 5 PNG: «Columnas», la tabla de productos e Incidencias a 360, y el criterio de Columnas de carga y la muestra de MOWA MES a 1280; y `r3/`, 2 PNG: la muestra de MOWA MES con las etiquetas a 1280, e Incidencias a 360 con el panel entero.
- **Capas corridas:**
  - backend sin base: la suite completa en la primera vuelta, 5027 pasan; en la segunda vuelta, 38 pasan en los archivos tocados; `ruff format` y `ruff check`;
  - frontend:
    - `npm run tipos` y `astro check`;
    - Vitest: 1658;
    - Playwright de 6 specs: 228;
    - axe filtrado a Cartera e incidencias;
  - espejos i18n del backend: 55.
  - backend con base (leader_architec), en la misma sesión: la suite sin base da 5320 pasan. Fallan 37 de MOWA MES, solo por una interferencia entre sesiones de pytest que viene de antes del corte: corridas solas, sus tres suites `@postgres` pasan 45 de 45 en F5 y en F6. Queda como tarea aparte;
  - `@postgres` de F6 (leader_architec): 310 pasan y 1 falla, la del audit, que llamaba a un `listar_incidencias` inexistente;
  - **verificación final de leader_architec, después de la tercera ronda:**
    - backend, las `@postgres` y la suite sin base en sesiones separadas: 311 pasan, la del audit incluida, y 5047 pasan;
    - frontend: `tsc` y `astro check` sin errores; Vitest 1658 de 1658;
    - Playwright completo, axe incluido, con 1 worker: 1758 pasan y 1 falla, `whatsmkt-biblioteca.spec.ts:153` (el 404 de un adjunto). Esa spec, corrida sola tres veces, pasa 63 de 63. Es intermitente y no la toca el corte.
- **No corridas:** la regresión visual, que no está configurada.
- **Diseño:** retoques (3) en r1, retoques (2) en r2, aprobado en r3 (leader_designer).
- **OK del dueño:** 2026-12-13, después de revisarlo a mano con sus sábanas reales, en una copia de su base (`auto_cusco_revision`) y por túnel.

# T-NUC-F4 — Las cabeceras que cambiaron (V-9)

Corte del núcleo (ingesta de sábanas) que lleva coordinator_herramientas mientras el núcleo no tenga coordinator. Es el punto 2 de T-NUC-S1, decidido por el dueño el 2026-12-11, solo con la lista de cabeceras. Va sobre T-NUC-F2 (`feat-nuc-f2`, PR #9), que toca la misma pantalla.

## Objetivo

Hoy el diálogo de la vigente (V-4) solo dice «El formato de esta versión es distinto al de la vigente actual», sin decir qué cambió. Después del corte, la consola lista las cabeceras **agregadas, quitadas y renombradas** de una versión en dos comparaciones: contra la vigente del mismo día y contra la vigente de la última fecha anterior que tenga una. Los datos ya están guardados en cada versión (`cabeceras_originales` y `mapeo`); no hay migración.

- **RF y reglas:** V-9 y V-4 de `docs/versionado-sabanas.md` (texto nuevo del 2026-12-11); V-3 (la primera versión de una fecha queda vigente sola y nunca pasa por el diálogo).
- **Complejidad:** `alta` (contrato de la API).
- **Pantalla:** sí, `/cargas`. Regla de interfaz: `docs/cargas-interfaz.md` §3 (leader_designer).

## Interfaz pública

### `GET /cargas/{carga_id}/cabeceras`

Endpoint aparte: `GET /cargas/{id}` y `GET /cargas` no cambian de forma (la consola sondea el primero mientras se procesa, y el segundo lista muchas versiones).

- `200` con `CabecerasVersionRespuesta`.
- `404` si la versión no existe (el mismo cuerpo de error que `GET /cargas/{id}`).

```json
{
  "frente_dia": {
    "carga_id": 11,
    "fecha_corte": "2026-01-05",
    "version": 1,
    "agregadas": ["Teléfono Alterno"],
    "quitadas": ["Observación"],
    "renombradas": [{ "antes": "Días Atraso", "ahora": "DIAS DE ATRASO" }],
    "solo_orden": false
  },
  "frente_anterior": {
    "carga_id": 7,
    "fecha_corte": "2026-01-04",
    "version": 2,
    "agregadas": [],
    "quitadas": [],
    "renombradas": [],
    "solo_orden": true
  }
}
```

Modelos nuevos: `CabecerasVersionRespuesta`, `ComparacionCabecerasRespuesta` y `CabeceraRenombradaRespuesta`. Ninguno repite el nombre de un esquema de otro módulo.

### Reglas de la comparación (las decide el backend)

- **Identidad de una cabecera:** la cabecera normalizada con la misma normalización que la huella de formato (`normalizar_cabecera`: sin tildes, mayúsculas ni espacios sobrantes). Las cabeceras vacías no cuentan. Si una cabecera se repite en un archivo, cuenta una vez.
- **El texto que se devuelve** es el del archivo, sin normalizar: el de la versión consultada para `agregadas` y `ahora`; el de la versión comparada para `quitadas` y `antes`.
- **Renombrada:** una columna destino que está en `mapeo.columnas` de las dos versiones, con una cabecera de origen distinta, siempre que la de antes ya no esté en la versión consultada y la de ahora no estuviera en la comparada. Esas dos cabeceras no aparecen además en `agregadas` ni en `quitadas`.
- **Orden:** `agregadas` y `renombradas` en el orden de las columnas de la versión consultada; `quitadas`, en el de la comparada.
- **Un cambio solo de orden, de tildes o de mayúsculas** deja los tres grupos vacíos.
- **`solo_orden`** (booleano, siempre presente; cambio de regla de leader_designer del 2026-12-11): `true` cuando los tres grupos están vacíos y el orden de las cabeceras normalizadas (sin vacías) es distinto; `false` en cualquier otro caso, también cuando hay grupos aunque el orden haya cambiado. El frontend no lo deduce.
- **`frente_dia`:** la vigente de la misma `fecha_corte`. Es `null` si la fecha no tiene vigente o si la versión consultada es la vigente.
- **`frente_anterior`:** la vigente de la mayor `fecha_corte` anterior que tenga una (no necesariamente el día anterior). Es `null` si no hay.
- **Una versión sin cabeceras leídas** (en cola, procesando o fallida antes de leer el archivo, es decir, sin `huella_formato`) responde `200` con los dos campos en `null`.

### Núcleo

- Función pura de comparación en `app/core/services/ingesta_sabana/` (nombre a elección del dev), probada sin base.
- `IngestaSabanaService.comparar_cabeceras(carga_id)` (o el nombre que el dev elija, documentado en su informe), que lanza `CargaNoEncontrada` si no existe.
- Lo que el puerto de cargas necesite (las cabeceras y el mapeo de una versión, la vigente de una fecha y la vigente de la última fecha anterior) con su implementación en `repositorio_cargas_postgres.py`.

### Pantalla (`/cargas`)

Lo fija `docs/cargas-interfaz.md` §3:

- **Diálogo de V-4:** cuando el aviso «formato distinto» (`[data-vigente-format]`) se muestra, lleva debajo de su texto, que no cambia, el detalle de `frente_dia` de la versión nueva: hasta tres grupos (agregadas, quitadas, renombradas, en ese orden y solo los que tienen algo), cada uno con su etiqueta y conteo. Si el aviso no se muestra, no hay detalle. Si `solo_orden` es `true`, en lugar de los grupos va la línea `console.cabeceras.soloOrden`. El aviso se sigue mostrando con la regla de hoy (las huellas de formato difieren).
- **«Resumen de la versión»:** al final, un bloque con el `h3` `console.cabeceras.titulo` y:
  - «Frente a la vigente de este día (versión N)», si `frente_dia` no es `null`;
  - «Frente a la vigente del {fecha} (versión N)», si `frente_anterior` no es `null`; si es `null`, la línea `console.cabeceras.sinAnterior`;
  - una versión sin `huella_formato` no muestra el bloque;
  - si `GET /cargas/{id}/cabeceras` falla, el bloque muestra el `h3` y una línea `.muted` `console.cabeceras.error` (retoque r1 de leader_designer); en el diálogo V-4, el detalle se omite y el aviso queda como hoy.
- **Cada comparación:** sin cambios de nombres ni de orden, una línea `.muted` `console.cabeceras.iguales`; si solo cambió el orden (`solo_orden`), una línea `.muted` `console.cabeceras.soloOrden` (no se listan el orden viejo ni el nuevo); con cambios, los grupos. Cabeceras en mono tal como vienen; agregadas y quitadas separadas por « · » sin dejar un « · » al inicio de renglón a 360 px; renombradas una por línea con «{antes} pasó a {ahora}», los nombres en mono y «pasó a» en texto normal, sin flecha. Listas completas.

### Claves i18n (de `docs/cargas-interfaz.md` §3.4)

| Clave | es | en |
|---|---|---|
| `console.cabeceras.titulo` | Cabeceras | Headers |
| `console.cabeceras.frenteDia` | Frente a la vigente de este día (versión {version}) | Compared with this day's current version (version {version}) |
| `console.cabeceras.frenteAnterior` | Frente a la vigente del {fecha} (versión {version}) | Compared with the current version of {fecha} (version {version}) |
| `console.cabeceras.iguales` | Las mismas cabeceras. | Same headers. |
| `console.cabeceras.agregadas` | Agregadas ({n}) | Added ({n}) |
| `console.cabeceras.quitadas` | Quitadas ({n}) | Removed ({n}) |
| `console.cabeceras.renombradas` | Renombradas ({n}) | Renamed ({n}) |
| `console.cabeceras.renombrada` | {antes} pasó a {ahora} | {antes} became {ahora} |
| `console.cabeceras.soloOrden` | Las mismas cabeceras, en otro orden. | Same headers, in a different order. |
| `console.cabeceras.error` | No se pudieron cargar las cabeceras de esta versión. | The headers of this version could not be loaded. |
| `console.cabeceras.sinAnterior` | No hay una fecha anterior con versión vigente para comparar. | There is no earlier date with a current version to compare with. |

`console.vigente.formatChanged` no cambia.

## Criterios de aceptación

### API y núcleo

1. Una versión con una cabecera agregada, una quitada y una renombrada (misma columna destino, otra cabecera) frente a la vigente del día devuelve en `frente_dia` exactamente esas tres, con `carga_id`, `fecha_corte` y `version` de la vigente, y la renombrada como par `antes`/`ahora`; la renombrada no aparece en `agregadas` ni en `quitadas`.
2. Las cabeceras vuelven con el texto del archivo (tildes, mayúsculas y espacios internos), no normalizadas.
3. Dos versiones cuyas cabeceras solo difieren en tildes, mayúsculas, espacios sobrantes u orden devuelven los tres grupos vacíos.
4. Una cabecera nueva que no se mapea a ninguna columna destino cuenta como agregada, y una que desaparece como quitada, aunque una columna destino haya cambiado de origen al mismo tiempo (solo esa forma el par renombrado).
5. `frente_dia` es `null` si la versión consultada es la vigente de su fecha, y si la fecha no tiene vigente.
6. `frente_anterior` compara contra la vigente de la mayor fecha anterior que tenga vigente, saltando fechas anteriores sin vigente y sin mirar fechas posteriores; es `null` si no hay ninguna.
7. La primera versión de una fecha (vigente por V-3) devuelve `frente_dia: null` y `frente_anterior` con la comparación.
8. Una versión sin cabeceras leídas responde `200` con los dos campos `null`; un id inexistente responde `404`.
9. `agregadas` y `renombradas` siguen el orden de las columnas de la versión consultada; `quitadas`, el de la comparada.
10. `GET /cargas/{id}` y `GET /cargas` no cambian de forma; el endpoint nuevo figura en `contratos/openapi.json` con `CabecerasVersionRespuesta` y su `404`, y `test_contrato_openapi` pasa.

21. **(Cambio de regla, 2026-12-11)** `solo_orden` es `true` si las dos versiones tienen las mismas cabeceras (normalizadas) en otro orden; es `false` si son iguales también en el orden, y `false` si hay algún grupo con algo aunque además cambie el orden. Está en las dos comparaciones y en `contratos/openapi.json` como booleano requerido.

### Pantalla

11. Con la versión nueva que agrega, quita y renombra frente a la vigente del día, el diálogo V-4 muestra dentro del aviso `[data-vigente-format]`, bajo `console.vigente.formatChanged`, los tres grupos en orden «Agregadas (1)», «Quitadas (1)», «Renombradas (1)», con la renombrada como «{antes} pasó a {ahora}».
12. Con las mismas cabeceras, el diálogo no muestra el aviso (como hoy).
13. Un grupo vacío no se muestra (p. ej. solo agregadas: no hay etiqueta «Quitadas» ni «Renombradas»).
14. El resumen de la primera versión de una fecha muestra el bloque «Cabeceras» con «Frente a la vigente del {fecha} (versión N)» y sin «Frente a la vigente de este día».
15. El resumen de una versión que no es la vigente muestra las dos comparaciones, en ese orden (día, anterior); una sin cambios lleva `console.cabeceras.iguales`.
16. Sin fecha anterior con vigente, el resumen muestra `console.cabeceras.sinAnterior`.
17. Una versión sin `huella_formato` no muestra el bloque «Cabeceras».
18. Las cabeceras se ven tal como vienen en el archivo (tildes y mayúsculas), en mono; a 360 px ningún renglón empieza con « · ».
19. Las once claves `console.cabeceras.*` existen en `es.json` y `en.json` con esos textos, y la pantalla en inglés las usa.
20. axe sin violaciones en claro, oscuro y 360 px, con el diálogo V-4 abierto con detalle y con el resumen mostrando el bloque.
22. **(Cambio de regla, 2026-12-11)** Con `solo_orden: true` frente a la vigente del día, el diálogo V-4 muestra el aviso con `console.cabeceras.soloOrden` debajo y sin grupos; en el resumen esa comparación muestra `soloOrden` en `.muted` y no `iguales`. Con grupos y `solo_orden: false`, no aparece `soloOrden`.

23. **(Retoque r1 de diseño, 2026-12-11)** Si `GET /cargas/{id}/cabeceras` falla, el resumen muestra el `h3` «Cabeceras» con la línea `.muted` `console.cabeceras.error` y el resto del resumen sigue; el diálogo V-4 se abre con el aviso sin detalle. Estilo del bloque: la lista de agregadas y quitadas (con su « · ») en `var(--font-secondary)`; `.cabeceras` en `--text-sm`, el título en `--text-base` y 600, «Frente a…» y las etiquetas en 600 y sm, y `iguales`/`soloOrden` en sm y muted.
## Capas de verificación

- **Núcleo** con el repositorio en memoria, y la función de comparación con casos de borde (dev).
- **API** con `TestClient` (dev; audit, en archivo propio).
- **Integración `@postgres`:** criterios 5, 6, 7, 8 y 21 contra PostgreSQL (la vigente de la última fecha anterior con vigente, con fechas reales). Las escriben dev y audit; **las corre solo leader_architec**.
- **Contrato:** `contratos/openapi.json` regenerado, `contrato-api.d.ts`, `npm run tipos` y `test_contrato_openapi`.
- **Frontend:** `astro check`, `tsc --noEmit`, Vitest si se toca `src/lib/`, Playwright (1 worker, puerto propio) y axe en `frontend/e2e/accesibilidad.spec.ts`.
- **Textos:** espejos del backend (`test_i18n_*`, `test_codigos_*`, `test_espejo_i18n.py`, `test_datos_sinteticos.py`).
- `ruff format` y `ruff check`.
- No aplican: migraciones (sin cambio de esquema), rendimiento con volumen (dos versiones por consulta), regresión visual y propiedades (el proyecto no las tiene; la comparación lleva casos de borde a mano).

## Fuera del corte

- Cuántos productos difieren y la acción «Comparar» de la lista de versiones (recortados por el dueño).
- Cambiar cuándo se muestra el aviso «formato distinto» (sigue la regla de la huella).
- Guardar `""` en lugar de `"None"` para una celda vacía de la fila de cabeceras (`servicio.py` guarda `str(c)`): va en un corte aparte, decidido por leader_architec el 2026-12-11. F4 no cambia lo que se guarda.
- Lo de T-NUC-F3 (entradas y salidas), que corre en paralelo sobre la misma base.
- Los documentos generales (`docs/versionado-sabanas.md`, `docs/agents/tasks.md`): los ajusta leader_architec.

## Cierre

- **Worktree y rama:** `auto_cusco_wt_nucf4`, `feat-nuc-f4`.
  - Empezó sobre `feat-nuc-f2` (`6ca1bbd`).
  - El 2026-12-14 pasó a `main` (`8445aac`), con F2, F3, F5, F6 y WhatsMKT F11 a F13 ya fusionados.
  - Dos conflictos, resueltos dejando los dos lados: los imports de `cargas.astro` y las filas de F3 y F4 en `evidencias/INDICE.md`.
- **Archivos de dev_backend_herramientas:**
  - `backend/app/core/entities/carga.py`, `backend/app/core/ports/repositorio_cargas_port.py`, `backend/app/adapters/persistence/repositorio_cargas_postgres.py`, `backend/app/core/services/ingesta_sabana/servicio.py`, `backend/app/api/cargas.py` y el nuevo `backend/app/core/services/ingesta_sabana/comparacion_cabeceras.py`;
  - `contratos/openapi.json`;
  - pruebas: `backend/tests/test_ingesta_servicio.py` (repositorio en memoria con ids que no se reutilizan) y los nuevos `test_comparacion_cabeceras.py`, `test_ingesta_cabeceras_servicio.py`, `test_api_cargas_cabeceras.py` y `test_repositorio_cargas_cabeceras_postgres.py` (`@postgres`).
- **Archivos de dev_frontend_herramientas:**
  - `frontend/src/pages/cargas.astro`, `frontend/src/styles/console.css`, `frontend/src/lib/api.ts`, `frontend/src/lib/contrato-api.d.ts` (regenerado), `frontend/src/i18n/es.json`, `frontend/src/i18n/en.json` y el nuevo `frontend/src/lib/cabeceras.ts`;
  - pruebas: `frontend/e2e/api-falsa.ts`, `consola-cargas.spec.ts`, `accesibilidad.spec.ts`, `frontend/tests/nucleo/api.test.ts` y los nuevos `frontend/e2e/api-falsa-cabeceras.ts` y `frontend/tests/dom/cabeceras.test.ts`;
  - las filas de r1 y r2 en `evidencias/INDICE.md`.
- **Archivos de audit_herramientas:** `backend/tests/test_cargas_cabeceras_aceptacion.py`, `frontend/e2e/cargas-cabeceras.spec.ts` y la fila de r3 en `evidencias/INDICE.md`.
- **Archivos del coordinator:** este corte.
- **Cambio de regla en medio del corte (leader_designer, 2026-12-11):** `solo_orden` y `console.cabeceras.soloOrden` (criterios 21 y 22). Retoques de r1: separador en mono, escala del bloque y `console.cabeceras.error` (criterio 23).
- **Veredicto del audit:** aprobado, el 2026-12-14, en la segunda vuelta sobre `main`.
  - **Sus pruebas:** sin base, su pytest da 22 pasan y 10 saltadas (las `@postgres`). Su spec completa da 28 pasan, con axe.
  - **Mutaciones de backend (19):**
    - sin base, su suite atrapa 17;
    - M07 y M08 (las dos reglas de la renombrada) quedaban vivas en la primera vuelta; ahora las atrapan dos pruebas nuevas suyas, además de las del dev;
    - M18 y M19 (`id_vigente_anterior`) solo se ven con base, y las corrió leader_architec contra `auto_cusco_test`: M18 la atrapan `test_frente_anterior_salta_fechas_sin_vigente_y_no_mira_las_posteriores` (audit) y `test_frente_anterior_es_la_vigente_de_la_ultima_fecha_anterior_que_tenga_una` (dev); M19, solo esa del dev.
  - **Mutaciones de pantalla (16):**
    - 15 atrapadas;
    - F03, F04 y F11 quedaban vivas en la primera vuelta, hasta que el audit reforzó sus pruebas 13, 17 y 18;
    - F05 es equivalente: la fuente sigue en mono por herencia.
  - **Riesgo:** la prueba 18 usa un nombre de 44 caracteres, calibrado con la fuente mono de esta máquina. Si cambia la fuente, hay que recalibrarla.
- **Capas corridas sobre `main` (2026-12-14):**
  - **devs:**
    - pytest sin base: 5395 pasan, 391 saltadas;
    - contrato, i18n y audit: 83 pasan;
    - `ruff`, limpio;
    - Vitest: 1751 pasan (93 archivos);
    - Playwright con 1 worker: 369 pasan (consola-cargas, cargas-cabeceras, accesibilidad, cargas-movimientos, cargas-archivo-identico, nuc-f6-aceptacion y whatsmkt-cargas-aceptacion);
  - **leader_architec:**
    - `contrato:comprobar`, `tsc` y `astro check` limpios (301 archivos);
    - `@postgres` de todo el worktree contra `auto_cusco_test`: 391 pasan;
    - M18 y M19 con base;
    - `ruff` y la revisión de espacios, fin de línea y teléfonos, limpios.
- **Capas de la primera vuelta, sobre `feat-nuc-f2` (2026-12-11):** 5036 pasan sin base, 333 `@postgres`, 278 en la corrida grande de Playwright y 150 en la filtrada. Las de arriba las reemplazan.
- **No corridas:**
  - Vitest y los espejos después de que el audit cambiara sus dos archivos de prueba, que no tocan ni código ni textos;
  - migraciones (el corte no cambia el esquema);
  - regresión visual y propiedades (el proyecto no las tiene).
- **Capturas:**
  - `evidencias/nucleo/T-NUC-F4/r1/`: el diálogo V-4 con detalle, claro × 1280 × es y en; el resumen con las cabeceras, claro × 1280 × es y claro × 360 × es. Diseño: retoques (separador, escala y `console.cabeceras.error`).
  - `evidencias/nucleo/T-NUC-F4/r2/`: el resumen, claro × 1280 × es y claro × 360 × es; el resumen con `soloOrden`, claro × 1280 × es; el resumen con error, claro × 1280 × es; el diálogo, claro × 1280 × es.
  - `evidencias/nucleo/T-NUC-F4/r3/`: las mismas pantallas de r2 sobre `main`, en página completa, junto al panel «Entradas y salidas» de F3, más el diálogo en inglés. Diseño: aprobado.
- **Fuera de alcance:** guardar `""` en lugar de `"None"` para una cabecera vacía. Va en un corte aparte, por decisión de leader_architec. F4 no cambia lo que se guarda.
- **Notas de diseño de r3 que no bloquean** (van al tablero):
  1. La API falsa de los e2e cuenta 2 errores, 31 advertencias y 12 informativas en el resumen, pero el panel «Incidencias» dice 0. Que cuadren en el próximo corte que toque esa API.
  2. En `/cargas` a 360, el botón «Campos adicionales (0)» queda pegado al chip de la fecha. Va a un pulido de Cargas.
- **Diseño:** aprobado en r3 (leader_designer, 2026-12-14).
- **Revisión manual:** contra `auto_cusco_revision`, con túnel. Nueve versiones reales muestran cambios de cabeceras frente a la fecha anterior, entre agregadas, quitadas y renombradas.
- **OK del dueño:** 2026-12-14, tras revisarlo a mano contra `auto_cusco_revision`, con túnel.

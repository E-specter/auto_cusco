# T-WM-F11 — Los segmentos de WhatsMKT son los 6 rangos del Segmento Financiero

- **Origen:** decisión del dueño del 2026-12-13. WhatsMKT deja su tabla propia de 3 segmentos (Preventivo, Tramo 2, Tramos mayores al 2) y usa los 6 rangos de Cartera.
- **Complejidad:** alta. Hay migración de datos, cambia el contrato de la API y cambian tres pantallas.
- **RF y regla:**
  - [requerimientos-whatsmkt.md](../../../requerimientos-whatsmkt.md): RF-WM-04, RF-WM-15, RF-WM-20, RF-WM-21 y RF-WM-23. S-WM-1 queda reemplazado (commit `30d526a`).
  - [whatsmkt-interfaz.md](../../../whatsmkt-interfaz.md) §13 (13.1 a 13.6) y sus cambios en §3, §4, §5, §8 y §9 (commit `051cbc0`).
- **Worktree:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_wmf11`, rama `feat-wm-f11` sobre `0e5ed7a`.

## Lo que hay hoy

- Tabla `whatsmkt_segmento`: 3 filas fijas (`preventivo`, `tramo_2`, `mayores_2`) con `etiqueta`, `desde`, `hasta`, `orden` editables y `texto_guardado_id` (el mensaje del rango).
- `GET /whatsmkt/segmentos` las lista. `PUT /whatsmkt/segmentos` edita etiqueta, límites y mensaje de las 3, y valida huecos y superposiciones con `segmentos_con_hueco` y `segmentos_superpuestos`.
- La configuración pinta la tabla editable. La campaña muestra «Por segmento» con la columna «Días de atraso».
- Los rangos de Cartera viven en `TABLA_RANGOS_POR_DEFECTO` (`backend/app/core/entities/segmentacion.py`). MOWA MES los expone como `RANGOS_SEGMENTO` (`mowa_mes.py`) y manda `desde` y `hasta` con cada segmento (T-NUC-F6).

## Decisiones del coordinator

### D1. La migración de datos (Alembic, reversible)

Una migración nueva sobre la cabeza actual.

**`upgrade`:**

1. Renombra las claves en `whatsmkt_segmento`, sin tocar su `texto_guardado_id`:
   - `preventivo` → `preventiva`;
   - `tramo_2` → `1_a_8`;
   - `mayores_2` → `9_a_30`.
2. Inserta `31_a_60`, `61_a_90` y `91_a_120`. Si `9_a_30` tiene mensaje, cada una apunta a una **copia** de ese texto. Si no tiene, quedan con `texto_guardado_id` nulo.
3. **La copia** es un `texto_guardado` nuevo:
   - mismo `contexto`;
   - nombre «{nombre del original} ({desde} a {hasta} días)», p. ej. «Tramos mayores al 2 (31 a 60 días)», con su `nombre_normalizado` (`normalizar_nombre`);
   - mismo `deshabilitado_en` que el original;
   - una sola versión, `numero` 1, con el `contenido` de la **última** versión del original y `usada_en` nulo.
   - El original no se toca: conserva todas sus versiones y queda en `9_a_30`.
4. **Nombre repetido.** El motor rechaza un nombre repetido en el contexto (409, único por `contexto` y `nombre_normalizado`) y no renombra solo. Si el nombre de la copia ya existe, la migración prueba « (2)», « (3)»… al final hasta dar con uno libre: «Tramos mayores al 2 (31 a 60 días) (2)». Queda como duda para leader_designer (ver «Dudas»).
5. Quita las columnas `etiqueta`, `desde`, `hasta` y `orden`, y sus `CHECK`. La tabla queda con `clave` (PK) y `texto_guardado_id` (FK nula a `texto_guardado`, `ON DELETE SET NULL`). Los rangos, sus etiquetas y su orden salen del código (`TABLA_RANGOS_POR_DEFECTO`), no de la tabla.

**`downgrade`:**

1. Borra las filas `31_a_60`, `61_a_90` y `91_a_120`. **Las copias de texto no se borran:** son textos del analista, que pudo editar o usar. Quedan sin rango, en la lista de mensajes.
2. Devuelve las claves `preventiva` → `preventivo`, `1_a_8` → `tramo_2` y `9_a_30` → `mayores_2`.
3. Repone las columnas con los valores de S-WM-1: «Preventivo» sin piso hasta 0, orden 0; «Tramo 2» de 1 a 8, orden 1; «Tramos mayores al 2» desde 9 sin tope, orden 2. Y sus `CHECK`.
4. Una etiqueta o un límite que el analista había editado antes de subir no vuelve: la subida ya los reemplazó. Una campaña creada conserva su `segmento_etiqueta`, así que no se pierde nada visible.

**Ida y vuelta** (`upgrade`, `downgrade -1`, `upgrade`): la segunda subida crea copias nuevas, y como las de la primera siguen ahí, salen con « (2)». Es lo esperado y lo cubre una prueba.

**La base del dueño.** La migración tiene que correr limpia sobre una copia de `auto_cusco_revision`. La corre leader_architec. Nada de la migración asume ids ni nombres fijos: lee el `texto_guardado_id` de `mayores_2` y su nombre.

**Campañas ya creadas.** `whatsmkt_campana.segmento` y `segmento_etiqueta` no se tocan (RF-WM-20). Las campañas viejas siguen con `preventivo`, `tramo_2` o `mayores_2`.

### D2. `PUT /whatsmkt/segmentos` y los códigos de la tabla

- **`PUT /whatsmkt/segmentos` se queda,** pero solo elige el mensaje de cada rango. La configuración lo usa para «Usar este mensaje para {segmento}».
- **Se van** la etiqueta y los límites de la entrada, la validación de huecos y superposiciones (`segmentos_validos`), y los códigos `segmentos_superpuestos` y `segmentos_con_hueco` del enum `CodigoWhatsmkt`.
- **Se van también** los parámetros del 422 de negocio que solo usaban esos códigos: `segmento`, `fila`, `desde` y `hasta` de `ErrorWhatsmktRespuesta` y de `PARAMETROS`, **si ningún otro código los usa** (el dev lo comprueba con grep y lo dice).
- **Se van** las claves i18n `whatsmkt.codigo.segmentos_superpuestos` y `whatsmkt.codigo.segmentos_con_hueco`, en es y en.

### D3. `?ir=segmento:` y las claves viejas

- **`?ir=segmento:<clave>`** solo reconoce las 6 claves que lista `GET /whatsmkt/segmentos`. `?ir=segmento:tramo_2` se ignora, como cualquier valor desconocido (§5 de la regla).
- **En la API,** una clave vieja en una entrada (`PUT /whatsmkt/segmentos`, o los `mensajes` por segmento de la previsualización y de crear, o los `nombres` de crear) responde el 422 de validación, como hoy una clave desconocida.
- **En el frontend,** si algo guardado en el navegador (borrador, `sessionStorage`) trae claves viejas, se ignora sin error.
- **En las campañas creadas,** las claves viejas se quedan y se muestran con su `segmento_etiqueta` (§13.1).

### D4. El filtro «Segmento» del seguimiento

- Se arma en el frontend con las campañas que trae la lista, como hoy. El tope de 500 es la deuda T-WM-B12, fuera de este corte.
- **Un rango se reconoce** porque la campaña trae `segmento_hasta` no nulo. Se ordenan por `segmento_hasta`.
- **Una etiqueta de antes** es una campaña con `segmento` y sin `segmento_hasta`. Se ordenan por etiqueta, alfabéticamente.
- Los grupos (`optgroup`) van según §13.2.

## Interfaz pública

### Núcleo (backend)

- **Rangos de WhatsMKT:** salen de `TABLA_RANGOS_POR_DEFECTO`, sin copiar valores. Cada rango tiene:
  - `clave`: `preventiva`, `1_a_8`, `9_a_30`, `31_a_60`, `61_a_90` o `91_a_120`;
  - `desde` y `hasta`: los de la tabla. Preventiva va con `desde` nulo y `hasta` 0;
  - `etiqueta`, siempre en español: «Preventiva», o «{desde} a {hasta} días», como «9 a 30 días».
- **`segmento_de(dias_ajustados, segmentos)`** (`app/core/services/plataformas/whatsmkt/segmentos.py`, misma firma). Con días nulos, o con más de 120, devuelve `None`, y el producto se excluye con `sin_dias_atraso` en el modo por segmento.

### API

**`GET /whatsmkt/segmentos`** → `200`, una lista de 6 en el orden de los rangos. Cada elemento es `SegmentoWhatsmktRespuesta`:

```json
{ "clave": "9_a_30", "etiqueta": "9 a 30 días", "desde": 9, "hasta": 30, "texto_guardado_id": 12 }
```

- `orden` sale de la respuesta.
- Preventiva: `{"clave": "preventiva", "etiqueta": "Preventiva", "desde": null, "hasta": 0, …}`.

**`PUT /whatsmkt/segmentos`** recibe una lista de `{ "clave": str, "texto_guardado_id": int | null }`.

- Con al menos un elemento, cada clave una de las 6 y ninguna repetida.
- Los rangos que no vienen conservan su mensaje.
- `null` quita el mensaje.
- `200`: la lista de los 6, igual que el `GET`.
- `422` de validación (sin `codigo`) en estos casos, y la tabla queda como estaba:
  - una clave desconocida, vieja o repetida;
  - una lista vacía;
  - un texto que no existe o es de otro contexto.

**Respuestas de campañas.** Donde hoy va la clave de un segmento, van también sus límites. Los dos son `int | null`:

- `CampanaPrevistaWhatsmktRespuesta`, en `POST …/previsualizar`: suma `segmento_desde` y `segmento_hasta`, junto a `segmento` y `etiqueta_segmento`;
- `CampanaCreadaWhatsmktRespuesta`: suma `segmento_etiqueta`, `segmento_desde` y `segmento_hasta`;
- `ResumenCampanaWhatsmktRespuesta` (lista y detalle del seguimiento): suma `segmento_desde` y `segmento_hasta`.

Cómo se llenan:

- Se toman de la tabla de rangos por la clave guardada.
- Una campaña global, o una vieja (`preventivo`, `tramo_2`, `mayores_2`), lleva los dos nulos.
- Preventiva lleva `desde` nulo y `hasta` 0.

**El nombre de la campaña.** El `{segmento}` de la plantilla es la etiqueta en español del rango, «9 a 30 días». `segmento_etiqueta`, la que se guarda al crear, es esa misma.

**Códigos.** Salen de `CodigoWhatsmkt` y del contrato `segmentos_superpuestos` y `segmentos_con_hueco`. `sin_dias_atraso` se queda.

**Contrato.**

- Se regeneran `contratos/openapi.json` (`python scripts/exportar_openapi.py` desde `backend/`) y `frontend/src/lib/contrato-api.d.ts` (`npm run contrato` desde `frontend/`).
- Ningún esquema nuevo repite el nombre de otro módulo.

### Frontend

**Una etiqueta de segmento** (§13.1), con una función pura en `frontend/src/lib/whatsmkt.ts`:

```ts
etiquetaDeSegmento(
  seg: { clave: string | null; etiqueta: string | null; desde: number | null; hasta: number | null },
  t,
): string
```

- clave `preventiva` → `cartera.segmentos.rango.preventiva`;
- con `hasta` no nulo → `cartera.segmentos.rango.dias` con `desde` y `hasta`;
- si no, la `etiqueta` guardada tal cual;
- sin clave → `''`.

**Configuración** (`/whatsmkt/configuracion`):

- sin la tabla de segmentos ni «Guardar segmentos»;
- un `.field__hint` con `whatsmkt.configuracion.segmentosHint` bajo el título del panel;
- el `.segmented` `[data-segmentos-mensaje]` con los 6 rangos, en orden y con etiquetas de §13.1;
- a 360 se desplaza de lado: al elegir uno, `scrollIntoView({ block: 'nearest', inline: 'nearest' })`.

**Campaña** (`/whatsmkt/campana`):

- «Por segmento» con 6 filas `tr[data-segmento="<clave>"]` y sin la columna «Días de atraso»;
- el prefijo de cada problema con la etiqueta;
- el `.segmented` del lote, en la previsualización y en las fichas, con hasta 6 campañas en el orden de los rangos, desplazable a 360;
- «Nombre de la campaña {segmento}:» con la etiqueta en el idioma de la interfaz; el nombre, tal como lo manda el backend.

**Seguimiento** (`/whatsmkt/seguimiento`):

- la columna «Segmento» y el encabezado del detalle con la etiqueta de §13.1;
- el filtro según §13.2 y D4.

**Claves i18n** (§13.6), en es y en:

- **nueva:** `whatsmkt.seguimiento.filtro.anteriores`;
- **cambian:** `whatsmkt.configuracion.segmentosHint`, `whatsmkt.codigo.sin_dias_atraso`, `whatsmkt.exclusiones.sin_dias_atraso`, `whatsmkt.previa.fuera.hint` y `whatsmkt.configuracion.nombre.variablesHint`;
- **se retiran** las de la lista de §13.6, más `whatsmkt.codigo.segmentos_superpuestos` y `whatsmkt.codigo.segmentos_con_hueco` (D2);
- **se reusan:** `cartera.segmentos.rango.preventiva`, `cartera.segmentos.rango.dias` y `cartera.segmentos.calculado`.

## Criterios de aceptación

**Núcleo y API**

1. `GET /whatsmkt/segmentos` devuelve exactamente los 6 rangos, en orden, con `clave`, `etiqueta` en español, `desde`, `hasta` y `texto_guardado_id`, y sin `orden`. Los límites coinciden con `TABLA_RANGOS_POR_DEFECTO`.
2. `PUT /whatsmkt/segmentos` con `[{"clave": "31_a_60", "texto_guardado_id": X}]` cambia solo ese rango, y devuelve los 6 con los demás sin cambios. `null` quita el mensaje.
3. `PUT /whatsmkt/segmentos` responde 422 de validación, sin cambiar nada, en estos casos:
   - con una clave vieja (`tramo_2`);
   - con una desconocida;
   - con una repetida;
   - con lista vacía;
   - con un texto de otro contexto o inexistente.

   Una entrada con `etiqueta`, `desde` o `hasta` no cambia ningún límite.
4. Un producto se asigna a su rango por sus días ajustados a la fecha de envío, en los bordes 0/1, 8/9, 30/31, 60/61, 90/91 y 120.
5. Con 121 días ajustados, o sin días de atraso, en el modo por segmento, el producto se excluye con `sin_dias_atraso` y cae en `exclusiones_sin_campana`. En el modo global, entra.
6. Un lote por segmento con productos en los 6 rangos previsualiza y crea 6 campañas, en el orden de los rangos. Cada una lleva su mensaje, su `segmento_desde` y `segmento_hasta`, y su nombre con `{segmento}` = la etiqueta en español. Un rango sin productos no genera campaña.
7. `mensajes` por segmento con una clave vieja responde 422 de validación, en la previsualización y al crear; `nombres` con una clave vieja, al crear (la previsualización no recibe `nombres`).
8. En el seguimiento, una campaña creada antes del cambio conserva su `segmento` y `segmento_etiqueta`, con `segmento_desde` y `segmento_hasta` nulos. Una global lleva los cuatro nulos.
9. `segmentos_superpuestos` y `segmentos_con_hueco` ya no están en `CodigoWhatsmkt`, ni en el contrato, ni en `es.json` y `en.json`. Los espejos del backend siguen en verde.

**Migración** (`@postgres`, las corre leader_architec)

10. Sobre una base con las 3 filas viejas y sus 3 mensajes (el de `mayores_2` con 2 o más versiones), la subida deja esto:
    - 6 filas, con las claves nuevas;
    - `preventiva` y `1_a_8` con el mismo `texto_guardado_id` que tenían `preventivo` y `tramo_2`;
    - `9_a_30` con el de `mayores_2`, con todas sus versiones;
    - `31_a_60`, `61_a_90` y `91_a_120` con 3 textos nuevos y distintos, llamados «{nombre} (31 a 60 días)», etc., cada uno con una versión cuyo `contenido` es el de la última versión del original;
    - la tabla sin `etiqueta`, `desde`, `hasta` ni `orden`.
11. Si «{nombre} (31 a 60 días)» ya existe en el contexto, la copia se llama «{nombre} (31 a 60 días) (2)», y la migración no falla.
12. Si `mayores_2` no tiene mensaje, los 3 rangos nuevos quedan sin mensaje, y no se crea ningún texto.
13. Las campañas existentes no cambian ni su `segmento` ni su `segmento_etiqueta`.
14. `downgrade -1` deja las 3 filas viejas con los valores de S-WM-1 y los mensajes de `preventiva`, `1_a_8` y `9_a_30`, y no borra ningún `texto_guardado`. Después, `upgrade` vuelve a correr sin error (ida y vuelta).

**Pantallas** (regla §13.5)

15. **Configuración:**
    - el `.segmented` tiene los 6 rangos, en orden, con las etiquetas de Cartera, en es y en;
    - no hay tabla de segmentos ni «Guardar segmentos», y está el hint nuevo;
    - «Usar este mensaje para {segmento}» guarda el mensaje del rango.
16. **Configuración y `?ir=`:** `?ir=segmento:31_a_60` llega a ese rango, y `?ir=segmento:tramo_2` se ignora.
17. **Campaña:**
    - «Por segmento» tiene 6 filas y no tiene la columna «Días de atraso»;
    - el `.segmented` del lote tiene 6 campañas con sus filas, en orden;
    - el prefijo de un problema lleva la etiqueta;
    - en inglés, «Nombre de la campaña» lleva la etiqueta en inglés y el nombre la lleva en español.
18. **Previsualización:**
    - `sin_dias_atraso` se muestra como «Fuera de los rangos», con su detalle nuevo;
    - un producto con más de 120 días ajustados cae en «Productos fuera de las campañas», con el hint nuevo.
19. **Seguimiento:**
    - con campañas viejas y nuevas, «Tramo 2» se ve igual en es y en, y «9 a 30 días» / "9 to 30 days";
    - el filtro va con 2 `optgroup` («Segmento Financiero» y «Segmentos anteriores») si hay de los dos tipos, y sin grupos si hay de uno solo;
    - filtrar por una etiqueta de antes muestra solo esas campañas;
    - el encabezado del detalle lleva la etiqueta, en una campaña vieja y en una nueva.
20. **Ninguna clave a la vista:** en ningún texto visible de configuración, campaña y seguimiento aparece una clave de rango (`/\b\d+_a_\d+\b/`).
21. **A 360 px:**
    - configuración, campaña y fichas no desbordan la página;
    - el rango o la campaña elegidos quedan enteros dentro de su `.segmented`, también al elegir la sexta;
    - el `.segmented` no se parte en dos filas.
22. **axe** sin violaciones en claro, oscuro y 360, en la configuración y en una previsualización de 6 campañas.
23. **`etiquetaDeSegmento`** cumple la interfaz pública con preventiva, un rango, una clave vieja y un segmento nulo (núcleo del frontend).

## Reparto

**dev_backend_whatsmkt:**

- la migración;
- entidades, servicios, repositorio y routers;
- `openapi.json` y `contrato-api.d.ts`;
- sus pruebas unitarias, y las pruebas existentes que codifican los 3 segmentos (las ajusta y las lista);
- las pruebas `@postgres` de su migración, si las escribe, nombradas en su informe.

**dev_frontend_whatsmkt:**

- las tres pantallas, `lib/` y los scripts;
- `es.json` y `en.json`;
- las APIs falsas `frontend/e2e/api-falsa-whatsmkt*.ts`, con 6 rangos y campañas viejas y nuevas;
- las specs existentes que dependan de la tabla vieja;
- su Vitest;
- las capturas de §13.5.

**audit_whatsmkt**, con archivos propios que nadie más toca:

- `backend/tests/test_whatsmkt_rangos_aceptacion.py`: núcleo y API, criterios 1 a 9;
- `backend/tests/test_whatsmkt_rangos_migracion.py`: `@postgres`, criterios 10 a 14;
- `frontend/e2e/whatsmkt-rangos.spec.ts`: criterios 15 a 22, con `page.route` propio si las APIs falsas no le alcanzan;
- un Vitest propio para el criterio 23.

## Capas

- **Backend:**
  - núcleo, API y migraciones (`ruff format`, `ruff check`, pytest con turno);
  - `@postgres`: la migración y la integración. Las corre leader_architec sobre `auto_cusco_test` y sobre una copia de `auto_cusco_revision`;
  - ida y vuelta de la migración.
- **Espejos del backend:** el corte toca `es.json` y `en.json`, así que corren `test_i18n_*`, `test_codigos_*` y `test_datos_sinteticos.py`.
- **Contrato:** `npm run contrato:comprobar` y la prueba del backend de `openapi.json`.
- **Frontend:** Vitest, `tsc --noEmit`, `astro check` y `npm run tipos`.
- **Extremo a extremo** (Playwright, 1 worker, puerto propio, con turno): la spec del audit, más `whatsmkt-configuracion`, `whatsmkt-campana`, `whatsmkt-mensajes`, `whatsmkt-ir-volver-configuracion`, `whatsmkt-seguimiento*`, `whatsmkt-crear*` y `accesibilidad`.

## Capturas

- Ronda `r1`, en `C:/Users/ASUS 2/Documents/projects/auto_cusco/evidencias/whatsmkt/T-WM-F11/r1/`, en claro, con datos sintéticos contra la API falsa.
- La lista es la de §13.5. Las filas van en `evidencias/INDICE.md` del worktree.

## Dudas

- **Para leader_designer (D1.4):** el motor no tiene una regla que renombre un nombre repetido: solo lo rechaza. La migración usa « (2)», « (3)»… al final. Si prefiere otra forma, se cambia antes del cierre.

## Fuera del corte

- La paginación del seguimiento y el tope de 500 (T-WM-B12).
- El `change` sintético al montar los mensajes (T-WM-F9) y el viaje encadenado (T-WM-F10).
- Cambiar los rangos de Cartera o de MOWA MES.

## Cierre

### Archivos

**dev_backend_whatsmkt:**
- la migración `backend/migrations/versions/f6a2c9e4b138_segmentos_de_whatsmkt_son_los_seis_rangos_de_cartera.py`;
- en `backend/app/`:
  - `core/entities/whatsmkt.py`;
  - `core/services/plataformas/whatsmkt/{segmentos,administracion,previa,archivo_contactos}.py`;
  - `core/ports/repositorio_whatsmkt_port.py`;
  - `adapters/persistence/{modelos,repositorio_whatsmkt_postgres}.py`;
  - `api/{whatsmkt,whatsmkt_campanas}.py`;
- `contratos/openapi.json` y `frontend/src/lib/contrato-api.d.ts`;
- en `frontend/src/i18n/{es,en}.json`, solo las 2 claves `whatsmkt.codigo.segmentos_*`;
- pruebas:
  - nueva: `backend/tests/test_whatsmkt_segmentos_migracion.py`;
  - ajustadas: `test_api_whatsmkt{,_campanas,_campanas_crear,_campanas_leer,_campanas_mensaje,_seguimiento}.py`, `test_codigos_whatsmkt.py` y `test_whatsmkt_{contactos,crear,previa,previa_mensaje,reglas,postgres,mensaje_postgres}.py`.

**dev_frontend_whatsmkt:**
- en `frontend/src/`:
  - `lib/{api-whatsmkt,whatsmkt,whatsmkt-campana,whatsmkt-seguimiento}.ts`, con `etiquetaDeSegmento` y `etiquetaDeTexto`;
  - `pages/whatsmkt/{campana,configuracion}.astro`;
  - `scripts/whatsmkt-{campana,ficha,mensajes,seguimiento}.ts`;
  - `styles/whatsmkt.css`;
  - `i18n/{es,en}.json`;
- en `frontend/e2e/`:
  - las fakes `api-falsa-whatsmkt{,-campana,-seguimiento}.ts`;
  - las specs `whatsmkt-{accesibilidad,biblioteca,campana,configuracion,crear,errores-adjunto,ir-volver-configuracion,mensajes,seguimiento,whatsapp-definicion}.spec.ts`;
- en `frontend/tests/nucleo/`:
  - nuevo: `whatsmkt-etiqueta-texto.test.ts`;
  - ajustados: `{api-whatsmkt,whatsmkt-campana,whatsmkt-error-adjunto,whatsmkt-f1b1,whatsmkt-seguimiento,whatsmkt}.test.ts`;
- las filas r1 y r2 de `evidencias/INDICE.md`.

**audit_whatsmkt:**
- `backend/tests/test_whatsmkt_rangos_aceptacion.py`;
- `backend/tests/test_whatsmkt_rangos_migracion.py` (`@postgres`);
- `frontend/e2e/whatsmkt-rangos.spec.ts`;
- `frontend/tests/nucleo/whatsmkt-etiqueta-segmento.test.ts`;
- su memoria en `.claude/agent-memory/audit_whatsmkt/`.

**coordinator:** este corte, `README.md` del módulo y `historial/tareas-hechas.md`. La fila no estaba en `tareas.md`.

**leader_designer:** `docs/whatsmkt-interfaz.md` §13.3, con « (2)», « (3)» para el nombre repetido (D1.4 cerrada).

**Documentos técnicos validados:** ninguno. Los devs no escribieron en `tecnico/`.

### Capas corridas

**dev_backend:**
- `ruff format` y `ruff check`;
- la suite del backend sin `@postgres`: 5186 en verde;
- tras la vuelta corta (sale `nombres` de la previsualización), la tanda de WhatsMKT, contrato, códigos y datos sintéticos;
- la prueba del contrato del backend.

**dev_frontend:**
- `npm run tipos`;
- en r2, el Vitest completo (1712) y Playwright de `whatsmkt-mensajes`, `-configuracion`, `-campana`, `-seguimiento` y `-rangos` (170/170), antes de las pruebas de foco;
- los espejos del backend: 50 en verde.

**audit, fase 2:** aceptación 39/39; WhatsMKT y espejos, 923; Vitest 6/6; su spec, 40/40.

**audit, fase 3:** su spec quedó en 46/50; las 4 de foco fallaban en el código.

**leader_architec:** las `@postgres` sobre `auto_cusco_test`, 33 en verde:
- `test_whatsmkt_rangos_migracion.py`, las 6 del audit, criterios 10 a 14;
- `test_whatsmkt_postgres.py`;
- `test_whatsmkt_mensaje_postgres.py`.

**coordinator:** `tsc --noEmit`, 0 errores.

**leader_architec, verificación final** sobre el worktree, con turno:
- backend: `@postgres` 361 sobre `auto_cusco_test` y, en otra sesión de pytest, 5185 sin base;
- `ruff format` y `ruff check`, `diff --check`, fin de línea y teléfonos: limpios;
- `npm run contrato:comprobar`: los tipos coinciden con `contratos/openapi.json`;
- `tsc --noEmit` y `astro check` (289 archivos): 0 errores;
- Vitest: 1712 en 90 archivos;
- Playwright completo, 1 worker: 1941 en verde;
- la migración sobre `auto_cusco_revision` (copia de la base del dueño, con sus sábanas reales): `upgrade`, `downgrade -1` y `upgrade`, limpios. Quedan los 6 rangos, cada uno con su mensaje: 9 a 30 con el original y sus versiones, y 3 copias. Las copias de más que dejó la vuelta atrás (ver «Hallazgos») se borraron de esa copia, y la migración se corrió una vez más.

### No corridas

- La regresión visual: no está configurada.

### Audit

- **Fases 2 y 3:** aprobado en los criterios 1 a 23, salvo el foco, que se cerró después (ver fase 4).
- **Fallos de código:** ninguno. Los fallos de la fase 2 eran de las pruebas del audit, y los corrigió:
  - el doble envoltorio de `texto_guardado_id`;
  - la variante de `nombres` en la previsualización;
  - los selectores y esperas de 5 pruebas e2e;
  - la fixture `creadas()`;
  - un helper que pisaba el viewport de 360.
- **Roturas a propósito, todas atrapadas:**
  - B1, el límite 121;
  - B2, el nombre con la clave;
  - B3, los límites de una campaña vieja;
  - B4, el 422 del PUT;
  - F1, la clave a la vista;
  - F2, los `optgroup`;
  - F3a y F3b, el scroll a 360 en la configuración y en el lote;
  - F4, `?ir=` con una clave vieja.
- **Pruebas débiles:**
  - B2 y B3 tienen un solo punto de protección cada una;
  - sin rotura propia: los criterios 1 (orden), 5 (global), 7 (solo crear), 9, 15, 17, 18, 19 y 22.
- **Fase 3,** sobre los retoques de r1: la opción de varios rangos pasa en es y en. El foco fallaba en el código, y lo corrigió la vuelta 1 de dev_frontend: `focus({ preventScroll: true })` en `whatsmkt-mensajes.ts`, `whatsmkt-campana.ts` y `whatsmkt-ficha.ts`.
- **Fase 4,** corrida por leader_architec porque al audit se le cortaba la espera de memoria para Playwright. Usó la spec del audit sin cambios, en el worktree:
  - `whatsmkt-rangos`, `-configuracion`, `-mensajes` y `-ir-volver-configuracion`: 156 en verde, con las 4 de foco;
  - la rotura de la opción con solo `rangos[0]` en `etiquetaDeTexto` hace fallar las 2 de varios rangos (es y en): atrapada;
  - la rotura que quita el foco en `whatsmkt-mensajes.ts` hace fallar las 4 de foco: atrapada;
  - los dos archivos quedaron iguales byte a byte (md5 antes y después).
- **Veredicto final:** aprobado.

### Diseño

- **r1** (`evidencias/whatsmkt/T-WM-F11/r1/`, 12 capturas): retoques (3).
  1. La opción de un texto que es mensaje de varios rangos los nombra a todos.
  2. Faltaba la sección «Mensaje» de la campaña por segmento.
  3. El seguimiento salía con «sin conexión».
  - La cabecera «Segmento» de «Por segmento» y el foco con `preventScroll` quedaron aceptados.
- **r2** (`evidencias/whatsmkt/T-WM-F11/r2/`, 5 capturas): `aprobado`. Las capturas de r1 que no se repitieron siguen valiendo.
- **Respuestas de leader_designer:**
  - el `.segmented` desplazable a 360 se lee bien, como pide §13.4. Si al dueño le confunde, la alternativa es un `select` nativo por debajo de 48rem;
  - la opción con 3 o más rangos a 360 queda como nota, sin pedido.
- **Pulido fuera del corte:** el hint «Sin productos en esta selección» de «Por segmento» queda pegado. Es [T-WM-P1](../tareas.md).

### Hallazgos fuera del corte

- El hook `ts-patterns` marca 11 avisos ya existentes en `frontend/src/lib/whatsmkt.ts`: números sin nombre y regex sin ejemplo.
- Con 3 o más rangos, la opción de varios rangos puede cortarse a 360. Hoy no hay caso.
- Cada bajada y subida de la migración deja 3 textos copia más en la base de pruebas, porque D1 no borra textos.

### OK del dueño

**OK 2026-12-13,** tras revisarlo a mano sobre `auto_cusco_revision` (con sus sábanas reales), por un túnel.

Dejó una observación fuera de este corte: el archivo de cada campaña debe llevar solo las macros que usa su mensaje, renumeradas sin saltos, y el mensaje renumerado igual. Va en [T-WM-F12](../tareas.md).

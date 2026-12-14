# T-WM-F13 — El lote es una campaña

- **Origen:** pedido del dueño del 2026-12-13, al revisar T-WM-F12.
- **Complejidad:** alta. Cambia el modelo de la campaña (varios segmentos), con migración, y el contrato de la API.
- **RF y regla:**
  - [requerimientos-whatsmkt.md](../../../requerimientos-whatsmkt.md): RF-WM-14, 23, 35 y 40 ampliados, RF-WM-54 nuevo y dos filas en la sección 8 (commit `0d347c8`).
  - [whatsmkt-interfaz.md](../../../whatsmkt-interfaz.md) §15 (commit `326b918`).
- **Worktree:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_wmf13`, rama `feat-wm-f13`, sobre `cd4d769` (T-WM-F12), `0d347c8` y `326b918`.

## Lo que hay hoy

- `ArchivoContactosService.armar` (`archivo_contactos.py`) agrupa los productos por clave de segmento (`por_clave`) y `_archivo` pone las filas de supervisión en **cada** archivo del lote.
- `previa.py` resuelve el mensaje por segmento, de forma perezosa, y da a `armar` las macros de cada uno (`macros_de`, T-WM-F12).
- `whatsmkt_campana` guarda un solo segmento: `segmento` (clave) y `segmento_etiqueta`. Los límites salen de `limites_de(clave)`, y son nulos para las claves de antes de T-WM-F11.
- El seguimiento filtra por segmento en el cliente (`frontend/src/lib/whatsmkt-seguimiento.ts`), comparando `campana.segmento`.

## Decisiones

Del dueño y de leader_architec (no se reabren):

- Los segmentos con el mismo texto se unen siempre, sean rangos seguidos o no, sin casilla para elegirlo.
- Las campañas del lote van en el orden de su primer rango, y la primera lleva los supervisores. En modo global no cambia nada.
- La campaña unida registra todos sus segmentos, en el orden de los rangos. Su archivo lleva los productos de todos, en el orden de la selección.
- Cada exclusión sigue con el segmento de su producto. Los adjuntos son uno por lote y no entran en la comparación.
- Las campañas viejas conservan su único segmento, con la clave y la etiqueta con que se crearon.
- Sin cambios: la conciliación por número, `macros_renumeradas` por campaña y el tope de 6 campañas por lote.

Del coordinator:

- **D1. Unidad del lote.** Pasa de «segmento» a «grupo de segmentos con el mismo texto». El texto es el `contenido["texto"]` de la versión que usa cada segmento (la pedida o, sin ella, la vigente), comparado carácter por carácter.
- **D2. Segmentos sin mensaje no se unen.** Cada uno sigue en su propia campaña, con su problema `sin_mensaje`. Esa campaña no se crea, así que unirlas no aporta nada.
- **D3. Solo cuentan los segmentos con productos.** La campaña registra los segmentos del grupo que aportan al menos un producto. Un segmento sin productos no aparece, aunque comparta el texto.
- **D4. El mensaje de la campaña unida** es el texto guardado y la versión de su **primer** segmento. Como el contenido es el mismo, el archivo y el mensaje renumerado son iguales. Las validaciones del contenido (`macro_inexistente`, emojis, largo, `[whatsapp]`) se emiten una sola vez, con la clave del primer segmento. `mensaje_deshabilitado` se revisa en el texto de **cada** segmento del grupo, con la clave de ese segmento.
- **D5. Clave de la campaña.** La clave de una campaña unida es la de su primer segmento. Es el `segmento` de sus respuestas, la clave de su `nombres` al crear y la de sus problemas de grupo. Un nombre que llegue con la clave de otro segmento del grupo se ignora. `mensajes` sigue por segmento, sin cambios.
- **D6. Supervisores.** Solo el primer archivo del lote, en el orden de los rangos, lleva las filas de supervisión, que copian las macros de su primera fila de productos. Los demás tienen `supervisores = 0`, y su cantidad es solo de productos.
- **D7. Persistencia.** `whatsmkt_campana.segmento` y `segmento_etiqueta` se reemplazan por una columna `segmentos`, `jsonb NOT NULL`, con la lista de `{clave, etiqueta}` en el orden de los rangos, vacía en una campaña global. La migración, con cabeza sobre `a8c3e7f1d052`:
  - llena la lista con el segmento y la etiqueta de cada campaña existente, tal cual, también las claves viejas;
  - borra las dos columnas;
  - al bajar, las recrea con el primer elemento de la lista.
- **D8. Contrato.** Las respuestas conservan `segmento`, `segmento_etiqueta` (o `etiqueta_segmento` en la previsualización), `segmento_desde` y `segmento_hasta`, ahora como los del **primer** segmento, y suman `segmentos: list[SegmentoCampanaWhatsmktRespuesta]`, con `clave`, `etiqueta`, `desde` y `hasta`. Así el frontend que ya usa la clave sigue andando.
- **D9. Nombre (§15.1).** La variable `{segmento}` de una campaña unida la arma `nombres.etiqueta_de_segmentos(segmentos: Sequence[SegmentoWhatsmkt]) -> str`, siempre en español:
  - las etiquetas en el orden de los rangos, unidas «a y b» o «a, b y c»;
  - «días» va una sola vez, al final: los rangos antes del último van en forma corta, `{desde} a {hasta}`; Preventiva no cambia;
  - ejemplos: «Preventiva y 31 a 60 días», «31 a 60, 61 a 90 y 91 a 120 días»;
  - nunca se resumen rangos seguidos;
  - con un solo segmento, su etiqueta, como hoy.

  Si el nombre pasa de 75 caracteres, va `nombre_largo` en esa campaña, sin recortar. `varias` sigue siendo «el lote tiene más de una campaña». El frontend arma la misma etiqueta con `Intl.ListFormat` (es), y una prueba en cada lado fija los mismos ejemplos.

- **D10. El segmento de cada exclusión.** `ExclusionWhatsmktRespuesta` suma `segmento: str | None`: la clave del segmento del producto, nula en una campaña global. Se guarda en `whatsmkt_exclusion.segmento` (`text NULL`), dentro de la misma migración. Las exclusiones ya guardadas quedan en nulo, y no hace falta llenarlas: la columna «Segmento» solo se muestra en una campaña unida, y esas son todas nuevas.

## Interfaz pública

- **Núcleo:**
  - `ArchivoContactosService.armar(..., macros_de=None, texto_de=None)`. `texto_de(clave) -> str | None` es el texto del mensaje de cada segmento. Los segmentos con el mismo texto, no nulo, van en un solo archivo. Sin `texto_de`, no se une nada.
  - `ArchivoContactos.segmentos: tuple[str, ...]`: las claves de sus segmentos, en el orden de los rangos; vacía en la global. `ArchivoContactos.segmento` queda como el primero, o `None`.
  - `ResultadoContactos.archivos` va en el orden del primer rango de cada archivo.
  - `CampanaPrevista.segmentos: tuple[SegmentoWhatsmkt, ...]`; `segmento` queda como el primero.
  - `CampanaNueva` y `CampanaWhatsmkt` llevan `segmentos: tuple[SegmentoDeCampana, ...]`, con `clave` y `etiqueta`.
  - `nombres.etiqueta_de_segmentos` (D9).
- **API** (regenerar `contratos/openapi.json`, `contrato-api.d.ts` y `npm run tipos`):
  - `segmentos` en `CampanaPrevistaWhatsmktRespuesta`, `CampanaCreadaWhatsmktRespuesta`, `ResumenCampanaWhatsmktRespuesta` y el detalle del seguimiento (D8);
  - `segmento` en `ExclusionWhatsmktRespuesta`, en la previsualización y en el detalle del seguimiento (D10);
  - las rutas, los cuerpos de entrada y los códigos de error no cambian.
- **Persistencia:** la migración `c4e8a1d7f362`, con D7 y D10. Reversible.
- **Claves i18n** (§15.7), nuevas: `whatsmkt.segmentos.rangoCorto` (`{desde}`, `{hasta}`), `whatsmkt.previa.segmentosUnidos` (`{segmentos}`) y `whatsmkt.supervision.soloPrimera`. Se reusan `cartera.segmentos.rango.*` y `whatsmkt.seguimiento.col.segmento`. No se retira ninguna.

## Criterios de aceptación

Ejemplo base: un lote por segmento con productos en Preventiva, 9 a 30, 31 a 60 y 61 a 90; supervisores configurados.

1. **Supervisores una vez.** En un lote por segmento, la suma de las filas de supervisión de todos los archivos es igual a la cantidad de supervisores. Todas están en el primer archivo, en el orden de los rangos, y ninguna en los demás.
2. **Macros de los supervisores.** Las filas de supervisión copian las macros de la primera fila de productos del primer archivo.
3. **Cantidad.** La `cantidad` del primer archivo es sus productos más los supervisores; la de los demás, solo sus productos.
4. **Modo global sin cambios.** Un solo archivo, con los supervisores al inicio.
5. **Unión.** Dos segmentos con exactamente el mismo texto salen en un solo archivo y una sola campaña. Basta que coincida el contenido de la versión, aunque sean textos guardados distintos.
6. **Sin unión.** Dos textos que difieren en un carácter (un espacio, una mayúscula) dan dos campañas.
7. **Rangos no seguidos.** Preventiva y 31 a 60 con el mismo texto, y 9 a 30 con otro, dan dos campañas: {Preventiva, 31 a 60} y {9 a 30}, en ese orden.
8. **Invariante de la unión.** Dos segmentos con productos están en la misma campaña si y solo si sus textos son iguales y no nulos.
9. **Invariante de productos.** La unión de las filas de productos de todos los archivos es exactamente el conjunto de productos no excluidos, sin repetir ni perder ninguno. Dentro de un archivo unido, los productos van en el orden de la selección.
10. **Orden.** Las campañas van en el orden de su primer rango, y la primera lleva los supervisores, también cuando la primera es una campaña unida.
11. **Segmentos de la campaña.** Una campaña unida registra los segmentos que aportan productos, en el orden de los rangos (D3).
12. **Macros.** El archivo unido lleva las macros del mensaje común (RF-WM-53), y `macros_renumeradas` es por campaña.
13. **Sin mensaje (D2).** Dos segmentos sin mensaje no se unen: cada uno tiene su campaña y su `sin_mensaje`.
14. **Mensaje y problemas (D4).** La campaña unida usa el texto y la versión de su primer segmento. Un problema de contenido sale una vez, con la clave del primer segmento. Un texto deshabilitado en cualquier segmento del grupo da `mensaje_deshabilitado` con la clave de ese segmento.
15. **Exclusiones.** Cada exclusión lleva el segmento de su producto. Las de una campaña unida son las de todos sus segmentos; las de un segmento sin campaña van en `exclusiones_sin_campana`.
16. **Nombre (D9).** El nombre propuesto de una campaña unida lleva `{segmento}` con la forma de §15.1, también si la interfaz está en inglés: «Preventiva y 31 a 60 días», «31 a 60, 61 a 90 y 91 a 120 días». Una unión de cinco rangos con una plantilla larga da `nombre_largo` en esa campaña, y no se crea.
17. **Clave de la campaña (D5).** `nombres` con la clave del primer segmento nombra la campaña unida; con la de otro segmento del grupo, se ignora.
18. **Previsualización.** Cada campaña trae `segmentos` con clave, etiqueta, desde y hasta; `segmento` y sus campos son los del primero.
19. **Creación y ficha.** La campaña creada guarda sus segmentos y los devuelve en la respuesta de crear, en la lista y en el detalle. Las de un lote de 3 rangos con 2 textos son 2 campañas, con un solo identificador de lote.
20. **Campañas viejas.** Tras la migración, una campaña existente tiene un solo segmento, con su clave y su etiqueta tal cual, también `preventivo`, `tramo_2` o `mayores_2`; sus límites son nulos si la clave es vieja. Una global queda con la lista vacía.
21. **Migración.** `upgrade`, `downgrade -1` y `upgrade` limpios. Al bajar, la campaña unida conserva su primer segmento.
22. **Informe.** Importar el informe de una campaña sin filas de supervisión funciona: concilia sus productos por número, sin errores.
23. **Seguimiento (lista).** Una campaña con varios segmentos los muestra todos, y el filtro por segmento la encuentra por cualquiera de ellos. Las opciones del filtro incluyen cada segmento de cada campaña.
24. **Etiqueta en pantalla (§15.1).** La misma forma que el backend en es, y en en con `Intl.ListFormat` ("31 to 60, 61 to 90, and 91 to 120 days"). Vale en el `.segmented`, «Nombre de la campaña {segmento}:», la columna y el encabezado del seguimiento y el prefijo de los problemas.
25. **Previsualización (§15.2).** El `.segmented` va en el orden del primer rango. `whatsmkt.previa.segmentosUnidos` va bajo el nombre solo en una campaña con varios segmentos. La supervisión es 2 en la primera y 0 en las demás, y estas llevan `whatsmkt.supervision.soloPrimera`. Las exclusiones suman la columna «Segmento», después de «Pagaré», solo en una campaña unida. El bloque «Mensaje» no cambia (§15.3).
26. **Ficha y detalle (§15.4).** Las mismas etiquetas y hints; la cantidad de la segunda campaña sin supervisores. `soloPrimera` en el detalle de una campaña por segmento con supervisión 0; no en una campaña vieja.
27. **Lista del seguimiento (§15.5).** La columna lleva la etiqueta entera; el filtro tiene una opción por segmento, y «91 a 120 días» encuentra la campaña unida.
28. **axe** sin violaciones en claro, oscuro y 360, en la previsualización con una campaña unida y en la ficha del lote.
29. **Capturas (§15.6),** en claro y bajo la barra fija: la campaña unida a 1280 en es y en, y a 360 en es; la segunda con supervisión 0, la ficha, la lista y el detalle, a 1280 en es. Carpeta `evidencias/whatsmkt/T-WM-F13/r1/`.

## Capas

- **Núcleo:** pytest con dobles (archivo de contactos, previa, crear, nombres).
- **Propiedades:** el proyecto no tiene Hypothesis. Los invariantes 1, 8 y 9 se cubren con casos generados con `random` y semilla fija, con datos sintéticos.
- **Mutación a mano:** el audit rompe la unión, el orden y los supervisores del primer archivo.
- **API:** `TestClient`.
- **Contrato:** `openapi.json` regenerado, `npm run tipos`, `tsc`.
- **PostgreSQL** (`@postgres`, `-ConBase`) y la ida y vuelta de la migración: las corre leader_architec.
- **Frontend:** Vitest y Playwright con axe y capturas. Si toca `es.json` o `en.json`, los espejos del backend (`test_i18n_*`, `test_codigos_*`, `test_datos_sinteticos.py`).

## Fuera del corte

- Adjuntos por segmento: si llegan, la unión también los compara (RF-WM-54).
- Filtrar por segmento en el servidor (T-WM-B12).
- Unir campañas viejas o de lotes distintos.

## Cierre

- **Fecha:** 2026-12-14. Rama `feat-wm-f13`, sobre `cd4d769`, `0d347c8` y `326b918`.
- **Qué entra:**
  - **Backend** (dev_backend_whatsmkt, con dos vueltas: la vuelta 1 suma `segmento` a las exclusiones de la API y la vuelta 2 lo guarda, D10):
    - `armar(..., texto_de=None)`, con `ArchivoContactos.segmentos`, la unión por texto, el orden por primer rango y los supervisores solo en el primer archivo;
    - `CampanaPrevista.segmentos`, el mensaje y los problemas de un grupo (D4) y `nombres.etiqueta_de_segmentos` (D9);
    - `SegmentoDeCampana` y `segmentos` en `CampanaNueva` y `CampanaWhatsmkt`;
    - la migración `c4e8a1d7f362`, que pasa `whatsmkt_campana.segmento` y `segmento_etiqueta` a `segmentos jsonb` y suma `whatsmkt_exclusion.segmento`;
    - `SegmentoCampanaWhatsmktRespuesta`, `segmentos` en cuatro respuestas y `segmento` en `ExclusionWhatsmktRespuesta`;
    - el contrato regenerado;
    - las pruebas `test_whatsmkt_lote_unido.py` y `test_whatsmkt_lote_migracion.py`, con ajustes a las ayudas y a las pruebas existentes.
  - **Frontend** (dev_frontend_whatsmkt):
    - `etiquetaDeSegmentos` y `nombreDeSegmentos` (`lib/whatsmkt.ts`);
    - la previsualización, la ficha, las exclusiones y el seguimiento según el §15;
    - las tres claves de §15.7;
    - las APIs falsas con el lote de §15.6;
    - la spec `whatsmkt-lote-unido.spec.ts`, con axe, y las pruebas de Vitest.
    - `entradaDeCreacion` manda también los mensajes de los segmentos que no son el primero de una unida, para que la creación arme el mismo lote que se previsualizó.
  - **Aceptación** (audit_whatsmkt):
    - `test_whatsmkt_lote_campana_aceptacion.py`, con 54 pruebas;
    - `test_whatsmkt_lote_campana_postgres_aceptacion.py`, con 8 `@postgres`;
    - `whatsmkt-lote-campana-aceptacion.spec.ts` con `api-falsa-whatsmkt-lote-aceptacion.ts`, con 17 pruebas;
    - `test_whatsmkt_rangos_aceptacion.py` (F11), adaptado a la unión: los seis rangos llevan ahora textos distintos.
- **Cambio de comportamiento a propósito:** un lote con el mismo texto en todos los rangos sale en una sola campaña, y su nombre puede dar `nombre_largo` (criterio 16).
- **Capas corridas sin base:**
  - backend completo: 5339 en verde y 373 saltadas (dev); suite de WhatsMKT, códigos, i18n, datos sintéticos y contrato: 1091 en verde y 98 saltadas (audit);
  - `ruff`;
  - `contrato:comprobar`, `npm run tipos`, `tsc --noEmit` y `astro check`, sin errores;
  - Vitest completo: 1728 (dev); de WhatsMKT, 293 (audit);
  - Playwright de `whatsmkt-*`: 517 de 518 (dev). Falló `whatsmkt-biblioteca.spec.ts:153`, ajena al corte; parece una carrera, y no se repitió ni se comprobó contra el HEAD. La aceptación del audit: 17 de 17.
- **Mutación a mano:**
  - backend: 6, todas atrapadas;
  - frontend: 5, con una que sobrevive (F2b: `soloPrimera` sin la condición de supervisión 0). Es equivalente en los estados que permite el contrato y se acepta.
- **Propiedades:** con `random` y semilla fija (invariantes 1, 8 y 9), porque el proyecto no tiene Hypothesis.
- **Pendiente para leader_architec:**
  - `@postgres` y `-ConBase` sobre `auto_cusco_test`:
    - `test_whatsmkt_lote_campana_postgres_aceptacion.py`, que nunca corrió: revisarlo primero;
    - `test_whatsmkt_lote_migracion.py`, `test_whatsmkt_campanas_postgres.py` y `test_whatsmkt_campanas_leer_postgres.py`;
    - la ida y vuelta de `c4e8a1d7f362` y `alembic check`;
  - la suite e2e completa y `npm run verificar`.
- **Capturas:**
  - r1: `evidencias/whatsmkt/T-WM-F13/r1/` (7 PNG). Veredicto de leader_designer: retoques (1).
  - r2: `evidencias/whatsmkt/T-WM-F13/r2/` (2 PNG). El hint de segmentos unidos de la ficha pasa bajo el `.segmented` (§15.4, `4c2f808`). Las APIs falsas quedan coherentes: el mensaje del detalle es el de la ficha y cada campaña tiene sus propios pagarés. Una prueba e2e confirma que «Ir al campo» de un `mensaje_deshabilitado` lleva al `select` de su rango.
- **r3, vocabulario (RF-WM-55, §16, `700d02b` y `68a1da8`):** el dueño aprobó el comportamiento y pidió decir «una campaña con varias cargas». Solo cambian los textos: la API, los códigos y la base no.
  - **Lo que hizo dev_frontend_whatsmkt:**
    - las 49 claves de §16.4 en `es.json` y `en.json`, con «carga» en es y "load" en en, y retiró `whatsmkt.crear.varias`;
    - el botón dice siempre «Crear campaña»;
    - `subir.creada` recibe `{lote}`;
    - textos de respaldo alineados en `campana.astro`, `seguimiento.astro` y `configuracion.astro`;
    - el barrido de §16.5 en `tests/nucleo/whatsmkt-vocabulario-carga.test.ts`;
    - specs y Vitest ajustados al vocabulario nuevo.
  - **El backend** no tiene textos visibles de esos códigos: no se tocó.
  - **Corrido:** `tsc` y `astro check`, sin errores; Vitest completo, 1732; los espejos del backend (`test_i18n_*`, `test_codigos_*` y `test_datos_sinteticos.py`), 50.
  - **No corrido:**
    - Playwright de `whatsmkt-*`: el turno no se concedió en unos 40 min, con 3.6 a 3.8 GB libres;
    - `test_espejo_i18n.py`.
  - **Faltan las capturas r3 y su fila en el índice.** Hay una spec desechable, `e2e/zz-capturas-wmf13-r3.spec.ts`: corre solo con `CAPTURAS_WM_F13=<carpeta>`, y se borra después de usarla.
  - **Decisión abierta para leader_designer:** `whatsmkt.seccion.nombre` también titula el panel de la plantilla en Configuración, que pasa a «Nombre en WhatsMKT».
- **Verificación final de leader_architec** (2026-12-14):
  - **Migración** `c4e8a1d7f362` sobre `auto_cusco_revision`: subida, bajada y subida. Las 7 campañas guardadas conservaron su segmento en cada paso, y `alembic check` no encontró diferencias.
  - **`@postgres`** sobre `auto_cusco_test`: 375 en verde, con la aceptación `@postgres` del audit (8) y `test_whatsmkt_lote_migracion.py`.
  - **Sin base:** 5340 en verde, con los espejos i18n y `test_espejo_i18n.py`.
  - **Contrato y tipos:** `contrato:comprobar`, `tsc` y `astro check` (297 archivos), sin errores. `ruff`, `diff --check`, fin de línea y teléfonos, limpios.
  - **Vitest completo:** 1737 en verde.
  - **Playwright completo:** 2021 en verde y 7 en rojo. Las 7 eran specs del dev con el texto viejo, más la vista de descartadas vacía, que usaba la clave compartida de MOWA MES. Se corrigieron con la clave propia `whatsmkt.seguimiento.descartadas.vacio` (§16.4, `4403f65`), y después todas las `e2e/whatsmkt-*` dieron 533 de 533.
  - **La carrera de `whatsmkt-biblioteca.spec.ts:153`** fallaba 3 de 5 veces. Se arregló aparte en `bcbbd3e` (T-WM-B13): la prueba espera la lista antes de quitar el adjunto, y dio 210 de 210 con `--repeat-each=10`.
  - **Audit r2:** aprobado; 18 de 18, y la rotura de la posición del hint se atrapó.
  - **Audit r3:** aprobado; 53 de 53 en Playwright, el barrido de §16.4 en 5 de 5, y las roturas del botón y de la columna se atraparon.
  - **Diseño:** r2 y r3 aprobados.
  - **Capturas r3:** `evidencias/whatsmkt/T-WM-F13/r3/`, 6 PNG, tomadas por leader_architec con la spec desechable, que después se borró.
  - **Sin correr:** el Playwright completo después de la última corrección, que solo tocó textos y specs de WhatsMKT, cubiertas por las 533; la regresión visual, que no está configurada.
- **OK del dueño:** 2026-12-14, con el túnel sobre `auto_cusco_revision`. En la primera revisión aprobó el comportamiento y pidió el vocabulario «una campaña con varias cargas», en todo el módulo, también en el seguimiento (RF-WM-55); cada carga se sigue subiendo a WhatsMKT como su propia campaña. Revisó la r3 y dio el OK.

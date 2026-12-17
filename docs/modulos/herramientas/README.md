# Módulo herramientas

Son las piezas compartidas que usan todos los conectores. Un cambio aquí afecta a whatsmkt y a mowa_mes: el informe de cada corte dice a cuáles, y leader_architec corre sus pruebas antes de commitear.

## Dónde está

- **Backend** (`backend/app/core/services/` y su router en `backend/app/api/`):
  - `texto_enriquecido/`, `contextos_texto.py`, `previsualizar_texto.py`, `texto_valido.py`: motor de texto;
  - `definiciones_columnas/`: constructor de columnas de carga;
  - `borradores_carga/`, `generacion_cargas/`: archivos de carga;
  - `mapeador/`, `mapeo_campos/`;
  - `textos_guardados/`, `selecciones/`.
- **Frontend:**
  - `frontend/src/components/`: EditorTexto, TextosGuardados, MapeadorEncabezados, GestionCamposAdicionales, SelectorSeleccion, VariantesSegmento;
  - lo compartido de la interfaz: Navegacion, AvisoVolver, SinConexion, IndiceAnclas, `scripts/pie-guardado.ts` y `frontend/src/styles/ui.css`. Lo especifica leader_designer y lo implementa este módulo;
  - las páginas `columnas.astro`, `generar-carga.astro` y `cargas.astro`.
- **Documentos:**
  - [motor-texto-enriquecido.md](../../motor-texto-enriquecido.md) y [su interfaz](../../motor-texto-enriquecido-interfaz.md);
  - [generacion-cargas.md](../../generacion-cargas.md), [mapeo-campos.md](../../mapeo-campos.md);
  - [mapeador-encabezados.md](../../mapeador-encabezados.md) y [su interfaz](../../mapeador-encabezados-interfaz.md);
  - [campos-adicionales-interfaz.md](../../campos-adicionales-interfaz.md), [filtro-valores-interfaz.md](../../filtro-valores-interfaz.md);
  - [textos-guardados.md](../../textos-guardados.md), [selecciones-guardadas.md](../../selecciones-guardadas.md);
  - [interfaz-comun.md](../../interfaz-comun.md): la barra de navegación y los criterios a 360 px de todo el sitio.
- **Plan y tablero:** [plan.md](plan.md), [tareas.md](tareas.md). Lo anterior al 2026-12-10 está en [historial/](historial/), y las tareas hechas en el [tablero archivado](../../agents/historial/tasks-hasta-2026-12-10.md) (secciones del motor, del mapeador, de los campos adicionales y del filtro de valores, y las filas `T-HI`).

## Dónde quedó (2026-12-10)

- **La fase A del motor de texto está cerrada en los tres lugares:** Columnas de carga, el speech de MOWA y el mensaje de WhatsMKT. El último commit es `d23a8ce` (T-WM-F4).
- **T-HI-F17** (pulido a 360 px: la barra, Supervisores y el nombre de la versión del speech) en `feat-hi-f17`: primer corte que aplica [interfaz-comun.md](../../interfaz-comun.md). Hecho el 2026-12-11: diseño aprobó con retoques, el audit lo aprobó y el dueño dio el OK.
- **La fase B** (variables de la cartera con funciones en el mensaje de WhatsMKT) la lleva el módulo whatsmkt. Puede pedirle a herramientas un gancho en el editor para insertar piezas.
- **Núcleo, T-NUC-F2 (2026-12-11):** el aviso de archivo repetido (V-6) sale antes de registrar: `409 archivo_identico` en `POST /cargas` y `/cargas/desde-borrador`, reintento con `confirmar_identico`, y el diálogo «Este archivo ya está registrado» en `/cargas`. Ver [cortes/T-NUC-F2.md](cortes/T-NUC-F2.md).
- **Núcleo, T-NUC-F3 (2026-12-12):** el panel «Entradas y salidas» de `/cargas` compara la vigente de la fecha activa con la de la última fecha anterior que tenga una: `GET /cartera/movimientos` (conteos y lista paginada) y `GET /cartera/movimientos/archivo` (xlsx o csv con las dos listas). Ver [cortes/T-NUC-F3.md](cortes/T-NUC-F3.md).
- **Núcleo, T-NUC-F4 (2026-12-14):** el resumen de la versión y el diálogo de formato distinto (V-4) muestran las cabeceras agregadas, quitadas y renombradas (V-9) frente a la vigente del mismo día y la de la última fecha anterior que tenga una, o «en otro orden» si solo cambió el orden: `GET /cargas/{carga_id}/cabeceras`, sin migración. Ver [cortes/T-NUC-F4.md](cortes/T-NUC-F4.md).
- **Núcleo, T-NUC-B2 (2026-12-14):** la ingesta guarda `""` en `cabeceras_originales` para toda cabecera que `es_vacio` da por vacía (no `"None"` ni el texto en blanco o `NULL`), en el camino normal y en el del mapeo guardado inválido; la huella no cambia. Sin migración ni contrato. Queda abierto H1 (`mapeo_explicito._verificar` acepta una columna vacía donde se confirmó el texto «None»). Ver [cortes/T-NUC-B2.md](cortes/T-NUC-B2.md).
- **Núcleo, T-NUC-F7 (2026-12-14, backend):** una fecha puede tener varias vigentes, una por parte (V-11 a V-14). Hay `carga.parte`, `parte_clave` y `bloqueo_vigencia`, con la migración `d7b3f9a1e254`. `POST /cargas` y `/desde-borrador` reciben `parte`, «Completa» por defecto. `GET /cargas/partes` es nuevo. V-13 responde `409 pagare_en_otra_parte`. Cartera, la selección y entradas y salidas trabajan sobre la suma de las partes; las cabeceras se comparan por parte. El audit lo aprobó con observaciones. leader_architec corrió las capas con base, la migración, el rendimiento y Playwright, todas en verde. Falta el OK del dueño. La pantalla es T-NUC-F8. Ver [cortes/T-NUC-F7.md](cortes/T-NUC-F7.md).
- **Núcleo, T-NUC-F8 (2026-12-14, frontend):** las partes llegan a la consola de Cargas. Al subir se elige la parte, y si no hay ninguna va «Otra parte» con «Completa». Las versiones se agrupan por parte, y V-4 nombra la parte. El aviso de V-13 cuenta, en pasado, la foto de `bloqueo`, y el 409 se dice en presente. Las cabeceras se comparan por parte. Cartera muestra la línea de asignación cuando la fecha tiene dos o más partes. Trae T-NUC-P1 (la API falsa de los e2e cuadra las incidencias). `SelectorSeleccion` suma la prop opcional `partes`, que solo usa Cartera.
- **Núcleo, T-NUC-B3 + T-NUC-P2 (2026-12-14, frontend):** el botón «Campos adicionales» de `/cargas` (el del listón y el suplente) sale en el idioma de la interfaz. Sin conteo, o si la API falla, va sin número. Repinta al cambiar de idioma, porque la página llama a `gestion.repintar()` después de `applyTranslations()`. El espacio del listón lo da `.ruler__rail`, con `--space-4`. Lo aprobaron el audit, leader_designer (r1) y el dueño. Ver [cortes/T-NUC-B3.md](cortes/T-NUC-B3.md).
- **Núcleo, T-NUC-M1 (2026-12-14, solo pruebas):** se mutaron las pruebas de aceptación de F8 que habían quedado sin mutar (2c, 6b, 15 a 22). Murieron las 20 mutaciones (dos, al fortalecer la prueba 18), y el producto no cambió. Se cierra la observación del veredicto de F8. Ver [cortes/T-NUC-M1.md](cortes/T-NUC-M1.md).
- **T-HI-F22 (2026-12-15, frontend):** los ganchos del editor común para un canal (§14 del motor). `EditorTexto` suma `decorarPieza`, `medirLargo`, `repintarPiezas`, `fijarAviso`, `fijarContadorExtra` e `irAPieza`, y `TextosGuardados` suma `antesDeGuardar` y `abrirTexto`. Sin ganchos, todo queda como antes. La ronda 3 suma `admiteObligatoria`, `piezaAlInsertar` y el `nombre` de la página en todo lugar donde el editor nombra una pieza puesta. El audit aprobó los criterios 1 a 64 y leader_designer, r1 a r3. OK del dueño el 2026-12-16. Lo usa T-WM-F5 en su grupo B. Ver [cortes/T-HI-F22.md](cortes/T-HI-F22.md).
- **Entrega de integración (2026-12-16):** cinco cortes con el audit aprobado, fusionados en `entrega-integracion`.
  - **T-HI-B9** (rama `hi-b9`): `agregar_version` con `version_base` opcional, que da `VersionVigenteCambio` si la vigente cambió, comprobado dentro del bloqueo, y `validar_version`, público. La API HTTP no cambia. Las `@postgres` y las mutaciones P2 a P7 las corrió leader_architec.
  - **T-HI-F23, F24 y F25** (rama `hi-f23-f25`):
    - Columnas traduce los problemas por su código.
    - `repintarPiezas()` conserva el foco en el panel.
    - La línea del editor topa en `max(10 líneas, 50dvh)` y lleva lo insertado a la vista.
    - El nombre vacío de un texto nuevo dice «Escribe un nombre…».
  - **T-NUC-B4** (rama `nuc-b4`): el valor original de una incidencia sin `.0`, con `texto_de_valor_original`.
  - **T-HI-B11 y T-HI-F27** (rama `hi-b11-f27`): el WhatsApp de contacto compartido, con su tabla, `GET` y `PUT /contacto`, la pantalla `/contacto` y el desplegable Herramientas. MOWA MES (T-MM-B19) y WhatsMKT (T-WM-B17) ya leen ese número.
  - **T-HI-B10** (rama `hi-b10`): `POST /definiciones-columnas/{id}/versiones` con `version_base` y `origen`, 409 `version_desactualizada`, y el gancho `revisar_cambio` por plataforma, que ninguna usa todavía.
  - **T-HI-F26** (rama `hi-f26`): un parámetro muestra la variable guardada aunque ya no sirva.
  - **T-HI-F28** (rama `hi-f28`): `/contacto` muestra cómo volver al canal que lo abrió, y también vale como destino de vuelta, con sus propios textos. `lib/texto-con-enlace.ts` pone el enlace `{enlace}` dentro de una frase; lo usan MOWA MES y WhatsMKT.
  - **T-UX-2** (rama `hi-ux2`): «Sábanas» en la barra, «Usar esta selección en» en Cartera, y en Generar carga la selección nombrada y la confirmación de toda la cartera (D-3). leader_designer confirmó los textos en singular; lo que cambió de la pantalla va en T-HI-F29.
  - **CO-1** (rama `hi-co1`): en Columnas, la fila se abre por su contenido, y «Editar», «Cerrar» y «Ver» llevan texto.
  - **T-HI-F30, hecho:** enlaces dentro de un aviso, verde de acción y foco al cambiar de idioma. **T-HI-B12, hecho.** **T-GES-B2, hecho:** la vista `gestion` y el repositorio que la lee; ninguna pantalla la usa todavía.
  - **P-1, marco del pulido** (rama `hi-p1`): las piezas comunes que usan los demás cortes. [cortes/P-1.md](cortes/P-1.md) dice cómo adopta cada una una pantalla.
    - Son `pintarPies`, `.acciones--fijas`, `IndiceAnclas`, `SinConexion`, `.canal-*`, la sección Consultas (vacía, no se dibuja) y `--chrome-alto`.
    - «Editar en Cartera» desde Generar carga ya muestra cómo volver.
    - Solo `/contacto` adopta piezas en este corte.
  - **P-2, piezas de canal** (rama `hi-p2`): lo que comparten las campañas y Generar carga. [cortes/P-2.md](cortes/P-2.md) dice cómo adopta cada una una pantalla.
    - Son `AntesDeCrear`, `exigeGuardada` en `SelectorSeleccion`, `citar` y las claves `canal.antes.*`, `canal.paso.*`, `canal.contacto.*`, `canal.seguimiento.*` y `common.quitar`.
    - El selector compacto dice qué trae la selección y lleva «Editar en Cartera», también sin selección guardada. Salió el enlace propio de Generar carga y de las dos campañas.
  - **P-5-6, Cartera y Generar carga** (rama `hi-p56`): [cortes/P-5-6.md](cortes/P-5-6.md).
    - Cartera se llama «Cartera», fija el resultado al pie bajo 64rem, no corta «Ordenar por» y, con `?volver=`, solo ofrece volver.
    - Generar carga termina en el estado vacío si no hay definiciones, fija la barra de acción, muestra la fecha de envío bajo su campo y recibe la definición guardada al volver de Columnas.
    - `scripts/reservar-barra.ts` mide el alto de una barra fija y lo deja en `--barra-alto`, para que no tape el foco. Sirve a las campañas (M-1 y W-1).
  - **Sigue:** P-3 y P-7, en el orden que convenga; P-4 va detrás de P-3, y P-8 y P-9, al final.
- **Auditoría de completitud:** las 86 filas hechas tienen su commit y cada RF su prueba; no hay nada roto ni a medias. Faltan pruebas de aceptación (T-HI-F19), quitar claves sin uso (T-HI-F18) y poner al día documentos (T-HI-D1).

## Qué sigue

Ver [tareas.md](tareas.md). Esperan una decisión del usuario la función Sí/No, el editor de párrafos real, los campos de la sábana que faltan y cuatro supuestos (T-HI-S2). Mientras no haya un coordinator del núcleo, este módulo lleva también sus cortes de código (T-NUC-B1 en el [tablero general](../../agents/tasks.md); su corte, [cortes/T-NUC-B1.md](cortes/T-NUC-B1.md), procesa al arrancar las versiones que quedaron en cola).

- **T-NUC-F1** ([cortes/T-NUC-F1.md](cortes/T-NUC-F1.md), 2026-12-11): Cartera cuenta y agrupa por defecto por el segmento calculado de RF-50, sobre los días de atraso de la sábana. La clave reservada es `@segmento_calculado`, y cada grupo trae `desde` y `hasta`. El audit aprobó los criterios 1 a 20 y leader_designer aprobó las capturas de r1. Falta el OK del dueño.
- **T-NUC-F5** ([cortes/T-NUC-F5.md](cortes/T-NUC-F5.md), 2026-12-11, sobre F1): la tabla de productos de `/cartera` abre con el segmento calculado en lugar de `segmento_financiero`. `GET /cartera` trae en cada producto la clave `@segmento_calculado` con la clave del rango; una elección guardada de columnas se respeta tal cual. El audit aprobó los 15 criterios y leader_designer, r2. OK del dueño el 2026-12-12.
- **T-NUC-F6** ([cortes/T-NUC-F6.md](cortes/T-NUC-F6.md), 2026-12-13, sobre F5): el segmento calculado se llama «Segmento Financiero» en todo el sistema, y la columna de la sábana, «Segmento financiero de la sábana». La ingesta avisa, producto por producto, cuando «Dias Atraso Hoy» no cuadra con la fecha de corte menos «Vencimiento Cuota» (`dias_atraso_no_cuadra`, advertencia con `parametros.calculados`, sin migración). La muestra de una campaña de MOWA MES usa las mismas etiquetas de rango. El audit aprobó con observaciones y leader_designer, r3. OK del dueño el 2026-12-13.

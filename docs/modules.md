# Módulos

Cada módulo se lista con su responsabilidad, requerimientos que cubre (ver `docs/atomics-requirements.md`), estado y dependencias, bajo el enfoque de **puertos/adaptadores con vertical slicing** definido en RF-30 (ver `docs/architecture.md`): cada módulo expone entradas/salidas bien definidas, delega la integración con sistemas externos a adaptadores sustituibles, y se organiza internamente por caso de uso de extremo a extremo en vez de por capas técnicas.

Este enfoque está implementado en `backend/app/` (`core/{entities,ports,services}`, `adapters/{input,output,persistence}`, `api/`). Los módulos 1 a 5 y 8 a 10 tienen sus casos de uso implementados; los módulos 6 y 7 todavía no, y se listan con su ruta prevista dentro de esa misma estructura. El estado de cada corte vive en el `README.md` de su módulo en `docs/modulos/`.

## 1. Ingesta y cartera (`backend/app/core/services/ingesta_sabana/`)

- Responsabilidad: cargar sábanas diarias (RF-01), validar y normalizar datos (documentos de identidad, teléfonos, RF-02), detectar inconsistencias, y gestionar la cartera de productos — alta, actualización, omisión (RF-03).
- Cubre: RF-01, RF-02, RF-03, RF-57 a RF-66 (con el mapeador, que es transversal) y RF-75 a RF-77.
- Estado: **implementado, con pantalla (`/cargas`, módulo 10).** Implementado el núcleo puro de normalización (reglas N-1 a N-6 y N-8 de `docs/sabana-schema.md`): entidades en `app/core/entities/sabana.py`; reglas, catálogo de columnas, mapeo de cabeceras y normalizador de filas en `app/core/services/ingesta_sabana/`; tests en `tests/test_sabana_*.py`. Lector de archivos implementado con `python-calamine` en `app/adapters/input/lector_calamine.py`. Validado contra los cortes reales. Persistencia con versionado por fecha de corte diseñada en `docs/versionado-sabanas.md` e implementada: modelos en `app/adapters/persistence/modelos.py` y migración inicial en `backend/migrations/`, ya aplicada. Guardado y API implementados: caso de uso en `app/core/services/ingesta_sabana/servicio.py`, repositorio PostgreSQL con `COPY` en `app/adapters/persistence/repositorio_cargas_postgres.py` y endpoints en `app/api/cargas.py`, con procesamiento en segundo plano y recuperación de versiones interrumpidas al arrancar. Después se sumaron:
  - el mapeador de encabezados, con los formatos de RF-57 y el mapeo recordado (T-MAP-B2 a F2, `d66d518` a `ed9a847`; diseño en `docs/mapeador-encabezados.md`);
  - los campos adicionales (RF-64 a RF-66; T-CA-B2, `156a9df`);
  - el aviso de archivo repetido antes de registrar (T-NUC-F2, `6ca1bbd`);
  - las entradas y salidas entre cortes (T-NUC-F3, `9741222`);
  - las cabeceras agregadas, quitadas y renombradas de cada versión (T-NUC-F4, `8edf7d2`);
  - el aviso de días de atraso que no cuadran (T-NUC-F6, `6dc9275`);
  - las partes de la asignación del día (RF-75 a RF-77; T-NUC-F7, `fd8d4a3`, y T-NUC-F8, `0fa3156`).

  Mientras el núcleo no tenga coordinator, sus cortes los lleva `coordinator_herramientas` (`docs/modulos/herramientas/README.md`).
- Depende de: `docs/sabana-schema.md` y de confirmar las preguntas abiertas de su sección 8 antes de fijar las reglas afectadas.

## 2. Selección, filtrado y segmentación (`backend/app/core/services/seleccion_cartera/`)

- Responsabilidad: seleccionar productos de la asignación del día, aplicar filtros simples/complejos multi-criterio, segmentar/analizar por atributos, consultar historial de gestiones consolidado multicanal, y resolver la selección "top n" con manejo explícito de insuficiencia.
- Cubre: RF-04, RF-05, RF-06, RF-07, RF-08, RF-67 y RF-68.
- Estado: **implementado, con pantalla (`/cartera`, `a9fe573`)**, salvo RF-07. Núcleo en `app/core/services/seleccion_cartera/` (catálogo de campos y validación de consultas), adaptador en `app/adapters/persistence/repositorio_cartera_postgres.py` y endpoints en `app/api/cartera.py`. Contrato en `docs/consulta-cartera.md`. Después se sumaron el filtro de valores y el orden de los filtros (RF-67 y RF-68; T-FV-B1 a F3, `09581df` a `b7abca4`), y desde T-NUC-F7 la cartera de una fecha es la suma de las vigentes de sus partes (RF-04). Pendiente: RF-07, que espera un historial de gestiones de todos los canales.
- Depende de: módulo de Ingesta y cartera (la cartera de cada fecha es la suma de sus vigentes, una por parte) y, para RF-07, de la consolidación de historial de gestiones (todos los canales de contactabilidad).

## 3. Métricas y analítica de selección (`backend/app/core/services/seleccion_cartera/`)

- Responsabilidad: calcular en tiempo real los indicadores sobre los productos resultantes de filtros/selección (capital total, cantidad de cuentas, cuentas por segmento, cuota mín/máx) y los indicadores adicionales configurables por el usuario mediante funciones simples (suma, conteo, promedio, mínimo, máximo), actualizándose automáticamente ante cualquier cambio de filtros o selección.
- Cubre: RF-25, RF-26, RF-27, RF-28.
- Estado: **implementado** dentro del mismo caso de uso que la selección, porque las métricas se calculan sobre la misma consulta filtrada: `GET /cartera/metricas` devuelve capital total, cuentas, cuentas por segmento financiero (por el Segmento Financiero calculado de RF-50, desde T-NUC-F1), cuota mínima y máxima, más los indicadores configurables de RF-27. Ver `docs/consulta-cartera.md`. RF-28 lo cumple la pantalla `/cartera`: un solo pedido a `GET /cartera/resumen` por cambio (módulo 10).
- Depende de: módulo de Selección, filtrado y segmentación (opera sobre su resultado en tiempo real). Evitar cálculos complejos que saturen el procesamiento en tiempo real (restricción explícita de RF-27).

## 4. Motor de reglas de mapeo y expresión de campos (`backend/app/core/services/mapeo_campos/`)

- Responsabilidad: núcleo compartido que define, campo por campo, cómo se construye cada valor de un archivo de carga: valores fijos/constantes, concatenación con campos de origen (`[@campo]`), prefijos/sufijos, y parseo/tipado explícito (`fecha` con formato configurable, `numero`, `texto`, `financiero` con separadores configurables).
- Cubre: RF-12 (transversal a las secciones 3 y 4 de `docs/atomics-requirements.md`).
- Estado: **implementado.** Entidades en `app/core/entities/mapeo.py` y motor en `app/core/services/mapeo_campos/` (plantillas con `[@campo]`, tipado de texto, número, fecha y financiero, y generación de filas que junta los errores sin detenerse). Contrato en `docs/mapeo-campos.md`. Las definiciones se guardan y versionan desde `/columnas` (RF-51; T-MTE-B4b, `01e11c5`, y T-MTE-F3, `12f0c89`), y cada plataforma registra sus reglas fijas desde su módulo (RF-72; T-HI-B2, `5a2b50f`): hoy MOWA MES y WhatsMKT.
- **Ampliación hecha (desde 2026-09-29): motor de texto enriquecido y constructor de columnas dinámicas (RF-42 a RF-54).** Extiende este módulo en su lugar, no crea uno paralelo: expresiones con variables y funciones en cadena (`app/core/services/texto_enriquecido/`), columnas con valor por defecto y contenido por segmento, definiciones guardadas y versionadas, y protección contra fórmulas en los exportadores. El segmento calculado desde los días de atraso y su tabla de rangos pasan aquí desde MOWA MES (**B2 hecho**: `entities/segmentacion.py`, `services/segmentacion.py`, y `GeneradorCargas` evalúa cada columna con el motor, con valor por defecto, variantes por segmento y política sin segmento; ver sección 20 del diseño). Diseño en `docs/motor-texto-enriquecido.md`. La fase A del motor de texto, el editor común, está cerrada en Columnas de carga, el speech de MOWA MES y el mensaje de WhatsMKT (`d23a8ce`, 2026-11-05). Lo lleva el módulo herramientas (`docs/modulos/herramientas/README.md`).
- Depende de: nada externo — es un módulo núcleo reutilizado por Generación de cargas digitales y Generación de cargas VoIP. **No debe duplicarse por plataforma.**

## 5. Generación de cargas — plataformas digitales (`backend/app/core/services/generacion_cargas/`)

- Responsabilidad: generar tablas de carga personalizadas desde los productos seleccionados y producir archivos de carga por plataforma en múltiples formatos (XLSX, CSV, JSON, otros), aplicando las reglas de transformación configuradas.
- Cubre: RF-09, RF-10, RF-11, RF-13, RF-14, RF-15 (usa RF-12 vía el módulo de mapeo de campos).
- Estado: **implementada la generación y la exportación.** Caso de uso en `app/core/services/generacion_cargas/`, exportadores XLSX/CSV/JSON en `app/adapters/output/exportadores/` (uno por formato, tras el puerto `exportador_tabla_port.py`) y endpoints en `app/api/archivos_carga.py`, con previsualización antes de descargar. Contrato en `docs/generacion-cargas.md`. Pantallas `/generar-carga` (T-MTE-F5, `f023129`) y `/columnas` (módulo 4). **Primeras plataformas objetivo (decidido): SMS y WhatsApp**, ya implementadas como conectores: MOWA MES (5.1) y WhatsMKT (5.2). Correo electrónico queda para una iteración posterior.
- Depende de: módulo de Selección (productos ya filtrados/seleccionados) y del Motor de reglas de mapeo y expresión de campos.
- Convención: cada plataforma (SMS, WhatsApp, correo, ...) es un adaptador independiente y sustituible; agregar una plataforma nueva no debe requerir modificar las demás (RF-14). La estructura exacta de campos que exigen los proveedores concretos de SMS/WhatsApp elegidos debe levantarse antes de implementar cada adaptador.
- **Reglas transversales de gestiones digitales (RF-37 a RF-41):** los registros de supervisión (lista configurable por campaña, DNIs secuenciales, campos copiados de la primera fila válida, inclusión en el primer archivo y en el seguimiento) viven aquí, en el núcleo compartido de las plataformas digitales, y no dentro de un conector: WhatsApp y correo los reutilizarán igual. Aplican a las campañas de los conectores, no a «Generar carga» (RF-37). Código en `app/core/services/gestiones_digitales/`, con su pantalla `/supervisores`.

### 5.1 Conector SMS — MOWA MES (`mowa_mes`)

- Responsabilidad: primer conector de plataforma SMS. Arma la campaña de MOWA MES a partir de una selección de cartera: speech por días de atraso ajustados, registros de supervisión, exclusiones con motivo, archivos `.xlsx` en el formato de MES divididos por límites, registro de los inputs de la campaña, control del límite mensual, e importación y conciliación del reporte de enviados.
- Cubre: RF-MM-01 a RF-MM-37 de `docs/requerimientos-mowa-mes.md`; aplica RF-37 a RF-41, RF-09 a RF-15 y RF-08.
- Estado: **implementado y con pruebas** (2026-09-21). Backend, contrato y las tres pantallas: `/mowa-mes/campana` (crear y descargar), `/mowa-mes/seguimiento` (cargados, enviados y conciliación) y `/mowa-mes/configuracion` (límite, WhatsApp, supervisores, speech y feriados). Detalle técnico en `docs/mowa-mes.md`; trazabilidad RF por RF y lo que quedó fuera, en `docs/modulos/mowa_mes/historial/coordinador/revision-c2.md`. Los agregados posteriores llegan hasta T-MM-C11 (2026-10-30). Hoy lo lleva `coordinator_mowa_mes`; su estado y su tablero están en `docs/modulos/mowa_mes/`.
- **Inputs:** fecha de corte y selección de cartera (filtros, orden y cantidad, o una selección guardada); inputs de campaña (tipo de carga, descripción, salida, herramientas, programación); lista de supervisores de la campaña; versión de speech; número de WhatsApp de contacto; reporte de enviados descargado de MES.
- **Outputs:** uno o más archivos `.xlsx` de carga (`Hoja1`: `numero`, `mensaje`, `dni`); registro de la campaña con productos cargados, excluidos con motivo y supervisión; cifras de cargados, enviados y conciliación; consumo del límite mensual.
- **Diseño (puertos/adaptadores, RF-30):**

  | Pieza | Ruta | Qué hace |
  |---|---|---|
  | Calendario laboral | `app/core/services/calendario/` | Día gestionable de lunes a sábado, sin feriados de Perú ni días no laborables registrados (RF-70): el siguiente y los próximos N (RF-71); feriados configurables. Transversal, no propio de MOWA |
  | Supervisión digital | `app/core/services/gestiones_digitales/` | RF-37 a RF-41, reutilizable por WhatsApp y correo |
  | Núcleo del conector | `app/core/entities/mowa_mes.py`, `app/core/services/plataformas/mowa_mes/` | Días ajustados y segmento, speech versionado sobre el motor de mapeo (RF-12), exclusiones, división por límites, conciliación |
  | Puertos | `app/core/ports/` | Repositorio de campañas, speech y supervisores; lector del reporte de enviados; escritor del archivo de carga |
  | Archivo de carga | `app/adapters/output/plataformas/mowa_mes/` | `.xlsx` en el formato de MES, reutilizando el exportador XLSX |
  | Reporte de enviados | `app/adapters/input/` | Lectura con `python-calamine` y validación de columnas |
  | Persistencia | `app/adapters/persistence/` + migración Alembic | Campañas, archivos, filas cargadas, speech por versión, supervisores por defecto, feriados, reportes importados. Los `.xlsx` generados se guardan en PostgreSQL, igual que el archivo original de cada sábana, para que la descarga sea reproducible |
  | API | `app/api/mowa_mes.py`, `app/api/mowa_mes_campanas.py`, `app/api/calendario.py`, `app/api/supervisores.py` | Configuración, speech, supervisores, calendario; previsualización y creación de campaña, descarga de archivos con cabeceras `X-Mowa-Mes-*`, importación del reporte, conciliación y límite mensual |
  | Frontend | `frontend/src/pages/mowa-mes/` (`campana`, `seguimiento`, `configuracion`), `src/lib/api-mowa-mes.ts`, `mowa-mes.ts`, `mowa-mes-campana.ts`, `mowa-mes-seguimiento.ts` | Campaña sobre el selector de selección en modo compacto, seguimiento de cargados y enviados con importación del reporte, y configuración de límite, WhatsApp, tarifa, plantilla del nombre de archivo y speech. Los supervisores y el calendario laboral son de todos los conectores y tienen sus propias pantallas, `/supervisores` y `/calendario` (T-MM-C10, L-F7): `src/pages/{supervisores,calendario}.astro`, `src/lib/{api-supervision,supervision,api-calendario,calendario}.ts` |

- Depende de: Selección (módulo 2) y resumen del top n, Selecciones guardadas, Motor de mapeo (módulo 4), exportador XLSX (módulo 5), lector `python-calamine` y contrato OpenAPI (`docs/contrato-api.md`).
- Convención: nada propio de MOWA se filtra al núcleo compartido. Un conector SMS o WhatsApp siguiente agrega su propio paquete bajo `plataformas/` y reutiliza calendario y supervisión (RF-14, RF-31). WhatsMKT, el segundo conector, ya los reutiliza: el cambio de `supervisores.intro` para que deje de nombrar solo a MOWA MES («Los supervisores que se asignan por defecto a cada campaña, en todos los canales.») está especificado en [motor-texto-enriquecido-interfaz.md](motor-texto-enriquecido-interfaz.md) §12.6 y entró con T-HI-F3 (`7d7bdfc`).

### 5.2 Conector WhatsApp — WhatsMKT (`whatsmkt`)

- Responsabilidad: segundo conector y primero de WhatsApp. Arma la campaña de WhatsMKT desde una selección de cartera: las cargas por rango del Segmento Financiero, con el mensaje y sus macros, los adjuntos, la ficha para subirla a la web de WhatsMKT y la fecha de envío según el calendario laboral; después importa el informe de WhatsMKT y lo concilia. No envía mensajes: un operador sube la campaña en la web de WhatsMKT (RF-WM-01).
- Cubre: RF-WM-01 a RF-WM-55 de `docs/requerimientos-whatsmkt.md`; aplica RF-37 a RF-41 y RF-69 a RF-74.
- Estado: **en main hasta la fase A3 del motor**, desde T-WM-B1 (`326fbd5`, 2026-11-02) hasta T-WM-F4 (`d23a8ce`, 2026-11-05), más los cortes T-WM-F7, F8, F11 a F13 y B14 (2026-12-11 a 2026-12-15). Pantallas `/whatsmkt/campana`, `/whatsmkt/seguimiento` y `/whatsmkt/configuracion`. Pendiente:
  - la fase B, las variables de la cartera con sus funciones en el mensaje (RF-WM-45 a RF-WM-52), que arrancó el 2026-12-15 con T-WM-D2 y T-WM-B10;
  - la revisión de cierre con una campaña piloto real (T-WM-C1).
- Reutiliza las piezas comunes sin modificarlas: selección, supervisión, calendario laboral, motor de texto, constructor de columnas (con la plataforma `whatsmkt`, RF-72) y exportador XLSX. Lo lleva `coordinator_whatsmkt`; su estado y su tablero están en `docs/modulos/whatsmkt/`.

## 6. Generación de cargas — VoIP (`backend/cargas/voip/`, TBD)

- Responsabilidad: generar las estructuras de datos requeridas por plataformas de llamadas VoIP, componiendo cargas a partir de múltiples tablas/archivos de origen y adaptando automáticamente cabeceras/campos/formato por plataforma.
- Cubre: RF-16, RF-17, RF-18, RF-19 (usa RF-12 vía el módulo de mapeo de campos).
- Estado: no implementado. **Plataforma objetivo de la primera integración (decidido): Cisvox, de la empresa peruana Kontactus.** Su estructura exacta de cabeceras/campos debe levantarse con el usuario o su documentación antes de implementar el adaptador (RF-18).
- Depende de: módulo de Selección, y del Motor de reglas de mapeo y expresión de campos (RF-17).
- Convención: reglas de generación independientes por plataforma VoIP, igual que en cargas digitales — el adaptador Cisvox no debe condicionar el diseño de futuros adaptadores VoIP.

## 7. Reportería (`backend/reportes/`, TBD)

- Reutiliza: los exportadores de `app/adapters/output/exportadores/` para los formatos de salida (RF-24); son genéricos, reciben cabeceras y filas.
- Responsabilidad: generar reportes de evolución de productos/gestiones, dar seguimiento a atributos (campos variables vs. invariables, campos de interés de la entidad), exponer el historial evolutivo por cuenta, y ofrecer un módulo de reportes configurable desde interfaz gráfica (sin desarrollo) para formatos estándar y solicitudes ocasionales, con definiciones reutilizables.
- Cubre: RF-20, RF-21, RF-22, RF-23, RF-24.
- Estado: no implementado.
- Depende de: múltiples fuentes de datos — sábanas cargadas, reportes descargados de plataformas de contactabilidad (post-envío de cargas digitales), y reportes de gestiones VoIP (manual, progresiva, predictiva). Cada fuente se integra como un adaptador de entrada independiente.

## 8. Capa de datos / persistencia (`backend/app/adapters/persistence/`)

- Responsabilidad: engine/sesiones de SQLAlchemy y modelos/migraciones de PostgreSQL. Debe almacenar la información completa de cada sábana recibida (campos variables e invariables, RF-21) para soportar el historial evolutivo (RF-22).
- Estado: **implementado.** Engine y sesiones en `db.py`; modelos SQLAlchemy en `modelos.py`; un repositorio PostgreSQL por módulo (`repositorio_*_postgres.py`); migraciones Alembic en `backend/migrations/versions/` (26 al 2026-12-15). Cada sábana se guarda completa: el archivo original en `carga_archivo` y las filas en columnas tipadas, con `extras` y `adicionales` en JSONB (RF-21; `docs/sabana-schema.md`, N-9). El respaldo de la base es `backend/scripts/respaldar.py` (T-NUC-R1, `docs/setup.md` §6.2).
- Depende de: motor de BD ya decidido (**PostgreSQL**, ver `docs/architecture.md`) y de la base creada con `backend/scripts/init_db.sql`.

## 9. API (`backend/app/api/`, FastAPI)

- Responsabilidad: exponer los módulos anteriores (cartera, selección, métricas, cargas, reportes) al frontend vía API REST.
- Estado: **implementado (FastAPI).** Un router por módulo en `app/api/`: cargas, cartera y sus movimientos, selecciones, mapeador, archivos de carga, definiciones de columnas, motor de texto, textos guardados, calendario, supervisores, MOWA MES y WhatsMKT, además de `GET /health`. El contrato con el frontend es `contratos/openapi.json`, y una prueba falla si no coincide con la API (`docs/contrato-api.md`). Los endpoints nuevos se agregan módulo por módulo, según `docs/planning.md`.

## 10. Frontend (`frontend/`)

- Responsabilidad: UI para selección/filtrado de productos, configuración de cargas, visualización de métricas en tiempo real, y definición/generación de reportes (RF-34: interfaz intuitiva y clara, priorizando claridad sobre estética).
- Estado: **implementado, con pruebas automáticas.** Trece pantallas Astro estáticas que hablan con la API REST desde el navegador, sin framework de UI ni estado de servidor:
  - el flujo diario: la bienvenida, `/cargas`, `/cartera` y `/generar-carga`;
  - las herramientas reutilizables (RF-74): `/columnas`, `/supervisores` y `/calendario`;
  - tres por cada conector: `/mowa-mes/*` y `/whatsmkt/*`.
- Pruebas: Vitest (`frontend/tests/nucleo/` y `frontend/tests/dom/`) y Playwright (`frontend/e2e/`), las herramientas que recomienda la documentación de Astro. Ver `docs/testing.md` secciones 2, 4 y 7.
- Convenciones propias: ver `frontend/AGENTS.md`.

### Estructura

| Ruta | Para qué |
|---|---|
| `src/pages/index.astro` | Bienvenida. **Única pantalla bloqueada a `100dvh` sin scroll** (regla del brand guide). Diagrama de nodos que dibuja el mecanismo del producto y cifras en vivo leídas de `GET /cargas` |
| `src/pages/cargas.astro` | Consola de cargas. Una fecha de corte a la vez: regla de fechas, versiones del día, resumen e incidencias. Aquí viven los diálogos de V-4, V-6, V-7 y V-8 |
| `src/pages/cartera.astro` | Selección de cartera (Fase 2). El selector a la izquierda; a la derecha el embudo universo → primeros n, métricas lado a lado y segmentación; debajo, los productos de la selección |
| `src/pages/{generar-carga,columnas,supervisores,calendario}.astro`, `src/pages/mowa-mes/`, `src/pages/whatsmkt/` | Generar carga (Fase 3), las herramientas reutilizables y las pantallas de cada conector. Su detalle está en el `README.md` de su módulo en `docs/modulos/` |
| `src/components/SelectorSeleccion.astro` + `src/scripts/selector-seleccion.ts` | Fecha de corte y selección guardada, y en modo `completo` el editor de filtros, orden, cantidad e indicadores con guardar y borrar. **Reutilizable**: la página lo monta y escucha `seleccioncambiada`. El modo `compacto` es para pantallas que consumen una selección sin editarla (campaña de MOWA MES) |
| `src/layouts/Shell.astro` | Cabecera común, **adhesiva** (`position: sticky`, sin JavaScript ni saltos de alto): navegación, pulso de `GET /health`, selector de idioma y de tema, y el script en línea que aplica la apariencia **antes del primer pintado** |
| `src/lib/navegacion.ts` + `src/components/Navegacion.astro` | La navegación superior **como datos**: secciones separadas por `|`, entradas por `·`; una entrada es un enlace del flujo diario o un módulo cuyas rutas se abren en un desplegable. Agregar un módulo o una ruta es editar `NAVEGACION`, no el marcado. El desplegable sigue el patrón de divulgación de WAI-ARIA (botón con `aria-expanded`), se abre con clic, teclado o paso del ratón, y se cierra con Escape, al salir el foco o al tocar fuera |
| `src/lib/api.ts` | Cliente tipado de la API, con los tipos generados del contrato. Distingue `ApiError` (el servidor respondió que no) de `NetworkError` (no se pudo contactar). Exporta `request` y `requestRespuesta` para los clientes de cada módulo (`api-<modulo>.ts`) |
| `src/lib/seleccion.ts` | Sintaxis de la selección (`campo:operador:valor`, `-campo`, `nombre:funcion:campo`) sobre borradores estructurados: lo incompleto no llega a la API |
| `src/lib/descargas.ts` | Descarga binaria compartida: cuerpo, nombre desde `Content-Disposition` y resumen desde cabeceras `X-*` |
| `src/lib/campos.ts` | Etiquetas visibles de los campos de la cartera (`campo.<nombre>`), compartidas por `/cartera`, el editor de texto y el constructor de columnas. Una prueba las compara con el catálogo de campos del backend |
| `src/lib/expresion.ts`, `src/lib/editor-texto.ts`, `src/lib/variantes.ts`, `src/lib/api-texto-enriquecido.ts` | Frontend del motor de texto enriquecido: estado puro del editor de piezas, sus ayudas (búsqueda, nivel de largo, argumentos, problemas anclados a su pieza), variantes por segmento y cliente de catálogo, validación y previsualización (catálogo en caché por contexto). Reglas en `docs/motor-texto-enriquecido-interfaz.md` |
| `src/components/EditorTexto.astro` + `src/scripts/editor-texto.ts`, `src/components/VariantesSegmento.astro` + `src/scripts/variantes-segmento.ts` | El editor de texto compuesto (piezas en línea, panel de funciones, vista previa, errores en su lugar) y el selector de variantes por segmento con un solo editor adentro. **Reutilizables**: la página escucha `expresioncambiada` o `variantescambiadas` y después monta. Usan `src/scripts/selector-variable.ts` y `selector-patron-fecha.ts`, que el constructor de columnas también reutiliza |
| `src/components/MapeadorEncabezados.astro` + `src/scripts/mapeador-encabezados.ts`, `src/lib/mapeador.ts`, `src/lib/api-mapeador.ts` | El mapeador de encabezados (RF-57 a RF-63): relaciona las columnas de un archivo con los campos de un catálogo, con los parecidos a revisar y los problemas en su fila. **Reutilizable**: la página escucha `mapeocambiado` y monta con `montarMapeador(raiz, { analisis, campos, validar })`. Reglas en `docs/mapeador-encabezados-interfaz.md` |
| `src/pruebas/` | Páginas solo para Playwright, para probar un componente compartido antes de que lo use una pantalla. Existen solo con `AUTO_CUSCO_RUTAS_PRUEBA=1` (build en `dist-pruebas/`); `npm run build:produccion` falla si alguna llega a `dist/` |
| `src/lib/i18n.ts` | i18n vanilla es/en por atributos `data-i18n`; ambos diccionarios viajan en el bundle |
| `src/lib/format.ts` | Fechas, números, tamaños y montos; incluye la sugerencia de fecha de corte desde el nombre del archivo (`DD.MM.YYYY`) |
| `src/styles/` | `tokens.css` (única fuente de verdad visual), `base.css`, `ui.css` (vocabulario compartido), `console.css`, `selector.css`, `cartera.css`, `editor-texto.css` y `variantes-segmento.css` |
| `src/components/Icon.astro` | Inserta iconos lucide en línea en tiempo de compilación, sin fuente de iconos ni peticiones extra |

### Decisiones de esta fase

- **Fuente de verdad visual:** `docs/design_ui/brand_guide.json`, sin reinterpretar. Los tokens viven en `src/styles/tokens.css`; **ninguna regla de componente escribe un hex o un px a mano**. El sistema tal como quedó construido —paleta, escalas, reglas con nombre y componentes— está registrado en `/DESIGN.md`, que es descriptivo: documenta lo que hace el código, incluidas las divergencias respecto del brand guide y por qué existen.
- **`console.css` es global, no con ámbito de Astro**, porque la consola construye la regla de fechas, las filas de versión, las cifras y la tabla de incidencias desde el script en tiempo de ejecución, y los estilos con ámbito no alcanzan al DOM que crea el script.
- **Origen de la API:** el navegador habla con un prefijo `/api` del mismo origen, que `astro.config.mjs` redirige a `http://127.0.0.1:8000` en desarrollo (variable `API_ORIGIN`). Así no hacen falta cabeceras CORS y esa sigue siendo la vía recomendada. `PUBLIC_API_URL` permite apuntar a un origen absoluto; en ese caso hay que habilitar CORS en el backend con `CORS_ORIGENES` en `/.env`, que viene vacío —y por tanto apagado— por defecto.
- **Seguimiento del procesamiento:** sondeo de `GET /cargas/{id}` cada 1.2 s hasta que la versión cierra. La ingesta tarda segundos, no milisegundos.
- **C-1 respetada en el código:** en la pregunta de V-4 la opción marcada es siempre *mantener la vigente actual*. El aviso de archivo idéntico (V-6) sale antes de registrar, así que ya no coincide con la pregunta de V-4 (T-NUC-F2).
- **Fuentes autohospedadas** (Inter variable y JetBrains Mono 400/500/700) en `public/fonts/`, precargadas.
- **Los mensajes de incidencia se traducen por código, no por texto.** El backend escribe `detalle` en español; la interfaz resuelve `incidencia.<codigo>` en el diccionario y usa la frase del servidor como respaldo para cualquier código que todavía no conozca. Si se agrega un código nuevo en `backend/app/core/services/ingesta_sabana/`, añade su clave en `src/i18n/es.json` y `en.json`.
- **Selector de archivo propio.** El botón nativo de `<input type="file">` toma su texto del idioma del navegador, no del de la página, así que no se puede traducir. El input real sigue existiendo y siendo enfocable; la etiqueta visible es un `<label for>` traducido, y el recuadro acepta además arrastrar y soltar. Por eso ese campo se valida desde el código y no con `required`: el navegador no puede anclar su globo de validación a un control personalizado.
- **Un solo bloque de reemplazo** (`.standIn`, ahora en `ui.css`) cubre los estados en que una pantalla no tiene de qué hablar: primera ejecución y API inalcanzable en la consola; sin sábanas, fecha sin vigente y selección que no aplica en la cartera. En la consola, la regla de fechas, su leyenda y los paneles se retiran, y al no haber API el botón de subir queda deshabilitado.

Decisiones de la pantalla de selección (Fase 2):

- **Montos como texto hasta la pantalla.** `formatMonto` redondea sobre las cifras con `BigInt` y nunca pasa un importe por `Number()`. Solo la columna "Del universo" divide con números, porque un porcentaje con un decimal no pierde nada que el analista lea.
- **Un pedido por cambio (RF-28).** Espera de 400 ms, el pedido anterior se cancela con `AbortController` y las cifras se atenúan en su sitio mientras llega la respuesta. Una fecha sin vigente (404) muestra "no tiene cartera", distinto de una selección vacía.
- **Lo incompleto no se envía.** Un filtro a medio escribir se marca con borde punteado y queda fuera de la consulta. Las partes que la API rechaza (revisión en vivo con `POST /selecciones/revision`) se marcan en rojo-naranja, y mientras existan **no se calcula nada**: el resultado describiría una selección que nadie escribió.
- **Selecciones compartidas (C-3).** Cualquiera guarda, reemplaza o borra. Cambiar de selección con cambios sin guardar pregunta primero, con "Seguir editando" enfocado; borrar pregunta con "Cancelar" enfocado. Un nombre repetido (409) se marca junto al nombre.
- **Columnas de productos.** Por defecto solo las operativas (pagaré, segmento, días de atraso, saldo de capital, cuota). El analista puede sumar cualquier campo del catálogo, incluidos los personales; la elección vive en `localStorage` de ese navegador.

## Convención para nuevos módulos

Al crear un módulo backend real, actualizar este documento con: ruta definitiva, responsabilidad, requerimientos (RF-xx) que cubre, estado y dependencias — para que cualquier agente (Claude Code, Codex, OpenCode, Hermes) tenga contexto actualizado sin tener que releer todo el código. Un módulo nuevo que agregue una plataforma, formato o tipo de reporte debe poder incorporarse sin modificar los módulos existentes (RF-31); si eso no es posible, revisar el diseño antes de continuar.

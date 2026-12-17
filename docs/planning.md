# Planificación

## Plan de cierre de 2026 (decidido el 2026-12-16)

El dueño pide todo funcional al 31 de diciembre de 2026, sin bajar la calidad, y que las revisiones completas vayan una vez por entrega (`.claude/skills/operacion-multiagente`, sección 2; `docs/control-de-cambios.md`, sección 3). Las cuatro entregas son imprescindibles:

| Días | Entrega | Qué cubre |
|---|---|---|
| 16 al 18 | Integración | PR de T-HI-F22 y T-WM-F5 grupo B; resto de la fase B de WhatsMKT (F6, B15, B16, T-HI-B9, T-HI-F23); Cisvox fuera de `docs/` |
| 17 al 20 | Base común de gestiones | Un historial de gestiones de todos los canales (MOWA MES, WhatsMKT y Konnexia), que destraba RF-07, el buscador de gestiones y los reportes |
| 18 al 24 | Konnexia | Cargas VoIP (RF-16 a RF-19), con su formato confirmado por el dueño con ejemplos y su explicación |
| 19 al 28 | Reportes y seguimiento | RF-20 a RF-24 y el buscador de gestiones, que reutilizan el constructor de columnas y las selecciones guardadas |
| desde el 16 | Estructura de páginas | leader_designer revisa la estructura de todas las pantallas, para que se entiendan mejor |
| 26 al 30 | Pulido | Las tareas de pulido de los módulos y de herramientas, con la revisión de páginas |
| 30 y 31 | Cierre | Revisión completa del dueño |

## Estado actual (2026-12-16)

- [x] Fases 0 y 1 cerradas, con su complemento: mapeador de encabezados, campos adicionales y asignación del día en partes (RF-57 a RF-66 y RF-75 a RF-77)
- [x] Fase 2 hecha salvo RF-07, con el filtro de valores y el orden de los filtros (RF-67 y RF-68)
- [x] Fase 3: motor de texto enriquecido, herramientas compartidas (RF-69 a RF-74) y conector SMS MOWA MES
- [ ] Fase 3: conector de WhatsApp WhatsMKT, en main hasta su fase A; de la fase B, F5 y T-HI-F22 están en el PR #30 y faltan F6, B15, B16, T-HI-B9 y T-HI-F23
- [ ] Fases 4 (VoIP, Konnexia) y 5 (reportes, seguimiento y buscador de gestiones): sin empezar
- [x] Frontend Astro: scaffold, sistema visual sobre `docs/design_ui/brand_guide.json` y las pantallas de las Fases 1 a 3 (`frontend/`)
- [x] Estructura de carpetas de datos (`data/sabanas/`, `data/output/gestiones/`, `data/output/reportes/`)
- [x] `.gitignore` protegiendo datos sensibles
- [x] Requerimientos funcionales detallados y atomizados (`docs/atomics-requirements.md`, RF-01 a RF-77)
- [x] Configuración multiagente (`docs/agents/README.md`, `/AGENTS.md` y `/CLAUDE.md` en la raíz del repo). Desde el 2026-12-10, un coordinator, sus dev y su audit por módulo (`docs/agents/roles.md`, `5c6a28e`)
- [x] Muestras reales de sábanas diarias en `data/sabanas/` (formato `.xlsb`, BPO "IMPULSE") — no versionadas, sirven como insumo para formalizar el esquema (RF-02)
- [x] Esquema de la sábana formalizado en `docs/sabana-schema.md` (cortes 09.09 y 10.09). Confirmados: documentos de identidad (D-1) y moneda PEN como supuesto (S-1); quedan preguntas abiertas en la sección 8
- [x] Motor de base de datos decidido: **PostgreSQL**
- [x] Mecanismo de comunicación frontend-backend decidido: **API REST separada con FastAPI**
- [x] Disparador de procesamiento decidido: **bajo demanda desde el frontend** (sin cron)
- [x] Primeras plataformas objetivo decididas: **SMS y WhatsApp** (digitales) y **Konnexia** (VoIP, desde el 2026-12-16)
- [x] Backend Python: esqueleto real implementado con **uv** — proyecto FastAPI, arquitectura de puertos/adaptadores, `ruff`/`pytest` en verde (ver `backend/`)
- [x] Base de datos PostgreSQL real creada (PostgreSQL 18, base `auto_cusco`, rol `auto_cusco_app`); `GET /health` reporta `database: true`
- [x] Commit inicial del repositorio, publicado en GitHub (`E-specter/auto_cusco`, rama `main`). Desde el 2026-12-11, `main` está protegido: todo cambio entra por PR con el CI en verde (T-ORG-3, `docs/control-de-cambios.md`)
- [x] Respaldo de la base de trabajo con `backend/scripts/respaldar.py` (T-NUC-R1, 2026-12-11; `docs/setup.md` §6.2)

Este roadmap reemplaza la versión anterior (orientada a un modelo genérico de "gestiones de cobranza") y se organiza en base a los requerimientos atómicos de `docs/atomics-requirements.md`, que es ahora la fuente de verdad funcional del proyecto.

## Fase 0 — Fundamentos de arquitectura y entorno (bloqueante)

Decisiones y piezas base de las que dependen todas las fases funcionales siguientes:

- ~~Definir el motor de base de datos~~ — **decidido: PostgreSQL** (ver `docs/architecture.md`).
- ~~Definir el mecanismo de comunicación frontend↔backend~~ — **decidido: API REST separada con FastAPI**.
- ~~Definir el disparador del procesamiento~~ — **decidido: bajo demanda desde el frontend** (el usuario sube la sábana en la UI y dispara la validación/ingesta desde ahí; no hay cron).
- [x] Esqueleto de arquitectura de **puertos/adaptadores con vertical slicing** (RF-30) implementado en `backend/app/` (`core/entities`, `core/ports`, `core/services`, `adapters/input`, `adapters/output`, `adapters/persistence`, `api/`), con un caso de uso de referencia (`health`) de extremo a extremo. Ver `backend/AGENTS.md`.
- [x] Entorno Python gestionado con **uv** (`backend/pyproject.toml`, `backend/uv.lock`, `backend/.venv/`) — no `pip`/`venv` directo.
- [x] `ruff` y `pytest` configurados y en verde (`uv run ruff check .`, `uv run pytest`).
- [x] API FastAPI mínima funcionando: `GET /health` verificado end-to-end (`uv run fastapi dev app/main.py`).
- [x] Crear el rol y la base de datos PostgreSQL reales con `backend/scripts/init_db.sql` y completar `DB_PASSWORD` en `/.env` — hecho; conexión del backend verificada end-to-end.
- [x] Formalizar el esquema exacto de "sábana" a partir de las muestras reales disponibles en `data/sabanas/` (RF-02) — ver `docs/sabana-schema.md`.

**La Fase 0 está cerrada.** El siguiente paso es la Fase 1 (ingesta y cartera). Las preguntas abiertas de la sección 8 de `docs/sabana-schema.md` no bloquean el arranque de la Fase 1, pero sí las reglas que dependen de ellas (significado de `" Días Cierre Mes Anterior"`, campos de interés interno, motivo de salida de productos).

## Fase 1 — Ingesta y cartera (RF-01 – RF-03)

Avance:

- [x] Núcleo de normalización (reglas N-1 a N-6 y N-8 de `docs/sabana-schema.md`) en `backend/app/core/services/ingesta_sabana/`, con tests sintéticos y validado contra los cortes reales.
- [x] Decisiones técnicas: lector `python-calamine` (medido contra `pyxlsb`), migraciones con Alembic, ingesta en segundo plano, cargas de fechas pasadas permitidas.
- [x] Adaptador de entrada que lee el `.xlsb` (hoja `VENCIDA`, configurable) y entrega filas al normalizador: `backend/app/adapters/input/lector_calamine.py`.
- [x] Evaluación del versionado de sábanas por fecha de corte: viable y rentable (~27 MB por versión, operaciones en milisegundos). Diseño en `docs/versionado-sabanas.md`, con C-1 a C-3 confirmados.
- [x] Modelo de persistencia con Alembic según `docs/versionado-sabanas.md`: tablas `carga`, `carga_archivo`, `carga_fila`, `carga_incidencia` y `carga_auditoria` creadas en la base local con la migración inicial. Reglas verificadas en PostgreSQL: una vigente por día, solo versiones terminadas pueden ser vigentes, pagaré único por versión y borrado en cascada con auditoría conservada.
- [x] Caso de uso de guardado: registrar versión, procesarla (normalización y `COPY` en una sola transacción, vigencia automática de la primera versión de cada fecha, pagaré repetido según V-10) y asignar vigente. Probado con repositorio en memoria, con PostgreSQL real y con volumen real sanitizado (45,989 filas procesadas en ~4 s).
- [x] Ejecución en segundo plano y endpoints REST (`backend/app/api/cargas.py`): subir archivo, listar versiones por fecha, consultar estado, ver incidencias, cambiar la vigente y eliminar versión. Verificado de punta a punta contra PostgreSQL.
- [x] Recuperar versiones que queden en `procesando`: al arrancar la aplicación vuelven a la cola.
- [x] Pantallas del frontend (`frontend/src/pages/`): bienvenida sin scroll (`/`) y consola de cargas (`/cargas`) con subida de sábana y fecha de corte sugerida desde el nombre del archivo, seguimiento del procesamiento en segundo plano, resumen de la versión, incidencias filtrables por severidad y paginadas, listado de versiones por fecha, pregunta de versión vigente (V-4, con C-1 respetada) y eliminación con la confirmación de V-8. Construidas sobre `docs/design_ui/brand_guide.json`; ver `docs/modules.md` §10. Verificadas contra el backend real y PostgreSQL con datos sintéticos, a 360x640, 768x1024, 1440x900 y 1920x1080, en tema claro y oscuro y con `prefers-reduced-motion`.

Alcance:

- Carga de sábanas diarias mediante archivos estructurados (incluyendo el formato `.xlsb` ya presente en `data/sabanas/`).
- Validación y normalización automática al cargar: formatos de documento de identidad (DNI, RUC, extranjero, etc.) y de teléfono (9 dígitos, inicia con 9).
- Detección y reporte de inconsistencias/registros inválidos.
- Gestión de cartera: identificación, alta, actualización y omisión de productos en base a las sábanas cargadas.

**La Fase 1 está cerrada.** El siguiente paso es la Fase 2 (selección, segmentación y métricas), que hereda de esta fase el sistema visual de `frontend/src/styles/` y el cliente de API de `frontend/src/lib/api.ts`.

**Complemento de la Fase 1 (2026-10-24 a 2026-12-14), hecho:**

- [x] **Mapeador de encabezados reutilizable** (RF-57 a RF-63). Las sábanas fallaban cuando los encabezados cambiaban de nombre. El mapeador:
  - acepta Excel, ODS, CSV y JSON;
  - muestra cada encabezado con su estado (recordado, coincide, parecido o sin coincidencia);
  - deja elegir el campo de una lista;
  - no deja confirmar con problemas;
  - recuerda lo confirmado por catálogo.

  Es transversal: la sábana es su primer catálogo. Diseño en `docs/mapeador-encabezados.md`; filas T-MAP-* en el tablero archivado (`docs/agents/historial/tasks-hasta-2026-12-10.md`). Lo lleva el módulo herramientas.

  **2026-10-27:** el componente (`171025e`) y `/cargas` en dos pasos (`ed9a847`) están en `main`. Pedidos del usuario al revisarlo: búsqueda dentro de la lista de campos (RF-59 ampliado) y **campos adicionales** creados desde el mapeo, que quedan en el catálogo y se usan en filtros, indicadores, textos y columnas de carga (RF-64 a RF-66). Tablero: T-MAP-F3, T-CA-*, T-SAB-1.

  **Cerrados:** el mapeador, contra RF-57 a RF-63, el 2026-10-27 (T-MAP-C2, `d999698`), y los campos adicionales, contra RF-59 ampliado y RF-64 a RF-66, el 2026-10-28 (T-CA-C2, `e6fd4c7`). T-SAB-1 entró en `74c363f`.
- [x] **Núcleo, decisiones del usuario del 2026-12-11 al 2026-12-14** (filas T-NUC-* en `docs/agents/tasks.md`):
  - el archivo repetido se avisa antes de registrar (V-6; T-NUC-F2, `6ca1bbd`);
  - las entradas y salidas entre cortes (RF-03; T-NUC-F3, `9741222`);
  - las cabeceras agregadas, quitadas y renombradas de cada versión (V-9; T-NUC-F4, `8edf7d2`);
  - el aviso de días de atraso que no cuadran (RF-02; T-NUC-F6, `6dc9275`);
  - **la asignación del día en partes** (RF-75 a RF-77): varias vigentes por fecha, una por parte, y una versión que comparte pagarés con otra parte vigente no puede quedar vigente (T-NUC-F7, `fd8d4a3`, y T-NUC-F8, `0fa3156`). Diseño en `docs/versionado-sabanas.md` §4.6.

  Queda la prueba de estrés con sábanas sintéticas grandes (T-NUC-E1).

## Fase 2 — Selección, segmentación y métricas (RF-04 – RF-08, RF-25 – RF-28)

Se agrupan porque las métricas dependen directamente de la selección/filtrado y deben evolucionar juntas en la UI.

Avance:

- [x] Consulta de cartera en el backend: campos consultables derivados del catálogo de la sábana, filtros multi-criterio validados antes de tocar la base, orden, paginación y "top n" con aviso de insuficiencia (RF-04, RF-05, RF-08). Ver `docs/consulta-cartera.md`.
- [x] Segmentación por atributo con cuentas y capital (RF-06).
- [x] Métricas de la selección: capital total, cuentas, cuentas por segmento financiero (por el Segmento Financiero calculado de RF-50, desde T-NUC-F1), cuota mínima y máxima, más indicadores configurables con suma, conteo, promedio, mínimo y máximo (RF-25 a RF-27).
- [x] Endpoints `GET /cartera`, `/cartera/campos`, `/cartera/metricas` y `/cartera/segmentacion`, probados contra PostgreSQL.
- [x] Métricas del universo filtrado y de los primeros n lado a lado, en un solo llamado (`GET /cartera/resumen`), con el mismo orden y desempate que la lista y el archivo de carga. Pedido por la pantalla de selección.
- [x] Selecciones guardadas y compartidas (filtros, orden, cantidad e indicadores, sin fecha de corte): se rechazan inválidas al guardar y se devuelven marcadas si pierden validez al cargar. Ver `docs/selecciones-guardadas.md`.
- [x] Pantalla de selección, filtros y métricas en el frontend (`/cartera`), con recálculo automático al cambiar la selección (RF-28): un solo pedido a `/cartera/resumen` por cambio, universo y primeros n lado a lado, aviso explícito de insuficiencia, segmentación, lista paginada de productos con columnas elegibles y selecciones guardadas compartidas con revisión en vivo. El selector de fecha y selección es un componente reutilizable (`SelectorSeleccion.astro` + `scripts/selector-seleccion.ts`).
- [x] Filtro de valores y orden de los filtros (RF-67 y RF-68, 2026-10-28): la lista de valores de un campo de texto, con sus cantidades, para incluir o excluir, y los filtros reordenables (T-FV-B1 a F3, `09581df` a `b7abca4`; cierre T-FV-C2, `2737adf`). Ver `docs/filtro-valores-interfaz.md`.
- [ ] **Bloqueado — RF-07, control de gestiones multicanal:** requiere un historial de gestiones de todos los canales. MOWA MES y WhatsMKT ya importan sus reportes por campaña, pero no hay un modelo que los junte, ni fuentes de VoIP o correo. Se retoma cuando haya ese modelo, previsiblemente junto con la Fase 5.

Alcance:

- Selección de productos correspondientes a la asignación del día de gestión.
- Filtros simples y complejos multi-criterio, y segmentación/análisis por atributos.
- Control de gestiones: historial consolidado multicanal (VoIP, SMS, WhatsApp, correo, y canales futuros) y validación de contacto durante el mes actual.
- Selección por cantidad definida ("top n") respetando el ordenamiento vigente, con indicación explícita cuando la cantidad disponible es insuficiente.
- Métricas dinámicas en tiempo real: capital total, cantidad de cuentas, cuentas por segmento financiero, cuota mínima/máxima.
- Indicadores adicionales configurables por el usuario mediante funciones simples (suma, conteo, promedio, mínimo, máximo), con actualización automática al modificar filtros/selección.

## Fase 3 — Generación de cargas para plataformas digitales (RF-09 – RF-15)

Avance:

- [x] Motor de reglas de mapeo y expresión de campos (RF-12), compartido con la Fase 4: plantillas con valores fijos, referencias `[@campo]`, prefijos y concatenación, más tipado explícito de texto, número, fecha con formato configurable y financiero con separadores configurables. Los errores se juntan por fila y campo sin detener la generación. Ver `docs/mapeo-campos.md`.
- [x] Generación de tablas de carga a partir de la selección y exportación a XLSX, CSV y JSON (RF-09, RF-13, RF-15), con previsualización antes de descargar y aviso de selección insuficiente (RF-08). Un adaptador por formato tras un puerto, de modo que incorporar otro no toque el núcleo (RF-14). Ver `docs/generacion-cargas.md`.
- [x] Guardar y editar definiciones de carga desde la interfaz (RF-11, RF-32), dentro del motor de texto enriquecido (RF-51): definiciones guardadas, compartidas y versionadas en `/columnas` (B4b `01e11c5`, F3 `12f0c89`).
- [x] **Motor de texto enriquecido y constructor de columnas dinámicas** (RF-42 a RF-54, 2026-09-29 a 2026-10-19). Capacidad transversal que amplía RF-12: textos con variables y funciones, columnas con contenido por segmento (por defecto, el segmento financiero calculado desde los días de atraso), definiciones versionadas y protección contra fórmulas en la exportación. Primer consumidor: el speech de MOWA MES, migrado en fases: M1 (motor por dentro con prueba de oro, `527b0e9`) y M2 (speech v2 por segmento, `ee328b0` y `ba9de60`) hechas. Diseño en `docs/motor-texto-enriquecido.md`; filas T-MTE-* en el tablero archivado (`docs/agents/historial/tasks-hasta-2026-12-10.md`); revisión integral en `docs/modulos/herramientas/historial/coordinador/revision-c2.md` (`14de562`).
- [x] **Decisiones del usuario del 2026-10-19 y 2026-10-20** (motor §14): días de atraso ajustados a una fecha de envío elegible en todas las cargas (RF-55), renombrar una definición guardada (RF-56), `mensaje` de MOWA MES forzado a GSM-7 con transliteración y espacios especiales a un espacio (RF-MM-27) y fase M3, retirar ya el editor de dos partes (RF-MM-17). La tabla de rangos por defecto queda la de MOWA MES (RF-50), sin cambio de código. **Hecho (2026-10-24).** Motor: T-MTE-C3 (`docs/modulos/herramientas/historial/coordinador/revision-c3.md`), con B13 a B16 y F6 a F8 (`3cdb54f` a `19adb4c`). MOWA MES: T-MM-C4 (`docs/modulos/mowa_mes/historial/coordinador/revision-c4.md`), con T-MM-B9 (`8894874` y `0de6f47`) y T-MM-F7 (`97ebfe0`). Costo aceptado: la campaña tarda unos 10 µs más por mensaje (+9 a 11 % con 46 000 filas). El 2026-10-26 el usuario cerró los dos abiertos: el supuesto S-MM-9 se resuelve transliterando también los extendidos de GSM-7 (T-MTE-B19, `18b8b36`, y T-MM-F8, `ed55921`, hechos el 2026-10-27), y el perfil para recuperar ese tiempo no se hace (medio segundo por campaña no justifica código nuevo).
- [x] Pantalla de generación en el frontend, sobre los endpoints de `/archivos-carga`: `/generar-carga` (F5 `f023129`, con B12 `ad56a11`), tercer paso de «Flujo diario» (`e2e0084`).
- [x] Requerimientos generales de gestiones digitales: registros de supervisión (RF-37 a RF-41, 2026-09-13).
- [x] Requerimientos del primer conector SMS, **MOWA MES** (`mowa_mes`): formato de carga y de reporte confirmados con ejemplos, speech por días de atraso ajustados, límites y conciliación. Ver `docs/requerimientos-mowa-mes.md`.
- [x] **Conector SMS MOWA MES implementado** (2026-09-21), backend y frontend con sus pruebas. Cubre RF-MM-01 a RF-MM-22 y RF-37 a RF-41: campaña desde una selección de cartera, speech versionado por días de atraso ajustados, supervisión, exclusiones con motivo, archivos `.xlsx` divididos por límites reales, límite mensual, importación del reporte de enviados y conciliación. Pantallas `/mowa-mes/campana`, `/mowa-mes/seguimiento` y `/mowa-mes/configuracion`. Detalle técnico en `docs/mowa-mes.md`; revisión final en `docs/modulos/mowa_mes/historial/coordinador/revision-c2.md`. Commits: `7849ef0`, `25eab2f`, `082308c`, `f86308b`, `265ffca`, `ed08875`, `e15b075`, `df53a6d` y `0a6ba5d`.
  - Agregados del 2026-09-28, hechos: tarifa y costo en soles, estimado y real (RF-MM-23 y RF-MM-24); plantilla del nombre de los archivos (RF-MM-25); muestra y exclusiones paginadas en la previsualización (RF-MM-26). Commits `1ada767`, `aed0af5` y `e73d76e`; revisión en `docs/modulos/mowa_mes/historial/coordinador/revision-c3.md`.
  - Limpieza de duplicados del 2026-10-29, hecha (T-MM-C10, `616cd80` a `fff021d`): lo copiado de MOWA MES pasó a lo común (lector del reporte sobre el lector general con los formatos de la sábana, división de archivos, helpers de backend y frontend, paginador, tablas y estructura de página), y supervisores y calendario laboral salieron a pantallas propias. Revisión en `docs/modulos/mowa_mes/historial/coordinador/revision-c10.md`.
  - Agregados del 2026-10-30, hechos (T-MM-C11, `154afee` a `1bcf2d8`, y M-F8 en `8873614` y `2583ee2`): campañas descartadas con restaurar y eliminar (RF-MM-31 y RF-MM-32), solo speech v2 con la v1 migrada en su lugar (RF-MM-17), renombrar, deshabilitar y eliminar versiones (RF-MM-28 a RF-MM-30), pendientes de reporte, «Para subir a MES», «Editar en Cartera» e iconografía (RF-MM-33, RF-MM-35, RF-MM-09 y RF-MM-36). RF-MM-34 (el id de MES se llama «ID campaña», como en MES) se cerró el 2026-11-02 con el dato del usuario (S-MM-10). Revisión en `docs/modulos/mowa_mes/historial/coordinador/revision-c11.md`.
  - Sigue abierto el supuesto S-MM-1 de `docs/requerimientos-mowa-mes.md` §8 (no hay API de MES); S-MM-4 (feriados de ley por regla, los demás registrados a mano) se cerró el 2026-10-26, y S-MM-3 (descripción de hasta 100, de una sola línea), el 2026-10-27. S-MM-2, S-MM-5 y S-MM-6 se confirmaron el 2026-09-21. Fuera de alcance por el entorno o por el proyecto: lector de pantalla real, regresión visual, cobertura, pruebas basadas en propiedades y análisis estático de seguridad.
- [x] **Herramientas compartidas del plan WhatsMKT v2** (2026-11-02 a 2026-11-05), en la sección «Herramientas» del menú (RF-74; T-HI-F2a, `f72b846`), a la que cada canal va y vuelve (T-HI-F3, `7d7bdfc`):
  - textos guardados y versionados por contexto (RF-69; T-HI-B4, `c4bf5a4`, y T-HI-F2b, `04771e5`);
  - el calendario laboral común: día gestionable de lunes a sábado para todos los canales, y los próximos N días gestionables (RF-70 y RF-71; T-HI-B5, `faa2df0`). Su pantalla, `/calendario`, salió de MOWA MES en T-MM-C10 (`46af2e7`);
  - definiciones de columnas con plataforma y celda de texto en XLSX (RF-72 y RF-73; T-HI-B2, `5a2b50f`, y T-HI-B3, `a18dbb7`).
- [ ] **Conector de WhatsApp WhatsMKT** (`whatsmkt`), en curso. Requerimientos en `docs/requerimientos-whatsmkt.md` (RF-WM-01 a RF-WM-55); estado en `docs/modulos/whatsmkt/README.md`. Reutiliza calendario, supervisión, motor de texto y constructor de columnas; lo propio de WhatsMKT entra como un adaptador nuevo.
  - Hecho del 2026-11-02 al 2026-11-05: configuración, archivo de contactos, mensaje, adjuntos, campaña con su ficha y su programación, informe y conciliación, y el mensaje con el editor común (fase A3 del motor). Va de T-WM-B1 (`326fbd5`) a T-WM-F4 (`d23a8ce`).
  - Hecho del 2026-12-11 al 2026-12-14: los errores de la foto (T-WM-F7, `70931bc`), ir y volver a la configuración (T-WM-F8, `56a3d5e`), los seis rangos del Segmento Financiero (T-WM-F11, `fa72fe4`), solo las macros del mensaje en cada archivo (T-WM-F12, `cd4d769`) y el lote como una campaña (T-WM-F13, `435f1a3`).
  - En curso desde el 2026-12-15: la fase B, las variables de la cartera con sus funciones en el mensaje (RF-WM-45 a RF-WM-52; T-WM-D2 y T-WM-B10).
  - Pendiente: la revisión de cierre con una campaña piloto real (T-WM-C1).

- Generación de tablas de carga personalizadas a partir de los productos seleccionados.
- Adaptadores independientes por plataforma. **Primeras plataformas objetivo: SMS y WhatsApp** (decidido); correo electrónico queda para una iteración posterior, y futuras plataformas se incorporan bajo el mismo patrón de adaptador (RF-14).
- Motor de reglas de mapeo y expresión de campos (RF-12) — **compartido con la Fase 4 (VoIP)**: valores fijos, concatenación con campos de origen (`[@campo]`), prefijos/sufijos, y parseo/tipado explícito (`fecha` con formato configurable, `numero`, `texto`, `financiero` con separadores configurables).
- Exportación multi-formato: XLSX, CSV, JSON y otros formatos incorporables.
- Arquitectura modular y extensible para incorporar plataformas/formatos/reglas sin tocar el núcleo (RF-14).
- La generación de cargas queda disponible inmediatamente después de completar selección y filtrado (RF-15).

## Fase 4 — Cargas para plataformas VoIP (RF-16 – RF-19)

- Generación de estructuras de datos requeridas por plataformas de llamadas VoIP. **Plataforma objetivo de la primera integración: Konnexia** (decidido el 2026-12-16); su estructura exacta de cabeceras/campos debe levantarse con el usuario o su documentación antes de implementar el adaptador (RF-18).
- Composición de cargas a partir de múltiples tablas/archivos de origen, reutilizando el motor de mapeo de campos de la Fase 3 (RF-12).
- Adaptación automática a cabeceras, campos y formatos específicos de cada plataforma VoIP.
- Reglas de generación independientes por plataforma, para mantenibilidad y evolución aislada.

## Fase 5 — Reportes y trazabilidad (RF-20 – RF-24)

- Reportes sobre la evolución de productos y sus gestiones.
- Seguimiento de atributos con clasificación de campos variables/invariables (análisis de evolución solo sobre variables; se almacena la información completa en ambos casos) y marcado de campos de interés interno de la entidad.
- Historial evolutivo por cuenta/producto de los campos variables a lo largo de las sucesivas sábanas.
- Control de presencia: identificar si un producto/registro/atributo aparece o no en las distintas sábanas y procesos.
- Módulo de reportes configurable desde interfaz gráfica (sin desarrollo), para formatos estándar y solicitudes ocasionales, con definiciones reutilizables y guardables.
- Soporte de múltiples fuentes de datos: sábanas cargadas, reportes descargados de plataformas de contactabilidad (SMS, WhatsApp, correo) y reportes de gestiones VoIP (manual, progresiva, predictiva).
- **Buscador de gestiones** (pedido del dueño del 2026-12-16): buscar las gestiones de un producto o de un cliente en todos los canales. Sus requerimientos se escriben en `atomics-requirements.md` con el dueño, sobre la base común de gestiones, que comparte con RF-07.

## Fase 6 — Integración frontend y experiencia de usuario (RF-34, transversal)

- Definir el mecanismo de comunicación frontend-backend (ver Fase 0).
- Construir las pantallas Astro necesarias para cada fase funcional: selección/filtrado (Fase 2), configuración de cargas (Fases 3-4), métricas (Fase 2), reportes (Fase 5).
- Priorizar en todo momento la claridad de la interfaz sobre el criterio estético.

## Fase 7 — Endurecimiento y evolución continua (RF-29, RF-31 – RF-33, transversal)

- Revisar la extensibilidad real del sistema tras incorporar las primeras plataformas/formatos/reportes concretos (RF-31, RF-33).
- Priorizar configuración sobre valores rígidos en código a medida que se detecten reglas nuevas (RF-32).
- Auditoría/trazabilidad, si aplica según necesidades del negocio.
- Pruebas de carga según volumen real de sábanas y cargas.

## Documentación y entorno de trabajo con agentes de IA (RF-35, RF-36)

Ya satisfecho como práctica continua, no como fase cerrada:

- `docs/` se mantiene como repositorio central de documentación técnica (especificaciones, arquitectura, módulos, reglas de negocio).
- `docs/agents/` se mantiene como espacio de trabajo compartido para agentes de IA de distintos proveedores (ver `docs/agents/README.md`).
- Cada fase completada o con cambio de alcance debe reflejarse en este documento y, si corresponde, en `docs/modules.md` y `docs/architecture.md`.
- `docs/testing.md` define el protocolo de pruebas y de corrección de errores por módulo. `backend/scripts/verificar.ps1` corre la verificación local y `.github/workflows/backend.yml` la repite en cada subida.

## Notas

- Al cerrar una fase se corta una versión: `docs/control-de-cambios.md`, sección 4.
- `docs/atomics-requirements.md` es la fuente de verdad funcional (RF-01 a RF-77); este documento traduce esos requerimientos en fases de ejecución.
- Las Fases 3 y 4 comparten el motor de reglas de mapeo/expresión de campos (RF-12) — debe diseñarse una sola vez y reutilizarse, no duplicarse por plataforma.
- Motor de BD (PostgreSQL) y comunicación frontend-backend (API REST) ya están decididos (ver Fase 0). Las estructuras de MOWA MES (SMS) y WhatsMKT (WhatsApp) ya se confirmaron con ejemplos; lo que sigue pendiente para la Fase 4 es la estructura exacta de la carga y del reporte de Konnexia.
- No iniciar implementación de un módulo con reglas de negocio de plataforma (p. ej. estructura exacta de Konnexia o de un proveedor SMS/WhatsApp concreto) asumidas sin confirmar — levantar con el usuario o su documentación si `docs/atomics-requirements.md` no las detalla.

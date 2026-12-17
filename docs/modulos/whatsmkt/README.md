# Módulo whatsmkt

Es el conector de campañas de WhatsApp por WhatsMKT. Cubre la configuración, los mensajes, las campañas con sus archivos y adjuntos, la programación y el seguimiento con su informe.

## Dónde está

- **Backend:**
  - `backend/app/core/services/plataformas/whatsmkt/`;
  - `backend/app/adapters/output/plataformas/whatsmkt/`;
  - `backend/app/api/whatsmkt*.py`: configuración, adjuntos, campañas, programación y seguimiento.
- **Frontend:**
  - `frontend/src/pages/whatsmkt/`;
  - `frontend/src/lib/api-whatsmkt.ts`;
  - las specs `frontend/e2e/whatsmkt-*.spec.ts`, con sus APIs falsas `api-falsa-whatsmkt*.ts`.
- **Documentos:**
  - [requerimientos-whatsmkt.md](../../requerimientos-whatsmkt.md), que tiene los RF-WM;
  - [whatsmkt-interfaz.md](../../whatsmkt-interfaz.md);
  - [plan.md](plan.md), [tareas.md](tareas.md) y el [historial/](historial/).
  - Las tareas hechas están en el [tablero archivado](../../agents/historial/tasks-hasta-2026-12-10.md), en las filas `T-WM`.
- **Datos reales:** los ejemplos de `data/whatsmkt/` solo se leen por su estructura y con conteos.

## Dónde quedó (2026-12-13)

- **En main hasta la fase A3 del motor:** el mensaje ya usa el editor común en el contexto `whatsmkt.mensaje`, sin funciones (T-WM-B9, B9b y F4; el último commit es `d23a8ce`).
- **La fase B** (RF-WM-45 a 52) suma al mensaje las variables de la cartera con sus funciones. Insertar una variable crea una columna macro o reusa una idéntica. Las reglas:
  - una columna existente nunca se modifica;
  - hay un tope de 5 macros por mensaje;
  - el guardado es conjunto: primero la definición y después el mensaje, con reintento ante el 409.
- **El plan de la fase B** está en el §6 de [plan.md](plan.md).
- **Auditoría de completitud:** las 24 filas hechas tienen su commit. Quedan dos pedidos a medias: ir y volver a la configuración (T-WM-F8, con su regla ya escrita en el §5 de la interfaz) y la lista con tope de 500 campañas (T-WM-B12).
- **T-WM-F7 (2026-12-10):** el error del texto de la foto con medidas incorrectas está corregido en la rama `fix-wm-f7`. `textoDeErrorAdjunto` llena `ancho` y `alto`, y si falta un parámetro muestra el `detail` del servidor. Las specs del audit cubren los errores de la foto y de `adjunto_peso`. Corte: [cortes/T-WM-F7.md](cortes/T-WM-F7.md); las tareas cerradas desde hoy están en [historial/tareas-hechas.md](historial/tareas-hechas.md).
- **T-WM-F8 (2026-12-11):** ir y volver a la configuración desde la campaña, en la rama `feat-wm-f8`. «Editar en la configuración» va en cada fila de mensajes y junto al `select` global; la configuración acepta `?volver=` con su aviso y la confirmación de descartar, y `?ir=` lleva al segmento, a los mensajes globales o al WhatsApp. Corte: [cortes/T-WM-F8.md](cortes/T-WM-F8.md). La carrera al montar los mensajes (T-WM-F9) y el viaje encadenado (T-WM-F10) se cerraron en T-WM-F14.
- **T-WM-F11 (2026-12-13):** los segmentos de WhatsMKT son los 6 rangos del Segmento Financiero, en la rama `feat-wm-f11`. Ya no hay tabla propia de límites: los rangos salen de `TABLA_RANGOS_POR_DEFECTO`, y `whatsmkt_segmento` guarda solo el mensaje de cada rango. Más de 120 días ajustados se excluye con `sin_dias_atraso`, y un lote tiene hasta 6 campañas. La migración `f6a2c9e4b138`:
  - renombra las 3 claves;
  - copia el mensaje de 9 a 30 días a 31 a 60, 61 a 90 y 91 a 120, con « (2)» si el nombre se repite;
  - al bajar, no borra textos.

  Las campañas viejas conservan su clave y su etiqueta. Corte: [cortes/T-WM-F11.md](cortes/T-WM-F11.md).

- **T-WM-F12 (2026-12-13):** el archivo de cada campaña lleva `número` y solo las macros que usa su mensaje, en el orden de la definición y numeradas sin saltos, y la campaña guarda su mensaje renumerado igual (RF-WM-53). Está en la rama `feat-wm-f12`.
  - `macro_vacia` cuenta solo las macros que usa el mensaje, y sale después de `sin_dias_atraso`.
  - La migración `a8c3e7f1d052` suma `whatsmkt_campana.macros_renumeradas`, en falso para las campañas viejas. La previsualización, la ficha y el detalle llevan el aviso `whatsmkt.macros.renumeradas`.
  - El aviso de más de 5 macros pasa a la previsualización de cada campaña.

  Corte: [cortes/T-WM-F12.md](cortes/T-WM-F12.md).

- **T-WM-F13 (2026-12-14):** el lote es una campaña. Los supervisores van una sola vez, en el primer archivo del lote, y los segmentos con el mismo texto salen en una sola carga, que registra todos sus segmentos (RF-WM-54). La migración `c4e8a1d7f362` pasa `whatsmkt_campana.segmento` y `segmento_etiqueta` a `segmentos` (`jsonb`) y suma `whatsmkt_exclusion.segmento`. En todas las pantallas, la campaña es el lote y cada archivo es una carga (RF-WM-55); la API, los códigos y la base siguen con `campana` y `lote`. OK del dueño el 2026-12-14; su PR va encima del de T-WM-F12. Corte: [cortes/T-WM-F13.md](cortes/T-WM-F13.md).

- **T-WM-B14 (2026-12-14):** la prueba de la migración de rangos (`test_whatsmkt_rangos_migracion.py`) deja `auto_cusco_test` en `head` y no en `f6a2c9e4b138`. Solo cambia la prueba; OK del dueño el 2026-12-15. Corte: [cortes/T-WM-B14.md](cortes/T-WM-B14.md).

- **T-WM-B10 (2026-12-15):** el núcleo de la fase B, en la rama `feat-wm-b10`.
  - `resolver_macros` (en `plataformas/whatsmkt/macros.py`) convierte la expresión del editor en el texto plano con `[$MACROn$]`, y agrega al final de la definición las columnas que faltan o reusa la idéntica de menor número. Nunca modifica una columna.
  - El guardado de un mensaje rechaza más de 5 macros distintas con `demasiadas_macros` `{n, maximo}`.
  - El contexto del editor sigue sin funciones: se prenden con B11 o F5.

  Corte: [cortes/T-WM-B10.md](cortes/T-WM-B10.md).
- **Datos para T-WM-B11, de T-WM-D2 (§17 de la interfaz):**
  - el 409 no reintenta solo: vuelve a pedir el resumen y el usuario confirma otra vez (§17.7);
  - claves propuestas: `whatsmkt.codigo.definicion_desactualizada` y `whatsmkt.guardado.*`;
  - la etiqueta de la columna nueva es el nombre accesible de la píldora, sin comillas (§17.4). La arma el frontend, y B11 la pasa por `etiquetar`;
  - la columna nueva va sin valor por defecto: el dueño lo confirmó el 2026-12-15 (D2-2).
- **T-WM-B11 (2026-12-15):** el resumen y el guardado conjunto del mensaje, en la rama `feat-wm-b11-f5` (sale de `feat-wm-b10`). `POST /whatsmkt/mensajes/resumen-guardado` no escribe; `POST /whatsmkt/mensajes[/{texto_id}]/guardar-con-columnas` guarda la definición y después el mensaje, dentro de un `pg_advisory_xact_lock`, y responde 409 `definicion_desactualizada` si la definición por defecto o su versión no son las del resumen. El contexto del editor ya tiene funciones y las variables de la cartera, y la previsualización da `demasiadas_macros`. Límite conocido: un guardado del constructor entre la comprobación y la escritura no se detecta, hasta que herramientas sume `version_base` a `agregar_version`. F5 sigue en la misma rama. Corte: [cortes/T-WM-B11.md](cortes/T-WM-B11.md).
- **T-WM-F5, grupo A (2026-12-15):** el editor del mensaje con funciones, en la rama `feat-wm-b11-f5`, encima de B11.
  - Abre cada `[$MACROn$]` reusable como la píldora de su variable con sus funciones.
  - Con columnas pendientes, «Guardar» pide el resumen y lo muestra en un diálogo antes de `guardar-con-columnas`. Cubre el 409 con definición y sin ella, `soloDefinicion`, `definicion_invalida` (`whatsmkt.guardado.definicionInvalida`) y el error de red.
  - La lógica de números por aparición, el tope, el reuso y los avisos está en `lib/whatsmkt-mensaje-macros.ts`.
  - En la campaña, más de 5 macros es el error `demasiadas_macros`, y se retira `previa.cincoMacros`.

  Corte: [cortes/T-WM-F5.md](cortes/T-WM-F5.md).
- **T-WM-F5, grupo B (2026-12-15):** las macros dibujadas en el editor, en la rama `feat-hi-f22-wm-f5b`, con los ganchos de T-HI-F22 y en el mismo PR.
  - Cada píldora lleva su número en el archivo (M1…), el panel dice su columna en la definición, y una línea avisa qué pasará al guardar.
  - Dos contadores: el de macros, con tope de 5, y el de caracteres, que mide el texto como se va a guardar.
  - Una columna se reusa solo si coincide también la marca `obligatoria`, como en el backend.
  - La vista previa nombra las columnas pendientes entre paréntesis, y los tres enlaces a Columnas de carga piden confirmar si hay cambios sin guardar.

  OK del dueño el 2026-12-16. Corte: [cortes/T-WM-F5.md](cortes/T-WM-F5.md).
- **Decisiones del dueño del 2026-12-15:** las macros del archivo van por orden de aparición en el mensaje (RF-WM-53, tarea B15), y el constructor no deja borrar ni mover una macro en uso (RF-WM-56, tarea B16).

- **T-WM-B15 (2026-12-16):** las macros del archivo de cada campaña van por orden de aparición en el mensaje, y `macros_renumeradas` es verdadero también si solo cambia el orden (RF-WM-53). Suma el backend de F6: `GET /whatsmkt/mensajes/uso-macros` (`uso_macros.py`) dice qué mensajes usan cada número de macro, en su versión vigente, habilitados o no. Rama `feat-wm-b15`, sobre `entrega-integracion`. B16 espera un punto de extensión del constructor de herramientas. Corte: [cortes/T-WM-B15.md](cortes/T-WM-B15.md).

- **T-WM-F6 (2026-12-16):** la configuración muestra, en el panel de la definición por defecto, el bloque «Macros de …»: cada macro de la definición guardada con los mensajes que la usan (`GET /whatsmkt/mensajes/uso-macros`), el deshabilitado marcado y `uso.ninguno`. Se relee al guardar, habilitar o deshabilitar un mensaje y al guardar la definición. Sin definición por defecto, la píldora conserva el nombre que la página ya leyó. En la rama `feat-wm-f6`. Corte: [cortes/T-WM-F6.md](cortes/T-WM-F6.md).

- **T-WM-B16 (2026-12-16):** el constructor no deja borrar ni mover una columna si cambia el número de una macro en uso (RF-WM-56), con el gancho `revisar_cambio` de T-HI-B10 y `macros_en_uso.py`. En la rama `feat-wm-b16`.
  - El orden de los bloqueos es el candado del guardado conjunto, la fila de la definición y la fila del texto. El revisor solo lee los textos y nunca toma el candado.
  - El guardado conjunto manda `version_base`: ya no queda el límite que anotaba T-WM-B11, salvo cuando solo reusa columnas.
  - Una columna sin `origen` («Guardar los míos» tras un 409 y «Usar como base») se reconoce por su contenido, y solo si no alcanza, por su nombre y su posición.

  Corte: [cortes/T-WM-B16.md](cortes/T-WM-B16.md).

- **T-WM-B17 (2026-12-17):** WhatsMKT lee el WhatsApp de contacto de Herramientas › Datos de contacto (`RepositorioContactoPort`, `GET /contacto`).
  - La configuración ya no tiene el campo. Si falta el número y un mensaje habilitado lleva el enlace, el bloque «Mensaje de cada segmento» lo avisa.
  - La migración `d4f8b1e6a273` quita la columna, y se detiene sin cambiar nada si su número no es el compartido.
  - `whatsmkt_campana.whatsapp_contacto` sigue: una campaña creada conserva su número.
  - Si falla `GET /contacto` al abrir la configuración, sale el diálogo de error y no se pinta nada a medias, como en MOWA MES.

  Corte: [cortes/T-WM-B17.md](cortes/T-WM-B17.md).
- **T-WM-F14, con F10 y F9 (2026-12-17):** en la configuración, nadie pierde cambios ni el camino de vuelta. En la rama `feat-wm-f14`.
  - Recargar, cerrar la pestaña o usar la barra pregunta con `beforeunload`. Los enlaces propios, también los del aviso de herramientas y «Datos de contacto», preguntan con el diálogo de siempre. La marca `saliendo` evita la segunda pregunta, y `pageshow` la quita.
  - `vueltaDeConfiguracion()` (`scripts/whatsmkt-vuelta.ts`) es el `volver` de todos esos enlaces: la ruta de la configuración con su consulta, sin `definicion` ni `version`.
  - El montaje de los mensajes no cambia el texto si el analista ya lo editó. Queda un límite, en T-WM-F16.

  Corte: [cortes/T-WM-F14.md](cortes/T-WM-F14.md).
- **W-1, con T-WM-B18 y T-WM-P1 (2026-12-17):** la campaña en el patrón común de los canales y con su propio WhatsApp. En la rama `feat-wm-w1`.
  - `POST /whatsmkt/campanas/previsualizacion` y `POST /whatsmkt/campanas` aceptan `whatsapp`; sin él vale el de Datos de contacto, y la campaña congela el que usó.
  - El bloque del número es compartido: `WhatsappCampana.astro` y `scripts/whatsapp-campana.ts`, con las reglas en `lib/contacto.ts`. El corte dice cómo lo adopta otro canal.
  - «Antes de crear» solo informa; lo que impide crear sigue siendo la lista de problemas. Sus filas salen de `requisitosDeCampana` (`lib/whatsmkt-campana.ts`).

  Corte: [cortes/W-1.md](cortes/W-1.md).

## Qué sigue

La fase B queda completa, y la cierra C1. Detalle en [tareas.md](tareas.md).

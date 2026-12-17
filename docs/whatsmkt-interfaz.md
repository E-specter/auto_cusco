# WhatsMKT: reglas de interfaz

Reglas vinculantes para las tres pantallas de WhatsMKT: `/whatsmkt/campana`, `/whatsmkt/seguimiento` y `/whatsmkt/configuracion`. Las construyen T-WM-F1, F2 y F3, y `designer` las aprueba con capturas.

Complementan [requerimientos-whatsmkt.md](requerimientos-whatsmkt.md) (RF-WM-01 a RF-WM-44) y la sección 5 del plan WhatsMKT v2. Reutilizan las reglas ya escritas, sin repetirlas:

- el constructor con plataforma, la etiqueta y los textos guardados: [motor-texto-enriquecido-interfaz.md](motor-texto-enriquecido-interfaz.md) §11;
- el criterio de iconos, los estados, las confirmaciones, «Para subir a MES», descartadas, pendientes y «Editar en Cartera»: [mowa-mes-interfaz.md](mowa-mes-interfaz.md);
- la estructura de página (`.page`), el paginador y las tablas apilables: `ui.css`.

Donde una regla depende de una duda abierta (DU-WM-1 a DU-WM-11), se aplica la regla provisional del documento de requerimientos y se dice en su lugar (§12).

Responsable: `designer`. Un cambio a estas reglas se acuerda con `designer` antes de escribirlo.

---

## 0. Estructura (T-UX-1, 2026-12-16)

El orden completo de las tres pantallas. Manda sobre el orden de las secciones que siguen; el contenido de cada panel sigue en su sección. Viene de la propuesta T-UX-1 ([design_ui/T-UX-1-propuesta.md](design_ui/T-UX-1-propuesta.md) §5.10 y §5.11).

Lo común a todos los canales está en [interfaz-comun.md](interfaz-comun.md) §4: los pasos de la campaña (§4.2), el seguimiento (§4.3) y la configuración (§4.4). Aquí va solo lo propio de WhatsMKT.

### 0.1 Campaña (`/whatsmkt/campana`)

Sigue los pasos de `interfaz-comun.md` §4.2. Frente a §3.1 cambia una cosa: se suma el panel **Supervisión** (WC-1), y «Antes de crear» se suma a la Base.

1. **Encabezado de página** (`interfaz-comun.md` §3.1), con la etiqueta «Canales · WhatsMKT».
2. **Error de crear,** arriba, en `role="alert"`. Ya es así hoy.
3. **Base** (§3.2):
   - Contiene `SelectorSeleccion` en modo compacto (`interfaz-comun.md` §3.7) y «Antes de crear» (§3.5).
   - **Los requisitos de WhatsMKT:**
     - una selección guardada;
     - al menos un supervisor por defecto;
     - una definición de archivo (la de la campaña o la de la configuración);
     - un mensaje para cada segmento que entra, o el mensaje global;
     - el WhatsApp de contacto, si algún mensaje usa `[whatsapp]`: el de Datos de contacto o el de la campaña (D-2, `interfaz-comun.md` §4.2.1).   - **Sin selección,** el aviso `whatsmkt.campana.sinSeleccion` es neutro (`interfaz-comun.md` §3.4) y no rojo (WC-3).
4. **Archivo de carga** (§3.3).
5. **Mensaje** (§3.4). Si algún mensaje usa `[whatsapp]`, lleva al final el WhatsApp de la campaña, con el bloque común de `interfaz-comun.md` §4.2.1 (D-2).
6. **Programación** (§3.5).
7. **Envío** (§3.6). Es el paso «Opciones de la plataforma» del patrón, con su nombre propio.
8. **Supervisión** (nuevo, WC-1): el bloque común de `interfaz-comun.md` §4.2. Lleva una línea con los supervisores que van («Van los 3 supervisores por defecto») y «Editar en Supervisores», que vuelve (§3.8). En WhatsMKT no se personalizan por campaña (§1, principio 5). La línea de supervisión de la previsualización se queda.
9. **Nombre de la campaña** (§3.7).
10. **Previsualización** (§3.8). Ya sigue el orden común:
    1. resumen;
    2. «Así lo verá el cliente»;
    3. muestra;
    4. exclusiones;
    5. fuera de la campaña.

    «Crear» (§3.9) pasa a la barra de acción fija (`interfaz-comun.md` §3.3), con el motivo como hint, como hoy.
11. **«Para subir a WhatsMKT»** (§3.10). Reemplaza a la previsualización al crear, como hoy.

### 0.2 Seguimiento (`/whatsmkt/seguimiento`)

Sigue `interfaz-comun.md` §4.3:

1. **Encabezado de página.**
2. **«Cargas»** (§4.1 y §16.3):
   - Activas y Descartadas, la fila de filtros (que ya vale en las dos vistas), pendientes, tabla y paginador.
   - **Mientras carga,** los controles se muestran inactivos con su texto, no vacíos (WS-2): el `.segmented` con sus dos vistas sin conteo y los `select` con «Todos».
3. **Detalle** (§4.2), **siempre visible,** con el estado vacío «Elige una carga de la lista para ver su detalle» (`whatsmkt.seguimiento.detalle.vacio`, nueva). Hoy está oculto hasta que se elige una fila; pasa a comportarse como en MOWA MES (MS-3). El orden de adentro no cambia: ya es el común.

WS-1: las claves prestadas de MOWA MES (`mowaMes.seguimiento.vista.etiqueta`, `mowaMes.seguimiento.reporte.elegir`, `mowaMes.seguimiento.reporte.sinArchivo` y `mowaMes.confirmar.cancelar`) pasan a las claves comunes de `interfaz-comun.md` §3.10.

WS-3, la vista por campaña en lugar de por carga, se decide cuando haya datos para verla. No cambia esta estructura.

### 0.3 Configuración (`/whatsmkt/configuracion`)

Sigue `interfaz-comun.md` §4.4. **Lo que cambia frente al orden de §5:** «Definición por defecto» (el panel 6, «Archivo de carga») sube al primer lugar, porque los mensajes toman de ella sus variables (WK-1). Hoy el mensaje dice «Elige una más abajo», cinco paneles antes de llegar a ella. Los demás paneles guardan su orden relativo.

1. **Arriba:**
   - `AvisoVolver`;
   - el aviso de las herramientas compartidas, con la clave común de `interfaz-comun.md` §3.10;
   - el **índice de anclas** (§3.6, WK-2).
2. **«Definición por defecto»:** el panel 6 de §5, sin cambios en su contenido.
3. **«Mensaje de cada segmento»:**
   - Es el panel 1 de §5, con un título nuevo (WK-3), porque los segmentos no se editan aquí. Se va el `h3` «Mensaje de cada segmento» que hoy repite el título del panel.
   - **Sin definición** (WK-1), el aviso `whatsmkt.mensaje.sinMacros` ya no manda «más abajo». Dice que falta la definición y lleva el enlace «Elegir la definición» (`whatsmkt.mensaje.irDefinicion`, nueva), que lleva el foco al título del panel 2.
   - **Cuando el nombre del texto guardado es el del segmento** (WK-4), la línea dice «Usa el mensaje {nombreCitado}» (`whatsmkt.configuracion.mensajeElegido`, nueva) y no repite el segmento.
4. **«Mensajes globales»:** el panel 2 de §5.
5. **«Horarios de envío»:** el panel 4 de §5.
6. **«Nombre de la campaña»:** el panel 5 de §5.
7. **«Topes»:** el panel 7 de §5.
8. **«Biblioteca de adjuntos»:** el panel 8 de §5, con los archivados en su `<details>`.

**El panel 3 de §5, «WhatsApp de contacto», sale de la configuración** (D-2, decisión del dueño del 2026-12-16). Pasa a Herramientas › Datos de contacto (`herramientas-interfaz.md` §3), común a todos los canales, y cada campaña puede usar otro (`interfaz-comun.md` §4.2.1). Si falta y algún mensaje habilitado lleva el enlace de WhatsApp, el aviso `whatsmkt.configuracion.sinWhatsapp` va bajo «Mensaje de cada segmento», con el enlace a Datos de contacto y vuelta.

Cada panel se guarda por separado, con el pie de guardado fijo del panel que tiene cambios (`interfaz-comun.md` §3.2).

### 0.4 Textos (es / en)

| Clave | es | en |
|---|---|---|
| `whatsmkt.configuracion.segmentos` (cambia) | Mensaje de cada segmento | Message for each segment |
| `whatsmkt.mensaje.sinMacros` (cambia) | Falta la definición del archivo, que da las variables. El enlace de WhatsApp sí se puede insertar. | The file definition, which provides the variables, is missing. The WhatsApp link can still be inserted. |
| `whatsmkt.mensaje.irDefinicion` (nueva) | Elegir la definición | Choose the definition |
| `whatsmkt.configuracion.mensajeElegido` (nueva) | Usa el mensaje {nombreCitado} | Uses the message {nombreCitado} |
| `whatsmkt.seguimiento.detalle.vacio` (nueva) | Elige una carga de la lista para ver su detalle. | Choose a load from the list to see its details. |

---

## 1. Principios

1. **Igual que MOWA MES donde el flujo es igual.** Campaña, Seguimiento y Configuración se leen como en MOWA: mismas secciones, mismos estados, mismos iconos, mismas confirmaciones. Lo distinto de WhatsMKT (macros por posición, lote por segmento, adjuntos y horarios) se nota por lo que dice, no por un estilo propio.
2. **El sistema prepara, el operador sube.** Todo termina en una ficha con los datos listos para copiar en el formulario de WhatsMKT. Cada dato se copia con un botón, en el orden del formulario.
3. **Un lote se ve como un lote.** Si el modo es por segmento, la previsualización y las fichas muestran cuántas campañas resultan y cada una por separado, sin mezclar sus cifras.
4. **Las reglas de WhatsMKT, a la vista.** Lo que no se puede hacer (un emoji, una macro que no existe, un nombre de más de 75) se dice en su campo, al salir de él, antes de llegar a crear. Salvo cuando el foco sale hacia el botón que guarda o crea: ahí no se valida al salir, porque el mensaje movería el botón entre pulsar y soltar y el clic se perdería. Ese botón valida todo y lleva el foco al primer error (§10).
5. **Nada propio donde ya hay una herramienta.** Supervisores, Calendario laboral y Columnas de carga se usan desde Herramientas, con ir y volver.

## 2. Navegación (RF-WM-02 y RF-WM-03)

- **En Canales,** «WhatsMKT ▾», con el mismo desplegable que MOWA MES: Campaña, Seguimiento y Configuración. Va después de MOWA MES.
- **Herramientas** (Columnas de carga, Supervisores y Calendario laboral) no se repiten en WhatsMKT. La campaña y la configuración enlazan a ellas con ir y volver, como «Editar en Cartera» ([mowa-mes-interfaz.md](mowa-mes-interfaz.md) §4.7):
  - al llegar, la herramienta muestra un `.notice--info` con «Volver a WhatsMKT sin guardar»;
  - al guardar, vuelve a la pantalla de WhatsMKT con lo guardado elegido.
  - El detalle (parámetros, textos, Supervisores y Calendario, que no vuelven solos) está en [motor-texto-enriquecido-interfaz.md](motor-texto-enriquecido-interfaz.md) §12.
- Cada pantalla usa `.page`, con la etiqueta «CANALES · WHATSMKT» sobre el título, como MOWA.

## 3. Campaña (`/whatsmkt/campana`)

### 3.1 Orden de las secciones

> En parte reemplazado por §0.1 (T-UX-1, 2026-12-16): se suma el panel «Supervisión» entre «Envío» y «Nombre de la campaña», «Antes de crear» va en la Base y «Crear» pasa a la barra de acción fija. Lo demás sigue valiendo.

Un `.panel` por sección, en el orden del flujo:

1. **Base** (§3.2)
2. **Archivo de carga** (§3.3)
3. **Mensaje** (§3.4)
4. **Programación** (§3.5)
5. **Envío** (§3.6)
6. **Nombre de la campaña** (§3.7)
7. **Previsualización** (§3.8), con «Crear» al pie (§3.9)

Al crear, la página reemplaza la previsualización por las fichas «Para subir a WhatsMKT» (§3.10), como hace la campaña de MOWA. «Crear» desaparece, y el formulario queda inactivo (`inert` o `disabled`) **al contraste normal, sin opacidad**: es lo que se creó, y se sigue leyendo. Así no se crea el mismo lote dos veces sin querer. Debajo de las fichas va «Armar otra campaña» (`whatsmkt.creada.otra`), que recarga la página, como en MOWA.

### 3.2 Base (RF-WM-05)

- `SelectorSeleccion` en modo compacto (fecha de corte y selección guardada), con «Editar en Cartera» (`square-pen`) y su vuelta, igual que MOWA ([mowa-mes-interfaz.md](mowa-mes-interfaz.md) §4.7).
- Debajo, el resumen de siempre: «Preventiva top 1000, sin cambios».

### 3.3 Archivo de carga (RF-WM-09 a RF-WM-12)

- **«Definición de columnas»:** un `select` con las definiciones de plataforma WhatsMKT, por su nombre. Por defecto, la de la configuración. La línea de versión va debajo: «Versión 3 · WhatsMKT».
- **Las columnas de un vistazo,** en una tabla de solo lectura, apilable (`.table--apilable`):

  | Macro | Encabezado | Etiqueta | Contenido |
  |---|---|---|---|
  | — | `número` | Número con prefijo | `51[@telefono]` |
  | 1 | `[$MARCRO1$]` | Nombres del titular | Variable: Titular · nombres |

  - La columna «Macro» es la posición: es lo que el mensaje usa como `[$MACROn$]` (RF-WM-11).
  - «Contenido» es el mismo resumen de la lista del constructor.
- **«Editar en Columnas de carga»** (`square-pen`, `.btn--sm`): abre la definición elegida en el constructor, en modo WhatsMKT, con ir y volver. Al volver, el `select` queda en la versión guardada.
- **Sin ninguna definición de WhatsMKT:** el `select` queda inactivo con «No hay definiciones de WhatsMKT», y un `.notice--warning`: «Crea una definición de WhatsMKT en Columnas de carga para armar el archivo», con «Crear en Columnas de carga» (ir y volver, con la plataforma ya elegida).
- **DU-WM-1, provisional:** el aviso de más de 5 macros ya no va bajo esta tabla. Desde T-WM-F12, el archivo de cada campaña lleva solo las macros que usa su mensaje (RF-WM-53), así que el aviso cuenta esas macros y va en la previsualización, por campaña (§14.3). Avisa y no bloquea (regla provisional: libre).
- **La tabla sigue igual** (T-WM-F12): muestra la definición entera, con su numeración, que es la del mensaje de la configuración y la del bloque de solo lectura de «Mensaje» (§3.4). La numeración del archivo de cada campaña se ve en la previsualización y en la ficha (§14).

### 3.4 Mensaje (RF-WM-17 a RF-WM-27)

- **Modo:** un `.segmented` con «Por segmento» (por defecto) y «Global». El texto de ayuda cambia con el modo:
  - Por segmento: «Un mensaje por segmento: se crea una campaña de WhatsMKT por cada segmento con productos».
  - Global: «Un solo mensaje para toda la selección: se crea una sola campaña».
- **Por segmento:** una fila por rango del Segmento Financiero, las seis en el orden de los rangos, en una tabla apilable (§13):

  | Segmento | Mensaje |
  |---|---|
  | Preventiva | `select` de mensajes guardados, con el del rango por defecto |

  Sin la columna «Días de atraso» (T-WM-F11): la etiqueta del rango ya dice sus días, como en Cartera.

  Debajo de cada `select`, el texto del mensaje elegido en un bloque de solo lectura (`.mono`, con el largo «312 / 4096»). Los marcadores `[$MACROn$]` van resaltados con su etiqueta en `title`.
- **Global:** un solo `select`, con los mensajes globales y luego los de los segmentos, en dos `optgroup` («Mensajes globales» y «Mensajes por segmento»), y el mismo bloque de solo lectura debajo.
- **Los mensajes se escriben en la configuración,** no en la campaña: la campaña elige. Junto al `select`, «Editar en la configuración» (`square-pen`, `.btn--sm .btn--quiet`), con ir y volver.
- **Mensajes deshabilitados:** no se ofrecen (RF-WM-22). Si la campaña venía con uno que se deshabilitó mientras tanto, el `select` queda sin elegir y un `.field__error` lo dice con su código (§7).
- **Lo que trae la previsualización por campaña:** `mensaje` (`texto_guardado_id`, `nombre`, `version` y `deshabilitado`, o `null`) y `mensaje_ejemplo`. El `select` de cada segmento muestra el `mensaje` que llega; con `null`, queda en «Elige un mensaje», sin opción elegida.
- **Problemas del mensaje:** van bajo el `select` de su segmento (el campo `segmento` del problema; `null` es el `select` global), por su código y con sus `parametros`, y también en el resumen de la previsualización (§3.8). Si un mensaje tiene varios, van todos, en el orden en que llegan: `sin_mensaje`, `mensaje_deshabilitado`, `macro_inexistente`, `mensaje_con_emoji`, `mensaje_largo` y `sin_whatsapp`.

### 3.5 Programación (RF-WM-06 a RF-WM-08)

- **«Fecha de envío»:** `input type="date"`, con `min` en mañana y, por defecto, el día gestionable sugerido. Hint: «Se sugiere el siguiente día gestionable: de lunes a sábado, sin feriados». Si el analista elige un día no gestionable, el error va al salir del campo, con la fecha sugerida y el botón «Usar el {fecha}».
- **«Horarios de envío»:** un `fieldset` con dos casillas, «Horario 1 · 08:00 – 14:00» y «Horario 2 · 14:00 – 20:00». Las franjas salen de la configuración. Hint del `fieldset`: «Marca al menos uno». Sin ninguno, el error va en el `fieldset`.
- **«Deseo que salga mi envío lo antes posible»:** una casilla, con el texto exacto del formulario de WhatsMKT. Hint: «Se copia en la ficha; no cambia la fecha ni los horarios».

### 3.6 Envío (RF-WM-28 a RF-WM-31)

- **«Tipo de envío»:** un `fieldset` con tres radios: «Solo texto» (por defecto), «Texto + archivo» y «Texto + vCard».
- **Campos condicionales:** van justo debajo del radio que los muestra, con `hidden` en los otros. Cambiar de tipo conserva lo elegido en los demás, pero solo se manda lo del tipo elegido.
  - **Texto + archivo:** un `select` «Archivo», con los adjuntos activos de la biblioteca (imagen, video, audio o PDF), cada uno con su tipo y su tamaño: «Afiche octubre.jpg · imagen · 240 KB». Al lado, «Subir un archivo» (`upload`, `.btn--sm`), que lo agrega a la biblioteca y lo deja elegido. Sin adjuntos, el `select` queda inactivo con «Elige un archivo», y «Subir un archivo» sigue al lado.
  - **Texto + vCard:** un `input` «Etiqueta del contacto» (DU-WM-4, provisional: solo la etiqueta).
- **«Foto de perfil»:** un `select` con las fotos de la biblioteca y «Sin foto» (DU-WM-5, provisional: opcional), y al lado «Subir una foto». Hint: «JPEG de 200 × 200 píxeles, hasta 1 MB».
- **Subir desde la campaña** (decisión del usuario, 2026-11-03; entra en T-WM-F2a2). Usa la misma biblioteca de la configuración (§5, punto 8), con sus mismas reglas:
  - el selector de archivo propio del sitio, con el tipo y el tope del hint. El archivo se valida al elegirlo, con los topes de la configuración, y el error va bajo su `select`, por su código (`adjunto_tipo`, `adjunto_peso`, `adjunto_danado`, `foto_formato`, `foto_medidas` o `foto_peso`). Mientras sube, el botón queda con `data-loading`;
  - al terminar, el archivo queda en la biblioteca y elegido en su `select`, y el estado lo anuncia en `role="status"`. Para una imagen se suma «Se guardó sin metadatos (EXIF, ubicación)», como en la biblioteca;
  - **archivo repetido:** si ya estaba en la biblioteca (misma huella SHA-256), se elige el existente y el estado dice «Ya estaba en la biblioteca: se usa el mismo archivo»;
  - **repetido y archivado:** si el que ya estaba está archivado, no se restaura solo. El estado dice «Ya estaba en la biblioteca, archivado: {nombre}», con el botón «Restaurar y usar», que lo restaura y lo deja elegido;
  - el enlace «Subir en la configuración» de F2a1 se va: subir ahí mismo lo reemplaza, y su clave `envio.subirEnConfiguracion` se borra en F2a2.
- Antes de esta decisión, `coordinador_modulo_whatsmkt` había dejado la campaña solo con elegir (2026-11-03, mismo día). El usuario pidió subir también desde la campaña, como lo había descrito: «se suben en cada carga».

### 3.7 Nombre de la campaña (RF-WM-33)

- Igual que el nombre de los archivos de MOWA (RF-MM-25): un `input` con la plantilla de la configuración y, debajo, las variables como fichas que se insertan con un clic: `{fecha_corte}` y `{segmento}`.
- Un contador «62 / 75» que pasa a `.field__error` al superar el tope. El `input` no deja escribir más de 75 caracteres de plantilla.
- **El nombre resultante,** por campaña: «Nombre de la campaña 9 a 30 días: CUSCO_Vencida whatsapp 2026.10.29 9 a 30 días». Si alguno pasa de 75, va su error y no se deja crear (RF-WM-33). La etiqueta de «Nombre de la campaña {segmento}:» va en el idioma de la interfaz; el nombre lleva siempre la etiqueta en español, porque es el nombre de la campaña en WhatsMKT (§13.1).
- **DU-WM-6, provisional:** en un lote, si la plantilla no usa `{segmento}`, el hint lo dice: «Se agrega el segmento al final para que los nombres no se repitan».

### 3.8 Previsualización (RF-WM-35)

Se recalcula sola, con la misma espera y cancelación que la campaña de MOWA, cada vez que cambia algo de las secciones de arriba.

- **Resumen,** arriba:
  - «Se crearán 3 campañas · 1,205 filas en total», o «Se creará 1 campaña · 400 filas». Las cifras van con `formatNumber`.
  - Si hay productos fuera de las campañas, se suma a la línea: «· 87 productos fuera de las campañas», como enlace a su tabla (ver abajo).
  - Si hay problemas, un `.notice--danger` con la lista, cada uno con el texto de su código y un enlace «Ir al campo» que lleva el foco a su sección. Un problema con `segmento` lleva delante su nombre: «1 a 8 días · El mensaje usa [whatsapp] y…», con la etiqueta de §13.1. La lista conserva el orden en que llegan.
- **Un `.segmented` por campaña del lote:** «Preventiva (520) · 1 a 8 días (480) · 9 a 30 días (205)», con el número de filas: hasta seis, en el orden de los rangos, con las etiquetas de §13.1. En modo global no hay `.segmented`: hay una sola campaña. Si no caben, se desplazan de lado dentro de su caja (§9); al elegir una, queda entera a la vista.
- **Por campaña:**
  - **Cifras** (`.stat`), con los iconos del catálogo de MOWA: filas del archivo (`file-up`), supervisión (`user-check`) y excluidos (`ban`).
  - **Nombre:** el resultante (§3.7), en mono.
  - **Mensaje de ejemplo:** el texto con las macros reemplazadas con la primera fila de productos (`mensaje_ejemplo`; nunca una de supervisión), en un bloque de lectura, con el título «Así lo verá el cliente». Es lo que hará WhatsMKT (RF-WM-27).
  - **Muestra:** las primeras filas del archivo, en una tabla apilable. Los encabezados salen de `cabeceras` de la campaña: el `nombre` tal como va en el archivo, y la `etiqueta` en una segunda línea, en texto apagado: «[$MARCRO1$]», y debajo «Nombres del titular». Sin etiqueta, solo el nombre. Las `celdas` de cada fila van alineadas con `cabeceras`; las filas marcadas de supervisión llevan el tag «Supervisión». Desde T-WM-F12, `cabeceras` trae solo las macros del archivo de esa campaña, con su numeración (§14.1).
  - **Exclusiones:** una tabla apilable con Pagaré, Motivo (tag con su texto corto) y Detalle, paginada con el paginador compartido. Si el backend recorta la lista, un `.field__hint` bajo la tabla: «Se muestran las primeras 100 de 240. La lista completa estará en el seguimiento de la campaña después de crearla». Sin exclusiones: «Ninguno de esta campaña queda fuera».
- **Productos fuera de las campañas** (`exclusiones_sin_campana`): los excluidos que no pertenecen a ninguna campaña del lote, porque no caen en ningún rango (modo por segmento: sin días de atraso, o con más de 120 a la fecha de envío) o porque su rango se quedó sin productos y no genera campaña.
  - Van **debajo del `.segmented` y del bloque de la campaña elegida,** en su propia sección, que no cambia al cambiar de campaña: no son de ninguna.
  - Título `h3`: «Productos fuera de las campañas (87)», con `total_exclusiones_sin_campana`. Debajo, el hint: «No entran en ninguna campaña del lote: no caen en ningún rango del Segmento Financiero, o su rango se quedó sin productos».
  - La misma tabla que las exclusiones de la campaña (Pagaré, Motivo y Detalle), apilable y con el mismo paginador. Si el total pasa de los que llegan: «Se muestran las primeras {mostradas} de {total}. La lista completa estará en el seguimiento de cualquier campaña del lote después de crearlas» (§4.2).
  - Con cero, la sección no se muestra. En el modo global no aparece: todo cae en la única campaña.
- **Un segmento sin productos no aparece** en el `.segmented` (RF-WM-23). Si ninguno tiene productos, en lugar de la previsualización va un `.notice--warning` con el motivo, y «Crear» queda inactivo.

### 3.9 Crear (RF-WM-23)

- **Botón:** «Crear campaña» o «Crear 3 campañas», `.btn--primary`. Mientras haya problemas, queda inactivo con el motivo en texto al lado, como en la carga de sábanas (por ejemplo, «Corrige 2 problemas para crear»).
- **El lote se crea entero o no se crea.** Si falla, nada se crea, y el error va arriba, en `role="alert"`.
- **Fecha que dejó de ser válida (409):** un `.notice--warning` en Programación, «El {fecha} ya no es un día gestionable. El siguiente es el {nueva}.» (`whatsmkt.crear.fechaVencida`), con «Usar el {nueva}», que ocupa solo el ancho de su texto. Lo escrito se conserva.

### 3.10 «Para subir a WhatsMKT» (RF-WM-36)

Es el patrón de «Para subir a MES» ([mowa-mes-interfaz.md](mowa-mes-interfaz.md) §4.4), con el ajuste de las filas de C11: una sola línea por fila.

- **`.notice--success`:** «Se crearon 3 campañas (lote 12). Ahora súbelas a WhatsMKT con estos datos», o «Se creó la campaña 37…» si es una sola.
- **Un `.segmented` por campaña,** como en la previsualización, cuando hay más de una.
- **Por campaña, tres pasos numerados:**
  1. **«Descarga los archivos»:** la lista de contactos (`.xlsx`), la foto de perfil y el adjunto, si los hay, cada uno con «Descargar» (`download`) y su nombre en mono. Cada fila lleva delante qué es, en sans muted: «Lista de contactos», «Foto de perfil» o «Adjunto». Así dos archivos con el mismo nombre no confunden.
  2. **«Completa el formulario de WhatsMKT»:** un `dl` en rejilla (dato | valor | Copiar), en el orden del formulario:
     - Nombre de campaña;
     - Fecha y horarios: «29/10/2026 · Horario 1 (08:00 – 14:00)»;
     - Lo antes posible: «Sí» o «No»;
     - País: «Perú»;
     - ¿Cuántos teléfonos tiene en su Lista de contactos?: el número, sin separador de miles, porque así se escribe en el campo;
     - Tipo de envío: «Texto + imagen» o «Texto + vCard · Caja Cusco»;
     - Texto del mensaje: el mensaje con los marcadores, en un bloque de varias líneas, con su «Copiar». Lleva la numeración del archivo de esa campaña (RF-WM-53), y el aviso de §14.2 cuando se renumeró.

     Cada «Copiar» anuncia «Copiado: {dato}», como en MOWA.
  3. **«Después del envío, importa el informe»:** «Ir al seguimiento de la campaña».
- **A 360 px,** el `dl` se apila: en la primera fila, el dato con su «Copiar» a la derecha; debajo, el valor a todo el ancho. Así el texto del mensaje no queda en una columna angosta.
- **«Copiar»** es un botón de solo icono (`copy`), con `aria-label` «Copiar {dato}», y anuncia «Copiado: {dato}» en `role="status"`.
- **El mensaje de la ficha está congelado:** es el de la campaña tal como quedó al crearla, con `[whatsapp]` ya cambiado por el enlace del número de ese momento (T-WM-B8). Si el número cambia después, la ficha de una campaña vieja no cambia, igual que su archivo y la versión de su mensaje. Por eso `sin_whatsapp` no aparece en la ficha ni en el seguimiento.

## 4. Seguimiento (`/whatsmkt/seguimiento`)

Es el seguimiento de MOWA ([mowa-mes-interfaz.md](mowa-mes-interfaz.md) §4.2 y §4.3) sin el límite mensual ni el costo, que WhatsMKT no tiene en esta entrega (DU-WM-9).

### 4.1 Lista de campañas (RF-WM-40 a RF-WM-42)

- **`.segmented`** «Activas (N) · Descartadas (M)», con la vista en la URL.
- **Filtros,** en una fila: «Mes de envío» (`calendar`, con `formatMesGestion`), «Lote» y «Segmento». El de «Segmento» junta las campañas nuevas y las de antes de T-WM-F11 (§13.2).
- **Línea de pendientes,** con `hourglass`, si hay alguna sin informe: «2 campañas pendientes del informe».
- **Tabla apilable,** paginada:

  | # | Creada | Nombre | Lote | Segmento | Envío | Filas | Estado | Acción |
  |---|---|---|---|---|---|---|---|---|

  - Estado: el tag «Pendiente del informe» (`tag--advertencia`, `hourglass`) o nada si ya está conciliada. Una descartada lleva «Descartada» (`archive`).
  - Acción: «Ver» (`eye`), «Descargar» (`download`) y «Descartar» (`archive`). En Descartadas: «Ver», «Restaurar» (`archive-restore`) y «Eliminar definitivamente» (`trash-2`, rojo).
  - Lote: el número del lote en mono, como un botón con aspecto de enlace (subrayado) y `aria-label` «Ver solo el lote {lote}», que filtra al tocarlo. Las campañas de un mismo lote quedan juntas.
  - Si la otra vista (Activas o Descartadas) no carga, la pantalla se queda en la que tenía y el error va en el diálogo de error.

### 4.2 Detalle de la campaña

- **Encabezado del panel:** «Campaña 37 · 9 a 30 días · lote 12» (en una global, «Campaña 37 · lote 12»; en una anterior a T-WM-F11, su etiqueta guardada: «Campaña 12 · Tramo 2 · lote 4», §13.1), y a la derecha, en mono, muted y `text-xs`: «Corte 13 set. 2026 · envío 15 set. 2026 · Horario 1».
- **Pendiente del informe:** un `.notice--warning` con «Falta importar el informe de WhatsMKT. Cuando la campaña se haya enviado, descárgalo de WhatsMKT e impórtalo aquí», y «Importar el informe» (`upload`).
- **Cifras,** con los iconos del catálogo: productos cargados, supervisión (`user-check`), total cargados (`file-up`), excluidos (`ban`) y, con informe, enviados (`send`) y no enviados (`circle-x`).
- **Archivos:** la lista de contactos, la foto y el adjunto, con «Descargar» y su rótulo, como en la ficha.
- **El mensaje:** el congelado al crear (§3.10), nunca uno armado con la configuración de hoy. Con el aviso de §14.2 si se renumeró.
- **Informe de WhatsMKT (RF-WM-37 y RF-WM-38):**
  - El selector de archivo propio, con el hint «El informe que descargas de WhatsMKT al terminar el envío (hoja «Informe»), en Excel, CSV o JSON, hasta 32 MB».
  - «Importar informe» (`upload`, `.btn--primary`).
  - En una descartada, el formulario se oculta y va el hint «Esta campaña está descartada: restáurala para importar su informe».
  - Si ya tiene informe, una confirmación que dice lo que va a pasar: título «Esta campaña ya tiene un informe» (`whatsmkt.informe.yaImportado`), cuerpo «Si lo reemplazas, la conciliación se recalcula con el archivo nuevo.» (`whatsmkt.informe.reemplazarCuerpo`), y los botones de MOWA: «No reemplazar» y «Reemplazar» (`.btn--danger`). El texto del código `informe_ya_importado` queda solo como respaldo del error.
- **Conciliación (RF-WM-39),** con informe:
  - El subtítulo «Conciliación» y la línea del informe en mono, muted y `text-sm`: «Informe del 30 oct. 2026 · total informado 101 · 99 filas».
  - **DU-WM-7, provisional:** si el total informado no coincide con las filas, un `.notice--warning`: «El informe dice 101 enviados y trae 99 filas. La conciliación usa las filas». No bloquea.
  - Tabla **Productos**, apilable: cargados, enviados y no enviados.
  - Tabla **Supervisión**, aparte (RF-41), apilable, con las mismas columnas.
  - **Números sin correspondencia:** un subtítulo como «Productos» y «Supervisión», «Números del informe que no están en la carga: 2», con los números en mono debajo. Si no hay, el bloque no se muestra.
  - Los tres bloques (Productos, Supervisión y Números) llevan el mismo margen superior que «Exclusiones», para que ningún subtítulo quede pegado a la tabla de arriba.
  - El nombre que trae el informe, solo para leer: «Nombre en el informe: CUZCO_Vencida…». No se compara.
  - Nota bajo la tabla: «Un producto cuenta como enviado si su número aparece en el informe. Si dos productos comparten número, el envío cuenta para los dos».
- **Exclusiones de la campaña:** la tabla de la previsualización (Pagaré, Motivo y Detalle), apilable y paginada, ahora con la lista completa.
- **Productos fuera de las campañas del lote (B4b):** los mismos de la previsualización, guardados con el lote. Se ven desde el detalle de cualquier campaña del lote, porque no son de ninguna.
  - Un `<details>` cerrado, debajo de las exclusiones: «Productos fuera de las campañas del lote 12 (87)». Va cerrado porque se repite en cada campaña del lote y no es de esta.
  - Dentro, el hint de la previsualización y la misma tabla, con el paginador.
  - Con cero, o en una campaña global, no se muestra.
- **Descartar, restaurar y eliminar:** las confirmaciones de [mowa-mes-interfaz.md](mowa-mes-interfaz.md) §4.6, con los textos de WhatsMKT (§8) y la casilla obligatoria para eliminar. Si al descartar llega `campana_descartada` (otro la descartó entretanto), va `whatsmkt.seguimiento.yaDescartada`, no el texto común del código, y la lista se recarga. Eliminar dice además que la biblioteca y los mensajes no cambian (RF-WM-42).

## 5. Configuración (`/whatsmkt/configuracion`)

Arriba, un `.notice--info`: «Columnas de carga, Supervisores y Calendario laboral tienen su propia pantalla:», con los tres enlaces. No nombra la sección «Herramientas»: en la barra ese nombre no se ve (es el `aria-label` de la lista), y un texto no manda a un lugar que no se lee.

Cada bloque se guarda por separado, como en MOWA.

**Llegar desde la campaña** (T-WM-F8). «Editar en la configuración» (§3.4) y «Configurar el WhatsApp de contacto» (§7, `sin_whatsapp`) abren la configuración con `?volver=`, validado con `volverValido` como en las herramientas (§12.1 del motor). El `volver` es el de las herramientas (`volverActual`): lleva la selección guardada, y el resto del formulario vuelve como nuevo, como desde Cartera.

- **La configuración no vuelve sola al guardar.** Se guarda por bloques, y un viaje puede necesitar más de uno: el mensaje y el WhatsApp, por ejemplo. Volver al primer guardado cortaría el segundo. Además, no hay nada que devolver: la campaña toma los mensajes de cada segmento y el WhatsApp de la configuración al cargarse, por su texto guardado y no por su versión, y pide de nuevo la previsualización, así que ve lo guardado. Es el patrón de Supervisores (§12.3 del motor), no el de Columnas.
- **El aviso:** un `.notice--info` arriba, antes del aviso de las herramientas, con `whatsmkt.configuracion.volver.aviso` y el enlace `.btn--sm` con `chevron-left`, `whatsmkt.configuracion.volver.enlace`. El marcado es el de §12.2 del motor.
- **Con cambios sin guardar** en cualquier bloque, el enlace pasa antes por la confirmación de siempre (`selector.descartar.*`, con «Seguir editando»). Sin cambios, vuelve directo a `volver` tal como llegó.
- **Adónde llega:**
  - «Editar en la configuración» de un segmento lleva al panel «Segmentos y mensajes», con el `.segmented` en ese segmento; el del `select` global, al panel «Mensajes globales». El panel queda a la vista (`scrollIntoView`) y el foco en su título (`tabindex="-1"`).
  - «Configurar el WhatsApp de contacto» lleva al panel del WhatsApp, con el foco en el campo. **Con D-2** lleva a `/contacto?volver=…`, con el foco en el campo, y `?ir=whatsapp` deja de reconocerse.
  - El destino viaja como `?ir=segmento:<clave>`, `?ir=globales` o `?ir=whatsapp`. Un valor que no se reconoce se ignora: la página se abre arriba, con el aviso. Las claves de antes de T-WM-F11 (`preventivo`, `tramo_2`, `mayores_2`) ya no se reconocen.
  - No se abre un mensaje concreto en el editor: el analista elige cuál editar. Si el usuario lo pide, se suma después.
- **Un `volver` inválido** se ignora: sin aviso, y `ir` sigue valiendo.

Los paneles van en este orden:

> El orden de esta lista está reemplazado por §0.3 (T-UX-1, 2026-12-16): «Definición por defecto» (el panel 6, «Archivo de carga») va primero, y el panel 1 se llama «Mensaje de cada segmento». El contenido de cada panel sigue valiendo.

1. **Segmentos y mensajes** (RF-WM-20 y RF-WM-21):
   - **Sin tabla de segmentos (T-WM-F11).** Los rangos son los del Segmento Financiero y no se editan en WhatsMKT: se van la tabla con «Desde (días)» y «Hasta (días)», «Guardar segmentos» y los errores `segmentos_superpuestos` y `segmentos_con_hueco`. En su lugar, bajo el título del panel, un `.field__hint` con `whatsmkt.configuracion.segmentosHint` (§13.6).
   - Debajo, el mensaje de cada segmento con `TextosGuardados` (§11.3 del motor), un `.segmented` con los seis rangos para elegir cuál se edita, con las etiquetas de §13.1 y en el orden de los rangos. A 360 se desplaza de lado dentro de su caja, como el del lote (§9). El bloque tiene su título, «Mensaje de cada segmento», así que el componente no muestra el suyo.
   - Bajo el `.segmented`, la línea «Mensaje de {segmento}: {nombre}», o «{segmento} no tiene un mensaje elegido». Si el texto elegido en el componente no es el de ese segmento, al lado va «Usar como mensaje de {segmento}», que lo vincula. Si ya es el suyo, el botón no aparece. No hay desvincular: se cambia por otro.
   - La vista previa del editor usa las 3 filas de ejemplo del motor, no una por segmento de WhatsMKT. Si el usuario pide una por segmento, se suma después.
2. **Mensajes globales** (RF-WM-19): `TextosGuardados`, con el título «Mensajes globales» y el hint «Para las campañas especiales, con un solo mensaje para toda la selección».
3. **WhatsApp de contacto** (DU-WM-11, regla provisional a). **Reemplazado por D-2:** el panel sale de aquí y pasa a Herramientas › Datos de contacto (`herramientas-interfaz.md` §3; ver §0.3). Lo que sigue describe el panel de hoy, hasta que se migre: un panel propio, después de los mensajes, porque es lo que usa `[whatsapp]`. Es el campo de MOWA MES (RF-MM-16) con los textos de WhatsMKT:
   - un `input` «WhatsApp de contacto», `inputmode="numeric"`, `maxlength="9"`, `autocomplete="off"`, con el hint «Número de 9 dígitos que empieza con 9. Donde un mensaje dice [whatsapp], se escribe https://wa.me/+51 y el número». Puede quedar vacío;
   - el error `whatsapp_invalido`, bajo el campo;
   - vacío, un `.notice--warning` dentro del panel: «Sin WhatsApp de contacto, los mensajes que usan [whatsapp] no se pueden enviar»;
   - el número no vive en el repositorio: los mensajes sembrados llevan el marcador `[whatsapp]`, y el sistema lo cambia por el enlace al mostrar y copiar (vista previa, ficha y «Copiar»).
4. **Horarios de envío** (RF-WM-07): las dos franjas, cada una con dos `input type="time"` (desde y hasta). Una franja cuyo inicio no es anterior a su fin (14:00 a 08:00, o la misma hora) se rechaza con `horario_invalido`, bajo esa franja; `{horario}` es su nombre, «Horario 1» o «Horario 2».
5. **Nombre de la campaña** (RF-WM-33): la plantilla, con sus fichas de variables, el contador «/ 75» y los nombres resultantes en un `dl`: el segmento en `dt` y el nombre en `dd`, en mono y con `overflow-wrap: anywhere`, para que a 360 px la etiqueta no se parta en medio del nombre del segmento.
6. **Archivo de carga** (RF-WM-09): el `select` de la definición por defecto, con las de plataforma WhatsMKT, y «Editar en Columnas de carga». Al volver de Columnas (§12.4 del motor), la definición queda elegida pero **sin guardar**: el anuncio es `whatsmkt.configuracion.definicion.elegidaSinGuardar`, no el `herramientas.volver.elegida` de la campaña, que no tiene un guardado aparte. «Guardar definición» queda activo.
7. **Topes** (RF-WM-26 y RF-WM-31): largo máximo del mensaje (caracteres) y tamaño máximo de video, audio y PDF (MB). La API los guarda en bytes; el panel los muestra y los recibe en MB, en base decimal (1 MB son un millón de bytes). Los `input` llevan `min="1"`, así que un tope de cero o negativo no llega a validarse. Cada uno con su hint del supuesto: «Valor inicial: el largo de un mensaje de WhatsApp (4096). No es un dato verificado de WhatsMKT».
8. **Biblioteca de adjuntos** (RF-WM-30 a RF-WM-32):
   - Una tabla apilable con Nombre, Tipo, Tamaño, Subido y Acciones («Descargar» y «Archivar»), y «Subir un archivo». El tamaño, en base decimal como los topes (240 KB, 1.5 MB), alineado a la derecha. La tabla de los archivados comparte los anchos de columna (`table-layout: fixed` y el mismo `<colgroup>`), para que las dos se lean como una lista.
   - El estado de una subida queda hasta la siguiente acción: si el archivo ya estaba archivado, la subida no lo trae de vuelta y el estado ofrece «Restaurar».
   - Los archivados van en un `<details>` «Archivados (N)», con «Descargar» y «Restaurar». Un adjunto no se borra: se archiva.
   - Al subir una imagen, el estado dice «Se guardó sin metadatos (EXIF, ubicación)», porque el usuario lo pidió explícitamente (P-8).

### 5.1 Editor del mensaje (RF-WM-24 a RF-WM-27)

Es el editor que `TextosGuardados` recibe en el contexto `whatsmkt.mensaje`:

- **Barra «Insertar macro»,** sobre el campo: un botón `.btn--sm` por macro de la definición por defecto, «MACRO1 · Nombres del titular», que inserta `[$MACRO1$]` donde está el cursor y devuelve el foco al campo. Si la columna no tiene etiqueta, solo «MACRO1». Después de las macros, separado por un `|` como en la barra de navegación, «Enlace de WhatsApp», que inserta `[whatsapp]`.
- **El campo:** un `textarea`, en texto plano, con `spellcheck`. Crece con el texto hasta unas 12 líneas.
- **Contador:** «312 / 4096 caracteres», con los marcadores sin reemplazar (DU-WM-3, provisional). `[whatsapp]` cuenta como el enlace, que tiene largo fijo: 26 caracteres (`https://wa.me/+51` y 9 dígitos). Pasa a `.field__error` al superar el tope. Se anuncia solo al cruzar el tope, no en cada tecla.
- **Emojis (RF-WM-24):** al salir del campo, o al guardar, el error dice el primero y su posición: «No se admiten emojis: el primero es «😀», en la posición 42». Al enfocar el error, el cursor queda sobre ese carácter (`setSelectionRange`).
- **Macro que no existe (RF-WM-25):** «[$MACRO4$] no existe en la definición elegida: tiene 3 macros».
- **Vista previa,** bajo el campo: «Así lo verá el cliente», con las macros reemplazadas con la fila 1 de la muestra y un `select` «Fila de ejemplo» (1 a 3). Es la misma vista previa de la campaña. `[whatsapp]` sale ya como enlace; sin número configurado, en su lugar va «(sin WhatsApp configurado)», en texto apagado.
- **DU-WM-2 y DU-WM-11, provisionales:** el texto sembrado se muestra tal cual, con sus espacios dobles y el enlace de WhatsApp dentro del mensaje.

## 6. Iconos

Se usa el catálogo de [mowa-mes-interfaz.md](mowa-mes-interfaz.md) §3, con las mismas reglas de tamaño, alineación y cuándo no va un icono. WhatsMKT suma solo estos conceptos:

| Concepto | Icono | Dónde |
|---|---|---|
| Horario de envío | `clock` | Etiqueta del `fieldset` «Horarios de envío» y el dato de la ficha |
| Foto de perfil | `image` | Etiqueta del campo y el dato de la ficha |
| Adjunto (texto + archivo) | `paperclip` | Etiqueta del campo y el dato de la ficha |
| vCard | `contact` | Etiqueta del campo y el dato de la ficha |
| Lote | `layers` | Encabezado «Lote» del detalle y su filtro |
| Número sin correspondencia | `circle-help` | Etiqueta de la línea |

Los estados, las acciones y las cifras son los de MOWA: no se inventan otros para lo mismo.

## 7. Errores por código

Los códigos los define el backend en su enum (`whatsmkt.codigo.*`, RF-WM-43) y llegan con la frase del servidor como respaldo. Esta tabla fija dónde va cada uno y su texto. Los nombres de código son una propuesta: si el backend usa otros, se cambia el nombre y se conserva el texto.

| Código | Dónde | es | en |
|---|---|---|---|
| `sin_telefono` | Exclusiones | Sin teléfono | No phone |
| `telefono_invalido` | Exclusiones | Teléfono inválido | Invalid phone |
| `macro_vacia` | Exclusiones | Macro vacía | Empty macro |
| `sin_dias_atraso` | Exclusiones (solo por segmento) | Fuera de los rangos | Outside the ranges |
| `sin_supervisores` | Resumen de la previsualización y «Crear» | No hay supervisores configurados: sin ellos no se crea la campaña. | There are no supervisors set up: the campaign cannot be created without them. |
| `mensaje_con_emoji` | Bajo el mensaje | No se admiten emojis: el primero es «{caracter}», en la posición {posicion}. | Emojis are not allowed: the first one is “{caracter}”, at position {posicion}. |
| `macro_inexistente` | Bajo el mensaje | {macro} no existe en la definición elegida: tiene {n} macros. | {macro} does not exist in the chosen definition: it has {n} macros. |
| `mensaje_largo` | Bajo el mensaje | El mensaje tiene {largo} caracteres: el máximo es {maximo}. | The message has {largo} characters: the maximum is {maximo}. |
| `mensaje_deshabilitado` | Bajo el `select` del mensaje | El mensaje elegido está deshabilitado. Elige otro o habilítalo en la configuración. | The chosen message is disabled. Choose another one or enable it in the settings. |
| `nombre_largo` | Bajo el nombre | El nombre tiene {largo} caracteres: el máximo es 75. | The name has {largo} characters: the maximum is 75. |
| `variable_inexistente` | Bajo la plantilla | La variable {variable} no existe. Usa las de la lista. | The variable {variable} does not exist. Use the ones in the list. |
| `fecha_no_gestionable` | Bajo la fecha | El {fecha} no es un día gestionable. El siguiente es el {sugerida}. | {fecha} is not a working day. The next one is {sugerida}. |
| `sin_horario` | En los horarios | Marca al menos un horario. | Check at least one time slot. |
| `horario_invalido` | Configuración, bajo la franja | {horario} termina antes de empezar: la hora de inicio tiene que ser anterior a la de fin. | {horario} ends before it starts: the start time must be earlier than the end time. |
| `sin_productos` | En la previsualización | Ningún segmento tiene productos después de las exclusiones: no se crea ninguna campaña. | No segment has products after the exclusions: no campaign is created. |
| `definicion_no_whatsmkt` | Bajo la definición | La definición elegida no es de WhatsMKT. | The chosen definition is not a WhatsMKT one. |
| `foto_formato` | Bajo la foto | La foto tiene que ser JPEG. | The photo must be a JPEG. |
| `foto_medidas` | Bajo la foto | La foto mide {ancho} × {alto} píxeles: tiene que medir 200 × 200. | The photo is {ancho} × {alto} pixels: it must be 200 × 200. |
| `foto_peso` | Bajo la foto | La foto pesa {peso}: el máximo es 1 MB. | The photo weighs {peso}: the maximum is 1 MB. |
| `adjunto_tipo` | Bajo el archivo | WhatsMKT no admite este tipo de archivo. Sube una imagen, un video, un audio o un PDF. | WhatsMKT does not accept this type of file. Upload an image, a video, an audio or a PDF. |
| `adjunto_peso` | Bajo el archivo | El archivo pesa {peso}: el máximo para {tipo} es {maximo}. | The file weighs {peso}: the maximum for {tipo} is {maximo}. |
| `adjunto_danado` | Bajo el archivo | El archivo está incompleto o dañado. Vuelve a descargarlo y súbelo de nuevo. | The file is incomplete or damaged. Download it again and upload it again. |
| `informe_sin_encabezados` | Bajo el informe | El informe no tiene los encabezados CAMPAÑA, TIPO DE ENVIO y NUMERO en la fila 4. ¿Es el informe de WhatsMKT? | The report does not have the headers CAMPAÑA, TIPO DE ENVIO and NUMERO in row 4. Is it the WhatsMKT report? |
| `informe_sin_filas` | Bajo el informe | El informe no trae números enviados. | The report has no sent numbers. |
| `informe_ya_importado` | Diálogo de reemplazo | Esta campaña ya tiene un informe; confirma para reemplazarlo. | This campaign already has a report; confirm to replace it. |
| `campana_descartada` | Bajo el informe | La campaña está descartada. Restáurala primero. | The campaign is discarded. Restore it first. |
| `campana_no_descartada` | (respaldo) | Solo se puede eliminar una campaña descartada. Descártala primero. | Only a discarded campaign can be deleted. Discard it first. |
| `whatsapp_invalido` | Configuración, bajo el WhatsApp de contacto | El WhatsApp debe tener 9 dígitos y empezar con 9. | WhatsApp must have 9 digits and start with 9. |
| `sin_mensaje` | Bajo el `select` del mensaje de su segmento, y en el resumen | No tiene mensaje: elige uno, o configura el del segmento. | It has no message: choose one, or set up the segment's message. |
| `sin_whatsapp` | Resumen de la previsualización y «Crear» | El mensaje usa [whatsapp] y no hay WhatsApp de contacto configurado. | The message uses [whatsapp] and no contact WhatsApp is set up. |

Las cuatro primeras son motivos de exclusión: además del texto corto, llevan un detalle para la columna Detalle, con su clave `whatsmkt.exclusiones.*`, como en MOWA:
- `sin_telefono`: es «No tiene un teléfono registrado.» / en «It has no phone number on record.»
- `telefono_invalido`: es «El teléfono no es un celular válido.» / en «The phone number is not a valid mobile number.»
- `macro_vacia`: es «La macro {n} ({etiqueta}) queda vacía y su columna no tiene valor por defecto.» / en «Macro {n} ({etiqueta}) is empty and its column has no default value.» Sale de los campos `macro` y `etiqueta` de la exclusión (`ExclusionWhatsmktRespuesta`, el mismo esquema en la previsualización y en el detalle), con `{n}` igual a `macro`. Si `etiqueta` viene vacía o nula, `whatsmkt.exclusiones.macro_vacia_sinEtiqueta`: es «La macro {n} queda vacía y su columna no tiene valor por defecto.» / en «Macro {n} is empty and its column has no default value.»

El Detalle se pinta con `whatsmkt.exclusiones.<codigo>` y los datos de la exclusión. La frase del servidor queda solo como respaldo, si no hay clave.
- `sin_dias_atraso`: es «No cae en ningún rango del Segmento Financiero: no tiene días de atraso, o a la fecha de envío pasa de 120. En el modo «Global» sí entraría.» / en «It falls in no Financial Segment range: it has no days overdue, or it is over 120 by the send date. In “Global” mode it would be included.» Es el caso de `sin_speech` de MOWA. En el modo global no se excluye.

`sin_supervisores` se detecta en la previsualización, no recién al crear: va en el resumen de problemas, deja «Crear» inactivo, y en lugar de «Ir al campo» lleva «Configurar supervisores» (`whatsmkt.previa.irSupervisores`), que abre Supervisores con ir y volver (§2). Si aun así llega al crear (alguien los borró entretanto), va arriba en `role="alert"` con el mismo enlace.

`sin_mensaje` también deja «Crear» inactivo, pero lleva «Ir al campo», al `select` del mensaje de su segmento: ahí se resuelve, en la propia campaña. Con `segmento` en `null` (modo global), el texto es otro, `whatsmkt.problema.sin_mensaje.global`: «Elige el mensaje de la campaña.» / "Choose the campaign's message." Al crear, el mismo código arriba, en `role="alert"`.

`sin_whatsapp` sigue el mismo patrón: en el resumen de la previsualización, con «Crear» inactivo, y en lugar de «Ir al campo», «Configurar el WhatsApp de contacto» (`whatsmkt.previa.irWhatsapp`), que abre la configuración en ese campo, con ir y volver. **Con D-2** abre Datos de contacto (`/contacto`), con ir y volver; y como la campaña puede usar otro número (`interfaz-comun.md` §4.2.1), el resumen suma «Usar otro en esta campaña», que muestra ese campo en el paso Mensaje con el foco en él. Al crear, el mismo código arriba, en `role="alert"`.

## 8. Textos de la interfaz (es / en)

Los de las confirmaciones, estados y acciones repiten los de MOWA con «WhatsMKT»: no se copian, se reusan las claves comunes donde ya existen (`mowaMes.accion.*`, `mowaMes.estado.*`) o se crean sus pares `whatsmkt.*` si el texto cambia. Los nuevos de WhatsMKT:

| Clave | es | en |
|---|---|---|
| `nav.whatsmkt` | WhatsMKT | WhatsMKT |
| `nav.whatsmkt.campana` | Campaña | Campaign |
| `nav.whatsmkt.seguimiento` | Seguimiento | Tracking |
| `nav.whatsmkt.configuracion` | Configuración | Settings |
| `whatsmkt.campana.titulo` | Campaña de WhatsMKT | WhatsMKT campaign |
| `whatsmkt.campana.intro` | Arma la lista de contactos sobre una selección de cartera, revisa la previsualización y crea la campaña. | Build the contact list from a portfolio selection, check the preview and create the campaign. |
| `whatsmkt.seccion.base` | Base | Base |
| `whatsmkt.seccion.archivo` | Archivo de carga | Load file |
| `whatsmkt.seccion.mensaje` | Mensaje | Message |
| `whatsmkt.seccion.programacion` | Programación | Scheduling |
| `whatsmkt.seccion.envio` | Envío | Sending |
| `whatsmkt.seccion.nombre` | Nombre de la campaña | Campaign name |
| `whatsmkt.seccion.previsualizacion` | Previsualización | Preview |
| `whatsmkt.archivo.definicion` | Definición de columnas | Column definition |
| `whatsmkt.archivo.sinDefiniciones` | No hay definiciones de WhatsMKT | There are no WhatsMKT definitions |
| `whatsmkt.archivo.crearAviso` | Crea una definición de WhatsMKT en Columnas de carga para armar el archivo. | Create a WhatsMKT definition in Load columns to build the file. |
| `whatsmkt.archivo.crear` | Crear en Columnas de carga | Create in Load columns |
| `whatsmkt.archivo.editar` | Editar en Columnas de carga | Edit in Load columns |
| `whatsmkt.archivo.elegirDefinicion` | Elige una definición | Choose a definition |
| `whatsmkt.archivo.versionLinea` | Versión {n} · WhatsMKT | Version {n} · WhatsMKT |
| `whatsmkt.archivo.contenidoVacio` | Vacío | Empty |
| `whatsmkt.archivo.contenidoVariable` | Variable: {variable} | Variable: {variable} |
| `whatsmkt.archivo.tabla` | Columnas de la definición | Columns of the definition |
| `whatsmkt.archivo.col.macro` | Macro | Macro |
| `whatsmkt.archivo.col.encabezado` | Encabezado | Header |
| `whatsmkt.archivo.col.etiqueta` | Etiqueta | Label |
| `whatsmkt.archivo.col.contenido` | Contenido | Content |
| `whatsmkt.mensaje.modo.segmento` | Por segmento | By segment |
| `whatsmkt.mensaje.modo.global` | Global | Global |
| `whatsmkt.mensaje.modo.segmentoHint` | Un mensaje por segmento: se crea una campaña de WhatsMKT por cada segmento con productos. | One message per segment: a WhatsMKT campaign is created for each segment with products. |
| `whatsmkt.mensaje.modo.globalHint` | Un solo mensaje para toda la selección: se crea una sola campaña. | A single message for the whole selection: a single campaign is created. |
| `whatsmkt.mensaje.globales` | Mensajes globales | Global messages |
| `whatsmkt.mensaje.porSegmento` | Mensajes por segmento | Messages by segment |
| `whatsmkt.mensaje.editarEnConfiguracion` | Editar en la configuración | Edit in the settings |
| `whatsmkt.mensaje.largo` | {largo} / {maximo} caracteres | {largo} / {maximo} characters |
| `whatsmkt.mensaje.insertarMacro` | Insertar macro | Insert macro |
| `whatsmkt.mensaje.macro` | MACRO{n} · {etiqueta} | MACRO{n} · {etiqueta} |
| `whatsmkt.mensaje.vistaPrevia` | Así lo verá el cliente | This is how the customer will see it |
| `whatsmkt.mensaje.filaEjemplo` | Fila de ejemplo | Sample row |
| `whatsmkt.programacion.fecha` | Fecha de envío | Send date |
| `whatsmkt.programacion.fechaHint` | Se sugiere el siguiente día gestionable: de lunes a sábado, sin feriados. | The next working day is suggested: Monday to Saturday, without holidays. |
| `whatsmkt.programacion.usar` | Usar el {fecha} | Use {fecha} |
| `whatsmkt.programacion.horarios` | Horarios de envío | Send time slots |
| `whatsmkt.programacion.horariosHint` | Marca al menos uno. | Check at least one. |
| `whatsmkt.programacion.horario` | Horario {n} · {desde} – {hasta} | Time slot {n} · {desde} – {hasta} |
| `whatsmkt.programacion.antes` | Deseo que salga mi envío lo antes posible | Deseo que salga mi envío lo antes posible |
| `whatsmkt.programacion.antesHint` | Se copia en la ficha; no cambia la fecha ni los horarios. | It is copied into the sheet; it does not change the date or the time slots. |
| `whatsmkt.envio.tipo` | Tipo de envío | Sending type |
| `whatsmkt.envio.texto` | Solo texto | Text only |
| `whatsmkt.envio.archivo` | Texto + archivo | Text + file |
| `whatsmkt.envio.vcard` | Texto + vCard | Text + vCard |
| `whatsmkt.envio.adjunto` | Archivo | File |
| `whatsmkt.envio.subir` | Subir un archivo | Upload a file |
| `whatsmkt.envio.etiquetaContacto` | Etiqueta del contacto | Contact label |
| `whatsmkt.envio.foto` | Foto de perfil | Profile photo |
| `whatsmkt.envio.sinFoto` | Sin foto | No photo |
| `whatsmkt.envio.subirFoto` | Subir una foto | Upload a photo |
| `whatsmkt.envio.fotoHint` | JPEG de 200 × 200 píxeles, hasta 1 MB. | JPEG of 200 × 200 pixels, up to 1 MB. |
| `whatsmkt.envio.repetido` | Ya estaba en la biblioteca: se usa el mismo archivo. | It was already in the library: the same file is used. |
| `whatsmkt.envio.elegirArchivo` | Elige un archivo | Choose a file |
| `whatsmkt.envio.sinAdjunto` | Elige el archivo que se envía. | Choose the file to send. |
| `whatsmkt.envio.sinEtiqueta` | Escribe la etiqueta del contacto. | Enter the contact label. |
| `whatsmkt.envio.subirEnConfiguracion` | Subir en la configuración | Upload in the settings |
| `whatsmkt.envio.repetidoArchivado` | Ya estaba en la biblioteca, archivado: {nombre}. | It was already in the library, archived: {nombre}. |
| `whatsmkt.envio.restaurarYUsar` | Restaurar y usar | Restore and use |
| `whatsmkt.envio.subido` | Subido y elegido: {nombre}. | Uploaded and chosen: {nombre}. |
| `whatsmkt.nombre.segmentoAlFinal` | Se agrega el segmento al final para que los nombres no se repitan. | The segment is added at the end so the names do not repeat. |
| `whatsmkt.nombre.resultante` | Nombre de la campaña {segmento}: | Campaign name {segmento}: |
| `whatsmkt.previa.resumenVarias` | Se crearán {n} campañas · {filas} filas en total | {n} campaigns will be created · {filas} rows in total |
| `whatsmkt.previa.resumenUna` | Se creará 1 campaña · {filas} filas | 1 campaign will be created · {filas} rows |
| `whatsmkt.previa.irAlCampo` | Ir al campo | Go to the field |
| `whatsmkt.previa.irSupervisores` | Configurar supervisores | Set up supervisors |
| `whatsmkt.problema.sin_mensaje.global` | Elige el mensaje de la campaña. | Choose the campaign's message. |
| `whatsmkt.mensaje.elegir` | Elige un mensaje | Choose a message |
| `whatsmkt.mensaje.modo` | Modo del mensaje | Message mode |
| `whatsmkt.mensaje.paraSegmento` | Mensaje de {segmento} | Message for {segmento} |
| `whatsmkt.mensaje.global` | Mensaje | Message |
| `whatsmkt.mensaje.sinMensajes` | No hay mensajes guardados. Se escriben en la configuración. | There are no saved messages. They are written in the settings. |
| `whatsmkt.mensaje.sinProductos` | Sin productos en esta selección: no genera campaña. | No products in this selection: it creates no campaign. |
| `whatsmkt.campana.sinSeleccion` | Elige una selección guardada para armar la campaña. | Choose a saved selection to build the campaign. |
| `whatsmkt.campana.sinCantidad` | La selección no dice cuántos productos lleva. Elige una con «Cantidad (primeros n)» para armar la campaña. | The selection does not say how many products it takes. Choose one with “Count (first n)” to build the campaign. |
| `whatsmkt.campana.seleccionBorrada` | La selección que editaste en Cartera ya no existe. Elige otra selección guardada. | The selection you edited in Portfolio no longer exists. Choose another saved selection. |
| `whatsmkt.base.editarEnCartera` | Editar en Cartera | Edit in Portfolio |
| `whatsmkt.base.editarInactivo` | Elige una selección guardada para editarla en Cartera. | Choose a saved selection to edit it in Portfolio. |
| `whatsmkt.previa.irWhatsapp` | Configurar el WhatsApp de contacto | Set up the contact WhatsApp |
| `whatsmkt.mensaje.insertarWhatsapp` | Enlace de WhatsApp | WhatsApp link |
| `whatsmkt.mensaje.sinWhatsapp` | (sin WhatsApp configurado) | (no WhatsApp set up) |
| `whatsmkt.mensaje.sinMacros` | No hay una definición por defecto. Elige una más abajo, en Definición por defecto, para insertar macros. | There is no default definition. Choose one below, under Default definition, to insert macros. |
| `whatsmkt.mensaje.sinFilasEjemplo` | No hay filas de ejemplo para la vista previa. | There are no sample rows for the preview. |
| `whatsmkt.mensaje.pasoElTope` | El mensaje pasó el tope: {largo} / {maximo} caracteres. | The message went over the limit: {largo} / {maximo} characters. |
| `whatsmkt.configuracion.segmentoDelMensaje` | Segmento del mensaje | Segment of the message |
| `whatsmkt.configuracion.mensajeDelSegmento` | Mensaje de {segmento}: {nombreCitado} | Message for {segmento}: {nombreCitado} |
| `whatsmkt.configuracion.sinMensajeDelSegmento` | {segmento} no tiene un mensaje elegido. | {segmento} has no message chosen. |
| `whatsmkt.configuracion.usarComoMensaje` | Usar como mensaje de {segmento} | Use as the message for {segmento} |
| `whatsmkt.configuracion.mensajeVinculado` | {nombreCitado} es ahora el mensaje de {segmento}. | {nombreCitado} is now the message for {segmento}. |
| `whatsmkt.previa.sinExclusiones` | Ninguno de esta campaña queda fuera. | None from this campaign is left out. |
| `whatsmkt.previa.calculando` | Calculando la previsualización… | Calculating the preview… |
| `whatsmkt.previa.campanas` | Campañas del lote | Campaigns in the batch |
| `whatsmkt.previa.problemasTitulo` | Corrige esto para poder crear: | Fix this to be able to create: |
| `whatsmkt.previa.cifra.filas` | Filas del archivo | File rows |
| `whatsmkt.previa.cifra.supervision` | Supervisión | Supervision |
| `whatsmkt.previa.cifra.excluidos` | Excluidos | Excluded |
| `whatsmkt.previa.muestra` | Muestra | Sample |
| `whatsmkt.previa.exclusiones` | Exclusiones | Exclusions |
| `whatsmkt.previa.col.pagare` | Pagaré | Promissory note |
| `whatsmkt.previa.col.motivo` | Motivo | Reason |
| `whatsmkt.previa.col.detalle` | Detalle | Detail |
| `whatsmkt.previa.exclusionesTruncadas` | Se muestran las primeras {mostradas} de {total}. La lista completa estará en el seguimiento de la campaña después de crearla. | Showing the first {mostradas} of {total}. The full list will be in the campaign tracking once it is created. |
| `whatsmkt.previa.resumenFuera` | · {n} productos fuera de las campañas | · {n} products outside the campaigns |
| `whatsmkt.previa.resumenFueraUno` | · 1 producto fuera de las campañas | · 1 product outside the campaigns |
| `whatsmkt.previa.fuera.titulo` | Productos fuera de las campañas ({n}) | Products outside the campaigns ({n}) |
| `whatsmkt.previa.fuera.hint` | No entran en ninguna campaña del lote: no caen en ningún rango del Segmento Financiero, o su rango se quedó sin productos. | They are in no campaign of the batch: they fall in no Financial Segment range, or their range was left with no products. |
| `whatsmkt.previa.fuera.truncadas` | Se muestran las primeras {mostradas} de {total}. La lista completa estará en el seguimiento de cualquier campaña del lote después de crearlas. | Showing the first {mostradas} of {total}. The full list will be in the tracking of any campaign of the batch once they are created. |
| `whatsmkt.seguimiento.exclusiones` | Exclusiones | Exclusions |
| `whatsmkt.seguimiento.exclusionesTruncadas` | Se muestran las primeras {mostradas} de {total}. | Showing the first {mostradas} of {total}. |
| `whatsmkt.exclusiones.sin_telefono` | No tiene un teléfono registrado. | It has no phone number on record. |
| `whatsmkt.exclusiones.telefono_invalido` | El teléfono no es un celular válido. | The phone number is not a valid mobile number. |
| `whatsmkt.exclusiones.macro_vacia` | La macro {n} ({etiqueta}) queda vacía y su columna no tiene valor por defecto. | Macro {n} ({etiqueta}) is empty and its column has no default value. |
| `whatsmkt.exclusiones.macro_vacia_sinEtiqueta` | La macro {n} queda vacía y su columna no tiene valor por defecto. | Macro {n} is empty and its column has no default value. |
| `whatsmkt.exclusiones.sin_dias_atraso` | No cae en ningún rango del Segmento Financiero: no tiene días de atraso, o a la fecha de envío pasa de 120. En el modo «Global» sí entraría. | It falls in no Financial Segment range: it has no days overdue, or it is over 120 by the send date. In “Global” mode it would be included. |
| `whatsmkt.seguimiento.fueraLote` | Productos fuera de las campañas del lote {lote} ({n}) | Products outside the campaigns of batch {lote} ({n}) |
| `whatsmkt.crear.una` | Crear campaña | Create campaign |
| `whatsmkt.crear.varias` | Crear {n} campañas | Create {n} campaigns |
| `whatsmkt.crear.problemas` | Corrige {n} problemas para crear. | Fix {n} problems to create. |
| `whatsmkt.crear.problemasUno` | Corrige 1 problema para crear. | Fix 1 problem to create. |
| `whatsmkt.crear.fechaVencida` | El {fecha} ya no es un día gestionable. El siguiente es el {nueva}. | {fecha} is no longer a working day. The next one is {nueva}. |
| `whatsmkt.creada.otra` | Armar otra campaña | Build another campaign |
| `whatsmkt.subir.titulo` | Para subir a WhatsMKT | To upload to WhatsMKT |
| `whatsmkt.subir.creadas` | Se crearon {n} campañas (lote {lote}). Ahora súbelas a WhatsMKT con estos datos. | {n} campaigns were created (batch {lote}). Now upload them to WhatsMKT with this data. |
| `whatsmkt.subir.creada` | Se creó la campaña {id}. Ahora súbela a WhatsMKT con estos datos. | Campaign {id} was created. Now upload it to WhatsMKT with this data. |
| `whatsmkt.subir.paso1` | Descarga los archivos | Download the files |
| `whatsmkt.subir.archivo.lista` | Lista de contactos | Contact list |
| `whatsmkt.subir.archivo.foto` | Foto de perfil | Profile photo |
| `whatsmkt.subir.archivo.adjunto` | Adjunto | Attachment |
| `whatsmkt.subir.paso2` | Completa el formulario de WhatsMKT | Fill in the WhatsMKT form |
| `whatsmkt.subir.paso3` | Después del envío, importa el informe | After sending, import the report |
| `whatsmkt.subir.dato.nombre` | Nombre de campaña | Campaign name |
| `whatsmkt.subir.dato.fecha` | Fecha y horarios | Date and time slots |
| `whatsmkt.subir.dato.antes` | Lo antes posible | As soon as possible |
| `whatsmkt.subir.dato.pais` | País | Country |
| `whatsmkt.subir.dato.cantidad` | ¿Cuántos teléfonos tiene en su Lista de contactos? | ¿Cuántos teléfonos tiene en su Lista de contactos? |
| `whatsmkt.subir.dato.tipo` | Tipo de envío | Sending type |
| `whatsmkt.subir.dato.mensaje` | Texto del mensaje | Message text |
| `whatsmkt.subir.irSeguimiento` | Ir al seguimiento de la campaña | Go to the campaign's tracking |
| `whatsmkt.seguimiento.titulo` | Seguimiento de WhatsMKT | WhatsMKT tracking |
| `whatsmkt.seguimiento.lista` | Campañas | Campaigns |
| `whatsmkt.seguimiento.tabla` | Campañas de WhatsMKT | WhatsMKT campaigns |
| `whatsmkt.seguimiento.filtro.mes` | Mes de envío | Send month |
| `whatsmkt.seguimiento.filtro.lote` | Lote | Batch |
| `whatsmkt.seguimiento.filtro.segmento` | Segmento | Segment |
| `whatsmkt.seguimiento.filtro.todos` | Todos | All |
| `whatsmkt.seguimiento.filtro.global` | Global | Global |
| `whatsmkt.seguimiento.col.numero` | # | # |
| `whatsmkt.seguimiento.col.creada` | Creada | Created |
| `whatsmkt.seguimiento.col.nombre` | Nombre | Name |
| `whatsmkt.seguimiento.col.lote` | Lote | Batch |
| `whatsmkt.seguimiento.col.segmento` | Segmento | Segment |
| `whatsmkt.seguimiento.col.envio` | Envío | Send date |
| `whatsmkt.seguimiento.col.filas` | Filas | Rows |
| `whatsmkt.seguimiento.col.estado` | Estado | Status |
| `whatsmkt.seguimiento.col.accion` | Acciones | Actions |
| `whatsmkt.seguimiento.vacia` | No hay campañas con estos filtros. | There are no campaigns with these filters. |
| `whatsmkt.seguimiento.sinCampanas` | Todavía no hay campañas. Se crean en la pantalla de Campaña. | There are no campaigns yet. They are created in the Campaign screen. |
| `whatsmkt.seguimiento.verLote` | Ver solo el lote {lote} | Show only batch {lote} |
| `whatsmkt.seguimiento.encabezado` | Campaña {id} · {segmento} · lote {lote} | Campaign {id} · {segmento} · batch {lote} |
| `whatsmkt.seguimiento.encabezadoGlobal` | Campaña {id} · lote {lote} | Campaign {id} · batch {lote} |
| `whatsmkt.seguimiento.fechas` | Corte {corte} · envío {envio} · {horarios} | Cut-off {corte} · send date {envio} · {horarios} |
| `whatsmkt.seguimiento.cifra.productos` | Productos cargados | Products loaded |
| `whatsmkt.seguimiento.cifra.supervision` | Supervisión | Supervision |
| `whatsmkt.seguimiento.cifra.total` | Total cargados | Total loaded |
| `whatsmkt.seguimiento.cifra.excluidos` | Excluidos | Excluded |
| `whatsmkt.seguimiento.cifra.enviados` | Enviados | Sent |
| `whatsmkt.seguimiento.cifra.noEnviados` | No enviados | Not sent |
| `whatsmkt.seguimiento.listaVieja` | No se pudo actualizar la lista: lo que ves puede estar desactualizado. | The list could not be refreshed: what you see may be out of date. |
| `whatsmkt.seguimiento.archivos` | Archivos | Files |
| `whatsmkt.seguimiento.ficha` | Datos del formulario de WhatsMKT | WhatsMKT form data |
| `whatsmkt.seguimiento.descartada` | Se descartó la campaña {id}. | Campaign {id} was discarded. |
| `whatsmkt.seguimiento.restaurada` | Se restauró la campaña {id}. | Campaign {id} was restored. |
| `whatsmkt.seguimiento.eliminada` | Se eliminó la campaña {id}. | Campaign {id} was deleted. |
| `whatsmkt.seguimiento.yaDescartada` | Esta campaña ya estaba descartada: alguien la descartó mientras tanto. Se actualizó la lista. | This campaign was already discarded: someone discarded it in the meantime. The list was refreshed. |
| `whatsmkt.seguimiento.descartadas.vacio` (nueva; hoy se reusa `mowaMes.seguimiento.descartadas.vacio`, que no cambia) | No hay cargas descartadas. | There are no discarded loads. |
| `whatsmkt.seguimiento.pendientes` | {n} campañas pendientes del informe | {n} campaigns with the report pending |
| `whatsmkt.seguimiento.pendientesUna` | 1 campaña pendiente del informe | 1 campaign with the report pending |
| `whatsmkt.estado.pendienteInforme` | Pendiente del informe | Report pending |
| `whatsmkt.seguimiento.pendiente.aviso` | Falta importar el informe de WhatsMKT. Cuando la campaña se haya enviado, descárgalo de WhatsMKT e impórtalo aquí. | The WhatsMKT report has not been imported yet. Once the campaign is sent, download it from WhatsMKT and import it here. |
| `whatsmkt.seguimiento.importar` | Importar el informe | Import the report |
| `whatsmkt.informe.titulo` | Informe de WhatsMKT | WhatsMKT report |
| `whatsmkt.informe.archivo` | Archivo del informe | Report file |
| `whatsmkt.informe.importar` | Importar informe | Import report |
| `whatsmkt.informe.importado` | Informe importado. | Report imported. |
| `whatsmkt.informe.sinArchivo` | Elige el archivo del informe. | Choose the report file. |
| `whatsmkt.informe.yaImportado` | Esta campaña ya tiene un informe | This campaign already has a report |
| `whatsmkt.informe.reemplazarCuerpo` | Si lo reemplazas, la conciliación se recalcula con el archivo nuevo. | If you replace it, the reconciliation is recalculated with the new file. |
| `whatsmkt.informe.reemplazar` | Reemplazar | Replace |
| `whatsmkt.informe.hint` | El informe que descargas de WhatsMKT al terminar el envío (hoja «Informe»), en Excel, CSV o JSON, hasta 32 MB. | The report you download from WhatsMKT when the sending ends (“Informe” sheet), in Excel, CSV or JSON, up to 32 MB. |
| `whatsmkt.informe.descartada` | Esta campaña está descartada: restáurala para importar su informe. | This campaign is discarded: restore it to import its report. |
| `whatsmkt.informe.linea` | Informe del {fecha} · total informado {total} · {filas} filas | Report of {fecha} · reported total {total} · {filas} rows |
| `whatsmkt.informe.totalDistinto` | El informe dice {total} enviados y trae {filas} filas. La conciliación usa las filas. | The report says {total} sent and has {filas} rows. The reconciliation uses the rows. |
| `whatsmkt.conciliacion.titulo` | Conciliación | Reconciliation |
| `whatsmkt.conciliacion.productos` | Productos | Products |
| `whatsmkt.conciliacion.col.cargados` | Cargados | Loaded |
| `whatsmkt.conciliacion.col.enviados` | Enviados | Sent |
| `whatsmkt.conciliacion.col.noEnviados` | No enviados | Not sent |
| `whatsmkt.conciliacion.supervision` | Supervisión | Supervision |
| `whatsmkt.conciliacion.sinCorrespondencia` | Números del informe que no están en la carga: {n} | Report numbers that are not in the load: {n} |
| `whatsmkt.conciliacion.nombreInforme` | Nombre en el informe: {nombre} | Name in the report: {nombre} |
| `whatsmkt.conciliacion.nota` | Un producto cuenta como enviado si su número aparece en el informe. Si dos productos comparten número, el envío cuenta para los dos. | A product counts as sent if its number appears in the report. If two products share a number, the sending counts for both. |
| `whatsmkt.confirmar.descartar.titulo` | Descartar la campaña {id} | Discard campaign {id} |
| `whatsmkt.confirmar.descartar.cuerpo` | Deja de mostrarse entre las activas. No se borra nada: se puede restaurar. | It stops showing among the active ones. Nothing is deleted: it can be restored. |
| `whatsmkt.confirmar.restaurar.titulo` | Restaurar la campaña {id} | Restore campaign {id} |
| `whatsmkt.confirmar.restaurar.cuerpo` | Vuelve a las activas. | It goes back to the active ones. |
| `whatsmkt.confirmar.eliminar.titulo` | Eliminar definitivamente la campaña {id} | Delete campaign {id} permanently |
| `whatsmkt.confirmar.eliminar.cuerpo` | Se borran la campaña, su lista de contactos, sus filas, exclusiones e informe. La biblioteca de adjuntos y los mensajes no cambian. No se puede deshacer. | The campaign, its contact list, rows, exclusions and report are deleted. The attachment library and the messages do not change. This cannot be undone. |
| `whatsmkt.configuracion.titulo` | Configuración de WhatsMKT | WhatsMKT settings |
| `whatsmkt.configuracion.herramientas` | Columnas de carga, Supervisores y Calendario laboral tienen su propia pantalla: | Load columns, Supervisors and Working calendar have their own screens: |
| `whatsmkt.configuracion.segmentos` | Segmentos y mensajes | Segments and messages |
| `whatsmkt.configuracion.horario.desde` | Desde | From |
| `whatsmkt.configuracion.horario.hasta` | Hasta | To |
| `whatsmkt.configuracion.pronto` | Disponible pronto. | Available soon. |
| `whatsmkt.configuracion.nombre.variablesHint` | {fecha_corte}: la fecha de corte, como AAAA.MM.DD. {segmento}: el rango del Segmento Financiero, como «9 a 30 días», siempre en español; queda vacío en una campaña global. | {fecha_corte}: the cut-off date, as YYYY.MM.DD. {segmento}: the Financial Segment range, such as “9 a 30 días”, always in Spanish; empty in a global campaign. |
| `whatsmkt.configuracion.globalesHint` | Para las campañas especiales, con un solo mensaje para toda la selección. | For special campaigns, with a single message for the whole selection. |
| `whatsmkt.configuracion.whatsapp` | WhatsApp de contacto | Contact WhatsApp |
| `whatsmkt.configuracion.whatsapp.numero` | Número | Number |
| `whatsmkt.configuracion.whatsapp.hint` | Número de 9 dígitos que empieza con 9. Donde un mensaje dice [whatsapp], se escribe https://wa.me/+51 y el número. | A 9-digit number that starts with 9. Where a message says [whatsapp], https://wa.me/+51 followed by the number is written. |
| `whatsmkt.configuracion.sinWhatsapp` | Sin WhatsApp de contacto, los mensajes que usan [whatsapp] no se pueden enviar. | Without a contact WhatsApp, the messages that use [whatsapp] cannot be sent. |
| `whatsmkt.configuracion.guardarWhatsapp` | Guardar WhatsApp | Save WhatsApp |
| `whatsmkt.configuracion.horarios` | Horarios de envío | Send time slots |
| `whatsmkt.configuracion.nombre.resultantes` | Nombres resultantes | Resulting names |
| `whatsmkt.configuracion.tope.invalidoSinMaximo` | Escribe un número entero de 1 en adelante. | Enter a whole number from 1 up. |
| `whatsmkt.configuracion.definicionDefecto` | Definición por defecto | Default definition |
| `whatsmkt.configuracion.definicion.ninguna` | Sin definición por defecto | No default definition |
| `whatsmkt.configuracion.definicion.hint` | La definición de columnas con la que parte cada campaña de WhatsMKT. En la campaña se puede elegir otra. | The column definition every WhatsMKT campaign starts from. Another one can be chosen in the campaign. |
| `whatsmkt.configuracion.guardarDefinicion` | Guardar definición | Save definition |
| `whatsmkt.configuracion.definicion.elegidaSinGuardar` | Se eligió {nombreCitado}, versión {n}. Falta guardarla como definición por defecto. | {nombreCitado}, version {n}, was chosen. It still has to be saved as the default definition. |
| `whatsmkt.configuracion.volver.aviso` | Llegaste desde la campaña. Guarda cada bloque que cambies antes de volver: lo que no guardes se pierde. | You came from the campaign. Save each section you change before going back: anything you do not save is lost. |
| `whatsmkt.configuracion.volver.enlace` | Volver a la campaña | Back to the campaign |
| `whatsmkt.configuracion.topes` | Topes | Limits |
| `whatsmkt.configuracion.tope.mensaje` | Largo máximo del mensaje | Maximum message length |
| `whatsmkt.configuracion.tope.mensajeHint` | Valor inicial: el largo de un mensaje de WhatsApp (4096). No es un dato verificado de WhatsMKT. | Initial value: the length of a WhatsApp message (4096). It is not a verified WhatsMKT figure. |
| `whatsmkt.configuracion.tope.adjuntos` | Tamaño máximo de video, audio y PDF | Maximum size of video, audio and PDF |
| `whatsmkt.configuracion.tope.adjuntosHint` | Valor inicial: el límite general de WhatsApp para multimedia (16 MB). No es un dato verificado de WhatsMKT. | Initial value: WhatsApp's general limit for media (16 MB). It is not a verified WhatsMKT figure. |
| `whatsmkt.biblioteca.titulo` | Biblioteca de adjuntos | Attachment library |
| `whatsmkt.biblioteca.archivar` | Archivar | Archive |
| `whatsmkt.biblioteca.restaurar` | Restaurar | Restore |
| `whatsmkt.biblioteca.archivados` | Archivados ({n}) | Archived ({n}) |
| `whatsmkt.biblioteca.sinMetadatos` | Se guardó sin metadatos (EXIF, ubicación). | It was saved without metadata (EXIF, location). |
| `whatsmkt.biblioteca.col.nombre` | Nombre | Name |
| `whatsmkt.biblioteca.col.tipo` | Tipo | Type |
| `whatsmkt.biblioteca.col.tamano` | Tamaño | Size |
| `whatsmkt.biblioteca.col.subido` | Subido | Uploaded |
| `whatsmkt.biblioteca.col.accion` | Acciones | Actions |
| `whatsmkt.biblioteca.descargar` | Descargar | Download |
| `whatsmkt.biblioteca.vacia` | La biblioteca no tiene adjuntos. | The library has no attachments. |
| `whatsmkt.biblioteca.tablaActivos` | Adjuntos activos | Active attachments |
| `whatsmkt.biblioteca.tablaArchivados` | Adjuntos archivados | Archived attachments |
| `whatsmkt.biblioteca.archivo` | Archivo a subir | File to upload |
| `whatsmkt.biblioteca.elegir` | Elegir archivo | Choose file |
| `whatsmkt.biblioteca.sinArchivo` | Ningún archivo elegido | No file chosen |
| `whatsmkt.biblioteca.hint` | Imagen JPEG o PNG, video, audio o PDF. WhatsMKT no admite otros tipos. | JPEG or PNG image, video, audio or PDF. WhatsMKT does not accept other types. |
| `whatsmkt.biblioteca.subir` | Subir un archivo | Upload a file |
| `whatsmkt.biblioteca.sinArchivoError` | Elige un archivo para subir. | Choose a file to upload. |
| `whatsmkt.biblioteca.subido` | Subido: {nombre}. | Uploaded: {nombre}. |
| `whatsmkt.biblioteca.yaEstaba` | Ya estaba en la biblioteca: {nombre}. | It was already in the library: {nombre}. |
| `whatsmkt.biblioteca.yaEstabaArchivado` | Ya estaba en la biblioteca, archivado: {nombre}. | It was already in the library, archived: {nombre}. |
| `whatsmkt.biblioteca.archivado` | Archivado: {nombre}. | Archived: {nombre}. |
| `whatsmkt.biblioteca.restaurado` | Restaurado: {nombre}. | Restored: {nombre}. |
| `whatsmkt.biblioteca.tipo.imagen_jpeg` | Imagen JPEG | JPEG image |
| `whatsmkt.biblioteca.tipo.imagen_png` | Imagen PNG | PNG image |
| `whatsmkt.biblioteca.tipo.video` | Video | Video |
| `whatsmkt.biblioteca.tipo.audio` | Audio | Audio |
| `whatsmkt.biblioteca.tipo.pdf` | PDF | PDF |
| `whatsmkt.biblioteca.tipoFrase.imagen_jpeg` | imágenes JPEG | JPEG images |
| `whatsmkt.biblioteca.tipoFrase.imagen_png` | imágenes PNG | PNG images |
| `whatsmkt.biblioteca.tipoFrase.video` | video | video |
| `whatsmkt.biblioteca.tipoFrase.audio` | audio | audio |
| `whatsmkt.biblioteca.tipoFrase.pdf` | PDF | PDF |

- «Deseo que salga mi envío lo antes posible» y «¿Cuántos teléfonos tiene en su Lista de contactos?» quedan en español también en inglés: son el texto exacto del formulario de WhatsMKT, y el operador los busca así.
- Las citas de nombres usan las comillas del idioma (`camposAdicionales.nombreCitado`).
- Un rango en inglés es "From … To", no "Until": en los encabezados, en las etiquetas accesibles de cada campo y en sus errores.
- Las fechas van con `format.ts`, y los meses sueltos con `formatMesGestion`.

## 9. A 360 px

- Todas las tablas son apilables desde el inicio (`.table--apilable`): columnas del archivo, mensajes por segmento, muestra, exclusiones, campañas, conciliación y biblioteca. Ninguna se desplaza de lado (RF-WM-44).
- Los `.segmented` del lote y el de «Mensaje de cada segmento» se desplazan de lado dentro de su caja si no caben, con el elegido siempre a la vista. Con seis rangos, a 360 no caben: es lo esperado, y la página no desborda.
- El `dl` de la ficha se apila: el dato arriba, y el valor con su «Copiar» debajo.
- La barra «Insertar macro» se parte en varias líneas; ningún botón se corta.
- La página nunca desborda: lo comprueba una prueba de geometría en las tres pantallas.

## 10. Accesibilidad

- Controles nativos, con las ayudas asociadas por `aria-describedby` y los grupos en `fieldset` con `legend`.
- Los campos condicionales ocultos van con `hidden`: no se leen ni reciben foco.
- Al fallar la validación al crear, el foco va al primer error (RF-WM-43), y el resumen de la previsualización enlaza cada problema con su campo.
- **Validar al salir sin perder el clic:** cada campo se valida en `blur`, salvo cuando `relatedTarget` es el botón que guarda su bloque o crea la campaña. Ese botón valida todos los campos del bloque y lleva el foco al primer error. Así el error que aparece al salir no empuja el botón entre `mousedown` y `mouseup`. Vale para todos los bloques de la configuración y para la campaña.
- Los resultados (guardado, copiado, subido, importado, descartado) se anuncian en `role="status"`. Los errores que bloquean van en `role="alert"`.
- Contraste AA en claro y oscuro, sin opacidad en el texto que se puede leer u operar.

## 11. Pruebas mínimas

- **T-WM-F1 (navegación y configuración):**
  - el desplegable de WhatsMKT y los enlaces a Herramientas con su vuelta;
  - los seis rangos del Segmento Financiero, sin tabla que editar (§13.5);
  - mensajes con `TextosGuardados`: insertar macro, el contador, el emoji en su posición, la macro inexistente y la vista previa;
  - horarios, plantilla con su tope, definición por defecto y topes;
  - el WhatsApp de contacto: vacío con su aviso, `whatsapp_invalido`, y guardar;
  - salir de un campo inválido directo a su «Guardar»: un solo clic basta, y el foco va al primer error;
  - la biblioteca: subir, archivo repetido, archivar y restaurar.
- **T-WM-F2 (campaña):**
  - las secciones en orden, con «Editar en Cartera» y «Editar en Columnas de carga» y sus vueltas;
  - el modo por segmento y el global, con el `select` de mensajes y sus `optgroup`;
  - la fecha sugerida, el `min`, y un día no gestionable con «Usar el …»;
  - sin horarios, el error en el `fieldset`;
  - los tipos de envío con sus campos condicionales, que conservan lo escrito y mandan solo lo del elegido;
  - la foto con sus tres errores;
  - subir desde la campaña (F2a2): el archivo queda en la biblioteca y elegido, el repetido elige el existente, el repetido archivado ofrece «Restaurar y usar», y los errores de tipo y peso van bajo su `select`;
  - el nombre con su contador y el nombre resultante por campaña;
  - la previsualización del lote, con el `.segmented`, las cifras, el mensaje de ejemplo, la muestra con sus `cabeceras` y etiquetas, y las exclusiones paginadas con su detalle;
  - los productos fuera de las campañas: la sección con su total, el enlace del resumen, el aviso de lista recortada, y que no aparece con cero ni en el modo global;
  - sin productos; «Crear» inactivo con el motivo; el 409 de la fecha;
  - `sin_supervisores` y `sin_whatsapp` en el resumen, con su enlace de ir y volver; `[whatsapp]` en la vista previa, con número y sin él;
  - las fichas del lote, con cada «Copiar» y su anuncio.
- **T-WM-F3 (seguimiento):**
  - Activas y Descartadas, filtros y pendientes;
  - importar, reemplazar, y el total distinto;
  - la conciliación con supervisión aparte y los números sin correspondencia;
  - las exclusiones de la campaña y el `<details>` de los productos fuera de las campañas del lote, visible desde dos campañas del mismo lote y ausente en una global;
  - descartar, restaurar y eliminar.
- **axe,** en claro, oscuro y 360 px, en las tres pantallas, con la previsualización de un lote, una ficha, la conciliación y la biblioteca.
- **Capturas para `designer`,** antes del commit de cada corte: las mismas, en claro y oscuro, a 1280 y a 360 px, en es y en.

## 12. Dudas que cambian el diseño

Se aplica la regla provisional de [requerimientos-whatsmkt.md](requerimientos-whatsmkt.md) §11. Si el usuario responde otra cosa, cambia esto:

| Duda | Qué hace la pantalla hoy | Si la respuesta es otra |
|---|---|---|
| DU-WM-1 (5 macros) | Avisa por campaña cuando su archivo lleva más de 5 macros, y no bloquea (§14.3) | Con un límite, el aviso pasa a ser un problema de esa campaña, que deja «Crear» inactivo |
| DU-WM-3 (largo) | Cuenta con los marcadores (§5.1) | Con los valores reemplazados, el contador va en la previsualización, por campaña, con la fila más larga |
| DU-WM-4 (vCard) | Solo la etiqueta del contacto (§3.6) | Más campos debajo del radio, con su origen |
| DU-WM-5 (foto) | Opcional, con «Sin foto» (§3.6) | Obligatoria: sin «Sin foto», con su error al crear |
| DU-WM-6 (nombre) | Variables `{fecha_corte}` y `{segmento}`; el segmento al final en un lote (§3.7) | Más fichas de variables (filtros, fecha de envío) |
| DU-WM-7 (total) | Avisa y no bloquea (§4.2) | Un error que rechaza el informe |
| DU-WM-9 (costo y límite) | Sin costo ni límite | Un panel de límite como el de MOWA, con su barra de uso |
| DU-WM-2, 8, 10 y 11 | No cambian el diseño: son contenido o formato | — |

## 13. Los rangos del Segmento Financiero (T-WM-F11)

Decisión del dueño del 2026-12-13 (RF-WM-04, RF-WM-15, RF-WM-20, RF-WM-21 y RF-WM-23; S-WM-1 queda reemplazado). WhatsMKT deja su tabla de tres segmentos (Preventivo, Tramo 2 y Tramos mayores al 2) y usa los seis rangos del Segmento Financiero de Cartera ([cartera-interfaz.md](cartera-interfaz.md) §3), con los días de atraso ajustados a la fecha de envío: Preventiva, 1 a 8, 9 a 30, 31 a 60, 61 a 90 y 91 a 120 días. Cada rango tiene su mensaje y su campaña, así que un lote tiene hasta seis campañas.

### 13.1 Cómo se nombra un segmento

Un mismo dato en todas las pantallas, sin una tabla de etiquetas propia de WhatsMKT:

- **Clave de uno de los seis rangos** (`preventiva`, `1_a_8`, `9_a_30`, `31_a_60`, `61_a_90` y `91_a_120`): la etiqueta de Cartera, en el idioma de la interfaz:
  - `preventiva` lleva `cartera.segmentos.rango.preventiva`, «Preventiva» / "Preventive";
  - las demás llevan `cartera.segmentos.rango.dias` con `desde` y `hasta`, «9 a 30 días» / "9 to 30 days".
- **`desde` y `hasta` los manda el backend** con cada segmento, de `RANGOS_SEGMENTO`, como la muestra de MOWA MES en T-NUC-F6. No se sacan partiendo la clave.
- **Una campaña creada antes de T-WM-F11** tiene otra clave (`preventivo`, `tramo_2` o `mayores_2`). Lleva su `segmento_etiqueta` tal como se guardó, «Tramo 2», en los dos idiomas: es un registro de lo que se creó.
- **Sin segmento** (campaña global): `whatsmkt.seguimiento.filtro.global` en el filtro, y nada en el encabezado, como hoy.
- **Nunca la clave:** «9_a_30» no se ve en ninguna pantalla.

Vale en:

- el `.segmented` y las líneas «Mensaje de {segmento}» de la configuración;
- la tabla «Por segmento» de la campaña;
- el prefijo de cada problema;
- el `.segmented` del lote, en la previsualización y en las fichas;
- «Nombre de la campaña {segmento}:»;
- la columna «Segmento» y el filtro del seguimiento;
- el encabezado del detalle.

**El nombre de la campaña** es la excepción. Su `{segmento}` lo arma el backend con la etiqueta en español, «9 a 30 días», aunque la interfaz esté en inglés: es el nombre que se escribe en WhatsMKT, y queda congelado al crear.

### 13.2 El filtro «Segmento» del seguimiento

Las opciones salen de las campañas que hay, como hoy, en este orden:

1. «Todos».
2. «Global», si hay campañas globales.
3. Los rangos del Segmento Financiero que tienen campañas, en el orden de los rangos.
4. Las etiquetas de antes que tienen campañas, por orden alfabético: Preventivo, Tramo 2 y Tramos mayores al 2.

- **Con campañas de los dos tipos,** los rangos y las etiquetas de antes van en dos `optgroup`:
  - el de los rangos lleva `cartera.segmentos.calculado`, «Segmento Financiero»;
  - el de las de antes lleva `whatsmkt.seguimiento.filtro.anteriores`, «Segmentos anteriores».
- **Con un solo tipo,** la lista va sin grupos.
- **Filtrar** sigue siendo por clave. «Preventiva» y «Preventivo» son dos opciones distintas: son claves distintas, de después y de antes del cambio.

### 13.3 Los mensajes al pasar a seis rangos

- **Preventiva** queda con el mensaje de Preventivo, y **1 a 8 días** con el de Tramo 2: el mismo texto guardado, sin copia.
- **9 a 30 días** queda con el mensaje de Tramos mayores al 2, con su historial de versiones (decisión del dueño, 2026-12-13).
- **31 a 60, 61 a 90 y 91 a 120 días** empiezan con una copia de ese mensaje, y cada copia se edita por separado. Para que las tres no se llamen igual en la lista de `TextosGuardados`, cada una lleva el nombre del original y su rango entre paréntesis, «{nombre} (31 a 60 días)». El motor no acepta nombres repetidos, así que, si ese nombre ya existe, la migración le agrega « (2)», « (3)» y así hasta dar con uno libre: «{nombre} (31 a 60 días) (2)».
- **Ningún mensaje queda sin rango** por el cambio.
- **Ninguna pantalla avisa del cambio.** La configuración muestra los seis rangos, cada uno con su mensaje.

### 13.4 A 360 px

- El `.segmented` de la configuración y el del lote no caben con seis rangos. Se desplazan de lado dentro de su caja (§9), con el elegido entero a la vista: al elegir uno, se lleva a la vista con `scrollIntoView({ block: 'nearest', inline: 'nearest' })`.
- La página no desborda.
- No se parten en dos filas: un `.segmented` partido se lee como dos grupos.

### 13.5 Pruebas

- **Configuración:**
  - el `.segmented` con los seis rangos en orden y las etiquetas de Cartera, en es y en;
  - sin tabla de segmentos, sin «Guardar segmentos», y con el hint;
  - `?ir=segmento:31_a_60` llega a ese rango, y `?ir=segmento:tramo_2` se ignora;
  - a 360, la página no desborda y el rango elegido queda entero dentro de la caja.
- **Campaña:**
  - «Por segmento», con seis filas y sin la columna «Días de atraso»;
  - el `.segmented` del lote, con seis campañas y sus filas, en el orden de los rangos;
  - a 360, elegir la sexta la deja entera a la vista;
  - el prefijo de un problema lleva la etiqueta;
  - con la interfaz en inglés, «Nombre de la campaña» lleva la etiqueta en inglés y el nombre la lleva en español.
- **Previsualización:**
  - `sin_dias_atraso`, con «Fuera de los rangos» y su detalle;
  - un producto con más de 120 días ajustados cae entre los productos fuera de las campañas;
  - el hint nuevo de esa sección.
- **Seguimiento:**
  - una lista con campañas viejas y nuevas: «Tramo 2» igual en es y en, y «9 a 30 días» / "9 to 30 days";
  - el filtro, con sus dos `optgroup` y sin grupos cuando hay un solo tipo;
  - filtrar por una etiqueta de antes;
  - el encabezado del detalle, en una campaña vieja y en una nueva.
- **En ningún texto de las tres pantallas** aparece una clave de rango (`/\b\d+_a_\d+\b/`).
- **axe** en claro, oscuro y 360, en la configuración y en una previsualización de seis campañas.
- **Capturas para `leader_designer`,** en claro:
  - el panel «Segmentos y mensajes», a 1280 en es y en, y a 360 en es;
  - «Mensaje», por segmento, a 1280 y a 360 en es;
  - la previsualización de un lote de seis campañas:
    - a 1280, en es y en;
    - a 360, en es, con la sexta elegida;
  - las fichas del lote a 360, en es;
  - la lista del seguimiento con campañas viejas y nuevas, a 1280 en es y en;
  - las exclusiones con «Fuera de los rangos», a 1280 en es.

### 13.6 Textos

Nuevos:

| Clave | es | en |
|---|---|---|
| `whatsmkt.seguimiento.filtro.anteriores` | Segmentos anteriores | Earlier segments |

Se reusan, sin copiarlas: `cartera.segmentos.rango.preventiva`, `cartera.segmentos.rango.dias` y `cartera.segmentos.calculado` (T-NUC-F6).

Cambian:

| Clave | es | en |
|---|---|---|
| `whatsmkt.configuracion.segmentosHint` | Son los rangos del Segmento Financiero, los mismos de Cartera, con los días de atraso ajustados a la fecha de envío. No se editan aquí. Un producto sin días de atraso, o con más de 120, no entra en ninguna campaña por segmento. | These are the Financial Segment ranges, the same as in Portfolio, with the days overdue adjusted to the send date. They are not edited here. A product with no days overdue, or with more than 120, is in no by-segment campaign. |
| `whatsmkt.codigo.sin_dias_atraso` | Fuera de los rangos | Outside the ranges |
| `whatsmkt.exclusiones.sin_dias_atraso` | (§8) | (§8) |
| `whatsmkt.previa.fuera.hint` | (§8) | (§8) |
| `whatsmkt.configuracion.nombre.variablesHint` | (§8) | (§8) |

Se retiran, en es y en:

- **Tabla de segmentos:**
  - `whatsmkt.configuracion.sinPiso` y `sinTope`;
  - `col.segmento`, `col.desde` y `col.hasta`;
  - `segmento.etiquetaDe`, `segmento.desdeDe`, `segmento.hastaDe`, `segmento.etiquetaVacia`, `segmento.diasInvalido` y `segmento.rangoInvalido`;
  - `guardarSegmentos`.
- **Columna de días de la campaña:** `whatsmkt.campana.col.dias`, `diasRango`, `diasHasta`, `diasDesde` y `diasTodos`.
- **Errores de la tabla:** `whatsmkt.codigo.segmentos_superpuestos` y `whatsmkt.codigo.segmentos_con_hueco`, solo si el backend saca esos códigos de su enum. Si los deja, la prueba de espejos del backend los sigue pidiendo.

## 14. Las macros del archivo de cada campaña (T-WM-F12)

Decisión del dueño del 2026-12-13, al revisar T-WM-F11 (RF-WM-53; amplía RF-WM-15 y RF-WM-17). El archivo de cada campaña lleva `número` y solo las macros que usa su mensaje, numeradas sin saltos. El mensaje de la campaña se renumera igual. Ejemplo: la definición tiene titular, vencimiento, cuota y saldo, y el mensaje usa las macros 1, 2 y 4. Entonces el archivo lleva 3 macros, y `[$MACRO4$]` pasa a `[$MACRO3$]`.

**Cambio del 2026-12-15 (RF-WM-53):** el archivo numera las macros **por orden de aparición en el mensaje**, no por el orden de la definición.
- **Ejemplo:** la definición tiene titular (1), vencimiento (2) y cuota (3), y el mensaje es «Tu cuota de [cuota] vence el [vencimiento], [titular]». Queda cuota = MACRO1, vencimiento = MACRO2 y titular = MACRO3, y el archivo sale con `número`, cuota, vencimiento y titular, en ese orden.
- Una variable repetida usa la misma macro.
- El mensaje guardado en la configuración sigue con la numeración de la definición.
- Las campañas creadas antes conservan su archivo.

Hay dos numeraciones, y cada pantalla muestra una sola:

| Dónde | Numeración |
|---|---|
| Configuración: el editor del mensaje, desde la fase B (§17.3) | La del archivo: el orden de aparición en el mensaje |
| Configuración: «Macros de …» (§17.8) y el constructor | La de la definición |
| Campaña: la tabla «Columnas de la definición» (§3.3) y el bloque de solo lectura de «Mensaje» (§3.4) | La de la definición |
| Previsualización: la muestra de cada campaña | La del archivo de esa campaña |
| Ficha «Para subir a WhatsMKT» y detalle del seguimiento: «Texto del mensaje» | La del archivo de esa campaña |

### 14.1 La previsualización

- **La muestra** sigue saliendo de `cabeceras`, que ahora trae solo las macros del archivo. Cada encabezado lleva el nombre tal como va en el archivo, «[$MARCRO3$]», con la errata de RF-WM-11 y S-WM-5, y debajo su etiqueta, «Saldo». Esa etiqueta es lo que une la columna con la macro de la configuración. El marcador del mensaje, en cambio, es `[$MACRO3$]`, sin errata.
- **El «Mensaje de ejemplo»** («Así lo verá el cliente») no cambia: las macros ya van reemplazadas por sus valores, así que no se ve ningún número. Sus valores son los de la primera fila de productos de la muestra, y no queda ningún `[$MACROn$]` sin reemplazar.
- **El detalle de `macro_vacia`** usa el número de la macro en el archivo de esa campaña, con su etiqueta: «La macro 3 (Saldo) queda vacía…». Es el mismo número de la muestra y de la ficha, también en el detalle del seguimiento.
- **No se muestra el mensaje renumerado,** con sus marcadores, en la previsualización. Se ve en la ficha, que es donde se copia. Mostrarlo dos veces no ayuda a decidir si se crea la campaña.
- **El aviso de renumeración** (§14.2) va bajo el título «Muestra», como `.field__hint`, cuando la campaña se renumeró.

### 14.2 El aviso de renumeración

Una campaña está **renumerada** cuando el número de alguna macro de su archivo no es el de la definición: porque deja fuera una macro o, desde el 2026-12-15, porque el mensaje las nombra en otro orden.

- **El dato lo manda el backend** como un booleano por campaña: en la previsualización, en la ficha al crear y en el detalle del seguimiento. El nombre lo elige el coordinator, por ejemplo `macros_renumeradas`. El frontend no lo calcula comparando con la definición, porque en el seguimiento no tiene la definición con que se creó.
- **Texto:** `whatsmkt.macros.renumeradas`, un solo texto para los tres lugares (cambia el 2026-12-15, §17.9):
  - es: «Este archivo lleva solo las macros que usa su mensaje, numeradas desde 1 en el orden en que aparecen. Por eso los números pueden no coincidir con los de la definición.»
  - en: "This file only has the macros its message uses, numbered from 1 in the order they appear. That is why the numbers may not match the ones in the definition."
- **Dónde va:**
  - en la previsualización, bajo el título «Muestra»;
  - en la ficha y en el detalle del seguimiento, bajo el valor de «Texto del mensaje»: `.field__hint`, a todo el ancho del valor, y también a 360, donde el `dl` se apila.
- **No va:**
  - en una campaña que no se renumeró, es decir, cuando el mensaje usa todas las macros de la definición;
  - en una campaña creada antes de T-WM-F12 (RF-WM-16);
  - en la configuración, que no cambia.
- **Un mensaje sin macros** da un archivo solo con `número`. Si la definición tiene macros, la campaña está renumerada y lleva el aviso: su archivo no tiene las columnas que se ven en la tabla de la definición.
- **No es una advertencia:** va en texto apagado, sin `.notice` ni icono. No bloquea ni pide nada: explica por qué los números difieren.

### 14.3 El aviso de más de 5 macros (DU-WM-1)

- Sale de la tabla de la definición (§3.3) y pasa a la previsualización, por campaña: un `.field__hint` bajo la muestra cuando el archivo de esa campaña lleva más de 5 macros.
- Una definición con 7 macros cuyos mensajes usan 3 ya no avisa.
- Texto: `whatsmkt.previa.cincoMacros`:
  - es: «WhatsMKT publica hasta 5 variables por mensaje; esta campaña usa {n}.»
  - en: "WhatsMKT states up to 5 variables per message; this campaign uses {n}."
- Sigue sin bloquear.
- **Se retira con la fase B:** desde T-WM-F5, más de 5 macros es un error, no un aviso (§17.5).

### 14.4 Lo que no cambia

- La tabla «Columnas de la definición» de la campaña (`data-columnas-tabla`, §3.3), con la definición entera y su numeración.
- El bloque de solo lectura de cada `select` de «Mensaje» (§3.4), con los marcadores resaltados y su etiqueta en `title`: es el mensaje guardado, con la numeración de la definición, igual que en la configuración.
- La configuración entera, con el editor y la barra «Insertar macro».
- La ficha y el detalle de una campaña creada antes de T-WM-F12.

### 14.5 Pruebas

La API falsa usa una definición de 4 macros: titular, vencimiento, cuota y saldo.

- **Previsualización:**
  - un mensaje que usa las macros 1, 2 y 4 muestra tres columnas de macro, «[$MARCRO1$]», «[$MARCRO2$]» y «[$MARCRO3$]», con las etiquetas titular, vencimiento y saldo, y el aviso de renumeración;
  - en esa campaña, «Así lo verá el cliente» lleva los valores de la primera fila de productos y ningún `[$MACROn$]`;
  - una exclusión `macro_vacia` del saldo dice «La macro 3 (Saldo)…», no «La macro 4»;
  - un mensaje que usa las 4 macros no lleva el aviso;
  - un mensaje sin macros deja solo «Número» en la muestra, con el aviso;
  - **orden de aparición (2026-12-15):** «Tu cuota de [cuota] vence el [vencimiento], [titular]», con la definición titular (1), vencimiento (2) y cuota (3), da las columnas «[$MARCRO1$]» cuota, «[$MARCRO2$]» vencimiento y «[$MARCRO3$]» titular, con el aviso. La ficha copia «Tu cuota de [$MACRO1$] vence el [$MACRO2$], [$MACRO3$]».
- **Lote por segmento:** dos campañas con columnas distintas. Al cambiar de campaña en el `.segmented`, cambian las columnas de la muestra y aparece o desaparece el aviso.
- **Ficha:**
  - «Texto del mensaje» lleva `[$MACRO3$]` donde la configuración dice `[$MACRO4$]`;
  - «Copiar» copia ese texto;
  - el aviso va debajo, también a 360.
- **Seguimiento:** el detalle de una campaña renumerada lleva el aviso, y el de una campaña vieja no.
- **Lo que no cambia:** en la tabla de la definición, la fila del saldo sigue con «4» en «Macro» y `[$MARCRO4$]` en «Encabezado», y el bloque de «Mensaje» de la campaña sigue con `[$MACRO4$]`.
- **5 macros:**
  - una campaña cuyo archivo lleva 6 macros muestra `whatsmkt.previa.cincoMacros`;
  - una definición de 7 macros con un mensaje que usa 3 no lo muestra;
  - bajo la tabla de la definición ya no hay aviso.
- **axe** en claro, oscuro y 360, en la previsualización y en la ficha de una campaña renumerada.

**Capturas para `leader_designer`,** en claro:

- la previsualización con la muestra renumerada y su aviso: a 1280 en es y en, y a 360 en es;
- la ficha de esa campaña, con «Texto del mensaje» y el aviso: a 1280 y a 360 en es;
- el detalle del seguimiento de esa campaña, a 1280 en es.

### 14.6 Textos

Nuevos:

| Clave | es | en |
|---|---|---|
| `whatsmkt.macros.renumeradas` | Este archivo lleva solo las macros que usa su mensaje, numeradas desde 1 en el orden en que aparecen. Por eso los números pueden no coincidir con los de la definición. | This file only has the macros its message uses, numbered from 1 in the order they appear. That is why the numbers may not match the ones in the definition. |
| `whatsmkt.previa.cincoMacros` | WhatsMKT publica hasta 5 variables por mensaje; esta campaña usa {n}. | WhatsMKT states up to 5 variables per message; this campaign uses {n}. |

Se retira, en es y en: `whatsmkt.archivo.cincoMacros`, el aviso bajo la tabla de la definición.

## 15. El lote es una campaña (T-WM-F13)

Decisión del dueño del 2026-12-13, al revisar T-WM-F12 (RF-WM-54; amplía RF-WM-14, RF-WM-23, RF-WM-35 y RF-WM-40). En un lote por segmento:

- **Los supervisores van una sola vez,** en el primer archivo del lote.
- **Los segmentos que usan exactamente el mismo texto salen en una sola campaña,** con un solo archivo, sean rangos seguidos o no.

Esta sección manda sobre §3.7, §3.8, §3.10, §4 y §13.1 donde hablan de «el segmento» de una campaña.

### 15.1 Cómo se nombra una campaña con varios segmentos

- **Las etiquetas de §13.1, en el orden de los rangos,** unidas como una enumeración del idioma: «Preventiva y 31 a 60 días», o «31 a 60, 61 a 90 y 91 a 120 días».
- **«días» va una sola vez, al final.** Los rangos anteriores al último llevan la forma corta `whatsmkt.segmentos.rangoCorto`, «31 a 60» / "31 to 60". Preventiva no lleva «días», así que nunca cambia.
- **La enumeración** usa `Intl.ListFormat` del idioma de la interfaz, con `type: 'conjunction'`. En es queda «a, b y c». En en queda "a, b, and c": la coma antes de "and" es la de `Intl` y se acepta.
- **No se resumen rangos seguidos.** «31 a 60, 61 a 90 y 91 a 120 días» no se escribe «31 a 120 días»: son tres segmentos, y cada uno tiene su campaña en otros lotes.
- **Con un solo segmento,** la etiqueta de §13.1, como hoy.

Vale en:

- el `.segmented` del lote, en la previsualización y en las fichas;
- «Nombre de la campaña {segmento}:»;
- la columna «Segmento» y el encabezado del detalle del seguimiento;
- el prefijo de un problema de esa campaña.

**En el nombre de la campaña,** el backend arma `{segmento}` siempre en español, con la misma forma: «31 a 60, 61 a 90 y 91 a 120 días». Ocupa hasta 47 caracteres con cinco rangos. Si el nombre pasa de 75, va `nombre_largo` en esa campaña, como hoy (§3.7), y no se crea. No se recorta el segmento: el analista acorta la plantilla.

### 15.2 La previsualización

- **El `.segmented` del lote** lleva una opción por campaña, en el orden de su primer rango, con la etiqueta de §15.1 y sus filas: «Preventiva y 31 a 60 días (610) · 1 a 8 días (480)». A 360 se desplaza dentro de su caja, como hoy (§13.4).
- **Por qué se unieron:** en el bloque de una campaña con varios segmentos, bajo el nombre, un `.field__hint`:
  - `whatsmkt.previa.segmentosUnidos`, «Una sola campaña para Preventiva y 31 a 60 días: usan el mismo mensaje.»;
  - con un solo segmento no va.
- **Los supervisores:** la cifra «Supervisión» muestra lo que lleva cada archivo. La primera campaña lleva 2, y las demás 0.
  - En las campañas con 0, bajo las cifras, un `.field__hint` con `whatsmkt.supervision.soloPrimera`: «Sin supervisores: en un lote van solo en la primera campaña, para que cada supervisor reciba un solo mensaje.»
  - En la primera no se agrega nada.
  - En el modo global no aplica: hay una sola campaña.
- **Las exclusiones** de una campaña con varios segmentos suman la columna «Segmento», después de «Pagaré», con la etiqueta del segmento de cada producto, según §13.1. La cabecera reusa `whatsmkt.seguimiento.col.segmento`. Con un solo segmento, la columna no va, porque repetiría el mismo valor en cada fila.
- **La muestra no cambia:** no lleva el segmento de cada fila.

### 15.3 El bloque «Mensaje», por segmento

No cambia: siguen las seis filas, una por rango, cada una con su `select`. No se avisa ahí que dos rangos saldrán juntos, porque la previsualización se recalcula sola con cada cambio y lo dice en la misma página (§15.2). Además, dos textos guardados distintos pueden tener el mismo texto, y eso solo se sabe bien al previsualizar.

### 15.4 Ficha y detalle del seguimiento

- **Ficha «Para subir a WhatsMKT»:**
  - el `.segmented` de las fichas lleva las etiquetas de §15.1;
  - el mismo `whatsmkt.previa.segmentosUnidos` cuando la campaña elegida tiene varios segmentos, debajo del `.segmented`, al empezar el bloque de esa campaña y antes de «1. Descarga los archivos». No va encima del `.segmented`: el aviso de éxito es del lote, y el hint es de la campaña que se elige;
  - el número de «¿Cuántos teléfonos tiene en su Lista de contactos?» es el de su archivo: con supervisores solo en la primera.
- **Detalle del seguimiento:**
  - encabezado «Campaña 37 · 31 a 60, 61 a 90 y 91 a 120 días · lote 12»;
  - bajo las cifras, `whatsmkt.supervision.soloPrimera` cuando la campaña es por segmento y su supervisión es 0. Las campañas creadas antes de T-WM-F13 llevan supervisores en cada una, así que no les aparece;
  - las exclusiones llevan la columna «Segmento» cuando la campaña tiene varios.

### 15.5 La lista del seguimiento

- **Columna «Segmento»:** la etiqueta de §15.1, entera, sin resumir. Con cinco rangos son unos 47 caracteres, y la celda parte la línea como cualquier otra. Un resumen como «5 segmentos» obligaría a abrir la campaña para saber cuáles.
- **Filtro «Segmento»:** las opciones siguen siendo un segmento cada una, según §13.2. No se ofrecen combinaciones. Una campaña aparece al filtrar por cualquiera de sus segmentos: «61 a 90 días» encuentra la campaña de «31 a 60, 61 a 90 y 91 a 120 días».
- **El backend manda la lista de segmentos de cada campaña,** en el orden de los rangos. Una campaña vieja manda una lista de uno. El nombre del campo lo elige el coordinator.

### 15.6 Pruebas

La API falsa arma un lote de 3 campañas:

- Preventiva y 31 a 60 días, con el mismo texto en dos textos guardados distintos;
- 1 a 8 días;
- 61 a 90 y 91 a 120 días, con las copias de §13.3.

Las pruebas:

- **Previsualización:**
  - el `.segmented` va en el orden de los primeros rangos, con las etiquetas de §15.1 en es y en;
  - el hint de segmentos unidos aparece solo en las campañas con varios segmentos;
  - la primera campaña tiene supervisión 2 y las otras 0, con `whatsmkt.supervision.soloPrimera`;
  - las exclusiones llevan la columna «Segmento» solo en las campañas unidas;
  - con la interfaz en en, el nombre lleva «Preventiva y 31 a 60 días», en español.
- **Nombre:** una unión de cinco rangos con una plantilla larga da `nombre_largo` en esa campaña.
- **Ficha:** las etiquetas, el hint y la cantidad sin supervisores en la segunda.
- **Seguimiento:**
  - la columna lleva la etiqueta entera;
  - filtrar por «91 a 120 días» encuentra la campaña unida;
  - el detalle de la segunda lleva el aviso de supervisores, y el de una campaña vieja no.
- **axe** en claro, oscuro y 360, en la previsualización y en la ficha del lote.

**Capturas para `leader_designer`,** en claro:

- previsualización con la campaña unida elegida: a 1280 en es y en, y a 360 en es;
- previsualización con la segunda campaña elegida, que tiene supervisión 0 y el aviso: a 1280 en es;
- ficha del lote a 1280 en es;
- lista del seguimiento con la campaña unida, a 1280 en es;
- detalle de la campaña unida, a 1280 en es.

### 15.7 Textos

| Clave | es | en |
|---|---|---|
| `whatsmkt.segmentos.rangoCorto` | {desde} a {hasta} | {desde} to {hasta} |
| `whatsmkt.previa.segmentosUnidos` | Una sola carga para {segmentos}: usan el mismo mensaje. (§16) | A single load for {segmentos}: they use the same message. (§16) |
| `whatsmkt.supervision.soloPrimera` | Sin supervisores: en una campaña van solo en la primera carga, para que cada supervisor reciba un solo mensaje. (§16) | No supervisors: in a campaign they only go in the first load, so each supervisor gets a single message. (§16) |

Se reusan `cartera.segmentos.rango.*` y `whatsmkt.seguimiento.col.segmento`. No se retira ninguna clave.

## 16. La campaña y sus cargas (T-WM-F13, RF-WM-55)

Decisión del dueño del 2026-12-14, al revisar T-WM-F13: en todas las pantallas del módulo, **la campaña es el lote** y **cada archivo es una carga**. Vale para la creación, la ficha, el seguimiento, las descartadas y el informe.

- **Cada carga se sigue subiendo a WhatsMKT como su propia campaña de la plataforma,** con su nombre, su mensaje y su lista, y cada una importa su propio informe.
- **Solo cambian los textos.** La API, los códigos y la base siguen llamando `campana` a la carga y `lote` a la campaña.
- **El número de la campaña es el número de lote.** «Campaña 12» es el lote 12. Cada carga conserva su número de siempre (`id`): «Carga 41». No se renumeran las cargas dentro de la campaña.
- **Una campaña global o de un solo segmento** es una campaña con una carga. Se dice igual: «campaña 12, 1 carga».
- **Lo que copia un campo de WhatsMKT conserva su nombre:** en la ficha, «Nombre de campaña» y el bloque «Datos del formulario de WhatsMKT» siguen como están.
- **En inglés,** la campaña es "campaign" y la carga es "load", como en «Generar carga» / "Generate load". No se usa "upload", que ya nombra las cargas de sábanas, ni "batch".

Esta sección manda sobre los textos de §3 a §15 donde dicen «campaña» por cada archivo, o «lote».

### 16.1 La creación

- **El botón dice siempre «Crear campaña»,** con una carga o con varias. Se retira `whatsmkt.crear.varias`. Cuántas cargas lleva lo dice el resumen, justo encima.
- **El resumen** dice «Se creará una campaña con 3 cargas · 1,445 filas en total», y con una sola, «Se creará una campaña con 1 carga · 1,000 filas».
- **El `.segmented`** se llama «Cargas de la campaña» y sus opciones no cambian: las etiquetas de §15.1.
- **«Nombre en WhatsMKT»:** la sección del nombre se llama así, porque es el nombre que cada carga lleva en la plataforma. El nombre resultante de cada carga se titula «Nombre de la carga {segmento}:».
- **«Productos fuera de la campaña»:** ya no se dice «de las campañas», porque esos productos no entran en ninguna carga de la campaña.

### 16.2 La ficha «Para subir a WhatsMKT»

- **El aviso de éxito** nombra la campaña por su número de lote y dice cuántas cargas lleva: «Se creó la campaña 12 con 3 cargas. Sube cada carga a WhatsMKT como su propia campaña, con estos datos.»
- **Con una sola carga,** `whatsmkt.subir.creada` pasa a usar `{lote}` en vez de `{id}`: «Se creó la campaña 12 con 1 carga. Súbela a WhatsMKT con estos datos.»
- **El botón del paso 3** dice «Ir al seguimiento de la carga», porque lleva al detalle de la carga elegida.
- **No cambian:** «Nombre de campaña», «Datos del formulario de WhatsMKT» y «Armar otra campaña».

### 16.3 El seguimiento, las descartadas y el informe

- **Cada fila de la lista es una carga.**
  - El título del panel dice «Cargas».
  - La columna «Lote» pasa a «Campaña», con el mismo número.
  - «#» sigue siendo el número de la carga.
- **El filtro «Lote»** pasa a «Campaña», y el enlace del número dice «Ver solo la campaña {lote}».
- **El encabezado del detalle** dice «Carga 41 · Preventiva y 31 a 60 días · campaña 13», y en una carga global, «Carga 41 · campaña 13».
- **Descartar, restaurar y eliminar** hablan de la carga: «Descartar la carga 41», «Se descartó la carga 41.».
  - El cuerpo de eliminar aclara que las demás cargas de la campaña no cambian.
  - Descartar o eliminar una carga no toca a las otras: es lo que hace la API.
- **El informe es de cada carga:** «Esta carga ya tiene un informe», y el aviso de pendiente dice «cuando la carga se haya enviado».

### 16.4 Los textos

Los que cambian:

| Clave | es | en |
|---|---|---|
| `whatsmkt.crear.una` | Crear campaña (sin cambio) | Create campaign (sin cambio) |
| `whatsmkt.crear.varias` | se retira | se retira |
| `whatsmkt.previa.resumenVarias` | Se creará una campaña con {n} cargas · {filas} filas en total | One campaign with {n} loads will be created · {filas} rows in total |
| `whatsmkt.previa.resumenUna` | Se creará una campaña con 1 carga · {filas} filas | One campaign with 1 load will be created · {filas} rows |
| `whatsmkt.previa.campanas` | Cargas de la campaña | Loads in the campaign |
| `whatsmkt.previa.segmentosUnidos` | Una sola carga para {segmentos}: usan el mismo mensaje. | A single load for {segmentos}: they use the same message. |
| `whatsmkt.supervision.soloPrimera` | Sin supervisores: en una campaña van solo en la primera carga, para que cada supervisor reciba un solo mensaje. | No supervisors: in a campaign they only go in the first load, so each supervisor gets a single message. |
| `whatsmkt.previa.cincoMacros` | WhatsMKT publica hasta 5 variables por mensaje; esta carga usa {n}. | WhatsMKT states up to 5 variables per message; this load uses {n}. Se retira con la fase B (§17.9). |
| `whatsmkt.previa.sinExclusiones` | Ninguno de esta carga queda fuera. | None from this load is left out. |
| `whatsmkt.previa.exclusionesTruncadas` | Se muestran las primeras {mostradas} de {total}. La lista completa estará en el seguimiento de la carga después de crear la campaña. | Showing the first {mostradas} of {total}. The full list will be in the load's tracking once the campaign is created. |
| `whatsmkt.previa.resumenFuera` | · {n} productos fuera de la campaña | · {n} products outside the campaign |
| `whatsmkt.previa.resumenFueraUno` | · 1 producto fuera de la campaña | · 1 product outside the campaign |
| `whatsmkt.previa.fuera.titulo` | Productos fuera de la campaña ({n}) | Products outside the campaign ({n}) |
| `whatsmkt.previa.fuera.hint` | No entran en ninguna carga: no caen en ningún rango del Segmento Financiero, o su rango se quedó sin productos. | They are in no load: they fall in no Financial Segment range, or their range was left with no products. |
| `whatsmkt.previa.fuera.truncadas` | Se muestran las primeras {mostradas} de {total}. La lista completa estará en el seguimiento de cualquier carga de la campaña después de crearla. | Showing the first {mostradas} of {total}. The full list will be in the tracking of any load of the campaign once it is created. |
| `whatsmkt.mensaje.modo.segmentoHint` | Un mensaje por segmento: la campaña lleva una carga por cada segmento con productos, y los segmentos con el mismo mensaje van en una sola carga. | One message per segment: the campaign has a load for each segment with products, and segments with the same message go in a single load. |
| `whatsmkt.mensaje.modo.globalHint` | Un solo mensaje para toda la selección: la campaña lleva una sola carga. | A single message for the whole selection: the campaign has a single load. |
| `whatsmkt.mensaje.sinProductos` | Sin productos en esta selección: no genera carga. | No products in this selection: it creates no load. |
| `whatsmkt.seccion.nombre` (titula también el panel de la plantilla en Configuración) | Nombre en WhatsMKT | Name in WhatsMKT |
| `whatsmkt.nombre.resultante` | Nombre de la carga {segmento}: | Load name {segmento}: |
| `whatsmkt.subir.creadas` | Se creó la campaña {lote} con {n} cargas. Sube cada carga a WhatsMKT como su propia campaña, con estos datos. | Campaign {lote} was created with {n} loads. Upload each load to WhatsMKT as its own campaign, with this data. |
| `whatsmkt.subir.creada` | Se creó la campaña {lote} con 1 carga. Súbela a WhatsMKT con estos datos. | Campaign {lote} was created with 1 load. Upload it to WhatsMKT with this data. |
| `whatsmkt.subir.irSeguimiento` | Ir al seguimiento de la carga | Go to the load's tracking |
| `whatsmkt.seguimiento.intro` | Las cargas de cada campaña y el informe de cada una. | The loads of each campaign and the report of each one. |
| `whatsmkt.seguimiento.enConstruccion` | Esta pantalla está en construcción. Aquí verás las cargas de cada campaña, importarás el informe de WhatsMKT de cada carga y revisarás cuántos productos se enviaron y cuántos no. | This screen is under construction. Here you will see the loads of each campaign, import the WhatsMKT report of each load and check how many products were sent and how many were not. |
| `whatsmkt.seguimiento.lista` | Cargas | Loads |
| `whatsmkt.seguimiento.tabla` | Cargas de WhatsMKT | WhatsMKT loads |
| `whatsmkt.seguimiento.filtro.lote` | Campaña | Campaign |
| `whatsmkt.seguimiento.col.lote` | Campaña | Campaign |
| `whatsmkt.seguimiento.vacia` | No hay cargas con estos filtros. | There are no loads with these filters. |
| `whatsmkt.seguimiento.verLote` | Ver solo la campaña {lote} | Show only campaign {lote} |
| `whatsmkt.seguimiento.encabezado` | Carga {id} · {segmento} · campaña {lote} | Load {id} · {segmento} · campaign {lote} |
| `whatsmkt.seguimiento.encabezadoGlobal` | Carga {id} · campaña {lote} | Load {id} · campaign {lote} |
| `whatsmkt.seguimiento.descartada` | Se descartó la carga {id}. | Load {id} was discarded. |
| `whatsmkt.seguimiento.restaurada` | Se restauró la carga {id}. | Load {id} was restored. |
| `whatsmkt.seguimiento.eliminada` | Se eliminó la carga {id}. | Load {id} was deleted. |
| `whatsmkt.seguimiento.fueraLote` | Productos fuera de la campaña {lote} ({n}) | Products outside campaign {lote} ({n}) |
| `whatsmkt.seguimiento.pendientes` | {n} cargas pendientes del informe | {n} loads with the report pending |
| `whatsmkt.seguimiento.pendientesUna` | 1 carga pendiente del informe | 1 load with the report pending |
| `whatsmkt.seguimiento.yaDescartada` | Esta carga ya estaba descartada: alguien la descartó mientras tanto. Se actualizó la lista. | This load was already discarded: someone discarded it in the meantime. The list was refreshed. |
| `whatsmkt.seguimiento.pendiente.aviso` | Falta importar el informe de WhatsMKT. Cuando la carga se haya enviado, descárgalo de WhatsMKT e impórtalo aquí. | The WhatsMKT report has not been imported yet. Once the load is sent, download it from WhatsMKT and import it here. |
| `whatsmkt.informe.descartada` | Esta carga está descartada: restáurala para importar su informe. | This load is discarded: restore it to import its report. |
| `whatsmkt.informe.yaImportado` | Esta carga ya tiene un informe | This load already has a report |
| `whatsmkt.confirmar.descartar.titulo` | Descartar la carga {id} | Discard load {id} |
| `whatsmkt.confirmar.restaurar.titulo` | Restaurar la carga {id} | Restore load {id} |
| `whatsmkt.confirmar.eliminar.titulo` | Eliminar definitivamente la carga {id} | Delete load {id} permanently |
| `whatsmkt.confirmar.eliminar.cuerpo` | Se borran la carga, su lista de contactos, sus filas, exclusiones e informe. Las demás cargas de la campaña, la biblioteca de adjuntos y los mensajes no cambian. No se puede deshacer. | The load, its contact list, rows, exclusions and report are deleted. The other loads of the campaign, the attachment library and the messages do not change. This cannot be undone. |
| `whatsmkt.codigo.sin_productos` | Ningún segmento tiene productos después de las exclusiones: no se crea la campaña. | No segment has products after the exclusions: the campaign is not created. |
| `whatsmkt.codigo.informe_ya_importado` | Esta carga ya tiene un informe; confirma para reemplazarlo. | This load already has a report; confirm to replace it. |
| `whatsmkt.codigo.campana_descartada` | La carga está descartada. Restáurala primero. | The load is discarded. Restore it first. |
| `whatsmkt.codigo.campana_no_descartada` | Solo se puede eliminar una carga descartada. Descártala primero. | Only a discarded load can be deleted. Discard it first. |

Los que **no cambian,** porque «campaña» ya es la campaña entera o un campo de WhatsMKT:

- `whatsmkt.campana.titulo` «Campaña de WhatsMKT», `campana.intro`, `campana.enConstruccion`, `campana.sinSeleccion` y `campana.sinCantidad`;
- `creada.otra` «Armar otra campaña», `problema.sin_mensaje.global` «Elige el mensaje de la campaña» y `codigo.sin_supervisores`;
- `subir.dato.nombre` «Nombre de campaña», que es un campo de WhatsMKT;
- `seguimiento.sinCampanas` «Todavía no hay campañas. Se crean en la pantalla de Campaña.»;
- toda la configuración: `configuracion.intro`, `globalesHint`, `volver.*`, `segmentosHint`, `nombre.hint`, `nombre.variablesHint` y `definicion.hint`. Cada una habla de la campaña entera, o de la plantilla del nombre, que no cambia.

Las claves que se agreguen en este corte y que digan «campaña» o «lote» siguen la misma regla.

### 16.5 Pruebas y capturas

- **Creación, con el lote de §15.6:**
  - el botón dice «Crear campaña», también con 3 cargas;
  - el resumen dice «Se creará una campaña con 3 cargas», y en modo global, «con 1 carga»;
  - el `.segmented` se llama «Cargas de la campaña».
- **Ficha:** «Se creó la campaña 12 con 3 cargas», y con una sola carga, «Se creó la campaña 12 con 1 carga». «Nombre de campaña» sigue igual.
- **Seguimiento:**
  - los encabezados de columna «Campaña» y el filtro «Campaña»;
  - el encabezado del detalle «Carga 41 · … · campaña 13»;
  - el título del diálogo «Descartar la carga 41» y el aviso «Se descartó la carga 41.».
- **Códigos:** `campana_descartada` muestra «La carga está descartada…».
- **Un barrido:** en es.json, ninguna clave `whatsmkt.*` de §16.4 conserva «campaña» donde la tabla dice «carga». En en.json, ninguna clave `whatsmkt.*` dice "batch".
- **axe** en claro, en la previsualización y en la lista del seguimiento.

**Capturas r3 para `leader_designer`,** en claro a 1280:

- la previsualización con la campaña unida elegida, en es y en: resumen, `.segmented`, hint, «Nombre en WhatsMKT» y botón;
- la ficha en es;
- la lista del seguimiento en es;
- el detalle de una carga en es;
- el diálogo «Descartar la carga …» en es.

## 17. Fase B: el mensaje con variables y funciones (T-WM-D2, RF-WM-45 a RF-WM-52)

El editor del mensaje (§5.1, en el editor común desde A3, §13.7 del motor) suma las variables de la cartera con sus funciones. Insertar una variable crea una columna de macro en la definición por defecto, o reusa la que ya lleva lo mismo, y el mensaje sigue guardando `[$MACROn$]` en texto plano (RF-WM-17). Lo construyen:

- **T-WM-F5:** la píldora, los avisos, la sexta macro, el resumen y el 409, de §17.1 a §17.7;
- **T-WM-F6:** qué mensajes usan cada macro, en §17.8.

Esta sección manda sobre §5.1 y sobre §13.7 del motor donde digan otra cosa.

**Lo que no cambia:**
- una columna guardada nunca se modifica;
- quitar una píldora no borra su columna;
- un mensaje nunca altera a otro;
- las campañas ya creadas conservan su versión de mensaje y de definición.

### 17.1 Nada se escribe hasta guardar

- **Insertar una variable no toca la definición.** La columna nueva queda **pendiente** y se crea al guardar, junto con el mensaje (RF-WM-48). Por eso el aviso dice «Al guardar se agrega…» y no «Se agregó…», como el ejemplo de RF-WM-46: decir que ya se agregó sería falso hasta guardar.
- **La columna pendiente no tiene número en la definición** hasta guardar: el resumen lo da (§17.6). En el editor no hace falta, porque la píldora muestra el número del archivo de la campaña (§17.3), que no depende de la definición.
- **«Descartar cambios»** descarta también las columnas pendientes, porque no se escribió nada.
- **Una sola regla para todos los avisos:** la del guardado (RF-WM-46 y §6.1 del plan). Una columna se reusa si tiene la misma variable, las mismas funciones en el mismo orden, los mismos parámetros y la misma marca de obligatoria (§17.3). Si F5 calcula los avisos en el cliente, una prueba compara su resultado con el resumen de B11 en los mismos casos: el aviso y el resumen nunca pueden decir cosas distintas.

### 17.2 El buscador

- **Qué ofrece,** por tema (§13.3 del motor):
  - en «Columnas del archivo», las macros de la definición por defecto, como hasta ahora. Una reusable **entra como la píldora de su variable,** con sus funciones, igual que al abrir un mensaje guardado (§17.3), con `piezaAlInsertar` (§14.1 del motor). Así admite funciones y da los avisos de §17.4 como cualquier otra. Una compuesta entra como su macro;
  - en los demás temas, las variables de la cartera, las mismas que en Columnas de carga;
  - el «Enlace de WhatsApp».
- **La línea de alcance se retira** (`textoEnriquecido.alcance.whatsmkt.mensaje`): ya no hay variables que falten.
- **Sin definición por defecto** no hay dónde agregar columnas: el buscador ofrece solo el «Enlace de WhatsApp». Arriba del editor sigue `whatsmkt.mensaje.sinMacros`, con el texto nuevo de §17.9.
- **La definición destino es la guardada como por defecto** (S-WM-10). Si en «Archivo de carga» hay otra elegida sin guardar (§5), las columnas van igual a la guardada, y el resumen la nombra.

### 17.3 La píldora y su macro

| Caso | La píldora | El panel de la pieza |
|---|---|---|
| Columna guardada reusable: una variable con sus funciones, sin más | «Nombres del titular · mayúsculas», con la insignia «M1» | Bajo su encabezado, en `.field__hint`, `whatsmkt.macro.archivo`, «En el archivo de la campaña: [$MACRO1$].», y `whatsmkt.macro.definicion`, «En la definición: columna 12.». Las funciones se editan como en cualquier pieza. |
| Columna pendiente | Igual, con su insignia «M2» | `macro.archivo` y, en lugar de la columna, `whatsmkt.macro.definicionNueva`: «En la definición: columna nueva, se agrega al guardar.». |
| Columna no reusable: compuesta o con un valor fijo | «Etiqueta», con su insignia «M3» | Sin funciones. `macro.archivo`, `macro.definicion` y `whatsmkt.macro.compuesta`, con el enlace de ir y volver a Columnas de carga (RF-WM-52). |
| Macro que la definición no tiene | «MACRO7», en error, como en F4, sin insignia | — |

- **Qué número muestra el editor: el del archivo de la campaña,** es decir, el orden de aparición en este mensaje (RF-WM-53, 2026-12-15). Es el número que verá WhatsMKT y el que sale en la ficha. El de la definición es un dato del constructor: va solo en el panel, como segunda línea.
  - La primera macro distinta del texto es M1, la segunda M2, y así. Una repetida lleva el mismo número en todas sus apariciones. El «Enlace de WhatsApp» no lleva número.
  - **Se renumera en vivo** al insertar, quitar o mover una píldora, sin anunciarlo: el lector lo oye en el nombre accesible al llegar a la píldora.
  - Una columna pendiente tiene su número igual que las demás, porque no depende de la definición.
  - **La sexta macro distinta** lleva «M6» en el color de error: es la que pasa el tope (§17.5).
- **«Columna n» es siempre la posición en Columnas de carga,** el «N.º» de su lista, que cuenta `número` como la 1. Es el campo `columna` del resumen de B11, no `macro`.
  - **Ejemplo:** la definición tiene `número`, titular, vencimiento y cuota. La cuota es `[$MACRO3$]` en la definición y la columna 4. El panel dice «En la definición: columna 4.», y el aviso, «Usa la columna 4 de la definición…».
  - Vale para el panel (§17.3), los avisos (§17.4) y el resumen (§17.6), y para los rechazos del constructor de §17.12.
  - «MACROn» sigue nombrando la macro por su número en la definición donde ya se usa: «Macros de …» (§17.8) y la tabla de la definición de la campaña (§3.3). Allí no se dice «columna».
- **La insignia:** en mono, chica y apagada, después del nombre y fuera del recorte de 24 letras (§13.5 del motor), para que el número no se corte nunca.
  - Es `aria-hidden`. El nombre accesible lo dice completo, con `whatsmkt.macro.nombreAccesible`: «Nombres del titular, mayúsculas, macro 1».
- **Desde F5, una columna no reusable deja de verse como «MACRO3 · etiqueta»** y pasa a su etiqueta con la insignia: «MACROn» con el número de la definición sería un número que el usuario no verá en el archivo.
- **El título del panel** es el nombre de la píldora, sin «MACROn» (`nombre`, §14.1 del motor): «Saludo compuesto» en la línea y en el panel. Los dos números van debajo, cada uno con su frase.
- **El panel de una compuesta no lleva «Resultado con el registro de la vista previa»** (`sinFunciones`, §14.1 del motor). En este contexto, el valor de ejemplo de una macro es su propio marcador, con el número de la definición: diría `[$MACRO3$]` debajo de «En el archivo de la campaña: [$MACRO1$].». Su valor se ve en «Así lo verá el cliente».
- **Sin la casilla «Obligatoria»** en ninguna píldora (`admiteObligatoria: false`, §14.1 del motor). Aquí una macro vacía ya excluye el producto (`macro_vacia`, D2-2), y marcarla solo agregaría otra columna igual.
  - **Una columna marcada en Columnas de carga** conserva su marca en la píldora, también si le cambian las funciones. Su panel lo dice con una línea más en `notasPanel`, `whatsmkt.macro.obligatoria`, «Marcada como obligatoria en Columnas de carga.».
  - Hace falta decirlo: la marca cuenta para reusar una columna. Sin esa línea, dos píldoras «Titular» con números distintos se verían idénticas.
- **El «Enlace de WhatsApp»** sigue igual y sin insignia: no es una columna.
- **Un mensaje guardado antes de la fase B** se abre con cada macro reusable ya como la píldora de su expresión. Abrirlo no cambia nada: solo se escribe si se edita y se guarda.
- **El gancho del editor común** que dibuja la insignia, las notas del panel, el aviso, el segundo contador e «ir a la píldora» está en §14 del motor. Lo implementa herramientas; F5 no toca `editor-texto.ts`.

### 17.4 El aviso al insertar o cambiar una función

- **Dónde:** una línea bajo el editor, entre la línea de piezas y la vista previa, en `p.field__hint` con `aria-live="polite"`.
  - Muestra el último cambio, y el siguiente la reemplaza.
  - Se vacía al guardar o al descartar.
  - Al abrir un mensaje está vacía.
- **Qué dice:**
  - **Insertar una variable** que ya tiene una columna guardada igual: `whatsmkt.aviso.reusa`, «Usa la columna 12 de la definición, que ya lleva «Nombres del titular, mayúsculas».».
  - **Insertar una variable** sin columna igual: `whatsmkt.aviso.nueva`, «Al guardar se agrega a la definición una columna nueva con «…».».
  - Los avisos hablan de la **definición** y de sus columnas, porque es lo que cambia al guardar. El número del archivo ya lo muestra la insignia.
  - **Insertar una expresión** que ya está en este mensaje: `whatsmkt.aviso.repetida`. Usa la misma columna y no suma una macro.
  - **Cambiar las funciones de una píldora** (agregar, quitar, reordenar o cambiar un parámetro): lo mismo, según la expresión nueva. Si la píldora estaba en una columna guardada, se suma `whatsmkt.aviso.anterior`, «La columna 12 de la definición no cambia, ni los mensajes que la usan.» (RF-WM-49).
  - **Un parámetro** se avisa al salir de su campo, no en cada tecla.
  - **Quitar la última píldora** de una columna guardada: `whatsmkt.aviso.quitada`, «Quitaste «…»: la columna 12 sigue en la definición.» (RF-WM-50).
- **Sin aviso:** insertar el «Enlace de WhatsApp» o una macro no reusable, porque no crean columnas.
- **{expresion}** es la cadena completa, la del nombre accesible de la píldora tal como la arma el editor (§13.5 del motor), sin «con», entre las comillas del idioma (`camposAdicionales.nombreCitado`). Por ejemplo: «Titular, mayúsculas, primeros caracteres 8».
  - Es también la **etiqueta** de la columna nueva (§6.1 del plan), sin comillas. Así, la columna se lee igual en el constructor, en la campaña y aquí.

### 17.5 La sexta macro (RF-WM-47)

- **Qué cuenta:** las macros distintas del mensaje. Las columnas guardadas cuentan por su número y las pendientes por su expresión. Una repetida cuenta una vez, y el «Enlace de WhatsApp» no cuenta (S-WM-11).
- **El contador,** junto al de caracteres y con su misma forma (§13.6 del motor): `whatsmkt.mensaje.macros`, «3 / 5 macros».
  - Al pasar de 5, va en color de error, sin caja, con el tag `tag--error` «Pasa el tope» (`editorTexto.largo.pasa`).
  - Sin tag «Cerca del tope»: con un tope de 5, avisar antes sería ruido.
  - Se anuncia solo al cruzar el tope.
- **Al insertar la sexta,** la píldora se inserta igual, para que no se pierda lo hecho. En lugar de la línea de §17.4 va un `.notice--warning` compacto con `whatsmkt.aviso.sexta`, «WhatsMKT admite hasta 5 macros por mensaje y este ya usa 6. Quita una para poder guardar.».
- **Al guardar con más de 5,** no se abre el resumen.
  - El error `demasiadas_macros` entra en el resumen de errores del editor (§13.6 del motor), y el foco va a él.
  - «Ir al problema» lleva a la primera píldora que pasa el tope, en el orden del texto.
- **En la campaña,** el backend valida el tope al previsualizar y al crear. Un mensaje guardado antes de la fase B con más de 5 macros:
  - da el problema `demasiadas_macros` en el resumen de la previsualización, con «Crear» inactivo;
  - en lugar de «Ir al campo», lleva «Editar en la configuración» (§3.4), a ese segmento.
  - Se retira el hint de §14.3 (`whatsmkt.previa.cincoMacros`): lo que era un aviso ahora es un error.

### 17.6 El resumen antes de guardar (RF-WM-48)

- **Cuándo:** solo si hay columnas pendientes. «Guardar» pide primero el resumen, sin escribir, y lo muestra en un diálogo.
  - **Sin pendientes,** guarda como hoy, sin diálogo: solo cambia el mensaje, y el hint de siempre ya dice su versión.
  - **Mientras se pide el resumen,** «Guardar» queda ocupado: `aria-busy` e inactivo.
  - **Si el resumen trae errores del mensaje,** no se abre el diálogo: van al resumen de errores, como al guardar.
- **El diálogo:** `<dialog>` modal, con el patrón de §10.1 del motor.
  - **Título:** `whatsmkt.guardado.titulo`, «Guardar el mensaje y sus columnas nuevas».
  - **Una lista:**
    1. `guardado.mensaje`: «Mensaje «Preventivo»: versión 3. La 2 no cambia.», o `mensajePrimera` si es nuevo.
    2. `guardado.definicion`: «Definición «Contactos WhatsMKT»: versión 5, con 2 columnas nuevas. La 4 no cambia.», o `definicionUna` con una columna. Debajo, una lista anidada con cada columna nueva, por su número en la definición: `guardado.columna`, «Columna 13: Nombres del titular, mayúsculas». No lleva el marcador: el número del archivo de la campaña ya se ve en la insignia.
    3. Solo si reusa alguna: `guardado.reusadas`, «Usa columnas que ya estaban en la definición: 2 y 3.» (`Intl.ListFormat`), o `reusadaUna`.
  - **Al pie:** `guardado.nota`, «Los otros mensajes y las campañas ya creadas no cambian.».
  - **Botones:** «Guardar» (`.btn--primary`, `save`, `guardado.confirmar`) y «Seguir editando» (`guardado.seguir`).
  - **Al abrir:** el foco va a «Guardar», y el diálogo lleva `aria-labelledby` (el título) y `aria-describedby` (la lista), así que el lector lee el resumen. Escape equivale a «Seguir editando»: no se escribe nada.
- **Al confirmar:**
  - «Guardar» queda ocupado mientras se guarda la definición y, después, el mensaje.
  - Si sale bien, el diálogo se cierra y la región `role="status"` del panel anuncia `guardado.listo`: «Se guardó «Preventivo», versión 3, y «Contactos WhatsMKT», versión 5.».
  - Las píldoras pendientes quedan como columnas guardadas, y el foco va al `select` de textos del panel. El «Guardar» del panel queda inactivo sin cambios, y §11.3 del motor manda el foco al `select` cuando el control que pidió la acción no está disponible.

### 17.7 Si la definición cambió mientras tanto (409)

- **El guardado lleva la versión de la definición** sobre la que se armó el resumen. Si ya no es la vigente, el servidor responde 409 con `definicion_desactualizada` y no escribe nada.
- **La página pide el resumen de nuevo** y lo muestra en el mismo diálogo. Arriba va un `.notice--warning` con `tabindex="-1"` y el foco: `whatsmkt.codigo.definicion_desactualizada`, «La definición «Contactos WhatsMKT» cambió mientras tanto: ahora está en la versión 5. Revisa el resumen: los números de columna pueden ser otros.».
  - El usuario confirma otra vez. Si vuelve a dar 409, el flujo se repite.
- **No se reintenta solo:** el usuario confirmó unos números de columna, y si cambian, los tiene que volver a ver. «Lo reintenta» (§6.1 del plan) es pedir el resumen otra vez; confirmar sigue siendo del usuario.
- **Si el nuevo resumen trae errores,** el diálogo se cierra y los errores van al resumen de errores.
- **Si la definición se guardó y el mensaje no:**
  - el diálogo muestra, en `role="alert"`, `guardado.soloDefinicion`: «Se guardó la definición «Contactos WhatsMKT», versión 5, pero no el mensaje. Lo que escribiste sigue en el editor: vuelve a guardar.»;
  - debajo, el motivo, con el error de siempre;
  - «Seguir editando» cierra el diálogo;
  - al guardar de nuevo, el resumen ya muestra esas columnas como existentes.
  - Ningún mensaje queda apuntando a una macro que no existe (RF-WM-48).
- **Un error antes de escribir** (la red o el servidor): el error de siempre, en `role="alert"` dentro del diálogo, y el mensaje sigue en el editor.
- **El 409 cuando ya no hay definición por defecto** (`nombre` y `version` llegan en `null`): no hay resumen nuevo que mostrar.
  - El diálogo cambia la lista por un `.notice--warning` con el foco: `whatsmkt.codigo.definicion_desactualizada_sinDefinicion`, «La configuración ya no tiene una definición por defecto: la quitaron mientras tanto. Elige una en «Archivo de carga» y vuelve a guardar.».
  - Solo queda «Seguir editando»: «Guardar» se quita, porque no hay dónde agregar las columnas.
  - Al cerrar, la página vuelve a leer la configuración. El editor queda como en §17.2 sin definición, con `whatsmkt.mensaje.sinMacros`, y las píldoras de la cartera siguen en el texto para cuando se elija una.
  - **Conservan su nombre** (T-WM-F6): «Teléfono», el mismo de antes, en la píldora, en su nombre accesible y entre paréntesis en «Así lo verá el cliente». Sin definición, el catálogo del contexto ya no trae la variable, así que la página recuerda las etiquetas que leyó. Nunca se muestra el nombre técnico (`telefono`, `TELEFONO`). Solo una macro que no existe se nombra por su marcador, «MACRO7» (§17.3).
- **`definicion_invalida` (400):** la definición con las columnas nuevas no pasa las reglas del constructor, por ejemplo una regla de plataforma. No se escribió nada.
  - El diálogo cambia la lista por un `role="alert"` con `whatsmkt.guardado.definicionInvalida`: «La definición no admite las columnas nuevas: no pasa las reglas de Columnas de carga. Revísala allí y vuelve a guardar.».
  - Debajo van los problemas que trae, en un `ul`, cada uno con el texto de su código en el constructor y la frase del servidor como respaldo.
  - El enlace «Editar en Columnas de carga» (`whatsmkt.archivo.editar`, ir y volver) va debajo, junto con «Seguir editando». «Guardar» se quita. Al pulsarlo, pide confirmación (§17.13).
  - Si llega en el resumen y no en el guardado, se muestra igual: en el diálogo, en lugar de la lista. No es un error del texto, así que no va al resumen de errores del editor.

### 17.8 En la configuración: qué mensajes usan cada macro (T-WM-F6, RF-WM-50 y RF-WM-52)

- **Dónde:** en el panel «Archivo de carga» (§5, panel 6), bajo el `select` de la definición por defecto y «Editar en Columnas de carga». Un bloque con su `h3`, `whatsmkt.uso.titulo`, «Macros de «Contactos WhatsMKT»», y un `ul` con una fila por columna de macro de la definición **guardada**, en su orden.
- **Cada fila:**
  - el nombre, con `whatsmkt.mensaje.macro` («MACRO1 · Nombres del titular»), con la numeración de la definición, la del constructor;
  - **sin etiqueta** (D2 de T-WM-F6, confirmado el 2026-12-16): en una columna reutilizable, «MACROn · {nombre de la pieza}»; en una compuesta, «MACROn» sola. La compuesta no tiene otro nombre que mostrar: su encabezado en el archivo ya es «MACROn». En el pulido (W-3), esa fila suma un hint: «Ponle una etiqueta en Columnas de carga para reconocerla.» (`whatsmkt.uso.sinEtiqueta`);
  - debajo, en `.field__hint`, `whatsmkt.uso.mensajes`: «La usan: «Preventivo» y «Tramo 1 a 8».» (`Intl.ListFormat`). Un mensaje deshabilitado se nombra con `uso.deshabilitado`, «…(deshabilitado)»;
  - si ninguno la usa: `uso.ninguno`, «Ningún mensaje la usa. Puedes borrarla en Columnas de carga si eso no cambia el número de una que sí se usa.» El constructor lo controla (§17.12, D2-1).
- **Qué se cuenta:** la versión vigente de cada mensaje del contexto `whatsmkt.mensaje`, los de segmento y los globales, habilitados o no. No se cuentan las versiones anteriores: cada campaña creada congela su versión de definición, así que un cambio en la definición no la toca.
- **Sin definición por defecto,** el bloque no se muestra.
- **Mientras carga y si falla la lectura del uso** (`GET /whatsmkt/mensajes/uso-macros`), el bloque no se muestra (D4 de T-WM-F6, confirmado el 2026-12-16). No es un dato que bloquee: el constructor protege igual las macros en uso (§17.12). En el pulido (W-3), si la lectura falla, en lugar del bloque va una línea `.field__hint`: «No se pudo ver qué mensajes usan cada macro.» (`whatsmkt.uso.error`), con «Reintentar» (`whatsmkt.uso.reintentar`, `.btn--sm`), que vuelve a pedirlo. Al reintentar, el foco queda en el botón hasta que el bloque aparece.
- **Se actualiza** al guardar un mensaje con columnas nuevas, sin recargar.
- **A 360 px,** las filas se apilan, y los nombres se parten con `overflow-wrap: anywhere`.

### 17.9 Textos (es / en)

**Nuevas:**

| Clave | es | en |
|---|---|---|
| `whatsmkt.macro.insignia` | M{n} | M{n} |
| `whatsmkt.macro.archivo` | En el archivo de la campaña: {macro}. | In the campaign's file: {macro}. |
| `whatsmkt.macro.definicion` | En la definición: columna {n}. | In the definition: column {n}. |
| `whatsmkt.macro.definicionNueva` | En la definición: columna nueva, se agrega al guardar. | In the definition: new column, added when you save. |
| `whatsmkt.macro.nombreAccesible` | {pieza}, macro {n} | {pieza}, macro {n} |
| `whatsmkt.macro.compuesta` | Esta columna combina texto, otras variables o un valor fijo: se edita en Columnas de carga. | This column combines text, other variables or a fixed value: it is edited in Load columns. |
| `whatsmkt.macro.obligatoria` | Marcada como obligatoria en Columnas de carga. | Marked as required in Load columns. |
| `whatsmkt.mensaje.vistaPendientes` | Después de guardar se ve aquí el valor de {lista}. | After you save, the value of {lista} is shown here. |
| `whatsmkt.aviso.reusa` | Usa la columna {n} de la definición, que ya lleva {expresion}. | It uses column {n} of the definition, which already holds {expresion}. |
| `whatsmkt.aviso.nueva` | Al guardar se agrega a la definición una columna nueva con {expresion}. | When you save, a new column with {expresion} is added to the definition. |
| `whatsmkt.aviso.repetida` | {expresion} ya está en este mensaje: usa la misma columna. | {expresion} is already in this message: it uses the same column. |
| `whatsmkt.aviso.anterior` | La columna {n} de la definición no cambia, ni los mensajes que la usan. | Column {n} of the definition does not change, nor do the messages that use it. |
| `whatsmkt.aviso.quitada` | Quitaste {expresion}: la columna {n} sigue en la definición. | You removed {expresion}: column {n} stays in the definition. |
| `whatsmkt.aviso.sexta` | WhatsMKT admite hasta 5 macros por mensaje y este ya usa {n}. Quita una para poder guardar. | WhatsMKT allows up to 5 macros per message and this one already uses {n}. Remove one to be able to save. |
| `whatsmkt.mensaje.macros` | {n} / 5 macros | {n} / 5 macros |
| `whatsmkt.codigo.demasiadas_macros` | El mensaje usa {n} macros: WhatsMKT admite hasta 5. | The message uses {n} macros: WhatsMKT allows up to 5. |
| `whatsmkt.codigo.definicion_desactualizada` | La definición {nombreCitado} cambió mientras tanto: ahora está en la versión {version}. Revisa el resumen: los números de columna pueden ser otros. | The definition {nombreCitado} changed in the meantime: it is now at version {version}. Check the summary: the column numbers may be different. |
| `whatsmkt.codigo.definicion_desactualizada_sinDefinicion` | La configuración ya no tiene una definición por defecto: la quitaron mientras tanto. Elige una en «Archivo de carga» y vuelve a guardar. | The settings no longer have a default definition: it was removed in the meantime. Choose one in “Load file” and save again. |
| `whatsmkt.guardado.definicionInvalida` | La definición no admite las columnas nuevas: no pasa las reglas de Columnas de carga. Revísala allí y vuelve a guardar. | The definition does not accept the new columns: it does not pass the rules of Load columns. Check it there and save again. |
| `whatsmkt.guardado.titulo` | Guardar el mensaje y sus columnas nuevas | Save the message and its new columns |
| `whatsmkt.guardado.mensaje` | Mensaje {nombreCitado}: versión {nueva}. La {actual} no cambia. | Message {nombreCitado}: version {nueva}. Version {actual} does not change. |
| `whatsmkt.guardado.mensajePrimera` | Mensaje {nombreCitado}: versión 1. | Message {nombreCitado}: version 1. |
| `whatsmkt.guardado.definicion` | Definición {nombreCitado}: versión {nueva}, con {n} columnas nuevas. La {actual} no cambia. | Definition {nombreCitado}: version {nueva}, with {n} new columns. Version {actual} does not change. |
| `whatsmkt.guardado.definicionUna` | Definición {nombreCitado}: versión {nueva}, con 1 columna nueva. La {actual} no cambia. | Definition {nombreCitado}: version {nueva}, with 1 new column. Version {actual} does not change. |
| `whatsmkt.guardado.columna` | Columna {n}: {expresion} | Column {n}: {expresion} |
| `whatsmkt.guardado.reusadas` | Usa columnas que ya estaban en la definición: {lista}. | It uses columns that were already in the definition: {lista}. |
| `whatsmkt.guardado.reusadaUna` | Usa la columna {n}, que ya estaba en la definición. | It uses column {n}, which was already in the definition. |
| `whatsmkt.guardado.nota` | Los otros mensajes y las campañas ya creadas no cambian. | The other messages and the campaigns already created do not change. |
| `whatsmkt.guardado.confirmar` | Guardar | Save |
| `whatsmkt.guardado.seguir` | Seguir editando | Keep editing |
| `whatsmkt.guardado.listo` | Se guardó {mensajeCitado}, versión {n}, y {definicionCitada}, versión {m}. | {mensajeCitado} was saved as version {n}, and {definicionCitada} as version {m}. |
| `whatsmkt.guardado.soloDefinicion` | Se guardó la definición {nombreCitado}, versión {n}, pero no el mensaje. Lo que escribiste sigue en el editor: vuelve a guardar. | The definition {nombreCitado} was saved as version {n}, but the message was not. What you wrote is still in the editor: save again. |
| `whatsmkt.uso.titulo` | Macros de {nombreCitado} | Macros of {nombreCitado} |
| `whatsmkt.uso.mensajes` | La usan: {lista}. | Used by: {lista}. |
| `whatsmkt.uso.deshabilitado` | {nombreCitado} (deshabilitado) | {nombreCitado} (disabled) |
| `whatsmkt.uso.ninguno` | Ningún mensaje la usa. Puedes borrarla en Columnas de carga si eso no cambia el número de una que sí se usa. | No message uses it. You can delete it in Load columns if that does not change the number of one that is used. |
| `whatsmkt.uso.sinEtiqueta` (nueva, pulido W-3) | Ponle una etiqueta en Columnas de carga para reconocerla. | Give it a label in Load columns to recognise it. |
| `whatsmkt.uso.error` (nueva, pulido W-3) | No se pudo ver qué mensajes usan cada macro. | Could not see which messages use each macro. |
| `whatsmkt.uso.reintentar` (nueva, pulido W-3) | Reintentar | Retry |
| `whatsmkt.codigo.macro_en_uso_borrar` | No se puede borrar la columna {n} de la versión guardada: cambiaría las macros de {lista}. Edita primero esos mensajes. | Column {n} of the saved version cannot be deleted: it would change the macros of {lista}. Edit those messages first. |
| `whatsmkt.codigo.macro_en_uso_mover` | Este cambio movería la columna {n} de la versión guardada: cambiaría las macros de {lista}. Edita primero esos mensajes. | This change would move column {n} of the saved version: it would change the macros of {lista}. Edit those messages first. |

**Cambia:**

| Clave | es | en |
|---|---|---|
| `whatsmkt.mensaje.sinMacros` | No hay una definición por defecto. Elige una más abajo, en Definición por defecto, para insertar variables. El enlace de WhatsApp sí se puede insertar. | There is no default definition. Choose one below, in Default definition, to insert variables. The WhatsApp link can still be inserted. |
| `whatsmkt.macros.renumeradas` | Este archivo lleva solo las macros que usa su mensaje, numeradas desde 1 en el orden en que aparecen. Por eso los números pueden no coincidir con los de la definición. | This file only has the macros its message uses, numbered from 1 in the order they appear. That is why the numbers may not match the ones in the definition. |

**Se retiran:**
- `textoEnriquecido.alcance.whatsmkt.mensaje`: el buscador ya ofrece todo (§17.2);
- `whatsmkt.mensaje.sinFunciones`: la reemplaza `whatsmkt.macro.compuesta`, que dice por qué esa columna no se edita aquí;
- `whatsmkt.previa.cincoMacros`: el tope pasa a ser un error (§17.5).

**Notas:**
- `{nombreCitado}`, `{mensajeCitado}`, `{definicionCitada}` y `{expresion}` van con las comillas del idioma (`camposAdicionales.nombreCitado`).
- `{lista}` se arma con `Intl.ListFormat` del idioma.
- `{macro}` es el marcador tal cual, `[$MACRO1$]`, en mono.
- **`whatsmkt.guardado.definicionInvalida`** no es la clave del código `definicion_invalida`: `textoEnriquecido.codigo.definicion_invalida` ya existe y la usa el constructor para una columna mal armada. El diálogo usa su propio texto, y los problemas de debajo, los del constructor.
- **Los códigos** `macro_en_uso_borrar` y `macro_en_uso_mover` (D2-1) van en el constructor, donde hoy se muestran las reglas de plataforma de WhatsMKT (RF-WM-10 y RF-WM-11, RF-72). `{lista}` son los mensajes afectados, por su nombre y entre comillas. La arma el servidor, separada por comas y sin «y» antes del último, para que sirva igual en es y en; la pantalla la usa tal cual (confirmado tras T-WM-B16). No enlazan: el usuario los edita en la configuración, con «Editar en la configuración» si llegó de ahí.
  - **`{n}` es el número de la columna en la versión guardada,** y el texto lo dice («de la versión guardada»). El resumen de problemas nombra la fila por su lugar en lo que se está editando, que puede ser otro; con esa aclaración, los dos números no se contradicen.
  - **Insertar o duplicar una columna antes de una macro en uso** también la mueve. Por eso `macro_en_uso_mover` no dice «No se puede mover»: dice «Este cambio movería…», que vale para mover, insertar y duplicar sin un texto propio.
- **Los códigos** `demasiadas_macros` y `definicion_desactualizada` son una propuesta, como en §7: si B10 o B11 usan otro nombre, se cambia el nombre y se conserva el texto.

### 17.10 Pruebas mínimas

- **F5, el editor:**
  - **Avisos:** insertar una variable con una columna guardada igual da `aviso.reusa` con su número en la definición, y una sin columna igual da `aviso.nueva`. La misma expresión dos veces da `aviso.repetida`.
  - **Insignias en orden de aparición:** con la definición titular (1), vencimiento (2) y cuota (3), «Tu cuota de [cuota] vence el [vencimiento], [titular]» muestra M1, M2 y M3 en ese orden. Una repetida lleva el mismo número. Mover la cuota al final la renumera en vivo. El panel dice «En la definición: columna 3.» para la cuota.
  - **Cambiar una función** de una píldora en la columna 2 da el aviso de la expresión nueva y `aviso.anterior`. Quitar la última píldora de la columna 2 da `aviso.quitada`.
  - **El aviso coincide con el resumen** en los mismos casos: reusa, nueva, repetida y después de cambiar una función (§17.1).
  - **La píldora:** insignia `aria-hidden`, y nombre accesible con la macro. Una macro compuesta se ve con su etiqueta y su insignia, y abre su panel sin funciones, con `macro.compuesta` y el enlace. Un mensaje de antes de la fase B se abre con sus macros como píldoras de su expresión y sin aviso.
  - **Tope:** el contador «n / 5 macros», donde la repetida y el WhatsApp no cuentan. La sexta se inserta, con su aviso, y el contador queda en error. Guardar con 6 no abre el resumen: el error va al resumen de errores, el foco a él, e «Ir al problema» a la sexta píldora.
  - **El resumen:** sin pendientes, «Guardar» guarda sin diálogo. Con pendientes, el diálogo muestra el mensaje, la definición con sus columnas nuevas y las reusadas, con el foco en «Guardar». Escape no escribe nada. Al confirmar, se anuncia `guardado.listo` y las píldoras muestran su número.
  - **El 409:** el diálogo muestra el resumen nuevo con el aviso y el foco en él, y no se guarda sin confirmar otra vez. Con la definición guardada y el mensaje fallido, sale `soloDefinicion`, y al volver a guardar esas columnas salen como reusadas.
  - **El 409 sin definición por defecto** (`nombre` y `version` en `null`) muestra `definicion_desactualizada_sinDefinicion`, sin «Guardar», y al cerrar el editor queda con `sinMacros`.
  - **`definicion_invalida`,** en el resumen o en el guardado, muestra su alerta con los problemas del constructor y «Editar en Columnas de carga», sin «Guardar» y sin escribir nada.
  - **«Columna n» usa `columna`, no `macro`:** con la cuota como `[$MACRO3$]`, el panel, el aviso y el resumen dicen «columna 4».
  - **El panel:** su título es el nombre de la píldora. Ninguno tiene «Obligatoria», y el de la compuesta tampoco «Resultado». Una columna marcada dice `macro.obligatoria`, y cambiarle una función conserva la marca en lo que se guarda.
  - **Elegir una macro reusable** en «Columnas del archivo» inserta la píldora de su variable con sus funciones, da `aviso.reusa` y admite otra función. Guardar sin cambiarla no agrega ninguna columna.
  - **La vista previa con una pendiente** dice su nombre entre paréntesis, en su lugar, y `vistaPendientes` debajo. Después de guardar, los dos se van y sale el valor (§17.13).
  - **Salir a Columnas de carga** con cambios pide confirmar desde los tres enlaces. «Seguir editando» deja el texto y las píldoras como estaban; sin cambios, sale directo (§17.13).
  - **Sin definición por defecto,** el buscador ofrece solo el WhatsApp.
  - **Descartar** deja la definición como estaba.
- **F5, la campaña:** un mensaje con 6 macros da `demasiadas_macros` en la previsualización, con «Crear» inactivo y «Editar en la configuración».
- **F6:**
  - el bloque «Macros de …» con «La usan:», el mensaje deshabilitado marcado y `uso.ninguno`;
  - sin definición por defecto no aparece;
  - se actualiza al guardar un mensaje con columnas nuevas.
- **Espejos i18n del backend** si los códigos nuevos entran al enum (§7).
- **axe** en claro, oscuro y 360 px: el editor con una píldora pendiente y su aviso, el aviso de la sexta, el diálogo del resumen, el diálogo con el aviso del 409 y el bloque de F6.

### 17.11 Capturas para `leader_designer`

- **F5,** en claro a 1280, en es salvo que se diga otra cosa:
  - el editor con el ejemplo de la cuota, el vencimiento y el titular (M1 a M3), una de ellas pendiente, y el aviso `aviso.nueva`;
  - el panel de una píldora pendiente;
  - el panel de una macro compuesta;
  - el aviso de la sexta macro, con el contador en error;
  - el diálogo del resumen, en es y en;
  - el diálogo con el aviso del 409.
- **F5, a 360:** el editor con las dos píldoras y el aviso, y el diálogo del resumen.
- **F6,** en claro a 1280, y a 360 en es: el bloque «Macros de …» con una macro usada por dos mensajes, uno deshabilitado y una sin uso.

### 17.12 Dudas resueltas por el dueño (2026-12-15)

- **D2-1: el constructor no deja romper una macro en uso.** No deja borrar ni mover una columna de una definición `whatsmkt` si eso cambia el número de una macro que algún mensaje usa. Muestra la lista de los mensajes afectados, y para hacerlo primero hay que editarlos. Es una regla de plataforma del constructor (RF-72), con su RF y su tarea de backend.
  - Los textos son `whatsmkt.codigo.macro_en_uso_borrar` y `macro_en_uso_mover` (§17.9). El código lo fija el backend con su corte.
  - `uso.ninguno` vuelve a invitar a borrar la columna, con el límite de esta regla.
- **D2-2: la columna nueva sigue sin valor por defecto.** Un producto sin el dato se excluye con `macro_vacia`, y se ve en la previsualización. Para que salga, se pone un valor por defecto a esa columna en el constructor.
- **RF-WM-53 cambia:** el archivo numera las macros por orden de aparición en el mensaje (§14). Por eso el editor muestra ese número (§17.3).

### 17.13 La vista previa con columnas pendientes y la salida a Columnas de carga (2026-12-15)

**«Así lo verá el cliente» con píldoras pendientes.** Una columna pendiente no está en la definición, así que la fila de ejemplo no tiene su valor. Hoy se omite, y la frase se lee completa cuando no lo está.
- **En su lugar va su nombre entre paréntesis,** en texto apagado: «Hola Maria Perez, tu cuota es (Monto de la cuota)». Es la forma que ya usa «(sin WhatsApp configurado)». El nombre es la misma {expresion} de los avisos (§17.4), con sus funciones. No lleva clave propia: son los paréntesis y el nombre.
- **Debajo,** en el `.field__hint` de la vista previa, `whatsmkt.mensaje.vistaPendientes`: «Después de guardar se ve aquí el valor de «Monto de la cuota».». Con varias, `{lista}` las nombra una vez cada una, entre las comillas del idioma, con `Intl.ListFormat`.
- **Sin filas de ejemplo o sin definición por defecto,** el nombre va igual, pero no `vistaPendientes`: prometería un valor que no se va a ver. Queda la nota que corresponda (`sinFilasEjemplo` o `sinMacros`).
- **No se usa el valor de ejemplo del panel.** Sale de otro registro: mezclarlo con la fila elegida mostraría un cliente que no existe. Para ver cómo queda una función antes de guardar, está «Resultado con el registro de la vista previa», en el panel de la píldora.

**«Editar en Columnas de carga» con cambios sin guardar.** Sale de la página, y lo que no se guardó se pierde. Es la misma salida que «Volver a la campaña» (§5), así que pide lo mismo: la confirmación de siempre (`selector.descartar.*`), con el foco en «Seguir editando».
- **Vale para los tres enlaces de la configuración:** el de «Archivo de carga» (§5, panel 6), el del panel de una compuesta (§17.3) y el del diálogo con `definicion_invalida` (§17.7).
- **Qué cuenta como cambio:** lo de toda la página, como en «Volver a la campaña». En el de «Archivo de carga» no cuenta la definición elegida en su propio `select`: es la que el enlace abre, y al guardar allí vuelve elegida.
- **«Descartar cambios»** sale a Columnas de carga. **«Seguir editando»** no cambia nada, y el foco vuelve al enlace.
- **Desde el diálogo,** el del guardado se cierra primero y después se abre la confirmación: dos diálogos no se abren a la vez (`openWhenFree`). Con «Seguir editando», el foco va a «Guardar» del panel, con el texto y las píldoras como estaban.
- **Sin cambios,** sale directo. Un clic con modificador abre otra pestaña y no pregunta: no se pierde nada.

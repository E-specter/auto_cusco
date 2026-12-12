# Reglas de interfaz de Cargas (`/cargas`)

Reglas vinculantes de la pantalla de sábanas y versiones. Complementan [interfaz-comun.md](interfaz-comun.md), [mapeador-encabezados-interfaz.md](mapeador-encabezados-interfaz.md) (el paso de mapeo) y [versionado-sabanas.md](versionado-sabanas.md) (las reglas V-1 a V-10). Lo que ya está construido y no se nombra aquí sigue como está.

Responsable: leader_designer.

---

## 1. Archivo repetido: avisar antes de registrar (T-NUC-F2, V-6)

### 1.1 Qué cambia

- **Hoy** una sábana idéntica a una versión ya registrada de la misma fecha se registra y se procesa igual, y después sale un diálogo con solo «Entendido». El aviso llega cuando ya no hay nada que decidir.
- **Desde F2** el aviso sale **antes** de registrar, y el usuario elige si la registra o no. Es el patrón del límite de MOWA MES (`mowa-mes/campana.astro`, diálogo `limite`): el backend responde `409` con las versiones idénticas, y el frontend reintenta con la confirmación si el usuario la da.
- Vale para los dos caminos que registran una versión: subir un archivo y registrar desde un borrador (el paso «Confirmar y cargar» del mapeo). El diálogo es el mismo.

### 1.2 El diálogo

Reemplaza al diálogo `duplicate` de hoy, en el mismo lugar del marcado. Es un `<dialog class="dialog">` con `showModal()`. Si el diálogo de subida está abierto, el nuevo se abre encima (la capa superior del navegador los apila), y el de subida queda como estaba, con todo lo elegido.

- **Título** (`console.duplicate.title`): «Este archivo ya está registrado».
- **Cuerpo**, un `.notice--warning` con `triangle-alert`, como hoy, con:
  1. una línea: `console.duplicate.una` o `console.duplicate.varias`, según sea una versión o más, con la fecha de corte una sola vez (`{fecha}`, con `formatDate`). V-6 compara dentro de la misma fecha, así que la fecha no se repite por versión;
  2. la lista de las versiones idénticas, un `<ul>` sin viñetas, en orden de número, con `var(--space-2)` entre versiones. Cada versión ocupa tres líneas, sin separador entre sus partes:
     - primera: «Versión {version}» (`console.day.version`, la clave de la lista de versiones), en peso 600, y a su lado la etiqueta «Vigente» de la lista de versiones (`console.day.isVigente`), con el mismo estilo, si es la vigente, o «Fallida» (`estado.fallida`), si falló. Las demás no llevan etiqueta;
     - segunda: el nombre del archivo, en mono, con `overflow-wrap: anywhere`;
     - tercera: «subida el {fecha}» (`console.duplicate.subida`, con `formatDateTime` tal cual).

     No van en una sola línea con « · »: `formatDateTime` ya escribe su propio punto medio («10.09 · 08:00»), y la fecha se confundiría con las otras partes (revisión de r1, 2026-12-11);
  3. una línea con la consecuencia: `console.duplicate.consecuencia`. Dice qué pasa si continúa y que la vigente no cambia sola (V-4), que es lo que más preocupa al ver un duplicado.
- **Pie**, en este orden:
  - «No registrar» (`console.duplicate.cancelar`), `.btn`. Cierra el diálogo y no registra nada;
  - «Registrar de todas formas» (`console.duplicate.confirmar`), `.btn--primary`. Reintenta con la confirmación. No es `.btn--danger`: registrar no borra ni cambia nada de lo que ya existe.
- **Mientras reintenta,** el botón de confirmar queda con `data-loading` y los dos botones inactivos. Si el reintento falla, el error va donde va hoy el error de registrar, y el diálogo se cierra.

### 1.3 El foco

- **Al abrir, el foco va a «No registrar».** Es la opción que no cambia nada, como «Mantener la versión» en el diálogo de la vigente (V-4).
- **Escape** equivale a «No registrar».
- **Al cerrar sin registrar,** el foco vuelve al botón que disparó el registro («Confirmar y cargar» o el de subir), y el diálogo de subida sigue en el mismo paso, con el archivo, la fecha y el mapeo intactos. El borrador no se borra: se borra como hoy, si el usuario cierra el diálogo de subida.
- **Al registrar,** el flujo sigue como hoy después de registrar (`alRegistrar`: elegir la fecha, refrescar y seguir el procesamiento), sin ningún aviso posterior.

### 1.4 Los textos de hoy

- `console.duplicate.title` se queda, con el texto nuevo.
- `console.duplicate.body` y `console.duplicate.dismiss` **se borran**, en es y en, con sus espejos del backend. Su texto decía que la versión «se registró igual», y eso deja de ser cierto. No se reusan para el texto nuevo: así ninguna pantalla vieja puede mostrar el mensaje anterior.

### 1.5 Textos (es / en)

| Clave | es | en |
|---|---|---|
| `console.duplicate.title` | Este archivo ya está registrado | This file is already registered |
| `console.duplicate.una` | Es idéntico a esta versión del corte del {fecha}: | It is identical to this version of the {fecha} cut-off: |
| `console.duplicate.varias` | Es idéntico a estas versiones del corte del {fecha}: | It is identical to these versions of the {fecha} cut-off: |
| `console.duplicate.subida` | subida el {fecha} | uploaded on {fecha} |
| `console.duplicate.consecuencia` | Si lo registras, queda como una versión nueva y se procesa. La versión vigente no cambia sin que lo confirmes. | If you register it, it becomes a new version and is processed. The current version does not change unless you confirm it. |
| `console.duplicate.cancelar` | No registrar | Do not register |
| `console.duplicate.confirmar` | Registrar de todas formas | Register anyway |

### 1.6 Pruebas mínimas

- Subir un archivo idéntico a una versión de la misma fecha abre el diálogo **antes** de registrar: la lista de versiones no cambia hasta confirmar.
- Con una versión idéntica, la línea es la de `una`; con dos, la de `varias`, y la lista muestra las dos en orden.
- La vigente lleva «Vigente», y una fallida, «Fallida».
- El foco empieza en «No registrar». Escape y «No registrar» cierran sin registrar, devuelven el foco al botón que registró, y el diálogo de subida sigue en su paso con lo elegido.
- «Registrar de todas formas» registra, sigue el procesamiento y no muestra ningún aviso después.
- Lo mismo desde un borrador.
- Un archivo distinto, o idéntico a una versión de **otra** fecha, registra directo, sin diálogo.
- Las claves `console.duplicate.body` y `console.duplicate.dismiss` ya no existen en es ni en en.
- es y en por clave; axe en claro, oscuro y 360, con el diálogo abierto.

### 1.7 Capturas para leader_designer

El diálogo con dos versiones idénticas, una de ellas vigente, sobre el diálogo de subida: claro × 1280 × es y en, oscuro × 360 × es. Con nombres de archivo sintéticos, uno largo para ver cómo se parte a 360.

## 2. Entradas y salidas entre cortes (T-NUC-F3, RF-03)

### 2.1 Dónde vive

- **En `/cargas`, como un panel propio, «Entradas y salidas»,** después de «Incidencias». Es lo que el analista quiere ver justo después de subir la sábana del día, y `/cargas` es donde la sube. En `/cartera` competiría con la selección, que filtra, y una pantalla propia sería un viaje más para un dato del día.
- **Es de la fecha activa, no de la versión elegida.** Compara la vigente de la fecha activa con la vigente de **la última fecha anterior que tenga versión vigente**, no con el día calendario anterior. Elegir otra versión en la lista no lo cambia. Cambiar la vigente (V-7) sí: el panel se recalcula.
- Va después de «Incidencias» y no antes, porque las incidencias son de la versión elegida, que está justo arriba, y conviene que queden juntas.

### 2.2 Cabecera y conteos

- **Título** (`h2`): `console.movimientos.titulo`, «Entradas y salidas».
- **Bajo el título,** una línea `.muted` que dice contra qué se compara: `console.movimientos.frente`, con las dos fechas (`formatDate`). Siempre se nombra la fecha anterior, porque puede no ser el día anterior (un fin de semana, una fecha sin vigente).
- **Un `.segmented`** con dos botones, que también son los conteos: `console.movimientos.entraron` y `console.movimientos.salieron`, con su `{n}` en `formatNumber`. «Entraron» empieza elegido. El grupo lleva `aria-label` `console.movimientos.ver`. Es el mismo control que el filtro de severidad de «Incidencias».
- **Bajo el `.segmented`, un `.field__hint`** que cambia con la lista: `console.movimientos.entraron.hint` o `console.movimientos.salieron.hint`. El de «Salieron» dice que el motivo de la salida no viene en la sábana, para que nadie lo busque.

### 2.3 La tabla

- **Solo datos que ya están en la cartera, y solo operativos,** como las columnas por defecto de `/cartera`: nada personal en pantalla sin pedirlo.

  | Columna | Campo | Etiqueta |
  |---|---|---|
  | Pagaré | `pagare` | la del catálogo |
  | Días de atraso | `dias_atraso` | la del catálogo |
  | Saldo de capital | `saldo_capital_pendiente` | la del catálogo |
  | Cuota | `monto_cuota` | la del catálogo |

  Las etiquetas salen del catálogo de campos (`etiquetaEnCatalogo`), como en `/cartera`: no hay claves nuevas para las columnas.
- **Los datos de «Entraron» son los del corte activo; los de «Salieron», los del corte anterior,** el último en que estuvieron. El hint de cada lista lo dice.
- **Orden:** por pagaré, ascendente. Sin orden configurable en este corte.
- **Paginada de a 50,** con el paginador de «Incidencias» («Anteriores», «Siguientes» y el rango en mono).
- **Números** a la derecha, con `formatNumber` y `formatMonto`, como en `/cartera`. Pagaré en mono.
- **A 360,** `.table--apilable`.

### 2.4 Descargar

- **Dos botones `.btn--sm`** en la cabecera del panel, a la derecha del título (debajo, a 360): «Descargar .xlsx» y «Descargar .csv» (`download`), con los exportadores que ya existen.
- **Un solo archivo con las dos listas,** no solo la que se ve: una primera columna «Movimiento», con «Entró» o «Salió», y después las cuatro columnas de la tabla. Las salidas llevan sus datos del corte anterior, como en pantalla.
- **El archivo va en español,** cabeceras y valores, como los archivos de carga, sea cual sea el idioma de la pantalla. Nombre: `entradas-salidas-<fecha>-frente-<anterior>.<ext>`, con las fechas en `AAAA-MM-DD`.
- Con las dos listas vacías, los botones quedan inactivos.
- Mientras se genera, el botón lleva `data-loading`. Si falla, el error va bajo los botones, en `role="alert"`.

### 2.5 Estados

| Caso | Qué muestra |
|---|---|
| Cargando | `common.loading`, como los demás paneles |
| La fecha activa no tiene vigente | Solo el `.empty` `console.movimientos.sinVigente`, sin `.segmented` ni botones |
| No hay una fecha anterior con vigente (es la primera) | Solo el `.empty` `console.movimientos.sinAnterior` |
| Una lista vacía | La lista muestra el `.empty` `console.movimientos.ningunoEntro` o `console.movimientos.ningunoSalio`; el `.segmented` sigue, con su «(0)» |
| Error al cargar | El error común de los paneles de `/cargas` |

### 2.6 Textos (es / en)

| Clave | es | en |
|---|---|---|
| `console.movimientos.titulo` | Entradas y salidas | Accounts in and out |
| `console.movimientos.frente` | Corte del {fecha} frente al del {anterior}, los dos en su versión vigente. | {fecha} cut-off compared with {anterior}, both in their current version. |
| `console.movimientos.ver` | Lista que se muestra | List shown |
| `console.movimientos.entraron` | Entraron ({n}) | Came in ({n}) |
| `console.movimientos.salieron` | Salieron ({n}) | Left ({n}) |
| `console.movimientos.entraron.hint` | Están en este corte y no estaban en el anterior. Los datos son los de este corte. | In this cut-off and not in the previous one. The data is from this cut-off. |
| `console.movimientos.salieron.hint` | Estaban en el corte anterior y ya no están. Los datos son los del corte del {anterior}. La sábana no dice por qué salieron. | In the previous cut-off and no longer here. The data is from the {anterior} cut-off. The source file does not say why they left. |
| `console.movimientos.ningunoEntro` | Ningún pagaré entró en este corte. | No promissory note came in with this cut-off. |
| `console.movimientos.ningunoSalio` | Ningún pagaré salió en este corte. | No promissory note left with this cut-off. |
| `console.movimientos.sinVigente` | Esta fecha no tiene versión vigente, así que no hay entradas ni salidas que calcular. | This date has no current version, so there is nothing to compare. |
| `console.movimientos.sinAnterior` | No hay un corte anterior con versión vigente para comparar. | There is no earlier cut-off with a current version to compare with. |
| `console.movimientos.descargarXlsx` | Descargar .xlsx | Download .xlsx |
| `console.movimientos.descargarCsv` | Descargar .csv | Download .csv |

### 2.7 Pruebas mínimas

- Con tres fechas, de las cuales la del medio no tiene vigente, la última se compara con la primera, y la línea lo dice.
- «Entraron» y «Salieron» muestran sus conteos y sus listas. «Salieron» muestra los datos del corte anterior.
- Cambiar la vigente de la fecha activa recalcula el panel. Elegir otra versión no.
- Los tres estados vacíos, cada uno con su texto y sin controles de más.
- La descarga trae las dos listas con «Movimiento», en español, con su nombre de archivo. Con las dos listas vacías, los botones quedan inactivos.
- El paginador, con más de 50.
- es y en por clave; axe en claro, oscuro y 360, con la tabla apilada.

### 2.8 Capturas para leader_designer

El panel con las dos listas con datos (una captura por lista), claro × 1280 × es; «Salieron», claro × 1280 × en y claro × 360 × es; y el estado sin corte anterior, claro × 1280 × es.

## 3. Las cabeceras que cambiaron (T-NUC-F4, V-9)

### 3.1 Qué cambia

- **Hoy** el diálogo de la vigente (V-4) solo avisa «El formato de esta versión es distinto al de la vigente actual», sin decir qué cambió, y solo contra la vigente del mismo día.
- **Desde F4** se listan las cabeceras **agregadas, quitadas y renombradas**, con los datos que ya guarda cada versión (`cabeceras_originales` y `mapeo`), en dos comparaciones:
  - contra la vigente del mismo día;
  - contra la vigente de la última fecha anterior que tenga una (la misma regla que §2).
- **Recortado:** cuántos productos difieren, y la acción «Comparar» de la lista de versiones.

### 3.2 Dónde se ve

- **En el diálogo de la vigente (V-4), solo la comparación con la vigente del mismo día.** Es la que importa para decidir cuál se considera, y es la que ya avisa hoy. El detalle va dentro del `.notice--warning` que ya existe, bajo su texto, que no cambia. Si las cabeceras son iguales, no aparece nada, como hoy. Si solo cambió su orden, el aviso sale, porque la huella cambia, y bajo su texto va `console.cabeceras.soloOrden` en vez de los grupos: un aviso sin nada debajo no dice qué cambió.
- **En «Resumen de la versión», las dos comparaciones,** en un bloque propio al final del resumen, con el subtítulo `console.cabeceras.titulo` (`h3`). Hace falta aquí y no solo en el diálogo, porque la primera versión de una fecha queda vigente sola (V-3) y nunca pasa por el diálogo. Ahí es justo donde más importa saber si el formato cambió frente al día anterior.
  - **«Frente a la vigente de este día»** solo aparece si la versión elegida no es la vigente y la fecha tiene una.
  - **«Frente a la vigente del {fecha}»** aparece siempre que haya una fecha anterior con vigente; si no hay, va `console.cabeceras.sinAnterior`.
  - Una versión fallida sin cabeceras leídas no muestra el bloque.
- **Si no se pueden cargar las cabeceras:** en el diálogo V-4 se omite el detalle, porque el aviso de formato distinto sigue y la decisión no se traba. En el resumen, el bloque se muestra igual, con su subtítulo y una línea `.muted`, `console.cabeceras.error`, en lugar de las comparaciones. Sin él, nada dice si el formato cambió frente al día anterior, que es lo que el bloque responde (revisión de T-NUC-F4 r1, 2026-12-11).

### 3.3 Cómo se lee una comparación

Cada comparación es un título corto (`console.cabeceras.frenteDia` o `console.cabeceras.frenteAnterior`, en peso 600) y debajo:

- **Si no cambió nada,** ni nombres ni orden, una sola línea `.muted`: `console.cabeceras.iguales`.
- **Si solo cambió el orden** (los mismos nombres, sin agregadas, quitadas ni renombradas), una sola línea `.muted`: `console.cabeceras.soloOrden`. No dice «Las mismas cabeceras.» a secas, porque el diálogo V-4 sí avisó un formato distinto, y las dos pantallas se contradirían. No se lista el orden viejo y el nuevo. Que el orden cambió lo dice el backend en la comparación; el frontend no lo deduce.
- **Si cambiaron nombres y además el orden,** solo van los grupos: el orden no se menciona.
- **Si cambió algo,** hasta tres grupos, en este orden y solo los que tienen algo: agregadas, quitadas y renombradas. Cada grupo es una etiqueta con su conteo (`console.cabeceras.agregadas`, `.quitadas`, `.renombradas`) y la lista de cabeceras:
  - las cabeceras van **tal como vienen en el archivo,** en mono, sin normalizar: es lo que el analista reconoce en su Excel;
  - agregadas y quitadas: los nombres separados por « · », que a 360 se parten sin dejar un « · » al inicio de renglón;
  - renombradas: una por línea, con `console.cabeceras.renombrada`, «{antes} pasó a {ahora}», con los dos nombres en mono y «pasó a» en el texto normal. Sin flecha: «pasó a» lo lee igual un lector de pantalla.
- **Las listas se muestran completas.** Aunque cambie todo el formato, son nombres cortos, y cortarlas escondería justo lo que se busca. En el diálogo, el cuerpo ya se desplaza si no cabe.
- **Qué cuenta como renombrada** lo decide el backend con el `mapeo`: la misma columna destino con otra cabecera de origen. El frontend no adivina.

### 3.4 Textos (es / en)

| Clave | es | en |
|---|---|---|
| `console.cabeceras.titulo` | Cabeceras | Headers |
| `console.cabeceras.frenteDia` | Frente a la vigente de este día (versión {version}) | Compared with this day's current version (version {version}) |
| `console.cabeceras.frenteAnterior` | Frente a la vigente del {fecha} (versión {version}) | Compared with the current version of {fecha} (version {version}) |
| `console.cabeceras.iguales` | Las mismas cabeceras. | Same headers. |
| `console.cabeceras.soloOrden` | Las mismas cabeceras, en otro orden. | Same headers, in a different order. |
| `console.cabeceras.agregadas` | Agregadas ({n}) | Added ({n}) |
| `console.cabeceras.quitadas` | Quitadas ({n}) | Removed ({n}) |
| `console.cabeceras.renombradas` | Renombradas ({n}) | Renamed ({n}) |
| `console.cabeceras.renombrada` | {antes} pasó a {ahora} | {antes} became {ahora} |
| `console.cabeceras.error` | No se pudieron cargar las cabeceras de esta versión. | The headers of this version could not be loaded. |
| `console.cabeceras.sinAnterior` | No hay una fecha anterior con versión vigente para comparar. | There is no earlier date with a current version to compare with. |

`console.vigente.formatChanged` no cambia.

### 3.5 Pruebas mínimas

- Una versión con una cabecera agregada, una quitada y una renombrada frente a la vigente del día: el diálogo V-4 muestra los tres grupos en orden, dentro del aviso.
- Con las mismas cabeceras, el diálogo no muestra el aviso.
- Con las mismas cabeceras en otro orden, el diálogo muestra el aviso con `soloOrden` debajo y sin grupos; el resumen muestra `soloOrden`, no `iguales`.
- El resumen de la primera versión de una fecha (vigente sola) muestra la comparación con la fecha anterior, y no la del mismo día.
- El resumen de una versión que no es la vigente muestra las dos.
- Sin fecha anterior con vigente, el texto `sinAnterior`.
- Si falla la carga de las cabeceras, el diálogo V-4 sale sin detalle y el resumen muestra el bloque con `console.cabeceras.error`.
- Las cabeceras se ven tal como vienen en el archivo, con tildes y mayúsculas.
- es y en por clave; axe en claro, oscuro y 360, con el diálogo abierto y en el resumen.

### 3.6 Capturas para leader_designer

El diálogo V-4 con los tres grupos, claro × 1280 × es y en; el resumen con las dos comparaciones, una de ellas sin cambios, claro × 1280 × es y claro × 360 × es. Cabeceras sintéticas.

## 4. Días de atraso que no cuadran con el vencimiento (T-NUC-F6, RF-02)

Decisión del dueño del 2026-12-12: si `Dias Atraso Hoy` no coincide con la fecha de corte menos `Vencimiento Cuota`, la fila lleva una advertencia con los dos valores. El Segmento Financiero sigue por `Dias Atraso Hoy` y la carga no se rechaza. Si falta alguno de los dos datos, no se compara.

### 4.1 Dónde se ve

- **En «Incidencias» de la versión,** como una fila más, con severidad **Advertencia**. Entra en el filtro «Advertencia» y en el conteo «Advertencias» del resumen, sin nada nuevo en la pantalla: es una incidencia de fila como las demás. En el corte real del 29/10 serían unas 20 de 15 013.
- **Columnas de la fila:**
  - **Fila:** la del producto en el archivo.
  - **Columna:** el nombre del campo (`dias_atraso`), como en las demás incidencias de campo.
  - **Código:** `dias_atraso_no_cuadra`.
  - **Detalle:** `incidencia.dias_atraso_no_cuadra`, con los días calculados desde el vencimiento en `{calculados}` (`formatNumber`).
  - **Valor:** el `Dias Atraso Hoy` del archivo, que es el valor original de la celda.
  Así se leen los dos valores en la misma fila: el del archivo en «Valor» y el calculado en el detalle.
- **Los días calculados los manda el backend** en un dato estructurado de la incidencia, que fija el coordinator. El frontend no los saca del `detalle` en español ni los calcula. Si una incidencia de este código llega sin ese dato, se muestra el `detalle` del servidor, como cuando falta una traducción. Nunca se ve un `{calculados}` sin llenar.
- **Sin aviso en el diálogo V-4 ni en el resumen:** la advertencia no cambia la carga ni el segmento, y el conteo de «Advertencias» ya la incluye.
- **Debajo de 48rem, la tabla de «Incidencias» es `.table--apilable`,** como la de Entradas y salidas (§2.3): cada incidencia es una ficha, con la etiqueta de cada columna (`console.incidencias.col.*`) sobre su valor. La etiqueta de severidad queda en su línea, sin montarse sobre el texto vecino, y el detalle ocupa el ancho de la ficha. Vale para todas las incidencias, no solo para esta: antes, a 360, las columnas quedaban apretadas, las cabeceras cortadas y el detalle a una palabra por renglón (revisión de T-NUC-F6 r1, 2026-12-12). A 48rem o más, la tabla queda como hoy.

### 4.2 Textos (es / en)

| Clave | es | en |
|---|---|---|
| `incidencia.dias_atraso_no_cuadra` | No cuadra con el vencimiento de la cuota: a la fecha de corte van {calculados} días. El Segmento Financiero usa el valor del archivo. | Does not match the instalment due date: {calculados} days by the cut-off date. The Financial Segment uses the value in the file. |

- El detalle no repite el valor del archivo, que ya está en «Valor», y dice cuál de los dos manda, para que nadie corrija a mano el segmento.
- El `detalle` del servidor, en español, lo redacta el backend como en las demás incidencias, con los dos valores. Es el respaldo, no lo que se ve con la traducción.

### 4.3 Pruebas mínimas

- Una fila con `Dias Atraso Hoy` 45 y 47 días desde el vencimiento: una advertencia `dias_atraso_no_cuadra`, con «Valor» 45 y «47 días» en el detalle, en es y en.
- Una fila que cuadra no lleva advertencia. Una fila sin `Vencimiento Cuota` o sin `Dias Atraso Hoy` no se compara.
- La advertencia entra en el filtro «Advertencia» y en el conteo del resumen.
- El Segmento Financiero de esa fila sale de los 45 días, no de los 47.
- Sin el dato estructurado, se ve el `detalle` del servidor y ningún `{calculados}`.
- A 360, «Incidencias» se ve apilada: cada campo lleva su etiqueta, nada desborda en horizontal, la etiqueta de severidad no se cruza con ningún otro texto de la ficha y el detalle mide el ancho de la ficha. Con axe en claro y oscuro. A 1280, la tabla sigue en columnas.

### 4.4 Capturas para leader_designer

«Incidencias» filtrado por «Advertencia», con una fila `dias_atraso_no_cuadra` a la vista, claro × 1280 × es y en, y claro × 360 × es. Datos sintéticos.

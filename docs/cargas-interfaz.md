# Reglas de interfaz de Cargas (`/cargas`)

Reglas vinculantes de la pantalla de sábanas y versiones. Complementan [interfaz-comun.md](interfaz-comun.md), [mapeador-encabezados-interfaz.md](mapeador-encabezados-interfaz.md) (el paso de mapeo) y [versionado-sabanas.md](versionado-sabanas.md) (las reglas V-1 a V-10). Lo que ya está construido y no se nombra aquí sigue como está.

Responsable: leader_designer.

---

## 0. Estructura (T-UX-1, 2026-12-16)

El orden completo de la pantalla. Manda sobre el orden de las secciones que siguen; el contenido de cada panel sigue en su sección. Viene de la propuesta T-UX-1 ([design_ui/T-UX-1-propuesta.md](design_ui/T-UX-1-propuesta.md) §5.3), y las piezas comunes se citan por su sección en [interfaz-comun.md](interfaz-comun.md).

**El nombre es «Sábanas»** (D-1, decisión del dueño del 2026-12-16). Cambian:
- la barra;
- el `h1`;
- el `<title>` de la pestaña, que hoy está escrito a mano en `cargas.astro` como «Consola de cargas — auto_cusco» y pasa a `cargas.title` más « — auto_cusco», como las demás páginas;
- los textos que dicen «consola de cargas».

**La ruta `/cargas` no cambia.** Lo que sale hacia una plataforma sigue siendo «Generar carga», y en WhatsMKT una «carga» sigue siendo cada archivo de una campaña. Ninguno de los dos cambia: con «Sábanas» en la barra, ya no chocan.

**Textos por D-1** (es / en). Son claves que ya existen y cambian, y corren los espejos i18n del backend:

| Clave | es | en |
|---|---|---|
| `nav.cargas` | Sábanas | Sheets |
| `welcome.cta` | Ir a Sábanas | Go to Sheets |
| `cartera.aviso.irCargas` | Ir a Sábanas | Go to Sheets |
| `cartera.aviso.sinFechas.cuerpo` | La cartera de un día sale de su sábana vigente. Sube la del día en Sábanas y vuelve aquí. | A day's portfolio comes from its current sheet. Upload today's in Sheets and come back. |
| `generar.intro` | ver `generar-carga-interfaz.md` §3 | |

1. **Encabezado de página** (`interfaz-comun.md` §3.1). Tiene el `h1` «Sábanas» (`cargas.title`) y una línea de introducción. Hoy no tiene título, porque el `h1` es «Fechas de corte» (CG-2).
2. **El listón de fechas** (`console.ruler.title`, que pasa a `h2`):
   - Contiene un nodo por fecha de corte, con su leyenda.
   - «Subir sábana» es la acción primaria. «Campos adicionales» pasa a un enlace secundario (`.btn--quiet`) al pie del listón (CG-5; D-4, decisión del dueño: se queda aquí).
   - **Ir a una fecha** (CG-7): un `input type="date"` con la etiqueta «Ir a una fecha», que lleva el listón a esa fecha, o a la más cercana anterior, y la elige.
   - **Bajo cada fecha,** el número de versiones sin la «v» (CG-6). El nombre accesible es «{n} versiones», con `cargas.fecha.versiones`.
3. **El progreso** de la versión en proceso, como hoy.
4. **Sin conexión o primera vez** (`interfaz-comun.md` §3.9). Reemplaza a 5 y 6, como hoy.
5. **Bloque de la fecha**, con un `h2` «La fecha {fecha}» (`cargas.bloque.fecha`). Depende de la fecha elegida en el listón, y no cambia al elegir otra versión.
   1. **«Versiones del {fecha}»,** por parte (§5.2). La versión que se está viendo lleva el tag «Viendo» (`cargas.version.viendo`), visible y no solo como `aria-label` (CG-4).
   2. **«Entradas y salidas»** (§2). Sube aquí porque es de la fecha (CG-3).
6. **Bloque de la versión**, con un `h2` «Versión {n} de {parte}» (`cargas.bloque.version`) que reemplaza al badge del resumen. Depende de la versión elegida en 5.1. Al elegir otra, solo cambia este bloque, y la región `role="status"` dice «Viendo la versión {n} de {parte}» (`cargas.version.anuncio`).
   1. **«Resumen de la versión»** (§3 y §4). Los conteos por severidad son botones que filtran Incidencias y llevan el foco a su tabla (CG-13). El aviso de filas no guardadas concuerda en número (CG-10): `console.summary.discarded` se parte en `console.summary.discarded.uno` y `console.summary.discarded.otros`.
   2. **«Incidencias».** Primero va un resumen por tipo, como una tabla «Tipo · Severidad · Filas», ordenada por filas de mayor a menor, con la acción «Ver las filas» (`cargas.incidencias.verFilas`). Esa acción filtra la tabla de filas, que va debajo y es la de hoy, sin la columna «Código» (CG-8, CG-9). El código queda en el `title` del detalle. Sin tipo elegido, la tabla de filas muestra todas, como hoy.
7. **Diálogos:** subir, duplicado, la pregunta de V-4, hacer vigente, campos adicionales, eliminar y error. Siguen como hoy.

**Qué cambia frente a hoy:**
- el título de página;
- los bloques rotulados de la fecha y de la versión;
- «Entradas y salidas» sube del final al bloque de la fecha, y reemplaza §2.1;
- el resumen por tipo de Incidencias, y la columna «Código» sale;
- «Viendo»;
- los conteos que filtran;
- el salto a una fecha;
- «Campos adicionales» como enlace.

**CG-11, el valor original con «.0»,** no es de interfaz: lo resuelve T-NUC-B4 en la ingesta. **CG-12, el color del badge de advertencia,** se corrige en el token (`tag--advertencia`) y no cambia la estructura.

**Textos nuevos** (es / en):

| Clave | es | en |
|---|---|---|
| `cargas.title` (nueva) | Sábanas | Sheets |
| `cargas.intro` (nueva) | Sube la sábana del día, revisa cómo se procesó y elige la versión que vale. | Upload the day's file, check how it was processed and choose the version that counts. |
| `cargas.fechas.ir` (nueva) | Ir a una fecha | Go to a date |
| `cargas.fecha.versiones` (nueva) | {n} versiones / 1 versión | {n} versions / 1 version |
| `cargas.bloque.fecha` (nueva) | La fecha {fecha} | The {fecha} cut-off |
| `cargas.bloque.version` (nueva) | Versión {n} de {parte} | Version {n} of {parte} |
| `cargas.version.viendo` (nueva) | Viendo | Viewing |
| `cargas.version.anuncio` (nueva) | Viendo la versión {n} de {parte} | Viewing version {n} of {parte} |
| `cargas.incidencias.porTipo` (nueva) | Por tipo | By type |
| `cargas.incidencias.col.tipo` (nueva) | Tipo | Type |
| `cargas.incidencias.col.filas` (nueva) | Filas | Rows |
| `cargas.incidencias.verFilas` (nueva) | Ver las filas | See the rows |
| `console.summary.discarded.uno` (nueva) | 1 fila no se guardó. | 1 row was not saved. |
| `console.summary.discarded.otros` (nueva; reemplaza `console.summary.discarded`) | {n} filas no se guardaron. | {n} rows were not saved. |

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

> Reemplazado por §0 (T-UX-1, 2026-12-16): «Entradas y salidas» va en el bloque de la fecha, después de «Versiones», y no después de «Incidencias». Lo de que es de la fecha y no de la versión sigue valiendo.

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

## 5. Las partes de la asignación (T-NUC-S3, V-11 a V-14)

Decisión del dueño del 2026-12-14: la asignación de un día puede llegar en varias sábanas que se suman, cada una de una **parte** con nombre, por ejemplo «Preventiva» y «Vencida». Cada parte tiene sus versiones y su vigente, y la asignación de la fecha es la suma de las vigentes (`docs/versionado-sabanas.md` §4.6, RF-75 a RF-77). La consola la implementa en T-NUC-F8.

Esta sección manda sobre §3 donde habla de «la vigente de este día» o «la vigente del {fecha}»: desde F8, son las de la misma parte.

### 5.1 Elegir la parte al subir

- **Dónde:** en el diálogo «Subir una sábana», después de «Fecha de corte», un `fieldset` con la leyenda `console.parte.titulo`, «Parte de la asignación». Lleva:
  - un radio por cada parte ya usada, en el orden de `GET /cargas/partes`: de la usada más recientemente a la más antigua;
  - un último radio, `console.parte.nueva`, «Otra parte», que muestra debajo un campo de texto con la etiqueta `console.parte.nombre`, «Nombre de la parte»;
  - un `.field__hint` bajo la leyenda, `console.parte.hint`.
- **Por qué radios y no un desplegable con texto libre:** las partes son pocas, y verlas todas a la vez evita elegir la equivocada. Un `input` con `datalist` deja escribir un nombre parecido sin ver la lista, y en cada navegador se ve distinto. Si algún día pasan de 6 partes, se revisa.
- **Preselección:**
  - Si solo existe una parte, va elegida. Hoy existe solo «Completa», así que quien nunca usa partes no nota el cambio.
  - Si no existe ninguna, como en una base nueva, va elegida «Otra parte» con «Completa» escrito en el campo, que se puede cambiar. Así la primera sábana queda en la misma parte que tendría con la migración.
  - Con dos o más, no va ninguna. Elegir la parte equivocada puede reemplazar la vigente de otra parte, y un clic de más cuesta menos.
  - Sin elegir, «Continuar» (`console.mapeo.continuar`, el botón del paso 1, que no cambia) marca el error `console.parte.error.falta`.
- **Los errores, accesibles:**
  - El texto del error va dentro del `fieldset`, bajo la leyenda y antes de los radios. El `fieldset` lo enlaza con `aria-describedby`, junto al hint.
  - `aria-invalid` no se pone en el `fieldset`: en ARIA 1.2 no aplica a un grupo, y los lectores lo ignoran. Va en el campo del nombre cuando falla ese campo.
  - El foco va al primer control que falla: al primer radio con `error.falta`, y al campo del nombre con `error.nombre`.
- **Una parte nueva:**
  - El nombre es obligatorio: si falta, va el error `console.parte.error.nombre`. Se le quitan los espacios de los extremos. Admite hasta 40 caracteres, como fija el contrato de F7: el campo lleva `maxlength="40"`.
  - Si el nombre coincide con una parte existente sin contar mayúsculas, tildes ni espacios, bajo el campo va el `.field__hint` `console.parte.existe`, «Es la parte «{parte}»: la sábana irá en ella.», y se envía tal cual. El backend la reconoce (V-12): la consola no la corrige ni bloquea el envío.
- **Sin vuelta atrás:** la parte de una versión no se cambia después, así que el hint lo dice y propone el remedio. No hace falta otra confirmación: equivocarse se arregla eliminando la versión y subiéndola de nuevo.
- **Con un borrador** (las cabeceras que se mapean antes de cargar): la parte elegida en el paso 1 viaja con el borrador. El paso de mapeo la muestra como una línea `.muted`, `console.parte.del`, «Parte: {parte}», sobre «Confirmar y cargar», y la envía en `POST /cargas/desde-borrador`. Un borrador sin parte no existe: se crea en el paso 1 del mismo diálogo, con la parte ya elegida, y se descarta al cerrarlo.

### 5.2 Las versiones de una fecha, por parte

- **El panel «Versiones del {fecha}» agrupa las versiones por parte.**
  - Cada grupo lleva un subtítulo (`h3`) con el nombre de la parte, tal como se escribió la primera vez.
  - A su derecha va el estado de la parte:
    - `console.parte.conVigente`, «Vigente: versión {version}», en `.muted`;
    - o `console.parte.sinVigente`, «Sin vigente», en `--color-warning-text`.
  - Debajo van sus versiones, como hoy, de la más nueva a la más vieja, con «Hacer vigente» y «Eliminar» por versión.
- **El orden de los grupos** es alfabético, con la intercalación del idioma. Así, en una fecha dada, el orden no cambia según la última parte usada.
- **El subtítulo va siempre,** también con una sola parte. Una fecha con solo «Preventiva» no debe leerse como la asignación completa.
- **La asignación del día:** bajo el título del panel, una línea `.muted`, `console.parte.asignacion`. Dice «La asignación del día suma {partes}.», donde `{partes}` es la lista «Preventiva (versión 3) y Vencida (versión 4)», armada con `Intl.ListFormat` del idioma (`type: 'conjunction'`).
  - Solo cuentan las partes con vigente.
  - Con una sola parte vigente, la línea no va: el estado del grupo ya lo dice.
  - Si ninguna parte tiene vigente, sigue `console.day.noVigente`, que no cambia.
- **El listón de fechas no cambia.** El punto «Con vigente» quiere decir que la fecha tiene asignación, o sea, al menos una parte vigente. Que una parte esté sin vigente se ve en su grupo, al abrir la fecha. No se agrega un tercer estado al listón, porque no hay una lista de partes esperadas con qué medir si falta una.
- **Debajo de 48rem** (`max-width: 47.99rem`, el corte de la consola), el estado pasa bajo el subtítulo del grupo, en su propia línea.

### 5.3 La pregunta de V-4, por parte

El diálogo sale cuando una versión termina y **su parte** ya tenía vigente. Una versión de otra parte no pregunta nada: si V-13 lo permite, queda vigente sola.

- **El título nombra la parte:** `console.vigente.title`, «¿Qué versión de la parte {parte} se considera para el {fecha}?». Va siempre, también con «Completa»: un título que a veces nombra la parte y a veces no sería más confuso.
- **La intro dice que las otras partes no cambian:** `console.vigente.intro`.
- **El aviso de formato distinto** compara con la vigente de la parte: `console.vigente.formatChanged`. Su detalle sigue §3.2.
- **Si el usuario elige «Pasar a la versión {version}» y la API responde `409 pagare_en_otra_parte`,** el diálogo no se cierra. Va el aviso de §5.4 y la opción vuelve a «Mantener».

### 5.4 Un pagaré en dos partes (V-13)

Para el aviso, la API da una lista de partes con cuántos pagarés comparte con cada una: `bloqueo: [{parte, pagares}]` en la versión, y `partes: [{parte, pagares}]` en el 409. Puede haber más de una parte. Hay dos casos, y cada uno se cuenta en su tiempo:

- **`bloqueo` es una foto del momento en que la versión terminó de procesarse.** No se actualiza si después la otra parte cambia o elimina su vigente; lo decidió el dueño, para no cruzar unas 46 000 filas en cada listado. Por eso su aviso va en pasado y dice que se puede volver a intentar.
- **El 409 es el chequeo en vivo,** así que su aviso va en presente.

**El detalle:** las dos claves arman `{detalle}` con una entrada por parte, en orden alfabético como los grupos de §5.2:
- `console.parte.detalleUna`, «1 pagaré con la vigente de la parte {parte}»;
- `console.parte.detalleVarios`, «{n} pagarés con la vigente de la parte {parte}»;
- las entradas se unen con `Intl.ListFormat` del idioma (`type: 'conjunction'`): «12 pagarés con la vigente de la parte Preventiva y 3 pagarés con la vigente de la parte Vencida».

Con una parte o con varias se usa la misma frase.

- **Al terminar de procesar,** si era la primera versión de su parte y V-13 la dejó sin vigencia:
  - el grupo de su parte dice «Sin vigente»;
  - bajo esa versión, dentro de su fila, va un `.notice--warning` con `console.parte.compartidos`, en pasado: «La versión 5 no quedó vigente: al procesarse compartía 12 pagarés con la vigente de la parte Preventiva. …»;
  - «Hacer vigente» sigue en la versión, porque la otra parte puede haber cambiado, y el aviso lo dice. Si se usa y ya no comparte, pasa. Si sigue compartiendo, va el segundo caso, con los datos de ese momento.
- **Al elegirla vigente,** con «Hacer vigente» o desde V-4, si la API responde `409 pagare_en_otra_parte`:
  - dentro del diálogo, sobre los botones, va un `.notice--danger` con `role="alert"`, que dice `console.parte.error409`;
  - el botón de confirmar se desactiva, y el de cancelar pasa a `console.parte.cerrar`, «Cerrar»;
  - en V-4, «Mantener» queda elegida;
  - `console.setVigente.error409` sigue para el 409 de una versión no terminada.
- **El plural** va en el detalle, con `{n}`: `detalleUna` y `detalleVarios`, como el resto de la consola. Las frases `compartidos` y `error409` no llevan plural.
- **No se listan los pagarés compartidos:** el aviso dice cuántos y con qué parte, como pide RF-77. Si el dueño pide verlos, se agrega una descarga en otro corte.

### 5.5 Eliminar y cambiar la vigente, por parte

Los diálogos de eliminar la vigente y de «Hacer vigente» hablan de la parte, porque solo tocan esa parte (V-11). Usan `console.delete.vigenteWarning`, `vigenteChoice`, `vigenteChoiceNote`, `vigenteAlternative` y `console.setVigente.body` (§5.8).

### 5.6 Las cabeceras, por parte (V-14)

- **El bloque «Cabeceras» del resumen** compara dentro de la parte, y los títulos lo dicen:
  - `console.cabeceras.frenteDia`, «Frente a la vigente de la parte {parte} de este día (versión {version})»;
  - `console.cabeceras.frenteAnterior`, «Frente a la vigente de la parte {parte} del {fecha} (versión {version})».
- **«Frente a … de este día»** aparece si la versión no es la vigente de su parte y su parte tiene una, como en §3.2.
- **Si la parte no tiene vigente en ninguna fecha anterior,** va `console.cabeceras.sinAnterior`, «La parte {parte} no tiene una vigente en una fecha anterior para comparar.».
  - La primera versión de una parte nueva no tiene con qué comparar en ningún lado: el bloque muestra solo esa línea.
  - No se compara con otra parte.

### 5.7 Las otras pantallas

- **Entradas y salidas** compara asignaciones (V-14). `console.movimientos.frente` deja de decir «en su versión vigente»: «Corte del {fecha} frente al del {anterior}, los dos con la suma de sus partes vigentes.».
- **Cartera:** bajo el selector de fecha, si la fecha elegida tiene dos o más partes vigentes, una línea `.muted` con `cartera.fecha.partes`, «Asignación: {partes}.», con la misma lista de §5.2.
  - Con una sola parte, no va.
  - Hace falta porque la selección se hace sobre la suma, y una parte que no subió cambia todos los conteos. Esta línea deja ver que falta antes de seleccionar.
  - El dato sale de `GET /cargas?fecha_corte=…`: las versiones con `vigente: true` traen su `parte` y su `version`.
- **Cartera, fecha sin vigente:** `cartera.aviso.sinVigente.cuerpo` pasa a decir «ninguna versión vigente».
- **MOWA MES, WhatsMKT y la supervisión** no cambian. Trabajan por fecha y heredan la suma.

### 5.8 Textos (es / en)

Nuevos:

| Clave | es | en |
|---|---|---|
| `console.parte.titulo` | Parte de la asignación | Part of the assignment |
| `console.parte.hint` | Si el día llega en varias sábanas, cada una va en su parte. La parte no se cambia después: si te equivocas, elimina la versión y vuelve a subirla. | If the day arrives in several sheets, each one goes in its part. The part cannot be changed later: if you get it wrong, delete the version and upload it again. |
| `console.parte.nueva` | Otra parte | Another part |
| `console.parte.nombre` | Nombre de la parte | Part name |
| `console.parte.existe` | Es la parte «{parte}»: la sábana irá en ella. | This is the “{parte}” part: the sheet will go in it. |
| `console.parte.error.falta` | Elige la parte de esta sábana. | Choose this sheet's part. |
| `console.parte.error.nombre` | Escribe el nombre de la parte nueva. | Type the name of the new part. |
| `console.parte.del` | Parte: {parte} | Part: {parte} |
| `console.parte.conVigente` | Vigente: versión {version} | Current: version {version} |
| `console.parte.sinVigente` | Sin vigente | No current version |
| `console.parte.asignacion` | La asignación del día suma {partes}. | The day's assignment adds up {partes}. |
| `console.parte.versionDe` | {parte} (versión {version}) | {parte} (version {version}) |
| `console.parte.compartidos` | La versión {version} no quedó vigente: al procesarse compartía {detalle}. Un pagaré solo puede estar en una parte del día: revisa las sábanas. Si esas partes cambiaron desde entonces, prueba «Hacer vigente»: se vuelve a revisar en ese momento. | Version {version} did not become current: when it was processed it shared {detalle}. A promissory note can only be in one part of the day: check the sheets. If those parts have changed since, try “Make current”: it is checked again at that moment. |
| `console.parte.error409` | No se puede hacer vigente la versión {version}: en el {fecha} comparte {detalle}. Un pagaré solo puede estar en una parte del día. | Version {version} cannot become current: on {fecha} it shares {detalle}. A promissory note can only be in one part of the day. |
| `console.parte.detalleUna` | 1 pagaré con la vigente de la parte {parte} | 1 promissory note with the current version of the {parte} part |
| `console.parte.detalleVarios` | {n} pagarés con la vigente de la parte {parte} | {n} promissory notes with the current version of the {parte} part |
| `console.parte.cerrar` | Cerrar | Close |
| `cartera.fecha.partes` | Asignación: {partes}. | Assignment: {partes}. |

Cambian:

| Clave | es | en |
|---|---|---|
| `console.vigente.title` | ¿Qué versión de la parte {parte} se considera para el {fecha}? | Which version of the {parte} part counts for {fecha}? |
| `console.vigente.intro` | La versión {nueva} terminó de procesarse y la parte {parte} de esta fecha ya tenía una versión vigente. Elige cuál se considera de aquí en adelante; las otras partes no cambian. | Version {nueva} finished processing and the {parte} part of this date already had a current version. Choose which one counts from here on; the other parts do not change. |
| `console.vigente.formatChanged` | El formato de esta versión es distinto al de la vigente de su parte. | This version's format differs from the current one of its part. |
| `console.setVigente.body` | La versión {version} pasará a ser la vigente de la parte {parte} del {fecha}; las otras partes no cambian. Todo lo que se calcula sobre la cartera —historial, presencia y métricas— pasará a leerse con ella. | Version {version} becomes the current version of the {parte} part of {fecha}; the other parts do not change. Everything calculated over the portfolio — history, presence and metrics — will be read with it. |
| `console.delete.vigenteWarning` | Esta es la versión vigente de la parte {parte} del {fecha}. | This is the current version of the {parte} part of {fecha}. |
| `console.delete.vigenteChoice` | Confirmo que la parte {parte} del {fecha} quede sin versión vigente | I confirm that the {parte} part of {fecha} is left with no current version |
| `console.delete.vigenteChoiceNote` | Mientras la parte no tenga vigente, sus productos no se consideran en la cartera ni en las métricas. | While the part has no current version, its products count for neither the portfolio nor the metrics. |
| `console.delete.vigenteAlternative` | También puedes hacer vigente otra versión de esta parte antes de eliminar. | You can also make another version of this part current before deleting. |
| `console.cabeceras.frenteDia` | Frente a la vigente de la parte {parte} de este día (versión {version}) | Compared with this day's current version of the {parte} part (version {version}) |
| `console.cabeceras.frenteAnterior` | Frente a la vigente de la parte {parte} del {fecha} (versión {version}) | Compared with the current version of the {parte} part of {fecha} (version {version}) |
| `console.cabeceras.sinAnterior` | La parte {parte} no tiene una vigente en una fecha anterior para comparar. | The {parte} part has no current version on an earlier date to compare with. |
| `console.movimientos.frente` | Corte del {fecha} frente al del {anterior}, los dos con la suma de sus partes vigentes. | {fecha} cut-off compared with {anterior}, both with the sum of their current parts. |
| `cartera.aviso.sinVigente.cuerpo` | Esa fecha no tiene ninguna versión vigente, así que no hay productos que leer. No es una selección vacía: hace falta elegir o subir su sábana. | That date has no current version in any part, so there are no products to read. This is not an empty selection: its sheet needs to be chosen or uploaded. |

`console.upload.intro`, `console.day.noVigente` y el resto de §3.4 no cambian. `{parte}` va tal como se escribió la primera vez, sin comillas, porque en el subtítulo del grupo ya se ve igual.

### 5.9 Pruebas mínimas

- **Subir:**
  - Con una sola parte en la lista, va elegida.
  - Con dos, ninguna. «Continuar» sin elegir marca `error.falta` y lleva el foco al primer radio.
  - Sin ninguna parte, «Otra parte» va elegida con «Completa».
  - El error del nombre lleva el foco al campo, con `aria-invalid`.
  - «Otra parte» sin nombre marca `error.nombre`.
  - « preventiva » con «Preventiva» en la lista muestra `parte.existe`.
  - La lista sigue el orden de la API.
- **Borrador:** la parte elegida al subir aparece en el paso de mapeo y llega en `desde-borrador`.
- **Versiones:**
  - Una fecha con «Preventiva» (vigente v3) y «Vencida» (vigente v4) muestra dos grupos en orden alfabético, cada uno con su estado, y la línea de asignación.
  - Con una parte sin vigente, su grupo dice «Sin vigente» y la línea solo cuenta la otra.
  - Una fecha con solo «Completa» muestra un grupo y no la línea.
- **V-4:**
  - Una versión nueva de «Vencida», cuando «Vencida» tiene vigente, pregunta con el nombre de la parte.
  - Una versión nueva de una parte sin vigente no pregunta.
- **V-13, al terminar:**
  - La primera versión de una parte, con `bloqueo`, queda «Sin vigente» con el aviso en pasado.
  - Con una parte en `bloqueo`, en singular y en plural.
  - Con dos partes, las dos en el detalle, en orden alfabético.
  - El aviso sale de `bloqueo` aunque la otra parte haya cambiado después.
- **V-13, al elegir:** «Hacer vigente» con `409 pagare_en_otra_parte` deja el diálogo abierto, con el aviso en presente armado con `partes` del 409, aunque no coincida con `bloqueo`. Además, el aviso va en `role="alert"`, confirmar queda desactivado y aparece «Cerrar». En V-4, «Mantener» queda elegida.
- **Cabeceras:**
  - Los títulos nombran la parte.
  - La primera versión de una parte nueva muestra solo `sinAnterior`, con el nombre.
  - No compara con otra parte.
- **Cartera:** con dos partes vigentes, la línea `cartera.fecha.partes`; con una, nada.
- **es y en** por clave, y los espejos `test_i18n_*` del backend.
- **axe** en claro, oscuro y 360: el diálogo de subir con «Otra parte» abierta, el panel de versiones con dos grupos y el aviso de V-13, y el diálogo con el 409.

### 5.10 Capturas para leader_designer

Con partes sintéticas, «Preventiva» y «Vencida», todas en claro:

- el diálogo «Subir una sábana» con dos partes y ninguna elegida, después de «Continuar» con el error, a 1280 en es;
- el mismo diálogo con «Otra parte» y `parte.existe`, a 1280 en es;
- el panel de versiones con dos grupos, uno «Sin vigente» con el aviso de V-13, a 1280 en es y en, y a 360 en es;
- el diálogo V-4 de una parte, a 1280 en es;
- el diálogo «Hacer vigente» con el 409, a 1280 en es;
- el resumen con «Cabeceras» por parte, a 1280 en es;
- Cartera con la línea de asignación, a 1280 en es.

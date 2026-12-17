# Reglas de interfaz de Generar carga (`/generar-carga`)

Reglas vinculantes de la pantalla que saca el archivo hacia una plataforma: una selección guardada, una definición de columnas y su versión, un formato y una fecha de envío, revisados en una vista previa antes de generar. Hasta ahora la regla estaba repartida entre `motor-texto-enriquecido-interfaz.md` §9 y `generacion-cargas.md`. Esta la reúne y fija el orden completo de la pantalla. Lo que esas reglas dicen del motor (formatos, opciones y problemas de la muestra) sigue valiendo; aquí no se repite.

Esta regla complementa [interfaz-comun.md](interfaz-comun.md) y no repite sus criterios. Lo que ya está construido y no se nombra aquí sigue como está. Sale de la propuesta T-UX-1 ([design_ui/T-UX-1-propuesta.md](design_ui/T-UX-1-propuesta.md), §5.5), contrastada con `frontend/src/pages/generar-carga.astro`, `scripts/generar-carga.ts` y `lib/generar-carga.ts`.

Responsable: leader_designer. Lo implementa dev_frontend_herramientas, por medio de coordinator_herramientas. Se aplica en la entrega de pulido, salvo lo de §1, que va **antes del 26**.

Dos partes salen de decisiones del dueño del 2026-12-16:
- **§1 sale de D-3:** opción A, más la confirmación de la opción B.
- **La introducción (§3) sale de D-1:** la pantalla de entrada se llama «Sábanas».

---

## 0. Estructura

En este orden, en una sola columna:

1. **Encabezado de página** (`interfaz-comun.md` §3.1): `h1` «Generar carga» (`generar.title`) y la introducción de §3.
2. **Sin conexión** (§3.9), en lugar de todo lo que sigue.
3. **Panel «Selección»:** `SelectorSeleccion` en modo compacto (§3.7). Tiene:
   1. la fecha de corte;
   2. la selección guardada, con la opción vacía de §1;
   3. la línea de lo que trae la selección (§3.7);
   4. «Editar en Cartera», con `?volver=/generar-carga` (§3.7 y §3.8);
      - **La vuelta conserva lo elegido** (tras P-5 y P-6), también la de Columnas de carga (panel 4). `volver` lleva, codificado, lo que esté elegido: `/generar-carga?fecha=<AAAA-MM-DD>&seleccion=<id>&definicion=<id>&version=<n>`.
        - `definicion` y `version` van siempre juntas: Generar carga solo recupera la definición con las dos, y el analista pudo elegir una versión que no es la última.
        - **Generar carga lee `?fecha=`** (nuevo): volver sin aviso a otra fecha podría terminar en un archivo del día equivocado. Si esa fecha ya no tiene sábana, queda la de por defecto, como al abrir. La fecha solo viaja en esta vuelta: Cartera y Columnas no la leen, y las campañas no cambian.
        - **Al guardar** en la otra pantalla, lo que trae (la selección guardada en Cartera, o `definicion` y `version` de Columnas) reemplaza a su par, y lo demás queda como estaba.
        - **«Volver sin guardar» también conserva:** deja todo como estaba al salir. Con Generar carga, los avisos de Cartera y de Columnas no quitan del destino `seleccion`, ni `definicion` y `version`.
   5. **la fecha de envío,** como hoy dentro del panel, con su hint `generar.envio.hint`. **Debajo del campo,** la línea `generar.envio.linea.*` («Fecha de envío: 26 set. 2026, 2 días después del corte.»), que hoy está en la vista previa y se mueve aquí (GC-7). Así la fecha se lee siempre con el formato de la aplicación, sea cual sea el idioma del control nativo.
4. **Panel «Definición de columnas»** (`generar.definicion.title`):
   - **Con definiciones guardadas,** como hoy:
     - «Editar en Columnas de carga» en la cabecera;
     - la definición y su versión;
     - el error de lectura;
     - el resumen de columnas, segmentación y proteger fórmulas.
   - **Sin ninguna definición guardada** (GC-3):
     - solo el estado vacío, con su único botón «Ir a Columnas de carga», con `?volver=/generar-carga`;
     - la cabecera no lleva «Editar en Columnas de carga», porque repetiría la misma acción;
     - **aquí termina la pantalla:** los paneles 5, 6 y 7 no se muestran.
5. **Panel «Archivo»,** como hoy:
   - el formato, con `.segmented`;
   - la cantidad a generar, con su hint `generar.cantidad.hint.*`;
   - las opciones del formato.
6. **Panel «Vista previa»,** como hoy, salvo que la línea de la fecha de envío pasa al panel 3. Tiene:
   - el cálculo en vivo;
   - los avisos;
   - las tres cifras;
   - la tabla;
   - «Problemas de la muestra».
7. **Barra de acción** (§3.3), fija al pie de la pantalla desde 48rem (GC-5). Tiene:
   1. la línea de lo que se generará (`generar.linea.*`), o el motivo por el que no se puede (`generar.motivo.*`);
   2. «Generar y descargar» y, mientras se genera, «Cancelar»;
   3. el resultado: éxito, cancelado o error.

   El resultado sale dentro de la barra, encima de la línea, y recibe el foco al aparecer, como hoy. La barra tiene un alto máximo de `40vh`; si el resultado es más largo, se desplaza dentro de ella.

## 1. Sin selección guardada (GC-1) · D-3

Decisión del dueño del 2026-12-16: generar con toda la cartera del día se permite, con nombre y a la vista (opción A), y además pide confirmación antes de generar (el diálogo de la opción B, en §1.1).

- **La opción vacía del selector,** solo en modo compacto, dice «Toda la cartera del día (sin filtros)» (`selector.guardada.todaLaCartera`). En Cartera, donde la selección se edita, sigue diciendo «Nueva, sin guardar» (`selector.guardada.nueva`).
- **La línea de la barra de acción nombra siempre lo que se genera:**
  - con una selección guardada: «…de la selección «{seleccion}»…»;
  - sin ella: «…de toda la cartera del día, sin filtros…».

  Las dos claves `generar.linea.*` cambian para llevar `{origen}`, que se arma con `generar.linea.origen.seleccion` o `generar.linea.origen.todaLaCartera` (§3).
- **El hint de la cantidad** sin cantidad en la selección se queda como hoy: «La selección no fija cantidad: se usan {n}. Máximo {max}.».
- **Sin selección guardada, «Generar y descargar» pide confirmar** con el diálogo de §1.1. Con una selección guardada, genera al primer clic, como hoy.
- **Al llegar con `?seleccion=<id>`** (desde «Usar esta selección en…» de Cartera, o de vuelta de «Editar en Cartera»):
  - la página elige esa selección al cargar;
  - si ya no existe, se muestra `cartera.volver.noExiste` en un `notice--warning` sobre el panel «Selección», y la lista queda en su opción vacía.

### 1.1 El diálogo «¿Generar con toda la cartera del día?»

**Es el diálogo común de la aplicación,** el mismo de la pregunta de la vigente (V-4) y del duplicado (V-8) en `cargas-interfaz.md`. Es un `<dialog class="dialog">`, abierto con `showModal()`, con `.dialog__head`, `.dialog__body` y `.dialog__foot`, y los botones en el orden y con los estilos de esos diálogos. No se crea un diálogo nuevo ni una variante.

- **Cuándo se abre:** al pulsar «Generar y descargar» con la opción vacía elegida («Toda la cartera del día (sin filtros)») y nada más. No se abre si el botón está inactivo por otro motivo: en ese caso manda el motivo de la barra.
- **Contenido:**
  1. **Título (`h2`):** `generar.confirmarToda.titulo`.
  2. **Texto,** con el número de filas que se van a generar, el mismo `{n}` de la línea de la barra, y la fecha de corte con el formato de la aplicación (`format.ts`):
     - si la línea usa `generar.linea.exacta`, el texto es `generar.confirmarToda.cuerpo`;
     - si usa `generar.linea.hasta`, porque hay productos sin segmento que quedan fuera, es `generar.confirmarToda.cuerpoHasta`.
  3. **Pie,** con dos botones:
     - «Cancelar» (`common.cancel`), secundario;
     - «Generar con toda la cartera» (`generar.confirmarToda.confirmar`), primario.
- **Foco:**
  - **Al abrir, el foco va a «Cancelar».** Es la opción que no cambia nada, como «Mantener la versión» en V-4 y «No registrar» en V-8.
  - **Escape** equivale a «Cancelar».
  - **Al cancelar,** el diálogo se cierra sin generar, y el foco vuelve a «Generar y descargar».
  - **Al confirmar,** el diálogo se cierra y la generación empieza igual que con un clic directo: el botón con su spinner, «Cancelar» de la barra y el resultado, que recibe el foco al aparecer (§0.7).
- **Accesibilidad:**
  - `aria-labelledby` apunta al título y `aria-describedby` al texto;
  - el foco queda atrapado en el diálogo mientras está abierto, como hace `showModal()`;
  - el fondo queda inerte.
- **A 360:** los dos botones van en una columna a todo el ancho. Primero va el primario, «Generar con toda la cartera», como en los demás diálogos a ese ancho. Ninguno se corta.
- **Textos** (claves nuevas, es / en):

  | Clave | es | en |
  |---|---|---|
  | `generar.confirmarToda.titulo` | ¿Generar con toda la cartera del día? | Generate with the whole day's portfolio? |
  | `generar.confirmarToda.cuerpo` | No elegiste una selección guardada. El archivo llevará {n} filas de toda la cartera del {fecha}, sin filtros. | You didn't choose a saved selection. The file will have {n} rows from the whole portfolio of {fecha}, with no filters. |
  | `generar.confirmarToda.cuerpoHasta` | No elegiste una selección guardada. El archivo llevará hasta {n} filas de toda la cartera del {fecha}, sin filtros; los productos sin segmento quedan fuera. | You didn't choose a saved selection. The file will have up to {n} rows from the whole portfolio of {fecha}, with no filters; products with no segment are left out. |
  | `generar.confirmarToda.cuerpo.uno` (con `{n}` = 1; confirmado tras T-UX-2) | No elegiste una selección guardada. El archivo llevará 1 fila de toda la cartera del {fecha}, sin filtros. | You didn't choose a saved selection. The file will have 1 row from the whole portfolio of {fecha}, with no filters. |
  | `generar.confirmarToda.cuerpoHasta.uno` (con `{n}` = 1; confirmado tras T-UX-2) | No elegiste una selección guardada. El archivo llevará hasta 1 fila de toda la cartera del {fecha}, sin filtros; los productos sin segmento quedan fuera. | You didn't choose a saved selection. The file will have up to 1 row from the whole portfolio of {fecha}, with no filters; products with no segment are left out. |
  | `generar.confirmarToda.confirmar` | Generar con toda la cartera | Generate with the whole portfolio |

  `{n}` va con el formato de número de la aplicación. Cuando `{n}` es 1, el texto usa la forma singular («1 fila» / «1 row»), con las claves `.uno` (§3.10 de `interfaz-comun.md`).

## 2. Estados

| Estado | Qué se ve |
|---|---|
| Cargando | El contenido oculto, como hoy |
| Sin conexión | §3.9 |
| Sin definiciones guardadas | Panel 3 y el estado vacío del panel 4, nada más (§0.4) |
| Sin ninguna sábana | La fecha de corte dice `selector.fecha.ninguna`, como hoy. Bajo ella, el hint `generar.fecha.sinSabanas`, «Sube una sábana en {enlace}.» / "Upload a sheet in {enlace}.", con `{enlace}` = enlace a `/cargas` con el texto `nav.cargas`, sin vuelta. La barra muestra el motivo `generar.motivo.sin_sabanas`, «No hay sábanas cargadas: sube una para poder generar.» / "There are no sheets loaded: upload one to be able to generate.", y no `sin_fecha`. |
| Sin definición elegida | Los paneles 5 y 6. La vista previa dice `generar.previa.pendiente`, y la barra muestra el motivo `generar.motivo.sin_definicion`. |
| Pedido incompleto o inválido | La vista previa dice `generar.previa.pendiente.otro`, y la barra muestra el motivo que toca: `sin_fecha`, `sin_fecha_envio`, `cantidad_invalida`, `opcion_invalida`, `seleccion_no_aplica` o `fecha_envio_rechazada` |
| Calculando la vista previa | `generar.previa.calculando`, en `aria-live="polite"`, como hoy |
| Vista previa vacía | `generar.previa.vacia` |
| Vista previa lista | Las cifras, los avisos que apliquen (suficiencia, exclusiones y errores), la tabla y los problemas |
| Generando | El botón con su spinner y «Cancelar» a la vista |
| Resultado | Éxito (`generar.exito.*`), cancelado (`generar.cancelado`) o error (`generar.error.titulo` más el detalle), dentro de la barra (§0.7) |

## 3. Textos (es / en)

**Introducción (D-1).** La pantalla de entrada se llama «Sábanas», así que la introducción deja de explicar el nombre y dice qué se hace aquí.

| Clave | es | en | |
|---|---|---|---|
| `generar.intro` | Arma el archivo que sale hacia una plataforma con una selección guardada y una definición de columnas. Revisa la vista previa antes de generarlo. | Build the file that goes out to a platform from a saved selection and a column definition. Check the preview before generating it. | cambia |

**Selección y línea (D-3, §1).** El diálogo tiene sus claves en §1.1.

| Clave | es | en | |
|---|---|---|---|
| `selector.guardada.todaLaCartera` | Toda la cartera del día (sin filtros) | The whole day's portfolio (no filters) | nueva |
| `generar.linea.origen.seleccion` | la selección «{nombre}» | the selection “{nombre}” | nueva |
| `generar.linea.origen.todaLaCartera` | toda la cartera del día, sin filtros | the whole day's portfolio, with no filters | nueva |
| `generar.linea.exacta` | Se generarán {n} filas de {origen} en {formato} con la versión {version} de «{nombre}», para enviar el {fecha}. | {n} rows of {origen} will be generated in {formato} with version {version} of “{nombre}”, to be sent on {fecha}. | cambia |
| `generar.linea.hasta` | Se generarán hasta {n} filas de {origen} en {formato} con la versión {version} de «{nombre}», para enviar el {fecha}; los productos sin segmento quedan fuera. | Up to {n} rows of {origen} will be generated in {formato} with version {version} of “{nombre}”, to be sent on {fecha}; products with no segment are left out. | cambia |

**Comillas** (§3.10). En es, los nombres citados pasan de “…” a «…»:

| Clave | es | |
|---|---|---|
| `generar.exito.usada` | La versión {version} de «{nombre}» queda marcada como usada. | cambia |

Las claves en inglés conservan sus comillas.

**Nombre accesible de la barra de acción** (GC-4). Hoy es `aria-label="Generar"`, escrito en el código. Pasa a `data-i18n-attr="aria-label:generar.generar"`, sin clave nueva, y se lee «Generar y descargar».

Los cambios de es y en corren los espejos i18n del backend.

## 4. Errores por código

No cambian; se documentan aquí para tenerlos juntos:
- **400 `fecha_envio_anterior`:** el texto `textoEnriquecido.codigo.fecha_envio_anterior`, con las dos fechas, en el `field__error` de la fecha de envío. La barra muestra `generar.motivo.fecha_envio_rechazada`.
- **Sin red:** `generar.error.red`.
- **Otro rechazo:** `generar.error.generico`, con el estado.
- **Error de la vista previa:** `generar.previa.error`, con «Reintentar».

## 5. A 360 px

- **Debajo de 48rem la barra de acción no es fija:** va en el flujo, al final, como hoy. Así no se come la pantalla del teléfono, igual que la cabecera (`interfaz-comun.md` §1.2).
- **La tabla de la vista previa** se desplaza de lado dentro de su `table-scroll`, como hoy. «Problemas de la muestra» se apila (`.table--apilable`).
- **«Editar en Cartera»** y **«Ir a Columnas de carga»** quedan a su ancho natural, alineados al inicio.

## 6. Accesibilidad

- **El motivo de un «Generar y descargar» inactivo** está en la línea de la barra, unida al botón por `aria-describedby`. El botón usa `aria-disabled` y no `disabled`, para que el lector de pantalla lo encuentre y lea su motivo.
- **El resultado** recibe el foco al aparecer, como hoy, con `tabindex="-1"`.
- **La línea de la fecha de envío** bajo el campo se une a él por `aria-describedby`, junto con su hint y su error.
- **Con la barra fija,** el foco por teclado nunca queda debajo de ella: la página reserva abajo su alto con `scroll-padding-block-end`, igual que la cabecera reserva el suyo arriba (`interfaz-comun.md` §1.1).

## 7. Pruebas mínimas

- **§1 (D-3):**
  - en Generar carga, la opción vacía dice «Toda la cartera del día (sin filtros)», y en Cartera sigue diciendo «Nueva, sin guardar»;
  - la línea dice «toda la cartera del día» sin selección y «la selección «X»» con una;
  - **sin selección**, «Generar y descargar» abre el diálogo de §1.1, con el foco en «Cancelar» y sin pedir nada a la API de generación;
  - el texto del diálogo lleva el mismo `{n}` que la línea, y la variante «hasta» cuando la línea es `generar.linea.hasta`;
  - Escape y «Cancelar» lo cierran sin generar, y el foco vuelve a «Generar y descargar»;
  - «Generar con toda la cartera» genera, y el resultado recibe el foco;
  - **con una selección guardada,** el clic genera sin diálogo;
  - axe con el diálogo abierto, en claro y oscuro, a 360 y a 1280;
  - con `?seleccion=<id>` válido, la selección queda elegida al cargar;
  - con un id que no existe, aparece el aviso y la lista queda en la opción vacía.
- **Sin definiciones guardadas:**
  - solo se ven los paneles «Selección» y «Definición de columnas»;
  - el estado vacío tiene un solo enlace a Columnas, y la cabecera no repite ese enlace.
- **La línea de la fecha de envío** está bajo el campo y no en la vista previa, y cambia al cambiar la fecha.
- **Desde 48rem,** la barra queda fija al desplazar la página, y ningún control enfocado queda tapado por ella. **A 360** no es fija.
- **La barra de acción** se llama «Generar y descargar» en es y "Generate and download" en en.
- **En es** no queda ninguna “…” en los textos de la pantalla.
- **axe** en claro y oscuro, a 360 y a 1280: sin definiciones, con la vista previa lista y con un resultado de éxito.
- **Capturas para leader_designer,** en la ronda de la entrega:
  - sin definiciones;
  - con la vista previa y la barra fija a 1280;
  - el resultado de éxito;
  - el diálogo de §1.1 abierto, con su foco en «Cancelar»;
  - en claro y oscuro, a 1280 y a 360, en es y en.

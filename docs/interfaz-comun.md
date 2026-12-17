# Reglas comunes de interfaz

Reglas vinculantes de lo que comparten todas las pantallas: la cabecera con su barra de navegación, los criterios a 360 px que valen en cualquier módulo, las piezas comunes (§3) y el patrón común de un canal (§4). Las de cada pantalla están en su propio `docs/*-interfaz.md`; esta las complementa y no las repite. Una regla de pantalla cita la pieza por su sección y dice solo lo propio.

Las §1.5, §3 y §4 salen de la propuesta T-UX-1 (`docs/design_ui/T-UX-1-propuesta.md`). Se implementan en la entrega de pulido (26 al 30 de diciembre), salvo lo marcado **[antes del 26]**. Lo que depende de una decisión del dueño va marcado «pendiente de D-n».

Responsable: leader_designer. Lo implementa dev_frontend_herramientas, por medio de coordinator_herramientas (`.claude/skills/operacion-multiagente/SKILL.md`, §1). El primer corte que las aplica es T-HI-F17.

---

## 1. La barra de navegación

### 1.1 Lo que no cambia

- **La estructura** es la de `frontend/src/lib/navegacion.ts`: el flujo diario (Cargas · Cartera · Generar carga), los canales con sus desplegables (MOWA MES ▾, WhatsMKT ▾) y Herramientas (Columnas de carga · Supervisores · Calendario laboral). Cambia con T-UX-1: ver §1.5.
- **Las secciones de enlaces sueltos no muestran su nombre.** Las agrupa el divisor y las nombra el `aria-label` de cada lista. Una sección que es un desplegable sí lo muestra, porque su botón lo lleva (§1.5).
- **Los desplegables** siguen el patrón de divulgación: un `<button>` con `aria-expanded` y una lista de enlaces. Escape lo cierra y devuelve el foco al botón; un clic fuera también lo cierra.
- **A 48rem o más, todo queda como hoy:** las secciones en línea, separadas por «|», las entradas por «·», y el desplegable flotando bajo su botón.
- **A 48rem o más la cabecera sigue fija, y nada queda debajo de ella** (WCAG 2.4.11, foco no tapado). La página reserva arriba el alto real de la cabecera más `var(--space-3)` con `scroll-padding-block-start` en `html`, así el foco por teclado, `scrollIntoView` y los anclajes dejan el destino a la vista y no bajo la cabecera. El alto se mide, no se fija a mano, porque la cabecera puede pasar a dos renglones según el ancho y el idioma: un `ResizeObserver` sobre `.chrome` escribe `--chrome-alto` en `html`. Debajo de 48rem no hace falta, porque la cabecera ya no es fija (§1.2), y `--chrome-alto` vale 0 (revisión de T-NUC-F5, 2026-12-11).

### 1.2 Debajo de 48rem

Hoy la barra se parte mal: el «|» queda solo, una fila empieza con «·» y el desplegable abierto tapa enlaces. Debajo de 48rem cambia así:

- **Cada sección ocupa su propia fila** (`flex-basis: 100%`), en el mismo orden.
- **Sin divisores ni puntos.** Se ocultan «|» y «·», que ya son `aria-hidden`. Las entradas de una fila se separan por el espacio (`gap: var(--space-1) var(--space-3)`) y se parten en renglones si no caben, sin ningún signo al inicio de un renglón.
- **El desplegable se abre en el flujo, no flotando.** El panel pasa de `position: absolute` a estar en el flujo, bajo su fila y a todo el ancho, y empuja hacia abajo lo que sigue. Así nunca tapa un enlace. Al cerrarse, la barra vuelve a su alto.
- **Cada enlace y cada botón miden al menos 44 px de alto** (`min-block-size: 2.75rem`), para el dedo.
- **La cabecera deja de ser fija** (`position: static` en `.chrome`). Con las secciones en filas ocupa unos 200 px, y fija se come un tercio de la pantalla del teléfono en cada página. A 48rem o más sigue fija, como hoy.

### 1.3 Textos

No hay textos nuevos.

### 1.4 Pruebas mínimas

- **A 360 px, en es y en:**
  - nada desborda en horizontal;
  - ninguna fila empieza con «|» o «·» visibles;
  - cada sección está en su fila;
  - cada enlace y botón de la barra mide al menos 44 px de alto.
- **Con el desplegable de WhatsMKT abierto a 360:** ningún enlace de la barra queda tapado (sus cajas no se cruzan con las del panel); Escape lo cierra y el foco vuelve al botón.
- **A 1280:** la barra queda igual que hoy, con divisores y puntos.
- **Foco no tapado, a 768 y 1280, en es y en:** se tabula por una pantalla larga (Cartera) de abajo hacia arriba con Mayús+Tab, y para cada elemento enfocado su caja no se cruza con la de `.chrome`. También el título de un panel llevado a la vista con `scrollIntoView` queda bajo la cabecera, no tapado (`elementFromPoint` en su centro devuelve el título y no `.chrome`). A 360 se comprueba que `.chrome` no es fija: después de desplazar la página, su caja queda fuera de la pantalla.
- **axe** en claro y oscuro, a 360 y a 1280, con el desplegable cerrado y abierto.
- **Capturas para leader_designer:** la cabecera a 360, en claro y oscuro, en es y en, con el desplegable cerrado y con el de WhatsMKT abierto; y una a 1280, para comprobar que no cambió.

### 1.5 La estructura desde T-UX-1 (NA-1, NA-2, NA-3)

**[antes del 26]** la estructura, para que las reglas de Konnexia, Reportes y el Buscador sepan dónde van. Se implementa en el pulido, o con la primera de esas pantallas que llegue.

```
Sábanas · Cartera · Generar carga  |  MOWA MES ▾ · WhatsMKT ▾ · Konnexia ▾  |  Reportes · Buscador de gestiones  |  Herramientas ▾
```

- **Flujo diario**, como hoy, con «Sábanas» en lugar de «Cargas» (D-1, decisión del dueño). La ruta sigue `/cargas`, y los textos están en `cargas-interfaz.md` §0. **[antes del 26].**
- **Canales:** cada canal es un desplegable con Campaña, Seguimiento y Configuración (§4.1). Konnexia entra cuando exista su primera pantalla.
- **Consultas:** enlaces sueltos, sin nombre visible, con `aria-label` «Consultas» / «Lookups» (clave nueva `nav.seccion.consultas`).
  - Cada entrada aparece cuando su pantalla existe: la barra nunca lleva a una ruta vacía.
  - Si Reportes trae subpáginas, pasa a «Reportes ▾».
  - La sección no se llama «Seguimiento», porque ese nombre ya es el de una página de cada canal.
- **Herramientas ▾:** pasa de enlaces sueltos a desplegable, con Columnas de carga, Supervisores, Calendario laboral y Datos de contacto. Datos de contacto es nueva, por D-2: `herramientas-interfaz.md` §3, clave `nav.contacto`, ruta `/contacto`. Entra cuando exista su pantalla.
  - El botón lleva el texto «Herramientas» / «Tools» (clave nueva `nav.herramientas`).
  - Va a la derecha, al final, porque es lo que se configura una vez.
- **El desplegable de Herramientas no tiene un prefijo de ruta común.** Queda activo, con el botón marcado como los de los canales, cuando la ruta actual es una de sus entradas. En `navegacion.ts`, `ModuloNav.prefijo` pasa a ser opcional. Sin prefijo, el módulo está activo si alguno de sus enlaces lo está.
- **Debajo de 48rem** vale §1.2 sin cambios: cada sección en su fila, y el desplegable abierto en el flujo.
- **Pruebas mínimas,** además de las de §1.4:
  - en `/supervisores`, el botón «Herramientas» está marcado como activo y, abierto, el enlace lleva `aria-current="page"`;
  - una entrada de Consultas sin pantalla no se dibuja;
  - axe con Herramientas abierto, a 360 y 1280.

---

## 2. Criterios comunes a 360 px

Valen en todas las pantallas. Una regla de pantalla puede pedir algo más, nunca menos.

### 2.1 Acciones de una fila

- **Los botones de acción de una fila** (subir, bajar, quitar, copiar, editar) mantienen su tamaño a 360: no se encogen ni se vuelven diminutos. Si no caben junto al contenido, pasan a una fila propia bajo él, alineados al inicio, en el orden de siempre.
- **En Supervisores** (procedencias, T-HI-F17), queda así:
  - el número de orden y el campo en una fila;
  - debajo, «Subir», «Bajar» y «Quitar», en ese orden, del mismo alto (2.75rem) y alineados con el campo.
  Hoy las flechas son grandes y centradas, y «Quitar» queda chico, a un lado.

### 2.2 Los placeholders no llevan información

- **Un `placeholder` no lleva una instrucción ni un dato que haga falta leer.** Se corta a 360, desaparece al escribir y no siempre lo anuncia el lector de pantalla. Lo que dice va en un `.field__hint` bajo el campo, unido por `aria-describedby`.
- **En la configuración de MOWA MES** (nombre de la versión del speech, T-HI-F17), «Vacío: se llamará Speech N» (`mowaMes.speech.nombre.automatico`) deja de ser `placeholder` y pasa a hint, con el mismo texto. Solo se muestra cuando la versión es nueva, como hoy.

### 2.3 Lo que ya rige y se repite aquí para tenerlo junto

- Las tablas se apilan (`.table--apilable`), y ninguna página se desplaza de lado.
- Un `.segmented` que no cabe se desplaza de lado dentro de su caja, sin partir sus etiquetas, con el elegido a la vista.
- Ningún renglón de un texto o de una línea del editor queda con un solo signo de puntuación.

---

## 3. Piezas comunes

Cada pieza se define una vez aquí, y la implementa dev_frontend_herramientas en `ui.css`, en `components/` o en `lib/`. Una pantalla la usa tal cual. Si necesita otra cosa, se pide un cambio a esta regla; no se crea una variante local.

### 3.1 Encabezado de página (C-1)

- **Todas las pantallas abren con `.page__head`:**
  - un `h1` `.page__title`, que es el nombre de la pantalla, el mismo de la barra y de la pestaña del navegador;
  - un `.page__intro` de una línea, que dice qué se hace ahí con verbos de la tarea, no qué es la pantalla.
- **En los canales,** antes del `h1` va la etiqueta «Canales · X», como hoy.
- **Nada reemplaza al `h1`.** Un listón, un panel o un estado vacío van debajo. Hoy Cargas no tiene encabezado: su `h1` es «Fechas de corte» (CG-2).
- **La intro no explica un nombre.** Si hace falta explicarlo, el problema es el nombre (D-1, GC-2).
- **Pruebas:** cada ruta de `rutasDeNavegacion()` tiene exactamente un `h1`, dentro de `.page__head`, y su texto coincide con el de su enlace en la barra.

### 3.2 Pie de guardado fijo (C-2)

Para formularios que se guardan con un botón y miden más de una pantalla: Columnas, Supervisores y cada panel de la configuración de un canal.

- **Lo que lleva:**
  - «Guardar», como `btn--primary`;
  - «Descartar cambios»;
  - el estado: «Sin cambios», «Cambios sin guardar» o «Guardado {hora}». «Guardado {hora}» se queda hasta el siguiente cambio, que lo pasa a «Cambios sin guardar»: así se sabe cuándo se guardó por última vez. Al abrir la pantalla de nuevo, dice «Sin cambios»;
  - el hint que diga qué crea el guardado, si crea algo («Al guardar se crea la versión 4»).
- **Sin cambios,** el pie queda en su lugar, al final del formulario, como hoy, y «Guardar» queda inactivo.
- **Con cambios,** el pie se pega al borde inferior de la pantalla (`position: sticky; inset-block-end: 0`) mientras el formulario esté a la vista, con fondo opaco y un borde superior. Al llegar al final del formulario, vuelve a su lugar. Clase `.pie-guardado`, con `data-cambios` en el contenedor.
- **En una configuración con varios paneles,** cada panel conserva su «Guardar». El pie que se pega es el del panel con cambios. Si dos paneles tienen cambios, se pega el del primero, y su estado dice «Hay otro panel con cambios sin guardar», con un enlace a ese panel.
  - **Toda la frase es el enlace** (`common.pie.otroPanel`, sin texto aparte). Lleva al siguiente panel con cambios, en el orden de la página, y el foco va a su `h2`, como en el índice (§3.6).
- **Salir con cambios** de la página: ver §3.8, «Salir con cambios sin guardar».
- **Claves comunes** (confirmadas en T-HI-F27; P-2 las reusa en todas las pantallas):

  | Clave | es | en |
  |---|---|---|
  | `common.guardar` | Guardar | Save |
  | `common.descartar` | Descartar cambios | Discard changes |
  | `common.pie.sinCambios` | Sin cambios | No changes |
  | `common.pie.cambios` | Cambios sin guardar | Unsaved changes |
  | `common.pie.guardado` | Guardado {hora} | Saved {hora} |
  | `common.pie.otroPanel` | Hay otro panel con cambios sin guardar | Another panel has unsaved changes |

  `{hora}` va en 24 horas en los dos idiomas, «14:32», en todos los pies (tras M-3). Sale de una sola función de `format.ts`, que usan `pie-guardado.ts` y `formatDateTime`, para que el pie y las fechas con hora de la misma pantalla digan la hora igual («Updated 17.12 · 14:32» y «Saved 14:32»). Datos de contacto, que hoy usa el formato del idioma, pasa a esta. El hint de qué crea el guardado es de cada pantalla, como `columnas.guardar.hint`.
- **Excepción al «Guardar» común:** un panel con dos maneras de guardar nombra cada una por lo que crea. Hoy solo el speech de MOWA MES: «Guardar cambios» y «Guardar como versión nueva» (`mowaMes.speech.guardar.editar` y `.nueva`), en lugar de `common.guardar`. Un panel con una sola manera usa «Guardar» y, si crea algo, lo dice en el hint.
- **Accesibilidad:**
  - el estado va en `role="status"`;
  - el pie fijo no tapa el foco: el formulario reserva abajo el alto del pie (`scroll-padding-block-end`), como §1.1 con la cabecera. **La reserva la pone cada pantalla, no `.pie-guardado`,** y solo la que tiene un formulario que puede medir más que la pantalla: Columnas, Supervisores y las configuraciones de los canales la necesitan. Datos de contacto, con un solo campo, no.
- **A 360,** los botones van en una fila, del mismo alto (2.75rem), y el estado debajo en un renglón. **Los botones comparten siempre la fila.** Si no caben, como los dos del speech de MOWA MES, que es el único par así, el texto se parte en dos renglones dentro de cada botón: el pie mide como máximo 134 px. Cada botón en su renglón llegaba a 179 px y tapaba el campo enfocado (criterio 19 de M-3): más de la cuarta parte de un celular de 640 px. El hint se oculta en el pie fijo y se ve en el pie en su lugar.
- **Pruebas:**
  - con cambios y el formulario desplazado, «Guardar» está a la vista;
  - al tabular por el formulario, ningún campo enfocado queda bajo el pie;
  - sin cambios, el pie no está fijo.

### 3.3 Barra de acción fija (C-3)

Para pantallas cuya acción o cuyo resultado quedan lejos de lo que se edita.

- **Generar carga:** la línea de lo que se generará y «Generar y descargar».
- **Campaña de un canal:** el motivo, si «Crear» está inactivo, y «Crear campaña».
- **Cartera, bajo 64rem:** «{n} cumplen · {m} van» (`cartera.resultado.barra`, nueva, en `cartera-interfaz.md` §0). Sin acción, solo la lectura del resultado.
- Se comporta como §3.2: pegada al pie mientras su panel esté fuera de la vista, y en su lugar cuando se llega a él. Clase `.acciones--fijas`.
- **Desde 48rem**, en Generar carga y en las campañas. **Bajo 64rem**, en Cartera, porque arriba de eso las métricas van al lado.
- **El motivo de una acción inactiva** es su `field__hint`, unido por `aria-describedby`. Nunca va solo en un `status` en mono.
- **El botón inactivo usa `aria-disabled="true"`, no `disabled`** (tras M-1), en todas las barras de acción: así se llega a él con el teclado y el lector de pantalla lee su motivo. Un clic en él no hace nada. Ya lo hacía «Generar y descargar» (`generar-carga-interfaz.md` §6); «Crear campaña» de MOWA MES lo adopta en M-1, y el de WhatsMKT en W-3.
- **Mientras se recalcula la previsualización,** la acción queda inactiva, con el motivo `canal.previa.calculando`, «Calculando la previsualización…» / "Calculating the preview…": crear algo distinto de lo que se ve sería un envío equivocado. Vale para toda barra cuya acción sale de una previsualización. La clave es común (§3.10) y reemplaza a `mowaMes.campana.previsualizacion.calculando` y `whatsmkt.previa.calculando`.
- **Pruebas:** con la página arriba del todo, el botón y su línea están a la vista; ningún foco queda tapado.

### 3.4 Estados iniciales neutros y severidades (C-4)

- **Lo que aún falta elegir o completar** es un estado normal: va en `notice--info`, o en `.empty` con su acción. Nunca en `notice--danger`.
  - Los casos de hoy:
    - la campaña de MOWA MES sin selección (MC-8), **[antes del 26]**;
    - la campaña de WhatsMKT sin selección (WC-3);
    - Supervisores vacío (SU-3).
  - El texto dice qué hacer y dónde, sin nombres de componentes («selector compacto»).
  - El texto de MC-8 queda así:
    - `mowaMes.campana.guardia.sinCantidad`, que ya existe y cambia de texto: «Elige una selección guardada que tenga cantidad. Los filtros y la cantidad se cambian en Cartera.» / «Choose a saved selection with a quantity. Filters and quantity are changed in Portfolio.»
    - Lleva al lado el enlace «Editar en Cartera» de §3.7.
- **`notice--danger`** queda para lo que falló (un error de la API, un archivo rechazado) o para lo que bloquea por un error de datos.
- **`notice--warning`** es para lo que se puede seguir, pero conviene revisar.
- **El tono de advertencia se distingue del de error (CG-12).** Hoy `--color-warning-*` y `--color-danger-*` salen del mismo tono `secondary`, y la etiqueta «Advertencia» se ve casi igual que «Error».
  - Advertencia pasa a un tono ámbar propio: `--color-warning-text` y `--color-warning-wash`, en claro y en oscuro.
  - Debe pasar AA de contraste (4.5:1) en los dos temas, en `.tag` y en `.notice`.
  - Los valores los fija el corte, contra `docs/design_ui/brand_guide.json`, y los apruebo en la ronda de la entrega.
- **La severidad nunca va solo por color.** Cada `.tag` lleva su texto, como hoy, y cada `.notice` su icono: info `info`, advertencia `triangle-alert`, error `circle-x`, éxito `check`.
- **Un enlace dentro de un aviso** (confirmado tras T-MM-F20, 2026-12-16) toma el color del aviso y va subrayado. Una sola regla en `ui.css`, para los cuatro tonos: `.notice a:not(.btn) { color: inherit; text-decoration: underline; }`. Sale la de `mowa-mes.css`.
  - **Por qué:** el verde de los enlaces (`--color-accent-text`) sobre el fondo de `.notice--warning` da 3.82:1 en claro, por debajo de AA. El color del aviso ya cumple sobre su fondo, porque es el de su texto. El subrayado es lo que lo distingue como enlace, así que el color no hace falta (§3.4: nada solo por color).
  - **Excepción:** un enlace con forma de botón (`.btn`, como «Volver a…» de `AvisoVolver`) queda como su botón. Por eso el `:not(.btn)`.
  - El `:hover` (se separa el subrayado) y el foco visible son los de siempre.
  - Vale para los avisos con enlace de hoy y los que vengan: «Agrégalo en {enlace}» de MOWA MES y WhatsMKT, `canal.contacto.*` de §4.2.1.
- **El verde de acción como texto** (`--color-accent-text`) cumple AA sobre el fondo y sobre la superficie (confirmado tras CO-1, 2026-12-16).
  - **El problema:** en claro es `--primary-700`, que da 4.65:1 sobre el fondo (`--color-bg`) pero 4.33:1 sobre `--color-surface`. Y `--color-surface` es el tono de una fila con puntero, de una fila abierta y de su detalle. Todo texto verde ahí queda bajo AA: enlaces y «Agregar contenido», por ejemplo.
  - **El arreglo va en el token, no en cada pantalla:** en tema claro, `--color-accent-text: hsl(155 75% 26%)`, el mismo verde un poco más oscuro, entre el 700 y el 800 de la escala. Da 5.53:1 sobre el fondo y 5.16:1 sobre la superficie. El tema oscuro no cambia: `--primary-400` da 10.5:1 y 9.47:1.
  - **Sale la mezcla de `columnas.css`** (`color-mix(… 80%, var(--color-text))`), que solo arreglaba «Agregar contenido».
  - Lo usan también los bordes de foco y de selección (`ui.css`, `editor-texto.css`, `cartera.css`): ahí un verde más oscuro solo sube el contraste.
  - Las cifras son mías, calculadas con la fórmula de WCAG sobre los valores HSL de `tokens.css`. La prueba las mide en el navegador.
- **Pruebas:**
  - en las tres pantallas citadas, el estado inicial no tiene `notice--danger`;
  - `--color-accent-text` tiene al menos 4.5:1 sobre `--color-bg` y sobre `--color-surface`, en claro y oscuro; «Agregar contenido» sobre una fila con puntero, también;
  - un enlace dentro de un `.notice` de cada tono tiene al menos 4.5:1 sobre su fondo, en claro y oscuro, y va subrayado; un `.btn` dentro de un aviso se ve como su botón;
  - el contraste de `.tag--advertencia` y `.notice--warning` es al menos 4.5:1 en claro y oscuro;
  - el color de fondo de `.tag--advertencia` es distinto del de `.tag--error`.

### 3.5 «Antes de crear» (C-5)

Una lista corta, en el panel Base de cada campaña (§4.2), con los requisitos para poder crear.

- **Cada fila tiene:**
  - el requisito;
  - su estado: un icono más el texto «Listo» o «Falta»;
  - si falta, un enlace con vuelta (§3.8) a donde se resuelve.
- **Requisitos comunes:**
  - una selección guardada, con cantidad si el canal la exige;
  - al menos un supervisor;
  - un mensaje o speech habilitado para los segmentos de la selección;
  - un WhatsApp de contacto, solo si el mensaje lleva el enlace de WhatsApp: el de Datos de contacto o el de la campaña (§4.2.1). Clave `canal.antes.whatsapp`, «WhatsApp de contacto» / «Contact WhatsApp».
- **Requisitos propios de un canal:** la definición de columnas por defecto en WhatsMKT, y los que diga su regla.
- **Cuando todo está listo,** la lista se pliega a una línea «Todo listo para crear», que se puede abrir.
- **Se recalcula** al volver de otra pantalla (`pageshow`) y al cambiar la selección.
- **Accesibilidad:** es una `ul` con título `h3` «Antes de crear». El estado de cada fila va en texto, no solo en el icono. Un cambio de estado se anuncia en una `role="status"` del panel.
- **Claves nuevas,** en es / en:
  - `canal.antes.titulo`: «Antes de crear» / «Before creating»;
  - `canal.antes.listo`: «Listo» / «Ready»;
  - `canal.antes.falta`: «Falta» / «Missing»;
  - `canal.antes.todoListo`: «Todo listo para crear» / «Ready to create»;
  - `canal.antes.seleccion`: «Selección guardada» / «Saved selection». Se borra en W-3: los dos canales exigen cantidad y usan `canal.antes.seleccionConCantidad`;
  - `canal.antes.supervisores`: «Supervisores» / «Supervisors»;
  - `canal.antes.mensaje`: «Mensaje de cada segmento» / «Message for each segment»;
  - `canal.antes.seleccionConCantidad`: «Selección guardada con cantidad» / «Saved selection with a quantity». La usan MOWA MES y WhatsMKT (W-3), así la fila dice qué falta cuando la selección está elegida pero no fija cantidad;
  - `canal.antes.definicion`: «Definición de columnas» / «Column definition». La usa WhatsMKT;
  - `canal.antes.ir`: «Ir a {destino}» / «Go to {destino}», el enlace de una fila que falta. `{destino}` es el nombre de la barra.
- **Pruebas:**
  - sin supervisores, la fila dice «Falta» y enlaza a `/supervisores?volver=…`;
  - al volver con uno creado, dice «Listo» sin recargar.

### 3.6 Índice de anclas (C-6)

Para las pantallas con cuatro o más paneles que se recorren por partes: la configuración de cada canal y, si crece, Columnas.

- **Una `nav` con `aria-label`** «En esta página» / «On this page» (clave nueva `common.enEstaPagina`), bajo los avisos y antes del primer panel. Lleva una lista de enlaces a los `id` de cada panel, con el mismo texto que el `h2` del panel.
- **Un panel con cambios sin guardar** se marca en el índice con un punto y el texto oculto `common.indice.cambios`, «(cambios sin guardar)» / "(unsaved changes)", dentro del enlace.
- **A 48rem o más,** el índice va en una fila que se parte en renglones. **Debajo**, en un `<details>` cerrado «En esta página».
- **Al seguir un enlace,** el foco va al `h2` del panel (`tabindex="-1"`), que no queda bajo la cabecera (§1.1).
- **Pruebas:** cada enlace lleva a su panel, y el foco queda en su título, a la vista.

### 3.7 `SelectorSeleccion` en modo compacto (C-7)

Lo usan Generar carga, las campañas y la vista previa de Columnas. Es donde se elige una selección sin editarla.

- **La opción vacía** (D-3, decisión del dueño). Generar carga además pide confirmar antes de generar sin selección (`generar-carga-interfaz.md` §1.1).
  - En modo compacto ya no dice «Nueva, sin guardar». Dice «Toda la cartera del día (sin filtros)» / «The whole day's portfolio (no filters)» (clave nueva `selector.guardada.todaLaCartera`).
  - En modo completo, en Cartera, sigue «Nueva, sin guardar».
  - Si un canal exige una selección guardada, la opción no aparece. En su lugar, antes de elegir, el `select` muestra una opción inicial no elegible (`disabled`), «Elige una selección guardada» / «Choose a saved selection» (`selector.guardada.elegir`). La deja P-2 en el componente, y las campañas la adoptan en M-1 y W-1.
- **Una línea con lo que trae la selección,** bajo el `select`, en `field__hint`. Sin esta línea, «Cantidad a generar sigue a la selección» no se entiende (GC-6).
  - Son dos mitades unidas por « · »: los filtros y los productos. Por ejemplo, «3 filtros · primeros 500 por Días de atraso, de mayor a menor» o «Sin filtros · todos los productos».
  - En modo compacto, **la línea de resumen reemplaza a la línea de estado**: sin selección, «Selección nueva, sin guardar» contradecía a «Toda la cartera del día (sin filtros)». En Cartera, en modo completo, la línea de estado no cambia.
  - Claves `selector.resumen.*`:

    | Clave | es | en |
    |---|---|---|
    | `linea` | {filtros} · {productos} | {filtros} · {productos} |
    | `filtros` / `filtros.uno` / `filtros.ninguno` | {n} filtros / 1 filtro / Sin filtros | {n} filters / 1 filter / No filters |
    | `primeros` / `primeros.uno` | primeros {cantidad} por {orden} / el primero por {orden} | first {cantidad} by {orden} / the first one by {orden} |
    | `todos` (sin filtros ni cantidad) | todos los productos | all products |
    | `todosLosQueCumplen` (con filtros, sin cantidad) | todos los que cumplen | all that match |
    | `orden.desc` / `orden.asc` | {campo}, de mayor a menor / {campo}, de menor a mayor | {campo}, largest first / {campo}, smallest first |
    | `orden.ninguno` | pagaré | promissory note |
- **El enlace «Editar en Cartera» pasa a ser del componente.** Lleva `?seleccion=<id>&volver=<ruta actual>`. Reemplaza a `mowaMes.accion.editarEnCartera` y `whatsmkt.base.editarEnCartera`, que se borran al migrar, y pasa a la clave `selector.editarEnCartera`, con el mismo texto.
  - **Es un enlace activo también sin selección guardada,** en Generar carga y en las dos campañas: lleva a Cartera con la vuelta, para armar una selección nueva y volver con ella (`?seleccion=`). Se borran `mowaMes.campana.editarEnCartera.inactivo` y `whatsmkt.base.editarInactivo`.
- **La página que lo usa lee `?seleccion=`** y la deja elegida al cargar. Esto incluye a Generar carga, que hoy no lo hace (GC-1).
- **Pruebas:**
  - en Generar carga, sin selección, la opción dice «Toda la cartera del día (sin filtros)»;
  - `?seleccion=<id>` la deja elegida;
  - «Editar en Cartera» lleva la vuelta.

### 3.8 Ir y volver (C-8)

- **Toda ida a otra pantalla para resolver algo y volver lleva `?volver=<ruta>`.** Esto incluye Cartera, Columnas, Supervisores, Calendario y la configuración de un canal. Al llegar, la pantalla muestra `AvisoVolver`, como hoy en los canales.
- **`lib/volver.ts` suma a su lista** `/generar-carga` y las configuraciones de los canales. Faltaba, por ejemplo, la ida de la campaña de MOWA MES a su configuración (MC-7).
- **`/contacto` también es un destino de vuelta** (T-UX-3): «Dónde se usa» lleva a la configuración de cada canal con `?volver=/contacto`. Hoy `volverValido` solo acepta rutas de canal (`PREFIJOS`), así que la ignoraría. Se suma `/contacto` como **ruta exacta**, no como prefijo, para que `/contactoX` no pase. `origenDeVolver` devuelve `contacto` para ella. El AvisoVolver de la configuración de un canal toma entonces su texto del origen:
  - desde la campaña, `canal.configuracion.volver.aviso` y `canal.configuracion.volver.enlace`, con los textos de hoy de `whatsmkt.configuracion.volver.*`, que ya usan los dos canales: «Llegaste desde la campaña. Guarda cada bloque que cambies antes de volver: lo que no guardes se pierde.» / "You came from the campaign. Save each section you change before going back: anything you do not save is lost." y «Volver a la campaña» / "Back to the campaign". Pasan a `canal.*` en W-3, y ahí se borran las de `whatsmkt.*`;
  - desde Datos de contacto, `contacto.volver.aviso`, «Llegaste desde Datos de contacto. Guarda lo que cambies antes de volver: lo que no guardes se pierde.» / "You came from Contact details. Save what you change before going back: anything you don't save is lost.", y `contacto.volver.enlace`, «Volver a Datos de contacto» / "Back to Contact details".
  - Las pruebas de `volverValido` suman: `/contacto` pasa; `/contacto?x=1` pasa con su consulta; `/contactos` y `/contacto/../cartera` no.
- **Cartera, después de guardar (CA-1, [antes del 26]):** bajo las acciones de guardar va la línea «Usar esta selección en: Generar carga · MOWA MES · WhatsMKT».
  - Cada enlace lleva `?seleccion=<id>`.
  - Si se llegó con `?volver=`, la línea se reemplaza por `AvisoVolver`, como hoy.
  - Con cambios sin guardar, la línea se reemplaza por el hint «Guarda los cambios para usar esta selección en una carga o una campaña».
  - Claves nuevas: `cartera.usarEn` y `cartera.usarEn.guardar`. Sus textos están en `cartera-interfaz.md` §0.
  - Los nombres de los destinos son los de la barra.
- **Pruebas:** guardar en Cartera muestra la línea, y el enlace a Generar carga llega con la selección elegida.
- **Cartera abierta desde Generar carga** (P-1): `cartera.volver.aviso` habla de una campaña y no sirve. El `AvisoVolver` lleva:
  - el aviso `cartera.volver.avisoGenerar`, «Estás editando la selección de Generar carga. Al guardarla, vuelves a Generar carga.» / "You are editing the Generate load selection. When you save it, you go back to Generate load." El nombre es el de la barra (`nav.generarCarga`), no el título de la página;
  - el enlace `herramientas.volver.sinGuardar`, con `{canal}` = `nav.generarCarga`: «Volver a Generar carga sin guardar» / "Back to Generate load without saving".

- **Salir con cambios sin guardar** (confirmado el 2026-12-16, para el pulido del 26 al 30). Vale para toda pantalla con «Guardar» que enlaza a otra: hoy `/contacto` (T-HI-F28) y las configuraciones de MOWA MES y WhatsMKT (T-WM-F14 y su par de MOWA MES).
  - **Un enlace propio de la pantalla** (`AvisoVolver`, «Agrégalo en {enlace}», «Editar en…») pregunta antes con el diálogo de siempre, `selector.descartar.*`: «Seguir editando» se queda, «Descartar cambios» sale. Sin cambios, sale sin preguntar.
  - **Recargar, cerrar la pestaña o usar la barra** queda en manos del navegador, con `beforeunload`.
  - **Con varios paneles,** cuenta cualquier panel con cambios.
  - **Un solo diálogo:** al confirmar «Descartar cambios», la pantalla quita su `beforeunload` antes de salir, para que el navegador no pregunte otra vez. Al guardar, igual.
  - Sin textos nuevos.
  - **Pruebas:** con cambios, el enlace abre el diálogo y «Seguir editando» no sale; «Descartar cambios» sale sin un segundo diálogo; sin cambios, el enlace sale directo.

### 3.9 Sin conexión (C-9)

- **El bloque «sin API»** (título, texto y «Reintentar») está copiado hoy en Cargas, Cartera y Generar carga. Pasa a un componente `SinConexion.astro`, con las mismas claves.
- **Toda pantalla que lee la API lo usa,** en el mismo lugar: bajo `.page__head`, en vez de los paneles.

### 3.10 Textos comunes y comillas (C-10)

- **Un texto que usan dos o más módulos va en `common.*`,** o en `canal.*` si es de los canales. Nunca va en la clave de un módulo.
  - Se migran estas claves:
    - `mowaMes.descartar` → `common.descartar`;
    - `mowaMes.quitar` → `common.quitar`;
    - `mowaMes.confirmar.cancelar` → `common.cancel`, que ya existe;
    - `mowaMes.seguimiento.vista.etiqueta`, `mowaMes.seguimiento.reporte.elegir` y `mowaMes.seguimiento.reporte.sinArchivo` → `canal.seguimiento.*`.
  - Las usan hoy Supervisores (SU-5) y el seguimiento de WhatsMKT (WS-1).
  - Toca es.json, en.json y los espejos i18n del backend.
- **El aviso de herramientas compartidas** de la configuración de un canal (§4.4) es `canal.herramientas`: «Columnas de carga, Supervisores, Calendario laboral y Datos de contacto tienen su propia pantalla:» / "Load columns, Supervisors, Working calendar and Contact details have their own screens:". Después van los enlaces, con vuelta.
  - Nombra solo las herramientas que el canal usa. MOWA MES no usa Columnas de carga, así que tiene su propia clave, sin ella (`mowa-mes-interfaz.md` §0.3). Un canal nuevo que use todas, como WhatsMKT, toma `canal.herramientas`.
  - WhatsMKT pasa a `canal.herramientas` en W-3, y ahí se borra `whatsmkt.configuracion.herramientas`.
- **Cuatro claves de WhatsMKT pasan a comunes** (tras M-1), con los textos de hoy. Las crea M-1, y WhatsMKT las adopta en W-3 y ahí borra las suyas:

  | Clave | Reemplaza a | es | en |
  |---|---|---|---|
  | `canal.previa.irAlCampo` | `whatsmkt.previa.irAlCampo` | Ir al campo | Go to the field |
  | `canal.crear.problemas` | `whatsmkt.crear.problemas` | Corrige {n} problemas para crear. | Fix {n} problems to create. |
  | `canal.crear.problemas.uno` | `whatsmkt.crear.problemasUno` | Corrige 1 problema para crear. | Fix 1 problem to create. |
  | `canal.mensaje.editar` | `whatsmkt.mensaje.editarEnConfiguracion` | Editar en la configuración | Edit in the settings |

- **Los tamaños de archivo usan base decimal en toda la aplicación** (tras M-3): `formatBytes` divide entre 1 000 000, igual que la configuración de MOWA MES (MK-5) y los topes de WhatsMKT. Un archivo de 2 MB exactos dice «2.0 MB». Los máximos de subida del backend (64 y 32 MB) siguen en base binaria: un archivo de 64 a 67.1 MB decimales pasa, aunque su tamaño diga más que el máximo. Se acepta, porque nunca rechaza de más.
- **Un nombre citado** va con las comillas del idioma, por `format.ts` (`camposAdicionales.nombreCitado`): «…» en es, “…” en en. Hoy `columnas.renombrar*`, `generar.linea.*` y `generar.exito.usada` usan “…” en es.
- **Plurales.** Un texto con un número usa la forma del número, con sus claves `.uno` y `.otros`. Hoy falla «1 filas no se guardaron» (CG-10, **[antes del 26]**).

### 3.11 Escala de subtítulos y grupos de los canales (C-12)

- **`.mm-subtitulo` y `.wm-subtitulo` pasan a `.canal-subtitulo`,** en `ui.css`, con la escala de MOWA MES: `text-base`, peso 800. Hoy son el mismo nivel y se ven distintos.
- **Las demás clases duplicadas** pasan a una sola:
  - `.mm-grupo` y `.wm-grupo` → `.canal-grupo`;
  - `.mm-form__foot` y `.wm-form__foot` → `.canal-form__foot`, que lleva el pie de §3.2.
- **Konnexia** nace con las clases comunes.
- **Pruebas:** un subtítulo de MOWA MES y uno de WhatsMKT tienen el mismo tamaño y peso calculados.

---

## 4. Patrón común de un canal (C-11)

Vale para MOWA MES, WhatsMKT y Konnexia. La regla de cada canal cita esta sección y dice solo lo propio: los campos de cada paso y sus textos.

### 4.1 Navegación y encabezado

Ya rige:
- en la barra, «X ▾» con Campaña, Seguimiento y Configuración, en ese orden;
- la etiqueta «Canales · X»;
- los títulos «Campaña de X», «Seguimiento de X» y «Configuración de X» (§3.1).

### 4.2 Campaña

**Un `.panel` por paso,** con `id` y `h2` con `tabindex="-1"`, para «Ir al campo». Los pasos van en este orden, y un canal omite el que no tiene:

| # | Panel | Qué lleva |
|---|---|---|
| 1 | Base | La selección (§3.7) y «Antes de crear» (§3.5) |
| 2 | Archivo de carga | Cómo sale el archivo: tipo, salida, definición y nombre de los archivos |
| 3 | Mensaje | El texto que recibe el cliente, con «Editar en la configuración» y vuelta. Si el mensaje lleva el enlace de WhatsApp, también el WhatsApp de la campaña (§4.2.1) |
| 4 | Programación | Fecha, hora u horarios del envío |
| 5 | Opciones de la plataforma | Lo propio del formulario de la plataforma. En MOWA MES, «Opciones de MES» (MC-2) y descripción; el WhatsApp de la campaña pasa al paso Mensaje. En WhatsMKT, tipo de envío, adjunto y vCard |
| 6 | Supervisión | Qué supervisores van, por defecto o personalizados, con «Editar en Supervisores» y vuelta |
| 7 | Nombre en la plataforma | Si el canal lo tiene aparte |
| 8 | Previsualización | Ver abajo |
| 9 | «Para subir a X» | Los pasos para subir a la plataforma, después de crear |

- **El título de un panel nombra su paso,** nunca «Plataforma» ni «Herramientas», que ya nombran otras cosas (MC-1, MC-3).
- **Los títulos de los pasos son claves comunes,** nuevas, que usan todos los canales. `{plataforma}` es el nombre del canal: «MES», «WhatsMKT»…

  | Clave | es | en |
  |---|---|---|
  | `canal.paso.base` | Base | Base |
  | `canal.paso.archivo` | Archivo de carga | Load file |
  | `canal.paso.mensaje` | Mensaje | Message |
  | `canal.paso.programacion` | Programación | Scheduling |
  | `canal.paso.opciones` | Opciones de {plataforma} | {plataforma} options |
  | `canal.paso.supervision` | Supervisión | Supervision |
  | `canal.paso.nombre` | Nombre en {plataforma} | Name in {plataforma} |
  | `canal.paso.previsualizacion` | Previsualización | Preview |
  | `canal.paso.subir` | Para subir a {plataforma} | To upload to {plataforma} |

  Las claves de título propias de cada canal que dicen lo mismo, como `mowaMes.campana.previsualizacion.title` o `mowaMes.campana.supervisores.title`, se dejan de usar al migrar.
- **El paso «Supervisión»** dice en una línea qué supervisores van, con el enlace a Supervisores y vuelta (§3.8). «Por defecto» es el nombre de la pantalla, «Supervisores por defecto».

  | Clave | es | en |
  |---|---|---|
  | `canal.supervision.defecto` | Van los {n} supervisores por defecto. | The {n} default supervisors are included. |
  | `canal.supervision.defecto.uno` | Va 1 supervisor por defecto. | 1 default supervisor is included. |
  | `canal.supervision.editar` | Editar en Supervisores | Edit in Supervisors |

  Sin supervisores, la línea es el texto del código de cada canal (`whatsmkt.codigo.sin_supervisores`, `mowaMes.codigo.sin_supervisores`), el mismo que da el error al crear.
- **La previsualización** va en este orden:
  1. resumen y problemas, cada uno con «Ir al campo»;
  2. lo propio del canal, como el consumo del mes;
  3. «Así lo verá el cliente», si el canal tiene mensaje;
  4. muestra;
  5. exclusiones;
  6. fuera de la campaña;
  7. «Crear campaña» en la barra fija (§3.3), con el motivo como hint.
- **El error de crear** va arriba de los paneles, en `notice--danger` con `role="alert"`, y el foco va a él.

#### 4.2.1 El WhatsApp de la campaña (D-2)

Decisión del dueño del 2026-12-16: hay un solo WhatsApp de contacto, en Herramientas › Datos de contacto (`herramientas-interfaz.md` §3), y cada campaña puede usar otro. El bloque va en el paso **Mensaje** de todos los canales, porque el número sale en el mensaje. Se muestra solo si el mensaje elegido lleva el enlace de WhatsApp.

- **Por defecto,** una línea: «WhatsApp de contacto: 900000123, el de Datos de contacto» (`canal.contacto.usa`). «Datos de contacto» es un enlace con vuelta (§3.8). Debajo va el botón `btn--sm` «Usar otro en esta campaña» (`canal.contacto.otro`).
- **Al pulsarlo,** aparece el campo «WhatsApp para esta campaña» (`canal.contacto.campo`). Es un `input type="tel"`, con la misma validación de 9 dígitos que Datos de contacto, el hint `canal.contacto.hint` y el tag `.tag--info` «Solo esta campaña» (`canal.contacto.soloEsta`). El foco va al campo. El botón pasa a «Usar el de Datos de contacto» (`canal.contacto.volver`), que vacía el campo, lo quita y devuelve el foco al botón.
- **Con el campo abierto,** la línea «WhatsApp de contacto: …» y el aviso `canal.contacto.sinNumero` no se ven: el número que vale es el del campo. Vuelven al cerrarlo.
- **Sin número en Datos de contacto y sin excepción,** la línea pasa a `notice--info`: «Todavía no hay un WhatsApp de contacto. Agrégalo en Datos de contacto o usa otro en esta campaña» (`canal.contacto.sinNumero`). Además, la fila de «Antes de crear» queda en «Falta» (§3.5).
- **El número que vale** es el de la excepción o, si no hay, el de Datos de contacto. Es el que usan «Así lo verá el cliente», la muestra, los «Datos del formulario» del seguimiento y los archivos.
- **La campaña guarda el número con el que se creó,** como hoy guarda la tarifa. Cambiar después Datos de contacto no cambia una campaña ya creada. El corte de backend lo confirma.
- **Reemplaza** a `mowaMes.campana.whatsapp` y a su hint, que hoy están en el grupo de opciones de MES.
- **Textos** (claves nuevas, es / en):

  | Clave | es | en |
  |---|---|---|
  | `canal.contacto.usa` | WhatsApp de contacto: {numero}, el de {enlace} | Contact WhatsApp: {numero}, the one in {enlace} |
  | `canal.contacto.enlace` | Datos de contacto | Contact details |
  | `canal.contacto.otro` | Usar otro en esta campaña | Use another one for this campaign |
  | `canal.contacto.campo` | WhatsApp para esta campaña | WhatsApp for this campaign |
  | `canal.contacto.hint` | Número de 9 dígitos que empieza con 9. Solo cambia esta campaña; el de Datos de contacto sigue igual. | A 9-digit number starting with 9. It only changes this campaign; the one in Contact details stays the same. |
  | `canal.contacto.soloEsta` | Solo esta campaña | This campaign only |
  | `canal.contacto.volver` | Usar el de Datos de contacto | Use the one in Contact details |
  | `canal.contacto.sinNumero` | Todavía no hay un WhatsApp de contacto. Agrégalo en {enlace} o usa otro en esta campaña. | There is no contact WhatsApp yet. Add it in {enlace} or use another one for this campaign. |

- **Accesibilidad:** «Usar otro en esta campaña» es un `button` con `aria-expanded` y `aria-controls` hacia el campo. El hint y el error del campo se unen por `aria-describedby`.
- **Pruebas:**
  - con un mensaje sin enlace de WhatsApp, el bloque no está;
  - por defecto, la línea muestra el número de Datos de contacto;
  - «Usar otro» muestra el campo con el foco, y «Usar el de Datos de contacto» lo quita y devuelve el foco;
  - con una excepción, «Así lo verá el cliente» y la muestra usan el número de la excepción;
  - sin número en ninguno de los dos, «Antes de crear» dice «Falta» en WhatsApp.

### 4.3 Seguimiento

1. **Lo propio del canal,** en un panel arriba, por ejemplo el límite del mes de MOWA MES.
2. **La lista:**
   - Activas y Descartadas, en `.segmented`;
   - una fila de filtros que vale en las dos vistas: mes y, si el canal los tiene, campaña y segmento (MS-2);
   - la línea de pendientes;
   - la tabla apilable y el paginador.
3. **El detalle, siempre visible.**
   - Sin elegir, es un `.empty` que dice «Elige una campaña de la lista para ver sus archivos y su informe.» / "Choose a campaign from the list to see its files and its report." (clave nueva `canal.seguimiento.elegir`).
   - Con una elegida, en este orden:
     1. encabezado y estado;
     2. aviso de pendiente;
     3. cifras;
     4. Archivos;
     5. «Datos del formulario de X», con «Copiar» (MS-1, que es **[antes del 26]** si la API los guarda);
     6. informe o reporte y su importación;
     7. Conciliación;
     8. Exclusiones;
     9. fuera de la campaña.
- **La lista vacía** dice dónde se crean las campañas, con un enlace a la campaña del canal (MS-4).
- **Mientras carga,** los controles se dibujan inactivos y con su texto, nunca vacíos (WS-2).

### 4.4 Configuración

- **Arriba,** en este orden:
  1. `AvisoVolver`;
  2. el aviso de herramientas compartidas (`canal.herramientas`, §3.10), con sus enlaces con vuelta, como hoy en WhatsMKT. Nombra solo las herramientas que el canal usa;
  3. el índice de anclas (§3.6).
- **«Actualizado {fecha}»,** la fecha de la última vez que se guardó cualquier panel, va una sola vez, en `.page__head`, bajo la introducción, y no dentro de un panel (tras M-3). Cada canal usa su clave de hoy (`mowaMes.actualizado`, `whatsmkt.configuracion.actualizado`). WhatsMKT la mueve en W-3.
- **Los paneles van primero por dependencia y después por uso:**
  1. lo que otro panel necesita: la definición del archivo, si el mensaje toma de ella sus variables;
  2. Mensajes;
  3. Programación;
  4. Archivo y nombre en la plataforma;
  5. Límites, topes y costo;
  6. Biblioteca;
  7. lo deshabilitado o archivado, en `<details>`.
- **Un panel nunca pide «elige más abajo».** Si necesita algo de otro panel, lo muestra en su lugar con el mismo control, o lleva al panel con un enlace que mueve el foco (WK-1).
- **Cada panel se guarda por separado,** con el pie de §3.2. Un «Guardar» nunca junta datos sin relación (MK-2).
- **El WhatsApp de contacto no va en la configuración de ningún canal** (D-2). Está en Herramientas › Datos de contacto (`herramientas-interfaz.md` §3), y su excepción va en la campaña (§4.2.1). Si un canal lo necesita y falta, su aviso enlaza a Datos de contacto, con vuelta.

### 4.5 Pruebas mínimas del patrón

En cada canal:
- los `h2` de la campaña siguen el orden de §4.2, sin los pasos que el canal omite;
- el error de crear queda arriba y recibe el foco;
- el detalle del seguimiento existe sin elegir, con su texto;
- la configuración tiene su índice, y ningún texto dice «más abajo» ni «más arriba»;
- axe a 360 y a 1280, en claro y en oscuro, en las tres pantallas.

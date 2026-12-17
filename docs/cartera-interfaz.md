# Reglas de interfaz de Cartera (`/cartera`)

Reglas vinculantes de la pantalla de selección de cartera. Complementan [interfaz-comun.md](interfaz-comun.md) y no repiten sus criterios a 360 px. Lo que ya está construido y no se nombra aquí sigue como está.

Responsable: leader_designer.

---

## 0. Estructura (T-UX-1, 2026-12-16)

El orden completo de la pantalla. Manda sobre el orden de las secciones que siguen; el contenido de cada panel sigue en su sección. Viene de la propuesta T-UX-1 ([design_ui/T-UX-1-propuesta.md](design_ui/T-UX-1-propuesta.md) §5.4), y las piezas comunes se citan por su sección en [interfaz-comun.md](interfaz-comun.md).

1. **Encabezado de página** (`interfaz-comun.md` §3.1):
   - el `h1` pasa de «Selección de cartera» a «Cartera», el mismo nombre que la barra (CA-4);
   - la introducción dice qué hacer y que hay que guardar (CA-1).
2. **Avisos de llegada:** `AvisoVolver`, si se llegó desde otra pantalla (`interfaz-comun.md` §3.8), y el de «la selección ya no existe». Siguen como hoy.
3. **Desde 64rem, en dos columnas**, como hoy:
   - **A la izquierda, «Selección»** (`SelectorSeleccion` en modo completo), en el orden de hoy:
     - fecha de corte;
     - selección guardada;
     - filtros;
     - orden y cantidad;
     - indicadores propios;
     - acciones de guardar.

     El `select` «Ordenar por» toma el ancho de su campo (CA-5). **Cerrado, puede cortar la opción más larga,** «Segmento financiero de la sábana», a 360 y, en inglés, también a 1024. Se acepta sin etiqueta corta: un `select` cerrado no parte el texto, lo que se lee sigue siendo único entre las opciones y la lista abierta la muestra entera.
   - **Después de guardar,** bajo las acciones de guardar (CA-1 y CA-2), va la línea «Usar esta selección en:» (`cartera.usarEn`), con tres enlaces:
     - «Generar carga» (`nav.generarCarga`);
     - «MOWA MES: campaña» (`nav.mowaMes.campanaLargo`);
     - «WhatsMKT: campaña» (`nav.whatsmkt.campanaLargo`).

     Cada enlace lleva `?seleccion=<id>` (`interfaz-comun.md` §3.8). La línea aparece solo con una selección guardada y sin cambios pendientes. Con cambios, la reemplaza el hint «Guarda los cambios para usar esta selección en una carga o una campaña» (`cartera.usarEn.guardar`).
   - **Si se llegó desde un canal** (`?volver=`), la línea no se muestra: la reemplaza `AvisoVolver`, como dice `interfaz-comun.md` §3.8 (corregido tras T-UX-2; antes decía que se veían las dos). Quien llega desde una campaña viene a elegir o ajustar la selección de esa campaña, y la única salida es volver a ella; tres enlaces a otros destinos lo distraen y lo sacan del camino. Va en el pulido. **Prueba:** con `?volver=`, una selección guardada y sin cambios, se ve `AvisoVolver` y no `cartera.usarEn`.
   - **A la derecha:**
     - «Métricas»;
     - «Segmentación» (§1).
4. **Bajo 64rem,** el mismo orden en una columna. La **barra de acción fija** (`interfaz-comun.md` §3.3) muestra «{n} cumplen · {m} van» (`cartera.resultado.barra`) y se actualiza con cada recálculo (CA-3). Cuando las cifras de «Métricas» están a la vista, la barra no se muestra.
   - **Son dos mitades,** cada una con su singular (`interfaz-comun.md` §3.10): «1 cumple · 1 va», «120 cumplen · 1 va».
   - **Al ocultarse, la barra deja libre su lugar** (unos 49 px en blanco al pie): se acepta, porque así la página no salta al aparecer y desaparecer.
5. **«Productos de la selección»**, a todo el ancho (§2). Sigue como hoy.

**Qué cambia frente a hoy:**
- el `h1` y la introducción;
- la línea «Usar esta selección en…»;
- la barra del resultado bajo 64rem.

El destino de los enlaces depende de que Generar carga lea `?seleccion=` (GC-1, en `generar-carga-interfaz.md`). Esa parte no depende de D-3.

**Textos** (es / en):

| Clave | es | en |
|---|---|---|
| `cartera.title` (cambia) | Cartera | Portfolio |
| `cartera.intro` (cambia) | Arma la selección del día y guárdala para usarla en una carga o una campaña. | Build the day's selection and save it to use in a load or a campaign. |
| `cartera.usarEn` (nueva) | Usar esta selección en: | Use this selection in: |
| `cartera.usarEn.guardar` (nueva) | Guarda los cambios para usar esta selección en una carga o una campaña. | Save your changes to use this selection in a load or a campaign. |
| `cartera.resultado.barra` (cambia tras P-5) | {cumplen} · {van} | {cumplen} · {van} |
| `cartera.resultado.cumplen` / `.uno` (nuevas) | {n} cumplen / 1 cumple | {n} match / 1 matches |
| `cartera.resultado.van` / `.uno` (nuevas) | {n} van / 1 va | {n} go / 1 goes |

---

## 1. El segmento por días de atraso en la segmentación (T-NUC-F1, RF-26)

### 1.1 Qué cambia

- **Hoy** el panel «Segmentación» abre agrupando por el campo `segmento_financiero` de la sábana, que llega mal cargado (decisión del usuario del 2026-09-29).
- **Desde F1** abre agrupando por el **segmento calculado**: la tabla de rangos del núcleo (RF-50, `TABLA_RANGOS_POR_DEFECTO`), aplicada a los días de atraso de la sábana tal como vienen, a la fecha de corte. **No se ajustan a hoy ni a una fecha de envío:** en Cartera no hay fecha de envío.
- El campo `segmento_financiero` sigue en la lista como un campo más, con su etiqueta de siempre. No se oculta: quien quiera ver lo que trae la sábana lo elige.

### 1.2 En el selector «Segmentar por»

- **Una opción nueva, «Segmento Financiero»** (`cartera.segmentos.calculado`), que no es un campo del catálogo: su valor es una clave reservada que fija el coordinator en la interfaz pública del corte, y que no puede chocar con el nombre de un campo.
- **Va primera, justo después de «Sin segmentar»,** fuera de cualquier `optgroup`. Los campos siguen después, en su orden de siempre.
- **Es la opción elegida al abrir la pantalla.** Si el usuario elige otro campo, la pantalla respeta su elección mientras siga en ella, como hoy.

### 1.3 Cómo se lee la tabla

- **Las filas van en el orden de los rangos,** no por cantidad ni por nombre: Preventiva, 1 a 8, 9 a 30, 31 a 60, 61 a 90 y 91 a 120.
- **Los seis rangos se muestran siempre,** también los que tienen 0 cuentas en el universo. Así la tabla tiene la misma forma en cualquier corte y se lee como una distribución. Un rango con 0 muestra «0» y el capital en cero, con el formato de siempre.
- **Las etiquetas de los rangos salen del frontend,** por la clave del rango, no del texto que manda el backend (que está en español):
  - `preventiva` → `cartera.segmentos.rango.preventiva`, «Preventiva»;
  - los demás → `cartera.segmentos.rango.dias`, «{desde} a {hasta} días», con los números del rango.
- **Lo que no cae en ningún rango** va en dos filas propias, al final y en este orden, **solo si en el universo tienen al menos una cuenta**:
  - más de 120 días: `cartera.segmentos.fuera.masDe120`, «Más de 120 días»;
  - sin el dato de días de atraso (vacío o no numérico): `cartera.segmentos.fuera.sinDato`, «Sin dato de días de atraso».
  Se separan porque significan cosas distintas: una es cartera muy vencida y la otra es un problema del archivo. No se usa «(sin valor)» de los campos, que no dice por qué.
- **Las columnas** de la tabla (Universo y Selección, con cuentas y capital) no cambian. La cabecera de la primera columna sigue siendo «Valor».

### 1.4 De dónde salen los rangos

- **Con esta opción elegida,** bajo la cabecera del panel y antes de la tabla, un `.field__hint` unido al `select` por `aria-describedby`: `cartera.segmentos.calculado.hint`.
- **Con otro campo elegido,** el hint no se muestra y sale del `aria-describedby`.
- No se repite la tabla de rangos en el hint: las filas ya la muestran. El hint dice lo que la tabla no puede decir: sobre qué días se calcula.

### 1.5 Textos (es / en)

| Clave | es | en |
|---|---|---|
| `cartera.segmentos.calculado` | Segmento Financiero | Financial Segment |
| `cartera.segmentos.calculado.hint` | Se calcula con los días de atraso de la sábana a la fecha de corte; no es el campo «Segmento financiero de la sábana». Las cargas usan los mismos rangos, con los días ajustados a su fecha de envío. | Calculated from the days overdue in the sheet on the cut-off date; it is not the “Financial segment from the sheet” field. Loads use the same ranges, with the days adjusted to their send date. |
| `cartera.segmentos.rango.preventiva` | Preventiva | Preventive |
| `cartera.segmentos.rango.dias` | {desde} a {hasta} días | {desde} to {hasta} days |
| `cartera.segmentos.fuera.masDe120` | Más de 120 días | More than 120 days |
| `cartera.segmentos.fuera.sinDato` | Sin dato de días de atraso | Days overdue missing |

- `cartera.segmentos.vacio` cambia de texto, porque ya no se elige solo un campo: «Elige un segmento o un campo para ver cuentas y capital por cada valor.» / "Choose a segment or a field to see accounts and capital for each value."

### 1.6 Accesibilidad y 360 px

- **A menos de 48rem,** el control de «Segmentar por» va bajo el título del panel, a todo el ancho, con el label arriba, como cualquier `.field`. Al lado del título recorta la opción y parte el label en dos renglones. A 48rem o más queda a la derecha del título, como hoy (revisión de T-NUC-F1, 2026-12-11).
- **El hint va dentro del margen del cuerpo del panel,** alineado con el título y la tabla, no pegado al borde.
- La tabla es la misma de hoy, con su `table-scroll`; no cambia a 360. Un encabezado de fila largo, como «Sin dato de días de atraso», puede ocupar dos renglones.
- El hint queda en `aria-describedby` del `select` solo mientras se ve.
- Las filas «fuera de rango» son filas normales de la tabla, con su `th scope="row"`: no van en otro color ni con icono. El texto basta.

### 1.7 Pruebas mínimas

- Al abrir `/cartera`, el `select` está en «Segmento Financiero» y es la segunda opción, tras «Sin segmentar».
- La tabla muestra los seis rangos en orden, también con 0 cuentas.
- Con productos de más de 120 días y sin dato en el universo de la API falsa, aparecen las dos filas al final, en ese orden; sin ellos, no aparecen.
- Los límites: 0 días cae en Preventiva, 8 en «1 a 8», 9 en «9 a 30», 120 en «91 a 120» y 121 en «Más de 120 días». Un valor negativo cae en Preventiva.
- El hint se ve y está en `aria-describedby` con esta opción; con otro campo, no.
- Elegir `segmento_financiero` agrupa por ese campo como hoy, y volver a la opción calculada vuelve a los rangos.
- es y en por clave; axe en claro, oscuro y 360.

### 1.8 Capturas para leader_designer

El panel «Segmentación» con el segmento calculado y las dos filas fuera de rango a la vista: claro × 1280 × es y en, y claro × 360 × es. Una más con el `select` abierto o enfocado que muestre el orden de las opciones, claro × 1280 × es. Datos sintéticos.

## 2. El segmento por días de atraso en la tabla de productos (T-NUC-F5)

Decisión del dueño del 2026-12-11 (opción A): la columna por defecto de «Productos de la selección» deja de ser `segmento_financiero`, que llega mal cargado, y pasa a ser el segmento calculado de §1.

### 2.1 La columna por defecto

- **Las columnas al abrir,** cuando el analista no guardó una elección propia, son, en este orden: Pagaré, **Segmento Financiero**, Días de atraso, Saldo de capital pendiente y Monto de la cuota. El segmento calculado ocupa el lugar que tenía `segmento_financiero`, junto a los días de atraso de los que sale.
- **Su clave** es la misma clave reservada que la opción de §1.2 (`@segmento_calculado`, fijada en F1). Es una sola clave para «el segmento calculado» en toda la pantalla.
- **La cabecera** es `cartera.segmentos.calculado`, «Segmento Financiero», igual que en el selector de la segmentación. No hay una etiqueta corta aparte: el mismo concepto se llama igual en los dos lugares.
- **Los valores** son las mismas etiquetas de §1.3, puestas por el frontend según la clave del rango que trae el backend en cada fila, nunca su texto:

  | Clave del rango | Texto |
  |---|---|
  | `preventiva` | `cartera.segmentos.rango.preventiva` |
  | uno de los rangos con días | `cartera.segmentos.rango.dias`, con `{desde}` y `{hasta}` |
  | más de 120 días | `cartera.segmentos.fuera.masDe120` |
  | sin el dato de días de atraso | `cartera.segmentos.fuera.sinDato` |

- **La celda** va alineada a la izquierda, como cualquier texto: no es una columna numérica aunque nombre días. Sin color ni icono por rango: la etiqueta basta.
- **Una elección guardada se respeta.** Quien ya eligió sus columnas (`cartera:columnas` en `localStorage`) las sigue viendo tal cual, también si incluyen `segmento_financiero`. Solo cambia lo que se ve sin elección guardada. El segmento calculado se suma desde «Columnas», como cualquier otra.

### 2.2 En «Columnas»

- **«Pagaré» va siempre primero,** fijo, fuera del orden alfabético: es la clave, no se puede desmarcar y encabeza también la tabla (revisión de T-NUC-F5 r1, 2026-12-11).
- **El segmento calculado va primero entre las casillas, justo después de «Pagaré»,** con la etiqueta `cartera.segmentos.calculado`. Los campos siguen después, en su orden de siempre. Es el mismo lugar que en el selector de §1.2: primero lo calculado, después los campos.
- **No lleva marca** de «Adicional» ni de «Archivado»: no es un campo del catálogo, y siempre está disponible.
- **`segmento_financiero` sigue en la lista,** con su etiqueta de siempre y en su lugar alfabético, sin marcar por defecto. Se puede elegir como hoy.
- Marcar y desmarcar el segmento calculado se guarda como cualquier otra columna.

### 2.3 El orden de la tabla

- **La tabla no se ordena por columnas,** hoy tampoco: el orden de los productos es el de «Ordenar por» de la selección, que además decide los «primeros n». F5 no lo cambia.
- **El segmento calculado no se suma a «Ordenar por».** Ordenar por los rangos es ordenar por «Días de atraso», que ya está en la lista, y da el mismo orden dentro de cada rango. Una opción más solo duplicaría esa.

### 2.4 Textos (es / en)

No hay claves nuevas. La cabecera, la casilla y los valores usan las de §1.5: `cartera.segmentos.calculado`, `cartera.segmentos.rango.preventiva`, `cartera.segmentos.rango.dias`, `cartera.segmentos.fuera.masDe120` y `cartera.segmentos.fuera.sinDato`.

### 2.5 Accesibilidad y 360 px

- La tabla es la de hoy, con su `table-scroll` y su región con nombre. A 360 se desplaza de lado dentro de su caja, y la página no.
- La cabecera larga puede partirse en dos renglones a 360. La celda no se corta: una etiqueta como «Sin dato de días de atraso» también puede ocupar dos.

### 2.6 Pruebas mínimas

- Sin elección guardada, las columnas al abrir son Pagaré, Segmento Financiero, Días de atraso, Saldo de capital pendiente y Monto de la cuota, en ese orden, y `segmento_financiero` no se ve.
- Con una elección guardada que incluye `segmento_financiero`, se ve esa elección tal cual.
- Cada celda del segmento corresponde a los días de atraso de su fila: 0 es «Preventiva», 8 es «1 a 8 días», 9 es «9 a 30 días», 120 es «91 a 120 días», 121 es «Más de 120 días», un negativo es «Preventiva» y un vacío es «Sin dato de días de atraso».
- En «Columnas», la casilla del segmento calculado es la segunda, tras «Pagaré», marcada; la de `segmento_financiero` está desmarcada y se puede marcar.
- Desmarcar el segmento calculado lo quita de la tabla y se recuerda al recargar.
- es y en por clave, también los valores; axe en claro, oscuro y 360.

### 2.7 Capturas para leader_designer

La tabla de productos con las columnas por defecto y filas de varios rangos, una de más de 120 días y una sin dato: claro × 1280 × es y en, y claro × 360 × es. Una más con «Columnas» abierto, claro × 1280 × es. Datos sintéticos.

## 3. El nombre: «Segmento Financiero» (T-NUC-F6, RF-50, RF-26)

Decisión del dueño del 2026-12-12: el segmento calculado se llama **«Segmento Financiero»** en todo el sistema (Cartera, cargas y cualquier pantalla o archivo). El campo `SEGMENTO FINACIERO` de la sábana se muestra con un nombre que lo distinga del calculado. Esta sección manda sobre los nombres de §1 y §2, que ya están puestos al día.

### 3.1 Cómo se escribe

- **«Segmento Financiero», con las dos mayúsculas,** como nombre propio del calculado, tal como lo fijó el dueño. En inglés, **«Financial Segment»**. Es lo que lo distingue a simple vista del campo de la sábana, que sigue en minúscula.
- **El campo de la sábana pasa a llamarse «Segmento financiero de la sábana»** («Financial segment from the sheet»; antes «Financial segment from the source file», cambia tras P-5 para nombrar la sábana como la barra, «Sheets»). «De la sábana» dice de dónde viene, igual que el resto de la pantalla llama a la sábana. El nombre técnico (`segmento_financiero`) no cambia.
- **«Segmento», a secas, se queda donde nombra un segmento cualquiera:** los segmentos de una definición de columnas, que pueden salir de un campo (`variantes.*`, `columnas.previa.segmento`), y el modo «Por segmento». Solo cambia donde el valor es siempre el calculado.

### 3.2 Claves que cambian

| Clave | Dónde se ve | es | en |
|---|---|---|---|
| `cartera.segmentos.calculado` | Cartera: opción de «Segmentar por» y cabecera de la tabla de productos | Segmento Financiero | Financial Segment |
| `cartera.segmentos.calculado.hint` | Cartera: hint de la segmentación | Se calcula con los días de atraso de la sábana a la fecha de corte; no es el campo «Segmento financiero de la sábana». Las cargas usan los mismos rangos, con los días ajustados a su fecha de envío. | Calculated from the days overdue in the sheet on the cut-off date; it is not the “Financial segment from the sheet” field. Loads use the same ranges, with the days adjusted to their send date. |
| `columnas.segmentacion.calculado` | Columnas de carga: criterio de segmentación | Segmento Financiero | Financial Segment |
| `mowaMes.campana.muestra.col.segmento` | MOWA MES: columna de la muestra de la campaña, que muestra el calculado con los días ajustados | Segmento Financiero | Financial Segment |
| `campo.segmento_financiero` | Todo lugar que nombre el campo de la sábana: filtros, «Columnas», «Segmentar por», el mapeador | Segmento financiero de la sábana | Financial segment from the sheet |

- **El hint cambia** porque el nombre ya no dice cómo se calcula: antes lo decía «por días de atraso», y ahora el hint lo dice y lo separa del campo de la sábana, que también aparece en la misma lista de «Segmentar por».
- **`columnas.astro` tiene el texto fijo en el HTML** («Segmento financiero calculado por días de atraso», en la opción del criterio): pasa a salir de la clave, con su `data-i18n`, como el resto de la pantalla.
- **En el orden alfabético de las listas** (`ordenarCampos`), «Segmento financiero de la sábana» queda donde estaba, entre los «Segmento …». El calculado no entra en ese orden: en «Segmentar por» y en «Columnas» va primero, como fijan §1.2 y §2.2.

### 3.3 Lo que no cambia

- Las claves de los rangos (`cartera.segmentos.rango.*`, `.fuera.*`) y la clave reservada `@segmento_calculado`.
- Los textos que hablan de «segmento» en general: los de MOWA MES («Speech por segmento»), los de Generar carga y los del motor de texto.
- **WhatsMKT** tiene su propia tabla de segmentos, con otros rangos (S-WM-1): sus columnas «Segmento» (`whatsmkt.seguimiento.*.segmento`, `whatsmkt.configuracion.col.segmento`) no se renombran en este corte. Llamar «Segmento Financiero» a rangos distintos de los de Cartera diría que son lo mismo. Si el dueño los quiere unificados, se renombran y se igualan los rangos en un corte de WhatsMKT.
- Los archivos de carga no ganan columnas (RF-54): ninguno lleva hoy el nombre del segmento como cabecera.

### 3.4 Pruebas mínimas

- es y en por clave en las cinco claves; ninguna pantalla muestra «Segmento por días de atraso» ni «Segmento financiero calculado por días de atraso».
- En «Segmentar por» y en «Columnas» de Cartera se ven a la vez «Segmento Financiero» (primero) y «Segmento financiero de la sábana» (en su lugar alfabético).
- La opción del criterio en Columnas de carga sale de la clave: al cambiar a en, cambia.

### 3.5 Capturas para leader_designer

«Segmentar por» abierto en Cartera, con las dos opciones a la vista, claro × 1280 × es y en; la tabla de productos con la cabecera nueva, claro × 1280 × es; el criterio en Columnas de carga, claro × 1280 × es; la muestra de la campaña de MOWA MES con su columna, claro × 1280 × es. Datos sintéticos.

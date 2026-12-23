# Cada speech con sus macros: reglas de interfaz

Reglas vinculantes de las pantallas que cambian con [diseno-macros-por-speech.md](diseno-macros-por-speech.md), aprobado por el dueño el 2026-12-22 (RF-50, RF-51, RF-72 y RF-WM-58).

| Sección | Pantalla | Corte |
|---|---|---|
| 2 a 9 | Columnas de carga (`/columnas`) | T-HI-F36 |
| 10 | Crear campaña (`/whatsmkt/campana`) | T-WM-F18 |
| 11 | Configuración de WhatsMKT (`/whatsmkt/configuracion`) | T-WM-F18 |
| 12 | Generar carga (`/generar-carga`) | T-HI-F37 |

Responsable: leader_designer. Un cambio a estas reglas se acuerda antes de escribirlo.

**Qué reemplaza.** Donde este documento diga otra cosa, manda este:
- en [motor-texto-enriquecido-interfaz.md](motor-texto-enriquecido-interfaz.md): la segmentación de §5.1, la lista de §5.2, la fila de §5.3, las variantes de §5.4 en Columnas y la previsualización de §5.5;
- en [whatsmkt-interfaz.md](whatsmkt-interfaz.md): §3.3, §3.4, los paneles 1, 2 y 6 de §5, §5.1, §14.2 y toda la §17.

**Qué no cambia:**
- el speech de MOWA MES, que sigue con su selector de variantes (§5.4 y §5.6 del motor);
- el editor común de texto (§2, §13 y §14 del motor);
- las versiones, «Usar como base», el nombre y la plataforma (§5.1, §10.1 y §11.2 del motor);
- el pie de Columnas, con el resumen de problemas y el aviso del 409 (§9.4 y §17.1 del motor).

---

## 1. Principios

1. **El segmento se elige una sola vez, arriba.** Todo lo que hay debajo es de ese segmento, y cada título lo dice. Ninguna columna tiene su propio selector.
2. **El speech y sus macros se ven juntos.** Lo que cambia en uno se ve al momento en el otro.
3. **Un solo número por macro:** el del archivo. Una macro que no sale en el archivo no muestra número.
4. **Avisar no es bloquear.** Lo que se puede guardar se guarda, y el aviso dice qué pasará después.
5. **El servidor decide.** Con qué segmentos sale cada uno, los problemas y los avisos llegan de la API, calculados sobre lo que hay en pantalla sin guardar. La pantalla no los calcula.

**Palabras.** El texto se llama «speech» en los dos idiomas, y ya no «mensaje». Solo conserva su nombre lo que copia un campo de WhatsMKT («Texto del mensaje», en la ficha) y lo que muestra lo recibido («Así lo verá el cliente»). «Macro» es una columna que el speech puede nombrar. Una columna fija, como `número`, no es una macro.

## 2. Columnas de carga: el orden de la pantalla

1. **Definición:** la definición guardada, la versión, el nombre, la plataforma y la protección de fórmulas. Ya no lleva la segmentación.
2. **Segmentos** (§3): la casilla y, si está marcada, la lista.
3. **Speech y columnas** (§4 y §5): lo del segmento elegido, o lo global.
4. **Vista previa** (§6): lo del segmento elegido, o lo global.
5. **El pie** (§8): problemas, avisos, «Guardar» y «Descartar cambios».

- **Sin segmentar,** el panel 2 solo tiene la casilla, y el 3 se ve de entrada. No hay que abrir nada para escribir el speech.
- **Los títulos de los paneles 3 y 4** nombran el segmento: «Speech y columnas de 9 a 30 días» y «Vista previa de 9 a 30 días». Sin segmentar: «Speech y columnas» y «Vista previa».
- **Si la plataforma no lleva speech, o no hay plataforma,** el panel 3 se llama «Columnas», o «Columnas de 9 a 30 días», y no menciona el speech ni las macros. Todo lo demás es igual.

## 3. Panel «Segmentos»

### 3.1 La casilla

«Segmentar las columnas», con su hint. Es lo único que hay que activar.

- **Al marcarla:**
  - cada segmento empieza con una copia de lo global;
  - aparece la lista, con el primer segmento elegido;
  - el foco se queda en la casilla, y el estado anuncia `columnas.segmentar.hecho`.
- **Al desmarcarla:**
  - la definición se queda con lo del segmento elegido;
  - si todos los segmentos son iguales, no pregunta: no se pierde nada. Así se puede probar la casilla sin miedo;
  - si alguno es distinto, un diálogo nombra el segmento que se queda (`columnas.segmentacion.quitar.*`). El botón de confirmar es `.btn--danger`;
  - «Cancelar» o Escape vuelve a marcar la casilla y no cambia nada.
- **Quien quiera quedarse con otro segmento** lo elige en la lista antes de desmarcar. El diálogo lo dice.
- **Si la plataforma no admite segmentar** (`admite_bloques` falso), el panel «Segmentos» no se muestra: no se ofrece lo que el servidor va a rechazar.

### 3.2 El criterio y el producto sin segmento

- **WhatsMKT** se segmenta solo por el Segmento Financiero y siempre excluye el producto sin segmento. Por eso no muestra controles que no se pueden cambiar: en su lugar va una línea, `columnas.segmentacion.fijada`.
- **Las demás definiciones** muestran el criterio («Segmento Financiero» o «Valor de un campo de la cartera») y «Producto sin segmento», con dos opciones: «Excluir el producto e informar el motivo», por defecto, y «Usar un contenido común».
- **«Usar un contenido común»** agrega al final de la lista la fila «Producto sin segmento», que empieza con una copia del segmento elegido.
  - Al volver a «Excluir», la fila se va. Lo escrito se recuerda hasta guardar: si se vuelve a elegir, está como estaba. Por eso no pregunta.
- **«Valor de un campo»** muestra el campo y sus valores. Cada valor agregado es un segmento, y empieza con una copia del elegido. El primero empieza con lo que había antes de cambiar el criterio.
  - **Sin valores,** los paneles 3 y 4 dejan su lugar a un `.empty` con `columnas.segmentacion.valores.falta`.
  - **Quitar un valor** quita su speech y sus columnas, así que pregunta (`columnas.segmentacion.valor.quitar.*`).
- **Cambiar el criterio o el campo** quita los segmentos de antes, así que pregunta (`columnas.segmentacion.cambiar.*`). Si todos son iguales, no pregunta.
- **La tabla «Rangos de días» se retira:** la etiqueta de cada segmento ya dice sus días.

### 3.3 La lista de segmentos

Una `.table` con una fila por segmento, en el orden de los rangos o de los valores:

| Segmento | Estado | Macros | Sale con |
|---|---|---|---|
| **Preventiva** | Completo | 2 | Ninguno |
| 1 a 8 días | Sin speech | 0 | Ninguno |
| 9 a 30 días | Con problema | 3 | 31 a 60 y 61 a 90 días |

- **Segmento:** un botón que ocupa la celda, con `aria-pressed`. Toda la fila responde al clic, pero el control es el botón. La fila elegida lleva el fondo y el borde del selector de variantes.
- **Estado,** con un `.tag`. Si se cumplen varios, manda el de más arriba:
  1. «Con problema» (`tag--error`): algo de ese segmento impide guardar;
  2. «Sin speech» (`tag--advertencia`): solo en una plataforma con speech;
  3. «Completo» (`tag--neutral`).
- **Macros:** cuántas salen en el archivo. No cuenta las que el speech no usa. Sin speech en la plataforma, la columna se llama «Columnas» y cuenta todas.
- **Sale con:** los segmentos que van en el mismo archivo, con las etiquetas y la enumeración de `whatsmkt-interfaz.md` §15.1. Si no comparte archivo, «Ninguno», en texto apagado.
  - Mientras se calcula, queda el valor anterior. Si la consulta falla, «—»: no se afirma nada.
  - Bajo la lista, un hint lo explica: `columnas.segmentos.saleCon.hint`.
- **Elegir un segmento** cambia los paneles 3 y 4. El foco se queda en el botón, y el estado anuncia «Editando {segmento}.» (`variantes.anuncio`).
  - Lo escrito en el segmento anterior se conserva. No se guarda ni se pregunta nada.
  - Si había una columna abierta, se cierra.
- **Al abrir una definición segmentada** se elige el primer segmento, o el de `?segmento=` (§9).
- **A 360 px** la lista no se convierte en un `select`: se perdería ver de una vez cuál falta. Cada segmento es un bloque de dos líneas: arriba, el nombre y su tag; abajo, en texto apagado, «3 macros · sale con 31 a 60 y 61 a 90 días». Si no comparte archivo, solo «3 macros».

### 3.4 «Copiar entre segmentos»

Un botón `.btn--sm` con `copy`, a la derecha del título del panel 3. Solo aparece si hay dos segmentos o más.

- **Abre un diálogo** con:
  - **«Desde»:** un `select` con los segmentos de esta definición. Empieza en el elegido;
  - **«Hacia»:** un `fieldset` con una casilla por cada uno de los demás, y arriba «Todos los demás»;
  - **qué se reemplaza,** en un `.notice--warning` que cambia con las casillas: `columnas.copiar.reemplaza`. Sin ninguna marcada va `columnas.copiar.falta`, como hint, y «Copiar» queda inactivo.
- **Cambiar «Desde»** saca ese segmento de «Hacia».
- **Al copiar,** se cierra el diálogo, el estado anuncia `columnas.copiar.hecho`, y el foco vuelve al botón. El segmento elegido no cambia.
- **Se copia el speech y todas las columnas,** también las que el speech no usa. Después, cada segmento sigue por su lado.
- **Nada se guarda** hasta «Guardar». «Descartar cambios» lo deshace.

## 4. El speech

Va primero en el panel 3, con su `h3` «Speech», y usa el editor común con los ganchos de §14 del motor. Es el editor que tenía la configuración de WhatsMKT.

- **El buscador** ofrece, por tema: «Columnas del archivo», con las macros de este segmento; las variables de la cartera; y las piezas propias de la plataforma, como «Enlace de WhatsApp».
- **Debajo del editor,** «Así lo verá el cliente», con la primera fila de la vista previa (§6).
- **El contador** va como hasta ahora: caracteres y, si la plataforma tiene tope, macros: «3 / 5 macros».
- **Vacío,** el editor lleva el hint `columnas.speech.vacio`.

### 4.1 La píldora y su macro

| Macro | La píldora | Su panel |
|---|---|---|
| Una variable, con o sin funciones | «Nombres del titular», con la insignia «M1» | «En el archivo: [$MACRO1$].» y las funciones, que se editan ahí |
| Compuesta o con un valor fijo | Su etiqueta y su insignia. Sin etiqueta, su texto recortado a 24 letras | «En el archivo: [$MACRO2$].», `columnas.macro.compuesta` y el botón «Editar la macro», que abre su fila (§5) |
| Sin contenido | «Macro sin contenido» y su insignia | `columnas.macro.sinContenido.panel` y «Editar la macro» |

- **La insignia es el número del archivo.** Se actualiza sola al insertar, quitar o mover, sin anunciarlo: el lector lo oye en el nombre accesible, «{pieza}, macro 1».
- **«Editar la macro»** es un botón dentro de la misma pantalla, no un enlace. El gancho `sinFunciones` del motor solo admite un `href`: gana una acción.
- **Se conservan** la píldora sin casilla «Obligatoria» y la línea que avisa si la columna está marcada como obligatoria.

### 4.2 Insertar, cambiar y quitar

Una línea bajo el editor (`fijarAviso`) dice qué pasó con la macro. El siguiente cambio la reemplaza.

| Acción | Qué pasa | Aviso |
|---|---|---|
| Insertar una variable nueva | Se crea su macro | `columnas.macro.aviso.nueva` |
| Insertar algo que ya tiene macro en este segmento | Usa esa macro, también si el speech no la usaba | `columnas.macro.aviso.reusa` |
| Cambiar las funciones de una píldora | Cambia su macro | Ninguno: se ve en la lista |
| Lo mismo, si otra píldora usa esa macro | Se crea una macro para la que cambió. La otra queda igual | `columnas.macro.aviso.separa` |
| Quitar la última píldora de una macro | La macro queda al final de la lista, sin número | `columnas.macro.aviso.sinUso` |
| Pasar el tope de macros | La píldora entra igual, para no perder lo escrito, y no se puede guardar | `columnas.speech.tope`, como `warning` |

- **Dos macros que terminan iguales no se unen.** Al armar una función paso a paso, dos macros pueden coincidir por un momento: unirlas ahí movería números mientras se escribe.
- **La etiqueta de una macro creada desde el speech** es su expresión: «Titular, mayúsculas». Si cambian sus funciones, la etiqueta la sigue. Si el analista la escribió a mano, no se toca.

## 5. Las columnas

Van debajo del speech, con su `h3` «Columnas» y la tabla de §5.2 del motor.

### 5.1 En una plataforma con speech

- **La primera columna de la tabla se llama «Macro»** y lleva el número del archivo. `número` y las macros sin uso llevan «—».
- **El orden:** primero las fijas, después las macros en su orden de aparición en el speech, y al final las que no se usan. Se reordena sola al escribir.
  - No hay botones de subir y bajar.
  - Si una fila está abierta, se mueve con su macro y sigue abierta.
- **Una macro sin uso** lleva, bajo su contenido, el tag «No sale en el archivo» (`tag--neutral`).
  - Si su encabezado es el que pone la plataforma, la celda del nombre dice «Sin número» en lugar del campo: `[$MARCRO4$]` sería un número que no existe en el archivo. Un encabezado escrito a mano se sigue viendo.
  - Bajo la tabla, si hay alguna, un solo hint dice cómo usarla: `columnas.macro.sinUso.hint`.
- **«Agregar columna»** crea una macro sin uso, al final. Sirve para las compuestas o con un valor fijo, que se arman aquí y después se insertan en el speech.
- **Quitar:**
  - si el speech usa la macro, pregunta siempre (`columnas.macro.quitar.*`) y quita también sus píldoras. El texto de alrededor queda como está;
  - si no la usa, como hoy: pregunta solo si tiene contenido;
  - después, el foco va a la misma acción de la fila siguiente o, si no hay, a «Agregar columna».
- **Editar el contenido en la fila** cambia la macro para todas las píldoras que la usan. Si son varias, la fila lo dice: `columnas.macro.repetida`. Es la diferencia con cambiar una píldora, que solo cambia esa.

### 5.2 Sin speech

La tabla queda como hoy, con «N.º» y los botones de subir y bajar.

### 5.3 En las dos

- **La fila abierta** lleva la etiqueta, «Qué lleva la columna» y el formato. Ya no tiene selector de segmento, «Variar por segmento» ni tag de variantes.
- **«Agregar columna»** abre la fila nueva y cierra la que estuviera abierta, sin perder lo escrito. El foco va al nombre si está vacío y, si lo pone la plataforma, a la opción marcada de «Qué lleva la columna». No va al editor: se monta después, y el foco se perdería.
- **Una columna fija igual para todos,** como `número`:
  - editarla en un segmento la cambia en todos;
  - con la segmentación activa, un hint lo dice **justo antes** de su editor: `columnas.plataforma.sinVariantes`. Debajo quedaría después de la vista previa, donde ya no se ve.

## 6. Vista previa

Es un solo panel, del segmento elegido, porque cada segmento puede tener otras columnas.

- **La muestra** se elige como hoy: «Ejemplos», por defecto, o «Cartera real», con su selección. Se conserva al cambiar de segmento.
  - **Ejemplos:** las filas sintéticas que caen en ese segmento. Sin segmentar, las mismas de hoy.
  - **Cartera real:** los 5 primeros productos de la selección que caen en ese segmento. Si no hay ninguno, `columnas.previa.sinProductosSegmento`, en lugar de la tabla.
- **La tabla** lleva solo las columnas que salen en el archivo, con su encabezado y, debajo, su etiqueta en texto apagado.
- **Sin la columna «Segmento»:** el título del panel ya lo dice.

## 7. Definición: duplicar y versiones anteriores

### 7.1 «Duplicar»

Un botón `.btn--sm` con `copy` junto a «Nueva definición», con el nombre accesible «Duplicar {nombre}». Solo aparece con una definición guardada abierta.

- **Abre una definición nueva sin guardar** con lo que hay en pantalla, también si se está viendo una versión anterior.
- **No pregunta por los cambios sin guardar:** pasan a la copia. La original queda como estaba guardada, y el aviso lo dice.
- **El nombre** llega como «Copia de {nombre}», recortado a 120 caracteres, con el foco y el texto seleccionado.
- **La plataforma** queda fija: el contenido depende de ella.
- **Un `.notice--info`** dice de dónde sale: `columnas.duplicar.aviso`. Se va al guardar o al descartar.
- **«Descartar cambios»** vuelve a abrir la original.

### 7.2 Una versión guardada con el formato anterior

- **Se ve en segmentos,** cada uno con lo que ese segmento usa hoy.
- **Un `.notice--info`** lo dice, solo si estaba segmentada: `columnas.version.formatoAnterior`.
- **En WhatsMKT,** además, no trae speech, porque se guardaba aparte. El aviso es `columnas.version.sinSpeech`, y reemplaza al anterior.
- Abrirla no cuenta como un cambio.

### 7.3 Cambiar de plataforma antes de guardar

Vale §11.2 del motor. El diálogo dice «lo que escribiste», porque ahora se borra también el speech (`columnas.plataforma.cambiar.*`). Si la plataforma nueva no admite el criterio elegido, la segmentación pasa al Segmento Financiero.

## 8. El pie: problemas y avisos

Todo va encima de «Guardar», en este orden: el resumen de problemas o el aviso del 409, y después los avisos que no bloquean.

### 8.1 Los problemas

- **Cada línea empieza por el segmento,** porque es lo que hay que abrir primero:
  - «9 a 30 días · Speech · {lugar}»;
  - «9 a 30 días · Macro 2 (Vencimiento de la cuota) · {lugar}»;
  - «9 a 30 días · Macro sin usar (Saldo) · {lugar}»;
  - «Columna «número» · {lugar}», sin segmento, porque es igual en todos;
  - sin speech en la plataforma: «9 a 30 días · Columna 3 (Saldo) · {lugar}».
- **Sin segmentar,** no lleva la parte del segmento. **{lugar}** es la pieza y, si es de una función, la función y el parámetro. Falta si el problema es de la columna entera.
- **El lugar es el del contenido que se envió:** si después se edita, la línea no pasa a nombrar otra pieza.
- **«Ir al problema»** elige el segmento, abre la fila solo si el campo está dentro, y le da el foco. En el speech, a su píldora o, si es del texto entero, al editor.
- **Un problema de la columna entera que pone la plataforma** va bajo su nombre, con `.field__error` unido por `aria-describedby`. Sin `aria-invalid`: el nombre está bien escrito.

### 8.2 Los avisos

Un solo `.notice--warning`, debajo de los problemas:

> **Puedes guardar, pero revisa esto**
> - Sin speech: 1 a 8 días y 31 a 60 días. No se podrá crear la campaña si esos segmentos tienen productos. [Ir al speech]
> - 9 a 30 días · Macro 2 (Saldo): el speech la usa y no tiene contenido. Los productos de este segmento quedarán fuera. [Ir a la columna]

- **Sin speech** va en una sola línea, con todos los segmentos que les falta. «Ir al speech» lleva al primero.
- **Una macro sin contenido** lleva una línea por macro y segmento. No avisa si tiene un valor por defecto, ni si el speech no la usa.
- **Cuándo:** al abrir la definición y después de cada cambio, con la misma espera que la vista previa. No espera al guardado: con `?volver=`, la pantalla se va sola al guardar.
- **Una definición nueva** no avisa hasta el primer cambio.
- **«Guardar» no cambia:** ni se desactiva ni pregunta.
- **Si la consulta falla,** no se muestra nada.
- **Accesibilidad:** sin `role="alert"` ni región viva, porque aparece mientras se escribe. «Guardar» lo nombra con `aria-describedby`.

## 9. Ir y volver

- **`?segmento=<clave>`,** junto con `?definicion=`, abre ese segmento y deja su speech a la vista. Una clave que no existe se ignora.
- Lo demás de §12 del motor no cambia: el aviso arriba, `?plataforma=` y la vuelta al guardar.

## 10. Crear campaña de WhatsMKT

Las secciones «Archivo de carga» y «Mensaje» pasan a ser una sola, **«Definición»**. Queda: Base, Definición, Programación, Envío, Nombre en WhatsMKT, Previsualización y «Crear».

### 10.1 Definición

- **El `select`** de definiciones, como hoy, con la de la configuración por defecto.
- **La línea de versión** dice también el modo: «Versión 4 · Por segmento» o «Versión 4 · Global». El modo ya no se elige.
- **Si es por segmento,** la lista de §3.3 en solo lectura: Segmento, Estado, Macros y Sale con. Las filas no se pulsan: el estado va como texto en su tag, y no hay botones.
- **Si es global,** no hay lista. Si le falta el speech, el tag «Sin speech» va junto a la línea de versión.
- **Hint:** `whatsmkt.definicion.hint`.
- **«Editar en Columnas de carga»,** con ir y volver. Al volver, queda elegida la versión guardada.
- **No se repite el texto del speech:** se lee en la previsualización, ya con datos, y completo en Columnas.
- **Se retiran** el modo, los `select` de mensaje, «Editar en la configuración» y la tabla «Columnas de la definición». Las columnas de cada carga se ven en la muestra.

### 10.2 Problemas

- **Un segmento con productos y sin speech** impide crear. La línea del resumen dice «1 a 8 días · No tiene speech. Escríbelo en Columnas de carga.», y su acción es «Escribir el speech», que abre ese segmento (§9). Con una definición global, sin la parte del segmento.
- **Los otros problemas del speech** (largo, emoji, macro que no existe, tope de macros) llevan «Editar en Columnas de carga», también a su segmento.
- **Un segmento sin productos** no da problema, aunque no tenga speech.

### 10.3 Previsualización

- **Cargas unidas:** el hint cambia a `whatsmkt.previa.segmentosUnidos`, porque ahora también cuentan las columnas.
- **La etiqueta de cada encabezado:** si los segmentos de una carga unida la tienen distinta, van las dos con « · » entre ellas: «Nombres · Razón social».
- **El hint de renumeración** ya no sale en campañas nuevas: el número es el mismo en todas partes. Sigue en la ficha y el seguimiento de las creadas antes.

## 11. Configuración de WhatsMKT

- **Los paneles «Segmentos y mensajes», «Mensajes globales» y «Archivo de carga»** pasan a ser uno solo, el primero: **«Definición por defecto»**.
  1. El `select` y «Guardar definición», como hoy.
  2. «Editar en Columnas de carga».
  3. **Los speeches de esa definición,** en solo lectura: un `dl` con el segmento en `dt` y su speech en `dd`. Cada macro va resaltada con su nombre y su insignia, sin ser un botón. Un segmento sin speech dice «Sin speech», en texto apagado. En una definición global hay un solo speech, sin `dt`.
     - Encima, el hint `whatsmkt.configuracion.speeches.hint`.
     - Muestra la definición elegida en el `select`, aunque falte guardarla.
  4. **«Mensajes guardados antes ({n})»,** en un `<details>` cerrado: el nombre, la versión vigente y su texto, sin acciones. Con cero, no se muestra.
- **Los demás paneles** no cambian: WhatsApp de contacto, horarios, nombre, topes y biblioteca. Donde sus textos dicen «mensaje» por el speech, pasan a decir «speech» (§13.3).
- **`?ir=segmento:…` y `?ir=globales`** se ignoran, como cualquier valor que no se reconoce. `?ir=whatsapp` sigue.
- **Se retiran** el editor del mensaje, su diálogo de guardado conjunto y el bloque «Macros de …».

## 12. Generar carga con varios archivos

**Con un solo archivo, la pantalla queda exactamente como hoy.** Lo que sigue vale solo cuando la previsualización trae dos o más.

### 12.1 Vista previa

- **Un `.segmented` «Archivos»** con una opción por archivo: sus segmentos y sus filas, «Preventiva y 1 a 8 días (610)». Las etiquetas son las de `whatsmkt-interfaz.md` §15.1. A 360 px se desplaza dentro de su caja.
- **La tabla de muestra** es la del archivo elegido, con sus columnas. Los problemas de la muestra, también.
- **Las cifras y los avisos de la selección** van encima del `.segmented`: son de todos.
- **Por qué son varios:** un hint bajo el `.segmented`, `generar.archivos.hint`.

### 12.2 Descargar

El botón «Generar y descargar» deja su lugar a una lista con una fila por archivo:

| Qué lleva la fila | Ejemplo |
|---|---|
| Los segmentos | **Preventiva y 1 a 8 días** |
| El nombre, en mono, y las filas | `1_preventiva_1_a_8_….xlsx` · 610 filas |
| Su botón, `.btn--sm` con `download` | «Generar y descargar» |

- **La línea de arriba** resume el total: `generar.archivos.linea`.
- **Un archivo a la vez:** mientras uno se genera, su botón muestra la carga, aparece «Cancelar» en su fila y los demás quedan inactivos.
- **Al terminar,** la fila muestra `circle-check` y «Descargado». El botón sigue activo, por si hace falta otra vez. El foco no se mueve, y el estado anuncia `generar.exito.cuerpo`.
- **Si uno falla,** el error va bajo su fila, y los otros no cambian.
- **Si cambia algo del pedido** (selección, definición, formato, cantidad, fecha), se quitan las marcas de «Descargado»: esos archivos ya no son los de la pantalla.
- **Los nombres** los pone el servidor. Empiezan por el número del archivo y sus segmentos, así que son distintos entre sí.
- **A 360 px,** cada fila se apila, con su botón a todo el ancho.
- **El botón de cada fila** lleva los segmentos en su nombre accesible: «Generar y descargar Preventiva y 1 a 8 días».

### 12.3 Definición

El resumen de la definición dice «Por segmento» o «Sin segmentar» y qué pasa con el producto sin segmento (§13.4).

## 13. Textos (es / en)

`{segmento}`, `{segmentos}` y `{lista}` llevan las etiquetas de Cartera y la enumeración de `Intl.ListFormat`. `{nombreCitado}` y `{expresion}` van con las comillas del idioma. Los códigos son los que fijó T-HI-B15.

### 13.1 Columnas: segmentos, copiar y duplicar

| Clave | es | en |
|---|---|---|
| `columnas.segmentos.title` | Segmentos | Segments |
| `columnas.bloque.titulo` | Speech y columnas | Speech and columns |
| `columnas.bloque.tituloDe` | Speech y columnas de {segmento} | Speech and columns for {segmento} |
| `columnas.columnas.tituloDe` | Columnas de {segmento} | Columns for {segmento} |
| `columnas.previa.tituloDe` | Vista previa de {segmento} | Preview for {segmento} |
| `columnas.segmentacion.hint` (cambia) | Cada segmento tiene sus propias columnas. | Each segment has its own columns. |
| `columnas.segmentacion.hint.speech` | Cada segmento tiene su propio speech y sus propias macros. | Each segment has its own speech and its own macros. |
| `columnas.segmentar.hecho` | Cada segmento empieza con una copia de lo que había. Editando {segmento}. | Each segment starts with a copy of what was there. Editing {segmento}. |
| `columnas.segmentacion.quitar.titulo` | Dejar de segmentar | Stop segmenting |
| `columnas.segmentacion.quitar.cuerpo` | La definición se queda con lo de {segmento}. Lo de los demás segmentos se quita al guardar; las versiones ya guardadas no cambian. Para quedarte con otro, cancela y elígelo en la lista. | The definition keeps what {segmento} has. What the other segments have is removed when you save; saved versions do not change. To keep a different one, cancel and choose it in the list. |
| `columnas.segmentacion.quitar.confirmar` | Dejar de segmentar | Stop segmenting |
| `columnas.segmentacion.fijada` | {plataforma} segmenta por el Segmento Financiero y deja fuera los productos sin segmento. | {plataforma} segments by Financial Segment and leaves out products with no segment. |
| `columnas.segmentacion.politica.usar_por_defecto` (cambia) | Usar un contenido común | Use shared content |
| `columnas.segmentos.sinSegmento` | Producto sin segmento | Product with no segment |
| `columnas.segmentacion.valores.falta` | Agrega al menos un valor del campo. Cada valor es un segmento con sus propias columnas. | Add at least one value of the field. Each value is a segment with its own columns. |
| `columnas.segmentacion.valor.quitar.titulo` | Quitar el valor {nombreCitado} | Remove the value {nombreCitado} |
| `columnas.segmentacion.valor.quitar.cuerpo` | Se quitan también sus columnas. | Its columns are removed too. |
| `columnas.segmentacion.cambiar.cuerpo` (cambia) | Los segmentos de ahora se quitan, con lo que tiene cada uno. Los nuevos empiezan con una copia de {segmento}. | The current segments are removed, with what each one has. The new ones start with a copy of {segmento}. |
| `columnas.segmentacion.cambiar.confirmar` (cambia) | Cambiar la segmentación | Change the segmentation |
| `columnas.segmentos.col.estado` | Estado | Status |
| `columnas.segmentos.col.macros` | Macros | Macros |
| `columnas.segmentos.col.columnas` | Columnas | Columns |
| `columnas.segmentos.col.saleCon` | Sale con | Goes with |
| `columnas.segmentos.estado.completo` | Completo | Complete |
| `columnas.segmentos.estado.sinSpeech` | Sin speech | No speech |
| `columnas.segmentos.saleCon.ninguno` | Ninguno | None |
| `columnas.segmentos.saleCon.hint` | Los segmentos con el mismo speech y las mismas columnas salen en un solo archivo. | Segments with the same speech and the same columns go in a single file. |
| `columnas.segmentos.saleCon.hintSinSpeech` | Los segmentos con las mismas columnas salen en un solo archivo. | Segments with the same columns go in a single file. |
| `columnas.segmentos.resumen.macros` | {n} macros | {n} macros |
| `columnas.segmentos.resumen.macrosUna` | 1 macro | 1 macro |
| `columnas.segmentos.resumen.columnas` | {n} columnas | {n} columns |
| `columnas.segmentos.resumen.columnasUna` | 1 columna | 1 column |
| `columnas.segmentos.resumen.saleCon` | sale con {segmentos} | goes with {segmentos} |
| `columnas.copiar.boton` | Copiar entre segmentos | Copy between segments |
| `columnas.copiar.desde` | Desde | From |
| `columnas.copiar.hacia` | Hacia | To |
| `columnas.copiar.todos` | Todos los demás | All the others |
| `columnas.copiar.reemplaza` | Se reemplaza el speech y las columnas de {segmentos}. | The speech and columns of {segmentos} are replaced. |
| `columnas.copiar.reemplazaSinSpeech` | Se reemplazan las columnas de {segmentos}. | The columns of {segmentos} are replaced. |
| `columnas.copiar.falta` | Elige al menos un segmento de destino. | Choose at least one target segment. |
| `columnas.copiar.confirmar` | Copiar | Copy |
| `columnas.copiar.hecho` | Se copió {desde} a {segmentos}. Falta guardar. | {desde} was copied to {segmentos}. It still has to be saved. |
| `columnas.definicion.duplicar` | Duplicar | Duplicate |
| `columnas.definicion.duplicarDe` | Duplicar {nombreCitado} | Duplicate {nombreCitado} |
| `columnas.duplicar.nombre` | Copia de {nombre} | Copy of {nombre} |
| `columnas.duplicar.aviso` | Es una copia de {nombreCitado}, con lo que había en pantalla. Al guardar se crea una definición nueva; la original no cambia. | This is a copy of {nombreCitado}, with what was on the screen. Saving creates a new definition; the original does not change. |
| `columnas.version.formatoAnterior` | Esta versión se guardó antes de que cada segmento tuviera sus propias columnas. Aquí ves lo que cada segmento usa. Si la guardas, se crea una versión nueva y esta no cambia. | This version was saved before each segment had its own columns. Here you see what each segment uses. If you save it, a new version is created and this one does not change. |
| `columnas.version.sinSpeech` | Esta versión se guardó antes de que el speech se escribiera aquí, así que no lo trae. | This version was saved before the speech was written here, so it does not include it. |
| `columnas.plataforma.cambiar.cuerpo` (cambia) | Se borra lo que escribiste y quedan solo las columnas que fija {plataforma}. El nombre y las opciones de la definición no cambian. | What you wrote is deleted, and only the columns {plataforma} fixes remain. The definition's name and options do not change. |
| `columnas.plataforma.cambiar.cuerpoLibre` (cambia) | Se borra lo que escribiste y queda una columna vacía. El nombre y las opciones de la definición no cambian. | What you wrote is deleted, and one empty column remains. The definition's name and options do not change. |

### 13.2 Columnas: speech, macros y pie

| Clave | es | en |
|---|---|---|
| `columnas.speech.title` | Speech | Speech |
| `columnas.speech.vacio` | Escribe el texto e inserta las variables donde vayan. Cada variable crea su macro. | Write the text and insert the variables where they belong. Each variable creates its macro. |
| `columnas.speech.macros` | {n} / {tope} macros | {n} / {tope} macros |
| `columnas.speech.tope` | {plataforma} admite hasta {tope} macros por speech y este ya usa {n}. Quita una para poder guardar. | {plataforma} allows up to {tope} macros per speech and this one already uses {n}. Remove one to be able to save. |
| `columnas.macro.insignia` | M{n} | M{n} |
| `columnas.macro.nombreAccesible` | {pieza}, macro {n} | {pieza}, macro {n} |
| `columnas.macro.archivo` | En el archivo: {macro}. | In the file: {macro}. |
| `columnas.macro.compuesta` | Esta macro combina texto, otras variables o un valor fijo. Se edita en la lista de columnas. | This macro combines text, other variables or a fixed value. It is edited in the column list. |
| `columnas.macro.sinContenido` | Macro sin contenido | Macro with no content |
| `columnas.macro.sinContenido.panel` | Esta macro no tiene contenido. Se llena en la lista de columnas. | This macro has no content. It is filled in the column list. |
| `columnas.macro.obligatoria` | Marcada como obligatoria. | Marked as required. |
| `columnas.macro.editar` | Editar la macro | Edit the macro |
| `columnas.macro.aviso.nueva` | Se creó la macro {n} con {expresion}. | Macro {n} was created with {expresion}. |
| `columnas.macro.aviso.reusa` | Usa la macro {n}, que ya lleva {expresion}. | It uses macro {n}, which already has {expresion}. |
| `columnas.macro.aviso.separa` | Esta variable pasa a la macro {n}. La macro {otra}, que también usa el speech, no cambia. | This variable now uses macro {n}. Macro {otra}, which the speech also uses, does not change. |
| `columnas.macro.aviso.sinUso` | Quitaste {expresion}. Su macro queda al final de la lista y no sale en el archivo. | You removed {expresion}. Its macro stays at the end of the list and is not in the file. |
| `columnas.col.macro` | Macro | Macro |
| `columnas.macro.sinNumero` | Sin número | No number |
| `columnas.macro.sinUso` | No sale en el archivo | Not in the file |
| `columnas.macro.sinUso.hint` | Una macro sale en el archivo cuando el speech la usa. Para usarla, búscala en «Insertar variable», en «Columnas del archivo». | A macro is in the file when the speech uses it. To use it, look for it in “Insert variable”, under “File columns”. |
| `columnas.macro.repetida` | El speech la usa más de una vez: lo que cambies aquí vale para todas. | The speech uses it more than once: what you change here applies to all of them. |
| `columnas.macro.quitar.titulo` | Quitar la macro {n} | Remove macro {n} |
| `columnas.macro.quitar.cuerpo` | El speech la usa. Si la quitas, también se quita del texto. | The speech uses it. If you remove it, it is also removed from the text. |
| `columnas.plataforma.sinVariantes` | En {plataforma}, esta columna es igual en todos los segmentos: si la cambias aquí, cambia en todos. | In {plataforma}, this column is the same in every segment: if you change it here, it changes in all of them. |
| `columnas.previa.ejemplos` (cambia) | Ejemplos | Examples |
| `columnas.previa.sinProductosSegmento` | Ningún producto de la selección cae en {segmento}. | No product in the selection falls in {segmento}. |
| `columnas.problemas.enSpeech` | Speech | Speech |
| `columnas.problemas.enMacro` | Macro {n} ({nombre}) | Macro {n} ({nombre}) |
| `columnas.problemas.enMacroSinUso` | Macro sin usar ({nombre}) | Unused macro ({nombre}) |
| `columnas.problemas.enFija` | Columna {nombreCitado} | Column {nombreCitado} |
| `columnas.avisos.titulo` | Puedes guardar, pero revisa esto | You can save, but check this |
| `columnas.avisos.sinSpeech` | Sin speech: {segmentos}. No se podrá crear la campaña si esos segmentos tienen productos. | No speech: {segmentos}. The campaign cannot be created if those segments have products. |
| `columnas.avisos.sinSpeechUno` | Sin speech: {segmento}. No se podrá crear la campaña si ese segmento tiene productos. | No speech: {segmento}. The campaign cannot be created if that segment has products. |
| `columnas.avisos.sinSpeechGlobal` | Falta el speech. Sin él no se podrá crear la campaña. | The speech is missing. Without it the campaign cannot be created. |
| `columnas.avisos.macroVacia` | {lugar}: el speech la usa y no tiene contenido. Los productos de este segmento quedarán fuera. | {lugar}: the speech uses it and it has no content. The products in this segment will be left out. |
| `columnas.avisos.macroVaciaGlobal` | {lugar}: el speech la usa y no tiene contenido. Todos los productos quedarán fuera. | {lugar}: the speech uses it and it has no content. All products will be left out. |
| `columnas.avisos.irSpeech` | Ir al speech | Go to the speech |
| `columnas.avisos.irColumna` | Ir a la columna | Go to the column |
| `columnas.codigo.plataforma_columna_fija_varia` | La columna fija «{nombre}» debe llevar el mismo contenido en todos los segmentos. | The fixed column “{nombre}” must have the same content in every segment. |
| `columnas.codigo.bloque_sin_columnas` | No tiene columnas. Agrega al menos una. | It has no columns. Add at least one. |
| `columnas.codigo.plataforma_sin_bloques` | La plataforma de esta definición no admite segmentar las columnas. | This definition's platform does not allow the columns to be segmented. |
| `columnas.codigo.plataforma_sin_speech` | Esta definición no puede llevar speech: solo lo llevan las de una plataforma que lo usa. | This definition cannot have a speech: only those for a platform that uses one can. |
| `columnas.codigo.speech_columna_inexistente` | El speech usa la macro {n}, que no está en su lista de columnas. | The speech uses macro {n}, which is not in its column list. |
| `columnas.codigo.speech_columnas_desordenadas` | Las macros no están numeradas en el orden en que aparecen en el speech. | The macros are not numbered in the order they appear in the speech. |

`{nombre}` es la etiqueta de la columna y, si no tiene, su encabezado. En los avisos, `{lugar}` se arma como en §8.1.

**Los códigos del servidor** (T-HI-B15) viajan en `codigo_contexto`, con `codigo: "definicion_invalida"`:
- cada problema toma su texto de `columnas.codigo.<codigo_contexto>` y, si no lo hay, la frase del servidor (`detalle`);
- un problema del speech llega con `campo: "speech"`;
- el aviso `bloque_sin_speech` usa `columnas.avisos.sinSpeech*`, y `speech_columna_vacia`, `columnas.avisos.macroVacia*`;
- los cuatro últimos de la tabla casi nunca se ven: la pantalla no los provoca, pero la API los puede dar.

### 13.3 WhatsMKT

| Clave | es | en |
|---|---|---|
| `whatsmkt.definicion.title` | Definición | Definition |
| `whatsmkt.definicion.linea` | Versión {n} · {modo} | Version {n} · {modo} |
| `whatsmkt.definicion.hint` | El speech, las macros y los segmentos salen de la definición. Para variar una campaña, duplica la definición en Columnas de carga y elige la copia. | The speech, macros and segments come from the definition. To vary a campaign, duplicate the definition in Load columns and choose the copy. |
| `whatsmkt.previa.escribirSpeech` | Escribir el speech | Write the speech |
| `whatsmkt.previa.segmentosUnidos` (cambia) | Una sola carga para {segmentos}: tienen el mismo speech y las mismas columnas. | A single load for {segmentos}: they have the same speech and the same columns. |
| `whatsmkt.codigo.sin_mensaje` (cambia) | No tiene speech. Escríbelo en Columnas de carga. | It has no speech. Write it in Load columns. |
| `whatsmkt.codigo.macro_inexistente` (cambia) | El speech usa {macro}, pero solo hay {n} macros. | The speech uses {macro}, but there are only {n} macros. |
| `whatsmkt.codigo.mensaje_largo` (cambia) | El speech tiene {largo} caracteres: el máximo es {maximo}. | The speech has {largo} characters: the maximum is {maximo}. |
| `whatsmkt.codigo.demasiadas_macros` (cambia) | El speech usa {n} macros: WhatsMKT admite hasta 5. | The speech uses {n} macros: WhatsMKT allows up to 5. |
| `whatsmkt.codigo.sin_whatsapp` (cambia) | El speech usa [whatsapp] y no hay WhatsApp de contacto configurado. | The speech uses [whatsapp] and no contact WhatsApp is set up. |
| `whatsmkt.configuracion.whatsapp.hint` (cambia) | Número de 9 dígitos que empieza con 9. Donde un speech dice [whatsapp], se escribe https://wa.me/+51 y el número. | A 9-digit number that starts with 9. Where a speech says [whatsapp], https://wa.me/+51 followed by the number is written. |
| `whatsmkt.configuracion.sinWhatsapp` (cambia) | Sin WhatsApp de contacto, los speeches que usan [whatsapp] no se pueden enviar. | Without a contact WhatsApp, the speeches that use [whatsapp] cannot be sent. |
| `whatsmkt.configuracion.tope.mensaje` (cambia) | Largo máximo del speech | Maximum speech length |
| `whatsmkt.configuracion.speeches` | Speeches de {nombreCitado} | Speeches of {nombreCitado} |
| `whatsmkt.configuracion.speeches.hint` | Aquí solo se leen. Se escriben en Columnas de carga, junto a sus macros. | They are read-only here. They are written in Load columns, next to their macros. |
| `whatsmkt.configuracion.anteriores` | Mensajes guardados antes ({n}) | Messages saved before ({n}) |
| `whatsmkt.configuracion.anteriores.hint` | Se conservan como historial. Las campañas nuevas ya no los usan. | They are kept as history. New campaigns no longer use them. |

`{modo}` reusa `whatsmkt.mensaje.modo.segmento` y `whatsmkt.mensaje.modo.global`.

### 13.4 Generar carga

| Clave | es | en |
|---|---|---|
| `generar.archivos` | Archivos | Files |
| `generar.archivos.opcion` | {segmentos} ({filas}) | {segmentos} ({filas}) |
| `generar.archivos.hint` | Salen {n} archivos porque los segmentos no tienen todos las mismas columnas. | There are {n} files because not all segments have the same columns. |
| `generar.archivos.hint.speech` | Salen {n} archivos porque los segmentos no tienen todos el mismo speech y las mismas columnas. | There are {n} files because not all segments have the same speech and the same columns. |
| `generar.archivos.linea` | {n} archivos en {formato}, con {filas} filas en total, con la versión {version} de “{nombre}”, para enviar el {fecha}. | {n} files in {formato}, with {filas} rows in total, with version {version} of “{nombre}”, to be sent on {fecha}. |
| `generar.archivos.filas` | {n} filas | {n} rows |
| `generar.archivos.filasUna` | 1 fila | 1 row |
| `generar.archivos.generarDe` | Generar y descargar {segmentos} | Generate and download {segmentos} |
| `generar.archivos.descargado` | Descargado | Downloaded |
| `generar.definicion.segmentacion.ninguna` (cambia) | Sin segmentar | Not segmented |
| `generar.definicion.segmentacion.excluir` (cambia) | Por segmento: los productos sin segmento quedan fuera | By segment: products with no segment are left out |
| `generar.definicion.segmentacion.defecto` (cambia) | Por segmento: los productos sin segmento usan un contenido común | By segment: products with no segment use shared content |
| `generar.codigo.archivo_no_elegido` | Esta definición da varios archivos. Elige cuál quieres descargar. | This definition produces several files. Choose which one to download. |
| `generar.codigo.archivo_inexistente` | Ese archivo ya no sale con esta selección. Revisa la vista previa y vuelve a descargar. | That file is no longer produced with this selection. Check the preview and download again. |

- **`archivo_no_elegido`** es el error de una petición que no dice cuál de varios archivos quiere. La pantalla no lo provoca: siempre lo dice.
- **`archivo_inexistente`** es para cuando los datos cambian entre la vista previa y la descarga: el archivo ya no está, o se quedó sin filas. La pantalla vuelve a pedir la vista previa sola.

### 13.5 Se retiran

Cuando ninguna pantalla las use, con la confirmación de quien haga el corte:
- **T-HI-F36:** `columnas.variar*`, `columnas.variantes.*`, `columnas.segmentacion.tabla`, `columnas.segmentacion.col.*` y `columnas.segmentacion.valorEnUso`. Las claves `variantes.*` se quedan: las usa MOWA MES.
- **T-WM-F18:** las del editor del mensaje en la configuración, `whatsmkt.aviso.*`, `whatsmkt.macro.*`, `whatsmkt.guardado.*`, `whatsmkt.uso.*`, las de los `select` de mensaje de la campaña, `whatsmkt.codigo.mensaje_deshabilitado` y `whatsmkt.codigo.macro_en_uso_*`.
- **Se quedan:** `whatsmkt.macros.renumeradas`, para las campañas anteriores, y los dos textos del modo.

## 14. Accesibilidad

- **La lista de segmentos** es una tabla con un botón por fila y `aria-pressed`. A 360 px se apila sin perder el nombre de cada dato para el lector.
- **Los paneles 3 y 4** llevan `aria-labelledby` con su título, que nombra el segmento.
- **Los cambios que el analista no ve en su foco** se anuncian en una sola región `role="status"`: elegir segmento, copiar y encender la segmentación. El orden de las macros no se anuncia.
- **Diálogos:** el foco empieza en el primer control y, en los que quitan algo, en «Cancelar». Al cerrar, vuelve al control que los abrió.
- **El estado nunca depende solo del color:** cada tag lleva su texto.
- **axe** en claro y oscuro, a 1280 y a 360, en cada estado de §15.

## 15. Pruebas y capturas

Siempre con API falsa o `auto_cusco_test`, y con datos sintéticos.

**Lo que no puede fallar:**
- cambiar, agregar o quitar una macro en un segmento no cambia nada en otro;
- `número` cambia en todos a la vez;
- el número de cada macro es el mismo en la píldora, la lista, la vista previa y el texto que se guarda, también después de mover una píldora;
- una macro sin uso no muestra número en ningún lugar, tampoco dentro de su encabezado;
- encender y apagar la segmentación sin tocar nada deja la definición como estaba y sin cambios por guardar;
- cancelar el apagado conserva lo de todos los segmentos;
- cambiar una función en una píldora repetida cambia solo esa; cambiarla en la fila cambia todas;
- «Copiar» solo ofrece segmentos de la misma definición;
- «Duplicar» con cambios sin guardar los lleva a la copia y no toca la original;
- «Ir al problema» llega al campo desde otro segmento;
- «Generar carga» con un solo archivo se ve igual que antes.

**Capturas de T-HI-F36,** en claro a 1280 en es, salvo que se diga otra cosa:
1. WhatsMKT sin segmentar, con speech y macros. También a 360.
2. Segmentada, con un segmento de cada estado y dos que salen juntos. También en en, en oscuro y a 360.
3. Una macro sin uso, al final de la lista. También a 360.
4. El panel de una píldora con funciones y el de una compuesta.
5. El aviso de una macro separada y el del tope.
6. «Copiar entre segmentos», con dos destinos. También en en y a 360.
7. El diálogo de dejar de segmentar.
8. «Quitar la macro».
9. Una definición recién duplicada.
10. El pie con un problema de un segmento y los dos avisos. También en en y a 360.
11. `número` abierta, con su hint.
12. Una definición sin plataforma, segmentada por un campo, y la misma sin valores.
13. Una versión con el formato anterior.

**Capturas de T-WM-F18:**
1. «Definición» por segmento, con uno sin speech, y global. La primera, también a 360.
2. El resumen con «Escribir el speech». También en en.
3. La muestra de una carga unida con dos etiquetas en una columna.
4. La configuración con los speeches y los mensajes de antes abiertos. También a 360.

**Capturas de T-HI-F37:**
1. La vista previa con tres archivos. También a 360.
2. La lista de descarga con uno descargado, uno en curso y uno con error. También en en y a 360.
3. Un solo archivo, para comparar con hoy.

# Diseño: cada speech con sus propias macros

Estado: **aprobado por el dueño** (2026-12-22), con los ajustes de la sección 14. Reemplaza el enfoque de T-HI-F34, que no aprobó.

## 1. Qué se quiere y por qué

En la gestión regular, cada segmento tiene su speech: Preventiva uno, 1 a 8 otro, y así. Cada speech necesita sus propios datos, así que define sus propias macros. Hoy todos comparten una sola lista de macros, y una macro que solo usa un segmento deja huecos y ruido en la numeración de los demás.

En palabras del dueño:

- «En cada caso de segmentación se podría definir sus propias macros.»
- «Una campaña puede tener varios speech donde cada speech tiene sus macros (esto es así para WhatsMKT, pero debe poder soportarse para todos), es decir, debe poder ser reutilizable sin perjudicar la funcionalidad que ya se tiene.»
- El lote sigue juntando «todos aquellos que tengan la misma estructura de columnas y speech».
- La segmentación se puede deshabilitar y armar todo de forma global. En ese caso las macros se muestran de entrada.
- Una campaña especial suele ser global, pero también puede ir por segmento.

## 2. Objetivos, límites y lo que sería un fracaso

**Objetivos**

1. Definir en Columnas de carga, para cada segmento, su speech y sus macros, con numeración propia desde 1.
2. Deshabilitar la segmentación y tener un solo speech con sus macros.
3. Crear cualquier campaña, regular o especial, global o por segmento.
4. Juntar en una carga los segmentos con el mismo speech y la misma estructura de columnas.
5. Que la pieza sea común: una plataforma nueva la usa registrando sus reglas, sin tocar el núcleo.

**Fuera de alcance**

- Cambiar MOWA MES. Ya tiene un speech por segmento, sus variables van dentro del texto y su archivo tiene tres columnas fijas, así que no necesita macros.
- Los módulos de VoIP y correo, que todavía no existen. La pieza queda lista para ellos.
- Editar los rangos del Segmento Financiero, o tener adjuntos distintos por segmento.
- El módulo de campañas especiales (Descuentazo, Wayki y las que se sumen), con sus propias sábanas, que el dueño pidió el 2026-12-22. Es un proyecto aparte, con su propio diseño, y usará esta pieza.

**Sería un fracaso si**

- La gestión regular de hoy sacara un archivo o un speech distinto después del cambio.
- Hubiera dos lugares para editar el mismo speech.
- El número de una macro en la pantalla no fuera el del archivo.
- Se perdiera una versión, un mensaje o una campaña ya guardados.

## 3. Cómo funciona hoy

- Una definición guardada tiene una lista de columnas. Con la segmentación activa, el contenido de cada columna puede variar por segmento, pero la lista es la misma para todos (RF-50).
- Los speeches de WhatsMKT se guardan aparte, como textos versionados, y se editan en la configuración. Cada `[$MACROn$]` es una posición en la lista de la definición por defecto.
- Al crear la campaña se eligen la definición, el modo (global o por segmento) y el mensaje de cada segmento.
- El archivo lleva solo las macros que usa el speech, numeradas por orden de aparición (RF-WM-53). Los segmentos con el mismo texto salen juntos (RF-WM-54).
- «Generar carga» usa el mismo generador y saca un solo archivo.
- En las bases de trabajo y de revisión no hay ninguna definición con contenido distinto por segmento ni ningún mensaje global. Hay 6 mensajes de segmento en cada una.

## 4. Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **A. Una lista por segmento dentro de la definición (elegido)** | Todo está en Columnas. Cambiar un segmento no toca a otro | Un cambio común se repite por segmento; lo alivia «Copiar» |
| B. Una definición separada por segmento | Menor costo | Seis definiciones que mantener, y la segmentación queda fuera de Columnas |
| C. Una lista con casillas de segmento | Un cambio común se hace una vez | Una macro tendría un número distinto en cada segmento |

El dueño describió la A («en la sección de columnas, aparezca la posibilidad de segmentación») y la confirmó al aprobar este diseño.

Para el speech se consideró dejarlo aparte, como hoy, o guardarlo con sus macros. Va **con sus macros**, por la descripción del dueño: «preventiva tiene un speech, donde aquí se definen unas macros».

## 5. El modelo

Una **definición** contiene uno o varios **bloques**. Un bloque es un speech, si la plataforma lo lleva, con su lista de columnas.

- **Sin segmentación:** un solo bloque, el global.
- **Con segmentación:** un bloque por segmento.

```
Definición «Gestión regular» (WhatsMKT, por segmento)
├─ Preventiva   speech A   número · macro 1 nombres · macro 2 vencimiento
├─ 1 a 8        speech B   número · macro 1 nombres · macro 2 vencimiento
└─ 9 a 30       speech C   número · macro 1 nombres · macro 2 vencimiento · macro 3 cuota

Definición «Campaña especial» (WhatsMKT, global)
└─ Global       speech D   número · macro 1 nombres
```

**Reglas del modelo**

1. El speech y sus columnas se guardan juntos, en la misma versión de la definición. Una versión usada no se modifica (RF-51).
2. Una versión guardada con el formato actual se lee y se genera igual que hoy. Al editarla en Columnas se ve en bloques, y al guardar se crea una versión nueva en bloques. Así hay un solo constructor.
3. Una columna que la plataforma fija igual para todos, como `número`, tiene un solo contenido para toda la definición. Editarla en un segmento la cambia en todos. El servidor rechaza una definición donde difiera.
4. Los límites actuales (número de columnas, tope de 5 macros por speech) se aplican a cada bloque.
5. La política para un producto sin segmento no cambia: excluirlo, o usar el bloque común. El bloque común solo existe y se muestra si se elige esa política. WhatsMKT siempre excluye.
6. Si el criterio es un campo de la cartera, hay un bloque por cada valor agregado. Un valor sin bloque sigue la política del punto 5. WhatsMKT no usa este criterio: se segmenta solo por los 6 rangos del Segmento Financiero (RF-WM-20), y es una regla de su plataforma.
7. Cada segmento usa solo su bloque: ya no toma contenido «Por defecto» de otro.
   - Un bloque sin columnas no se guarda, y el problema nombra el segmento.
   - Un bloque sin speech se guarda con un aviso. Solo impide crear la campaña si ese segmento tiene productos, como hoy.

**Qué declara una plataforma.** A sus reglas (RF-72) se suma si lleva speech fuera del archivo, con qué marcador nombra una columna (`[$MACRO{n}$]` en WhatsMKT) y qué contexto de texto lo valida. Una definición sin plataforma no lleva speech, solo columnas.

## 6. Macros y numeración (plataformas con speech)

1. Al insertar una variable en el speech de un segmento, se crea su macro en la lista de ese segmento. Si ese segmento ya tiene una con el mismo contenido, se usa esa.
2. Las macros se numeran por orden de aparición en su speech, como ya sale el archivo (decisión del dueño, 2026-12-15). El número es el mismo en la pantalla, en el speech y en el archivo.
3. Una macro que el speech no usa va al final de la lista, con la nota de que no sale en el archivo.
4. La píldora del speech queda unida a su macro, no a su número. Si cambia el orden, el número se actualiza solo.
   - Al cambiar la función de una píldora, cambia su macro. Si otra píldora del mismo speech usa esa macro, se crea una nueva para la que se cambió, y la otra queda igual.
   - Reemplaza la regla de crear siempre una columna nueva (RF-WM-49, 2026-11-04), que existía porque varios mensajes compartían las columnas.
5. Quitar una macro que el speech usa pide confirmación y quita también su píldora.
6. Si una macro que el speech usa no tiene contenido ni valor por defecto, se avisa sin bloquear (RF-WM-57).

Con esto se retira el bloqueo de «macro en uso» (RF-WM-56): el speech y sus macros se editan juntos.

## 7. La pantalla Columnas de carga

```
[x] Segmentar las columnas

 SEGMENTO        SPEECH          MACROS   SALE CON
 Preventiva      Completo        2        —
 1 a 8           Completo        2        —
 9 a 30          Completo        3        31 a 60, 61 a 90, 91 a 120
 …

 ── 9 a 30 ───────────                                        [Copiar…]
 Speech    Hola ⟨1 Nombres⟩ … tu cuota es ⟨3 Cuota⟩ …      [+ Insertar variable]
 Columnas  número · macro 1 Nombres · macro 2 Vencimiento · macro 3 Cuota
 Vista previa de este segmento
```

1. **Segmentación apagada:** el speech y las macros se ven de entrada.
2. **Segmentación encendida:** se ve la lista de segmentos, y al elegir uno se abre lo suyo. La columna «Sale con» dice con qué segmentos se junta.
3. **Al encenderla,** cada segmento empieza con una copia del speech y las macros globales.
4. **Al apagarla,** el bloque global empieza con una copia del segmento abierto. Un diálogo avisa que lo de los demás segmentos no pasa a la versión nueva. Cancelar deja todo igual, y las versiones anteriores lo conservan.
5. **«Copiar»** pide un origen y uno o varios destinos, y lleva el speech y las columnas completos. Solo ofrece los segmentos de esa misma definición, nunca los de otra. Antes de copiar avisa qué se reemplaza.
6. **«Duplicar definición»** crea una nueva a partir de otra: las definiciones sirven de plantilla, por ejemplo para armar una campaña especial desde la regular. Hoy no existe.
7. **Un problema** dice el segmento, la columna y el lugar. «Ir al problema» abre ese segmento y enfoca el campo.
8. Sin plataforma, la pantalla es la misma sin la parte del speech.

leader_designer fija la regla de interfaz y los textos es/en antes de programar la pantalla.

## 8. Crear la campaña y armar el lote

1. En «Crear campaña» se elige la definición, y de ella salen el modo, los speeches y las macros. Ya no se elige el modo ni el mensaje de cada segmento por separado.
2. Dos segmentos salen en una sola carga si tienen el mismo speech, carácter por carácter, y la misma estructura.
   - **Misma estructura:** las mismas columnas, en el mismo orden, con el mismo encabezado, tipo, formato y celda de texto.
   - Solo cuentan las columnas que salen en el archivo. Una macro que el speech no usa no separa dos segmentos.
3. Si comparten speech y estructura, pero una macro lleva un dato distinto en cada uno, también salen juntos: cada fila lleva el dato que define su segmento.
4. No cambian las exclusiones, los supervisores en la primera carga, el nombre, los adjuntos, la ficha ni la conciliación.
5. Una campaña ya creada conserva su archivo, su speech y su ficha.

## 9. «Generar carga» y las demás plataformas

1. Una definición segmentada saca un archivo por cada estructura distinta, con la regla de 8.2. Si la definición lleva speech, también se separa por speech, así que da los mismos archivos que su campaña, sin crearla.
2. Si todos los segmentos comparten estructura, sale un solo archivo, como hoy.
3. Si hay más de uno, cada archivo va en su propia fila, con sus segmentos y su descarga, como ya lo hacen la ficha de WhatsMKT y la de MOWA MES. No se arma un `.zip`. La previsualización los muestra por separado.

## 10. El paso de lo que ya existe

1. **Cada definición de WhatsMKT** recibe una versión nueva con un bloque por segmento: el speech que ese segmento tiene hoy en la configuración y solo las macros que usa, ya numeradas como en el archivo de hoy. La versión anterior queda intacta.
2. **Las definiciones de otras plataformas o sin plataforma** no se tocan.
3. **Los mensajes guardados** no se borran. Quedan como historial de solo lectura.
4. **La configuración de WhatsMKT** muestra los speeches de la definición por defecto, con un enlace a Columnas. Deja de editarlos, para que haya un solo lugar.
5. Si un speech usa una macro que esa definición no tiene, el segmento queda sin speech, y la campaña lo avisa y lleva a Columnas. Hoy esa campaña ya se rechaza (RF-WM-25).
6. **La migración** tiene vuelta atrás. En `auto_cusco` se corre solo con el OK del dueño y un respaldo previo.

## 11. Requerimientos que cambian al aprobarse

| Requerimiento | Cambio |
|---|---|
| RF-50 | La segmentación da una lista de columnas por segmento, no solo un contenido. Se retira que un segmento sin contenido propio use el de «Por defecto» (2026-12-22) |
| RF-72 | La plataforma declara si lleva speech, su marcador y su contexto |
| RF-09 y RF-54 | «Generar carga» puede dar un archivo por estructura distinta |
| RF-WM-04, 18, 19, 20 y 22 | El speech vive en la definición, y la campaña lo toma de ella |
| RF-WM-23 y 54 | El lote junta por speech y estructura |
| RF-WM-45 a 50 y 52 | El speech se escribe en Columnas, y sus variables crean macros en su segmento |
| RF-WM-56 | Se retira |
| RF-WM-57 | El aviso mira el speech y las macros de su propio segmento |

## 12. Cómo se comprueba

1. **Igualdad con lo de hoy:** con la misma cartera sintética, la campaña regular creada con la definición migrada da los mismos archivos, celda por celda, y los mismos speeches que antes del cambio. Es la prueba que permite avanzar.
   - Única excepción: dos speeches que solo se diferencian en el número de una macro hoy salen separados, y numerados desde 1 quedan iguales y salen juntos.
2. Cambiar, agregar o quitar una macro de un segmento no cambia nada de otro.
3. El número de cada macro coincide en la pantalla, en el speech y en el archivo.
4. El lote junta y separa bien: mismo speech con distinta estructura, distinto speech con la misma estructura, y ambos iguales con un dato distinto.
5. Una campaña especial se crea global y por segmento.
6. MOWA MES, las versiones con el formato anterior y «Generar carga» con definiciones sin segmentar dan lo mismo que hoy.
7. La migración va y vuelve sin perder versiones.
8. Una plataforma de prueba registrada solo en los tests usa speech y bloques sin cambiar el núcleo.

## 13. Orden de trabajo

| Corte | Qué trae | Módulo |
|---|---|---|
| T-HI-B15 | El modelo: bloques en la definición, validación, y generación por estructura | herramientas |
| T-WM-B19 | El speech con sus macros en el servidor, la campaña desde la definición y la migración | whatsmkt |
| T-HI-F36 | Columnas de carga: segmentos, speech, macros, «Copiar» y «Duplicar definición» | herramientas |
| T-WM-F18 | «Crear campaña» y configuración de WhatsMKT | whatsmkt |
| T-HI-F37 | «Generar carga» con un archivo por estructura | herramientas |

T-HI-B15 puede entrar solo a `main`, porque no cambia nada de lo que hoy se guarda o se genera. T-WM-B19, T-HI-F36 y T-WM-F18 entran juntos, para que nunca haya dos lugares donde editar el speech. Cada corte con pantalla se levanta para que el dueño lo revise.

**Lo construido en T-HI-F34** no se fusiona. Se reutiliza lo que sirve: en T-HI-B15, la columna fija que no varía; en T-HI-F36, la casilla única, «Agregar columna» y el resumen con «Ir al problema». El selector de segmento dentro de cada columna se retira.

## 14. Decisiones que el dueño confirmó (2026-12-22)

1. Los speeches se editan solo en Columnas (10.4).
2. La campaña toma el modo y los speeches de la definición (8.1). Las definiciones funcionan como plantillas, y se duplican para variar una campaña (7.6).
3. Las macros se ordenan solas por su aparición en el speech (6.2), así que no se mueven a mano.
4. Un segmento empieza con una copia de lo global y queda independiente (5.7 y 7.3). Para repetir una estructura hay un botón con origen y destino, solo entre los segmentos de esa definición (7.5).
5. Dos segmentos salen juntos si su speech y sus columnas son iguales (8.2 y 8.3).
6. Para exportar varios archivos se usa lo que ya existe en las campañas, sin `.zip` (9.3).
7. Al cambiar la función de una píldora cambia su macro (6.4). Reemplaza la decisión del 2026-11-04.

## 15. Lo que queda para quien lo construya

- La forma exacta del JSON de los bloques, y los nombres de los códigos de error nuevos.
- Cómo registra una campaña nueva el origen de su speech, sin romper las columnas que usan las anteriores.
- El reparto de componentes de la pantalla y los textos, dentro de la regla de leader_designer.

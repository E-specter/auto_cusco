# T-UX-1 · Propuesta de experiencia y estructura de las pantallas

Responsable: leader_designer. Fecha: 2026-12-16. Se implementa en la entrega de pulido, del 26 al 30 de diciembre, salvo lo marcado **[antes del 26]**.

**Cómo se hizo.**
- **Código:** se leyeron el código y las reglas de `feat-hi-f22-wm-f5b` (`4cccd45`, el PR #30).
- **En vivo:** se recorrieron todas las pantallas en la instancia sintética de leader_architec, sobre `auto_cusco_test` y con dos sábanas sintéticas, a 1280 y a 360 px, en claro y en es.
- **Rutas:** las de código son relativas a `frontend/src/`.
- **Qué no es:** esta propuesta no es una regla vinculante. Lo que se apruebe pasa a los `docs/*-interfaz.md` antes de programarse (§6).

**Prioridad.**
- **Alta:** confunde o frena la tarea diaria, o puede producir un resultado equivocado.
- **Media:** fricción.
- **Baja:** pulido.

Cada hallazgo tiene un id, para citarlo en los cortes. Los prefijos son:

| Prefijo | Pantalla |
|---|---|
| NA | navegación |
| PO | portada |
| CG | Cargas |
| CA | Cartera |
| GC | Generar carga |
| CO | Columnas de carga |
| SU | Supervisores |
| CL | Calendario laboral |
| MC, MS, MK | MOWA MES: campaña, seguimiento y configuración |
| WC, WS, WK | WhatsMKT: campaña, seguimiento y configuración |

---

## 1. Resumen

El problema de fondo no está en una sola pantalla. Hay cuatro causas que se repiten:

1. **El flujo diario no se encadena.** Cargas, Cartera y Generar carga están en orden en la barra, pero cada pantalla termina en un callejón. Ninguna lleva a la siguiente. Una selección que no se guardó no llega a ninguna parte, y nada lo advierte. Lo más grave: Generar carga sin una selección guardada genera con toda la cartera del día, sin aviso (GC-1).
2. **Los nombres chocan.** «Cargas» es lo que entra, «Generar carga» es lo que sale, y en WhatsMKT una «carga» es cada archivo de una campaña. «Herramientas» es una sección de la barra y también un grupo de opciones de MES. «Plataforma» y «Por defecto» significan varias cosas en una misma pantalla. Cuando una pantalla necesita explicar su propio nombre (`generar.intro`), el nombre es el problema.
3. **Los canales divergieron.** MOWA MES y WhatsMKT comparten la navegación, pero cambian por dentro:
   - el orden de los paneles;
   - dónde sale el error;
   - qué hace el detalle del seguimiento;
   - la escala de subtítulos;
   - las claves de texto, que WhatsMKT toma prestadas de MOWA.

   Konnexia (VoIP) llega pronto. Sin un patrón común, sería un tercer orden distinto.
4. **Lo que se configura, la tarea principal y el estado se esconden.**
   - En Columnas, la tarea principal se abre con un icono sin texto.
   - «Guardar» queda al fondo de páginas de 2 a 6 pantallas.
   - Los estados iniciales normales se pintan como error, en rojo.
   - Los requisitos previos de una campaña (supervisores, mensaje y definición) se descubren al final o en otra pantalla.

### 1.1 Lo de prioridad alta

| Id | Pantalla | Qué | Antes del 26 |
|---|---|---|---|
| GC-1 | Generar carga | Sin selección guardada, se genera con toda la cartera del día, sin aviso | **Sí** |
| CA-1 | Cartera | Nada dice que hay que guardar para usar la selección, ni lleva al paso siguiente | **Sí**, con GC-1 |
| D-1 | Todo | «Cargas» y «Generar carga»: nombres casi iguales para lo contrario | La decisión, **sí** |
| CO-1 | Columnas | El contenido de una columna, que es la tarea principal, se abre con un chevrón sin texto | **Sí** |
| MC-1 | Campaña MOWA MES | Un solo panel «Plataforma» con ocho grupos sin relación | No |
| MC-2 | Campaña MOWA MES | «Herramientas» nombra las opciones de MES y también una sección de la barra | **Sí**, solo texto |
| MC-8 | Campaña MOWA MES | El estado inicial es un error rojo con jerga («el selector compacto…») | **Sí**, solo texto y clase |
| MS-1 | Seguimiento MOWA MES | No guarda los datos del formulario de MES: si se cierra la pestaña, se pierden | **Sí**, si la API ya los trae |
| WK-1 | Configuración WhatsMKT | El mensaje pide una definición que está «más abajo»: el orden contradice la dependencia | No |
| D-2 | MOWA MES y WhatsMKT | Dos «WhatsApp de contacto» con el mismo nombre, y un tercero por campaña | La decisión, **sí** |

---

## 2. Decisiones del dueño

Cada una con opciones y una recomendación. Las demás decisiones de interfaz las tomo yo en esta propuesta.

**D-1. El nombre de la pantalla de entrada.** Hoy se llama «Cargas».

| Opción | Pros | Contras | Costo | Riesgo |
|---|---|---|---|---|
| A. «Sábanas» (**recomendada**) | Es la palabra que ya usa el equipo. Desambigua «Generar carga» y las «cargas» de WhatsMKT sin tocarlas. | Cambia la barra, el `h1`, la portada y unos 10 textos | 1 corte chico de textos más espejos i18n | Bajo: la ruta `/cargas` puede quedar como está |
| B. «Cargas de sábanas» | Conserva la palabra conocida | Largo en la barra, y a 360 rompe la fila | Igual que A | Bajo |
| C. Dejarlo así | Sin costo | La confusión sigue, y crece con Reportes y el Buscador | 0 | Medio |

Si se elige A, «Generar carga» se queda: con «Sábanas» al lado, se entiende.

**D-2. El WhatsApp de contacto.** Hoy hay uno en la configuración de MOWA MES, otro en la de WhatsMKT y otro por campaña de MOWA.

| Opción | Pros | Contras | Costo | Riesgo |
|---|---|---|---|---|
| A. Uno compartido por todos los canales, en Herramientas, con excepción por campaña (**recomendada si el número es el mismo**) | Un solo lugar, y Konnexia lo hereda | Necesita un corte de backend | Medio | Bajo |
| B. Uno por canal | Sin backend | Hay que nombrarlos distinto («WhatsApp de contacto de MOWA MES»), y el usuario actualiza dos | Bajo, solo textos | Medio: quedan desfasados |

Antes de decidir hay que confirmar si hoy guardan valores separados (DU-WM-11 sigue provisional).

**D-3. Generar con «toda la cartera».** Va con GC-1.

| Opción | Pros | Contras |
|---|---|---|
| A. Permitirlo, nombrado como «Toda la cartera del día (sin filtros)» y repetido en la línea del botón (**recomendada**) | Sirve para cargas de prueba y conserva lo que ya funciona | Un clic distraído sigue siendo posible, aunque ya no a ciegas |
| B. Pedir confirmación cuando no hay selección | Más seguro | Un paso más en un caso legítimo |
| C. Prohibirlo: siempre exige una selección guardada | Lo más seguro | Rompe el uso de prueba |

**D-4. Dónde vive «Campos adicionales».** Hoy está junto a «Subir sábana».
- **A, recomendada:** queda en Sábanas, como enlace secundario. Nace en el mapeo, y por eso `campos-adicionales-interfaz.md` lo puso ahí.
- **B:** se mueve a Herramientas.

---

## 3. Antes del 26

Son cambios chicos que quitan un riesgo o una confusión diaria. Conviene hacerlos ya, en un corte de herramientas o del núcleo, sin esperar al pulido:

1. **GC-1 y CA-1, que van juntos:**
   - en modo compacto, la opción vacía del selector dice «Toda la cartera del día (sin filtros)» y no «Nueva, sin guardar»;
   - la línea del botón nombra la selección;
   - Generar carga lee `?seleccion=` y suma «Editar en Cartera» con `?volver=`;
   - Cartera muestra, después de guardar, «Usar esta selección en: Generar carga · MOWA MES · WhatsMKT».
2. **CO-1:** el resumen de «Contenido» pasa a ser un botón que abre la fila, y «Editar» lleva texto visible.
3. **Textos:**
   - MC-2: «Herramientas» → «Opciones de MES»;
   - MC-8: el estado inicial pasa a `notice--info`, sin «selector compacto»;
   - CG-10: «1 filas» → plural correcto;
   - CG-6: «3v» → número más nombre accesible «3 versiones»;
   - GC-4: `aria-label="Generar"` traducido.

   Son claves es y en, así que corren los espejos i18n del backend.
4. **MS-1:** los datos del formulario de MES en el detalle del seguimiento, solo si la API ya los guarda con la campaña. Si no, va a backend y pasa al pulido.
5. **Decisiones D-1 y D-2.** Los textos del pulido dependen de ellas.

---

## 4. Piezas comunes

Las especifico yo en `interfaz-comun.md` y las implementa dev_frontend_herramientas. Cada pantalla de §5 cita la pieza que usa.

- **C-1. Encabezado de página (`page__head`) en todas.** Lleva `h1`, una línea de qué se hace ahí y, en los canales, la etiqueta «Canales · X». Hoy Cargas no tiene título: su `h1` es «Fechas de corte».
- **C-2. Pie de guardado fijo.**
  - Cuando hay cambios sin guardar, «Guardar», «Descartar», el estado y el hint («Al guardar se crea la versión N») quedan pegados al pie (`position: sticky`). Sin cambios, el pie queda en su lugar.
  - Se usa en Columnas, Supervisores, la configuración de MOWA MES y la de WhatsMKT.
  - En las configuraciones con varios paneles, cada panel conserva su «Guardar», y el pie fijo es el del panel que tiene cambios.
- **C-3. Barra de acción fija.** En pantallas cuyo resultado o acción queda lejos de lo que se edita, una barra al pie lleva la línea del resultado y la acción primaria:
  - Generar carga: la línea más «Generar y descargar»;
  - Cartera, bajo 64rem: «{n} cumplen · {m} van»;
  - campañas: el motivo más «Crear campaña».

  Clase `.acciones--fijas`.
- **C-4. Estados iniciales neutros.**
  - Lo que aún falta elegir es `notice--info` o un estado vacío con su acción, nunca `notice--danger`.
  - El rojo queda para lo que falló o bloquea por un error.
  - Hoy van en rojo: la campaña de MOWA MES y la de WhatsMKT sin selección, y Supervisores vacío.
- **C-5. Requisitos de una campaña («Antes de crear»).**
  - En el panel Base de cada campaña va una lista corta, con el estado de cada requisito y su enlace con vuelta: selección guardada con cantidad, supervisores, mensaje o speech habilitado, y definición (WhatsMKT).
  - Hoy el usuario descubre en Supervisores, con un aviso rojo, que «sin supervisores no se puede crear ninguna campaña». La campaña no lo dice.
- **C-6. Índice de anclas en las configuraciones largas.** Una lista de enlaces a cada panel, bajo los avisos. La configuración de WhatsMKT mide 4100 px a 1280 y 5800 a 360, y la de MOWA MES 1900 y 3100.
- **C-7. `SelectorSeleccion` en modo compacto:**
  - la opción vacía dice «Toda la cartera del día (sin filtros)»;
  - una línea resume lo que trae la selección («3 filtros · primeros 500 por días de atraso»);
  - el enlace «Editar en Cartera» pasa a ser del componente (hoy lo repiten MOWA MES y WhatsMKT con claves propias).
- **C-8. `lib/volver.ts`:** la lista de destinos suma `/generar-carga`. Toda ida a otra pantalla lleva `?volver=` y muestra `AvisoVolver` al llegar, también la ida de la campaña de MOWA MES a su configuración, que hoy no vuelve.
- **C-9. `SinConexion.astro`.** El bloque «sin API» está copiado en tres páginas y pasa a un componente.
- **C-10. Textos comunes fuera de un módulo.**
  - Las claves `mowaMes.*` que usan Supervisores y WhatsMKT (descartar, quitar, vistas, confirmar, elegir archivo) pasan a `common.*` o `canal.*`.
  - Las comillas de los nombres citados en es pasan de “…” a «…», con `format.ts`.
- **C-11. Patrón común de un canal.** Se escribe como una sección nueva de `interfaz-comun.md` (§5.10), y cada `*-interfaz.md` de canal cita el patrón y agrega solo lo propio.
- **C-12. Una sola escala de subtítulos y grupos en los canales.** `.mm-subtitulo` (base, 800) y `.wm-subtitulo` (sm, 600) se ven distintos para el mismo nivel. Pasan a `.canal-subtitulo`, `.canal-grupo` y `.canal-form__foot` en `ui.css`, con la escala de MOWA MES.

---

## 5. Por pantalla

### 5.1 Navegación

Hoy, de izquierda a derecha, y sin nombres de sección visibles:

`Cargas · Cartera · Generar carga | MOWA MES ▾ · WhatsMKT ▾ | Columnas de carga · Supervisores · Calendario laboral`

**Qué confunde:**
- **NA-1, media.** La tercera sección no tiene nombre visible. Columnas, Supervisores y Calendario parecen pasos del día. (`lib/navegacion.ts:126-138`; `interfaz-comun.md` §1.1.)
- **NA-2, media [antes del 26].** No hay lugar para lo que viene: Konnexia, Reportes y seguimiento, y el Buscador. A 1280 la barra ya va casi llena, y las reglas de esas pantallas necesitan saber dónde van.
- **NA-3, media.** Hay dos lugares para «configurar»: la «Configuración» de cada canal y Herramientas. Quien busca los supervisores de MOWA MES los busca en su configuración.

**Cómo se reordena:**
1. Flujo diario: Sábanas (D-1) · Cartera · Generar carga.
2. Canales: MOWA MES ▾ · WhatsMKT ▾ · Konnexia ▾.
3. Seguimiento: Reportes · Buscador de gestiones. Pasa a «Seguimiento ▾» si Reportes trae subpáginas.
4. **Herramientas ▾**, como desplegable con nombre: Columnas de carga · Supervisores · Calendario laboral. El botón da el nombre que hoy falta y libera espacio.
5. En la configuración de cada canal va el aviso de herramientas compartidas que ya tiene WhatsMKT, con enlaces con vuelta. MOWA MES no lo tiene (MK-4).

Cambia `interfaz-comun.md` §1.1: una sección con desplegable sí muestra su nombre.

### 5.2 Portada (`/`)

**Qué confunde:**
- **PO-1, media.** Solo habla de la ingesta: el titular, el párrafo, el diagrama y la única salida, a Cargas. No orienta a quien entra a «mandar la campaña de hoy».
- **PO-2, baja.** Las cifras miden versiones y no lo de hoy: si la sábana de hoy está vigente, o qué campañas salieron.
- **PO-3, baja.** El texto de respaldo de `welcome.diagram.n5.note` no coincide con `es.json`.

**Cómo se reordena:**
1. **«Hoy»:** si la sábana del día está vigente, su fecha. Si falta, la acción «Subir la sábana».
2. **Los pasos del día como tarjetas con enlace,** cada una con una línea de qué se hace ahí: Sábanas → Cartera → Generar carga → canales.
3. **El diagrama del versionado,** más chico, como explicación secundaria.
4. **Cifras:** «Último corte» y «Fechas sin vigente». Se quita «Versiones registradas».

Si Reportes trae un tablero, la portada puede pasar a ser ese tablero. Se decide con Reportes.

### 5.3 Sábanas (hoy Cargas, `/cargas`)

**Para qué sirve:** subir la sábana del día, ver que se procesó bien y decidir la versión vigente.

**Estructura actual:**
1. el listón «Fechas de corte», que hace de `h1`, con «Campos adicionales» y «Subir sábana»;
2. en dos columnas, «Versiones del {fecha}» y «Resumen de la versión»;
3. «Incidencias»;
4. «Entradas y salidas».

**Qué confunde:**
- **CG-1, alta.** El nombre (D-1).
- **CG-2, media.** No tiene título de página: tres nombres para el mismo lugar, el `h1` «Fechas de corte», la barra «Cargas» y la pestaña «Consola de cargas». (`cargas.astro:25`.) Se arregla con C-1.
- **CG-3, media.** Los paneles de la fecha y de la versión se alternan sin marcar el alcance:
  - «Versiones» y «Entradas y salidas» son de la fecha;
  - «Resumen» e «Incidencias» son de la versión elegida.

  Al elegir otra versión, cambian dos paneles y los otros dos no.
- **CG-4, media.** Que la fila de una versión se puede elegir no se ve: «Ver esta versión» solo existe como `aria-label` (`:897-901`).
- **CG-5, media.** «Campos adicionales» va a la par de «Subir sábana», aunque se configura una vez (D-4).
- **CG-6, baja [antes del 26].** «1v» y «3v» bajo cada fecha están escritos a mano, sin i18n, y el lector los lee como «tres uve» (`:799`).
- **CG-7, media.** El listón tiene un nodo por fecha, unas 250 al año, sin forma de saltar a una fecha ni de agrupar por mes. Con dos fechas se ve bien, y no se pudo probar con muchas.
- **CG-8, media.** La columna «Código» de Incidencias muestra el código interno (`dni_completado_con_ceros`) al lado del «Detalle» ya traducido.
- **CG-9, media.** Con miles de incidencias (4751 en la sábana sintética, casi todas de tipo informativo), la tabla fila por fila no sirve para decidir. A 360 la página mide 11 900 px.
- **CG-10, baja [antes del 26].** «1 filas no se guardaron.»: el plural no concuerda.
- **CG-11, media, para leader_architec.** «Valor original» muestra un documento numérico leído como decimal: un DNI de 7 dígitos se ve como «1234567.0». El analista ve un valor que no está en su archivo. Hay que ver si se corrige en la ingesta (backend) o en la presentación.
- **CG-12, baja.** El badge «Advertencia» se ve casi del mismo rojo que un error. Hay que comprobar el token: advertencia va en el tono de aviso, no en el de peligro.
- **CG-13, baja.** Los conteos del resumen («Errores 1») no filtran Incidencias.

**Cómo se reordena:**
1. `page__head`: «Sábanas», con una línea de introducción (C-1).
2. El listón de fechas, con «Subir sábana» como acción primaria y «Campos adicionales» como enlace secundario. Un salto a una fecha, por mes o con un selector de fecha (CG-7).
3. El progreso.
4. **Bloque «La fecha {fecha}»:**
   - «Versiones», por parte. La elegida lleva un «Viendo» visible (CG-4);
   - «Entradas y salidas», que sube aquí porque es de la fecha.
5. **Bloque «Versión {n} de {parte}»,** con un `h2` que nombra la versión:
   - «Resumen», con los conteos por severidad como botones que filtran (CG-13);
   - «Incidencias»: primero un resumen por tipo, con su conteo («DNI completado con ceros · 3120»), y la tabla de filas al elegir un tipo. La tabla va sin la columna «Código», que queda como `title` del detalle (CG-8, CG-9).

Esto reemplaza el orden de `cargas-interfaz.md` §2.1. Su razón, que las incidencias queden junto a su versión, se cumple mejor con los dos bloques rotulados.

### 5.4 Cartera (`/cartera`)

**Para qué sirve:** armar la selección del día (filtros, orden y cantidad), compararla con el universo y guardarla para un canal o para Generar carga.

**Estructura actual:** a la izquierda, «Selección»; a la derecha, «Métricas» y «Segmentación»; abajo, «Productos de la selección».

**Qué confunde:**
- **CA-1, alta [antes del 26].** Guardar parece opcional, pero sin guardar la selección no llega a ninguna parte. Después de guardar no hay un «siguiente paso», salvo cuando se llegó desde un canal (`SelectorSeleccion.astro:158-174`).
- **CA-2, media.** El flujo no avanza solo: la pantalla no lleva a Generar carga ni a los canales.
- **CA-3, media.** Bajo 64rem, el editor va completo arriba y las métricas debajo. Cada cambio se recalcula, pero el efecto no se ve sin desplazarse.
- **CA-4, baja.** Tres nombres para lo mismo: «Selección de cartera», «Cartera» y «Selección».
- **CA-5, baja.** «Ordenar por» se corta: «Sin orden (» a 1280, en una columna de 160 px.

**Cómo se reordena:**
1. `page__head`: «Cartera», con la línea «Arma la selección del día y guárdala para usarla en una carga o una campaña».
2. `AvisoVolver`, como hoy.
3. Desde 64rem, como hoy. Después de guardar, bajo las acciones, va **«Usar esta selección en: Generar carga · MOWA MES · WhatsMKT»**, con enlaces que llevan `?seleccion=` (CA-1, CA-2, C-8).
4. Bajo 64rem, la barra del resultado fija (C-3).
5. «Productos de la selección», como hoy.

### 5.5 Generar carga (`/generar-carga`)

**Para qué sirve:** sacar el archivo para una plataforma con una selección, una definición de columnas, un formato y una fecha de envío.

**Qué confunde:**
- **GC-1, alta [antes del 26].** Sin selección guardada, la carga sale con toda la cartera del día:
  - la opción vacía dice «Nueva, sin guardar», que aquí, sin editor, quiere decir «sin filtros»;
  - en vivo, el hint dice «La selección no fija cantidad: se usan 1,000»;
  - la línea del botón no nombra la selección;
  - no se lee `?seleccion=`, y no hay «Editar en Cartera».

  (`scripts/selector-seleccion.ts:392-411`, `lib/generar-carga.ts:290`.) Propuesta: C-7, y D-3, opción A.
- **GC-2, alta.** La introducción existe solo para explicar el nombre (D-1). Si se aprueba «Sábanas», queda en una línea sobre lo que hace la pantalla.
- **GC-3, media.** Sin definición de columnas, igual se muestran «Archivo» y «Vista previa» con sus campos, y «Generar» queda inactivo al fondo. Además, el estado vacío repite su acción: «Ir a Columnas de carga» y «Editar en Columnas de carga» en el mismo panel. Propuesta: sin definición, el estado vacío es lo único bajo «Selección», y los paneles siguientes no se muestran.
- **GC-4, baja [antes del 26].** `aria-label="Generar"` está escrito a mano y no se traduce (`generar-carga.astro:217`).
- **GC-5, media.** La acción queda al final de una página larga. Usa C-3.
- **GC-6, media.** «Cantidad a generar» «sigue a la selección», pero la cantidad de la selección no se ve en modo compacto. Se resuelve con la línea de C-7.
- **GC-7, baja.** La fecha de envío usa el control nativo del navegador («12/16/2026» en un navegador en inglés), mientras todas las fechas de la aplicación se ven como «26 set. 2026». Va como hint con la fecha formateada bajo el control.

**Cómo se reordena:**
1. `page__head`.
2. «Selección», con C-7 y la fecha de envío.
3. «Definición de columnas». Sin definición, solo su estado vacío con una acción, y aquí termina la página.
4. «Archivo».
5. «Vista previa».
6. La acción, en la barra fija, con una línea que nombra la selección.

### 5.6 Columnas de carga (`/columnas`)

**Qué confunde:**
- **CO-1, alta [antes del 26].** El contenido de una columna solo se abre con un chevrón sin texto, entre cinco iconos redondos iguales (editar, subir, bajar, duplicar y quitar), y el resumen «Sin contenido» no se puede pulsar (`columnas.astro:1902-1908`). Se vio en vivo: nada indica dónde se escribe el contenido.
- **CO-2, media.** Hay tres «Nombre» y una «Etiqueta»: de la definición, de la columna, que es el encabezado del archivo, y de la etiqueta, que no sale en él.
- **CO-3, media, roza alta.** «Por defecto» significa cuatro cosas: el valor de una celda vacía, el contenido de los segmentos sin variante, la política del producto sin segmento y el valor inicial de una columna de plataforma.
- **CO-4, media.** El panel «Definición» mezcla elegir qué editar con editar. «Nueva definición» queda en la cabecera, lejos del selector.
- **CO-5, media.** «Guardar» va al fondo, después de la vista previa. Usa C-2.
- **CO-6, media.** «Variar por segmento» queda inactivo, y la segmentación está en un plegable cerrado arriba.
- **CO-7, media.** «Variable directa» y «Texto compuesto» son jerga.
- **CO-8, baja.** «Proteger fórmulas en CSV» va a la vista, con un hint técnico de dos líneas, antes de la segmentación.
- **CO-9, baja.** La versión se dice dos veces.
- **CO-10, baja.** Sin definiciones, se ven a la vez el estado vacío («Arma la primera…») y el formulario completo debajo. El estado vacío sobra: basta con el formulario y su hint.

**Cómo se reordena:**
1. **Barra de elección,** arriba: Definición, Versión y «Nueva definición» juntos, con los avisos de solo lectura pegados.
2. **«Definición»:** Nombre con «Renombrar», Plataforma y las reglas de la plataforma. «Usada en N cargas» pasa a `.tag` junto a la versión.
3. **Plegable «Segmentación».**
4. **«Columnas»:**
   - cabeceras «N.º · Encabezado en el archivo · Tipo · Contenido · Formato · Acciones»;
   - **el resumen de Contenido es un botón**, y «Editar» lleva texto y va primero;
   - subir, bajar, duplicar y quitar quedan como iconos;
   - «Por defecto» sale de la tabla y pasa a la fila abierta como «Si sale vacío»;
   - la fila abierta sigue este orden: Etiqueta (opcional), Qué lleva la columna, editor, Si sale vacío, Variar por segmento (con «Activar la segmentación» si está apagada) y Formato.
5. **Plegable «Opciones del archivo»,** cerrado, con «Proteger fórmulas en CSV».
6. **Vista previa.**
7. **Pie de guardado fijo** (C-2).

**Textos propuestos** (se fijan en `motor-texto-enriquecido-interfaz.md`):

| Clave | Texto |
|---|---|
| `columnas.col.nombre` | «Encabezado en el archivo» |
| `columnas.siVacio` (nueva) | «Si sale vacío» |
| `variantes.porDefecto` | «Los demás segmentos» |
| `columnas.modo.variable` | «Un dato tal cual» |
| `columnas.modo.texto` | «Un texto con datos» |

### 5.7 Supervisores (`/supervisores`)

**Qué confunde:**
- **SU-1, media.** «Número» no dice que es el número de contacto, y en la misma tabla hay un «#» de orden y un «Documento».
- **SU-2, media.** «Documento» se explica en el fieldset de Procedencias, no en su columna. Sin guardar, la columna muestra «—».
- **SU-3, media.** El estado vacío es un aviso rojo (C-4). Además, el usuario no sabe que esta lista bloquea las campañas hasta que intenta crear una (C-5).
- **SU-4, baja.** «Supervisores» se repite en el `h1`, el `h2` y la leyenda.
- **SU-5, baja.** Toma textos de MOWA MES (C-10).

**Cómo se reordena:**
1. `page__head`, con la línea «Van por defecto en todas las campañas, de todos los canales. Sin al menos uno, no se puede crear una campaña».
2. **Paso 1, «Procedencias, en orden»:** con el hint «El orden decide la numeración de los documentos».
3. **Paso 2, «Supervisores»:** columnas «# · Número de contacto · Procedencia · Documento · Acciones». «Documento» lleva el hint «Lo asigna el sistema al guardar», y antes de guardar la celda dice «Se asigna al guardar».
4. Pie de guardado fijo (C-2).

### 5.8 Calendario laboral (`/calendario`)

**Qué confunde:**
- **CL-1, media.** «Agregar día no laborable», que es la acción principal, queda bajo la tabla de unos 15 feriados. A 360 la página mide 4650 px.
- **CL-2, baja.** «Retirar este año» se repite como botón con borde en cada fila, y la acción menos frecuente pesa tanto como la principal. Pasa a botón terciario, de texto.
- **CL-3, baja.** Cada acción guarda al confirmar, a diferencia de Columnas y Supervisores, y nada lo dice.
- **CL-4, baja.** El año se mueve solo con chevrones, sin un «Volver a este año».

**Cómo se reordena:**
1. La intro, más «Cada cambio se guarda al confirmarlo».
2. La cabecera del panel, con el año y «Agregar día no laborable» al lado. A 360 va en su propia fila.
3. «Siguiente día gestionable», como `notice--info` corto.
4. La tabla, con «Retirar este año» como acción terciaria.

### 5.9 MOWA MES

**Campaña (`mowa-mes/campana.astro`):**
- **MC-1, alta.** Un solo panel «Plataforma» junta ocho grupos: tipo de carga, salida, opciones de MES, descripción, nombre de archivos, speech, WhatsApp y programación (`:57-260`). WhatsMKT reparte lo mismo en paneles con título.
- **MC-2, alta [antes del 26].** El grupo «Herramientas» son las opciones de MES (keyword, blacklist y respuesta automática), y choca con la sección «Herramientas» de la barra. Pasa a «Opciones de MES».
- **MC-3, media.** El panel «Plataforma» de la campaña trata de la campaña, y en la configuración otro «Plataforma» trata de límites y tarifa.
- **MC-4, media.** No se ve el mensaje resuelto antes de crear. WhatsMKT muestra «Así lo verá el cliente». No se pudo comprobar en vivo, porque no hay una selección guardada con cantidad.
- **MC-5, baja.** La previsualización tiene otro orden que WhatsMKT: exclusiones antes que la muestra.
- **MC-6, media.** El error de crear va bajo el botón, y en WhatsMKT arriba. El motivo de un «Crear» inactivo es un `status` en mono, y en WhatsMKT es un hint unido al botón.
- **MC-7, media.** «Ir a la configuración», cuando no hay speech, no lleva `?volver=` (C-8).
- **MC-8, alta [antes del 26].** El estado inicial es un `notice--danger` rojo: «Elige una selección guardada con una cantidad definida. El selector compacto no permite escribir filtros ni cantidad…». «Selector compacto» es el nombre interno del componente. Propuesta: `notice--info`, con «Elige una selección guardada que tenga cantidad. Los filtros y la cantidad se cambian en Cartera» y el enlace «Editar en Cartera» (C-4).

Cómo se reordena la campaña: un panel por paso, según el patrón común (§5.10).

**Seguimiento (`mowa-mes/seguimiento.astro`):**
- **MS-1, alta.** No están los datos del formulario de MES. Si se sale de la campaña antes de subir a MES, no hay dónde volver a verlos. WhatsMKT sí los tiene en su detalle. **[antes del 26]** si la API los guarda.
- **MS-2, media.** Las campañas activas no se filtran por mes, solo las descartadas.
- **MS-3, baja.** El detalle siempre visible con un estado vacío; en WhatsMKT, oculto. Se unifica (§5.10).
- **MS-4, baja.** Su estado vacío («Todavía no hay campañas generadas») no lleva a Campaña. El de WhatsMKT sí lo dice.

**Configuración (`mowa-mes/configuracion.astro`):**
- **MK-1, media.** El orden pone primero lo menos tocado (límites y tarifa) y después el speech.
- **MK-2, media.** «Plataforma» mezcla en un solo «Guardar» lo que se cobra, el WhatsApp y el nombre del archivo.
- **MK-3, alta.** El WhatsApp de contacto (D-2).
- **MK-4, baja.** Faltan el aviso de herramientas y `AvisoVolver`, que WhatsMKT sí tiene.
- **MK-5, baja.** «Tamaño máximo por archivo (bytes)» pide bytes («2000000»). Pasa a MB, con el valor convertido en el hint, como ya hace el hint («Ahora: 1.9 MB»).
- **MK-6, baja, para Konnexia.** El speech se edita con `VariantesSegmento` y el mensaje de WhatsMKT con `TextosGuardados`: dos maneras para el mismo trabajo. Queda como decisión de producto al diseñar Konnexia.

### 5.10 WhatsMKT

**Campaña:**
- **WC-1, media.** No hay un lugar para la supervisión, que en MOWA MES tiene su panel. Usa el paso «Supervisión» del patrón común.
- **WC-2, alta.** «Carga» nombra tres cosas (D-1).
- **WC-3, media.** El estado inicial va en rojo (C-4).

**Seguimiento:**
- **WS-1, media.** Usa claves de MOWA MES para textos comunes (C-10).
- **WS-2, baja.** Antes de cargar, la página pinta un `.segmented` vacío como una barra negra y tres `select` vacíos. Debería verse un estado de carga, o los controles inactivos con su texto.
- **WS-3, media.** Lo primero es la lista de cargas, no la campaña. Para quien pregunta «¿cómo va la campaña 12?» hay que filtrar. No se pudo comprobar en vivo, porque no hay campañas en la base.

**Configuración:**
- **WK-1, alta.** El mensaje de cada segmento dice «No hay una definición por defecto. Elige una más abajo, en Definición por defecto». Lo que el mensaje necesita, la definición que da las variables, está cinco paneles más abajo. Propuesta: cuando falta la definición, el panel del mensaje trae su propio selector de definición, el mismo control, y guarda en el mismo lugar. Además, «Definición por defecto» sube en el orden común (abajo).
- **WK-2, media.** Ocho paneles de 4100 px sin índice. Usa C-6.
- **WK-3, baja.** El título «Segmentos y mensajes» abre con un hint que dice que los segmentos no se editan aquí. Pasa a «Mensaje de cada segmento», y el `h3` repetido se va.
- **WK-4, baja.** «Mensaje de Preventiva: «Preventiva»» repite el segmento junto al nombre del texto guardado cuando coinciden.

### 5.11 Patrón común de un canal

Va como sección nueva de `interfaz-comun.md` y vale para MOWA MES, WhatsMKT y Konnexia.

**Campaña:** un `.panel` por paso, con `id` y `tabindex="-1"` para «Ir al campo». Un canal omite el paso que no tiene.

| # | Panel | MOWA MES | WhatsMKT | Konnexia |
|---|---|---|---|---|
| 1 | Base, con «Antes de crear» (C-5) | selección | selección | selección |
| 2 | Archivo de carga | tipo, salida y nombre de archivos | definición | por definir |
| 3 | Mensaje | versión de speech | por segmento o global | guion o audio, por definir |
| 4 | Programación | fecha y hora | fecha y horarios | por definir |
| 5 | Opciones de la plataforma | opciones de MES, descripción y WhatsApp | tipo de envío, adjunto y vCard | por definir |
| 6 | Supervisión | resumen con «Editar en Supervisores» | igual | igual |
| 7 | Nombre en la plataforma | en Archivo | nombre | por definir |
| 8 | Previsualización | ver abajo | ver abajo | ver abajo |
| 9 | «Para subir a X» | 3 pasos | 3 pasos | 3 pasos |

- **Previsualización,** en este orden:
  1. resumen y problemas, con «Ir al campo»;
  2. lo propio del canal;
  3. «Así lo verá el cliente»;
  4. muestra;
  5. exclusiones;
  6. fuera de la campaña;
  7. «Crear», con el motivo como hint unido por `aria-describedby`, en la barra fija (C-3).
- **El error de crear** va arriba, en `role="alert"`.

**Seguimiento:**
1. Lo propio del canal arriba, como el límite del mes.
2. **La lista:** Activas o Descartadas, una fila de filtros que vale en las dos vistas (mes y, si el canal los tiene, campaña y segmento), pendientes, tabla apilable y paginador.
3. **El detalle, siempre visible,** con un estado vacío que dice qué elegir. Lleva, en orden:
   - encabezado y estado;
   - pendiente;
   - cifras;
   - Archivos;
   - Datos del formulario de X, con «Copiar»;
   - informe y su importación;
   - Conciliación;
   - Exclusiones;
   - Fuera de la campaña.

**Configuración:**
- **Arriba:** `AvisoVolver`, el aviso de herramientas compartidas y el índice de anclas (C-6).
- **Los paneles,** en orden de dependencia y después de uso:
  1. Definición del archivo, si el mensaje depende de ella;
  2. Mensajes;
  3. Contacto;
  4. Programación;
  5. Nombre en la plataforma;
  6. Límites, topes y costo;
  7. Biblioteca;
  8. lo deshabilitado, en `<details>`.
- **Cada panel se guarda por separado,** con el pie fijo del panel con cambios (C-2).

---

## 6. Cómo sigue

1. **El dueño** decide D-1 a D-4.
2. **Lo de §3** va en un corte de herramientas o del núcleo antes del 26. Escribo sus reglas apenas el dueño decida D-1 y D-3.
3. **Antes del 26,** también:
   - escribo en `interfaz-comun.md` las piezas C-1 a C-12 y el patrón común de canal;
   - agrego una «§0 Estructura» al principio de `cargas-interfaz.md`, `cartera-interfaz.md`, `mowa-mes-interfaz.md` y `whatsmkt-interfaz.md`, con el orden completo de cada pantalla;
   - escribo `herramientas-interfaz.md` para Supervisores y Calendario, que hoy no tienen regla propia;
   - escribo `generar-carga-interfaz.md`, porque hoy su regla está repartida.
4. **La entrega de pulido** (26 al 30) implementa contra esas reglas. Cierra con una sola ronda de capturas de todas las pantallas. Su reparto en cortes está en §8.
5. **Konnexia, Reportes y el Buscador** se escriben ya contra el patrón común y la navegación de §5.1.

## 7. Lo que no se verificó

- **Pantallas con datos:** la base sintética no tiene selecciones guardadas, definiciones, campañas ni supervisores. No se vieron con datos:
  - las previsualizaciones de campaña;
  - el detalle de los seguimientos;
  - Columnas con 10 o más columnas;
  - Supervisores con cambios.

  MC-4, MS-1, WS-3 y CO-5 salen del código.
- **GC-1:** sale del código y del hint en vivo («se usan 1,000»). No se generó un archivo.
- **Lo que no se probó:** el listón de fechas con muchas fechas, el tema oscuro, el inglés y el zoom al 200 %.
- **Valores guardados:** no se comprobó si los dos WhatsApp de contacto guardan valores separados (D-2).
- **CG-11:** hay que confirmar si el «.0» viene de la ingesta o de la presentación.

---

## 8. La entrega de pulido, en cortes (2026-12-16)

Lo que queda de §4 y §5 después de T-UX-2 (lo de antes del 26) y T-UX-3 (el WhatsApp compartido), partido en cortes chicos, uno por pantalla o por grupo de piezas. Los nombres P-, M- y W- son provisionales: leader_architec les pone su id de tarea. Cada corte cita la regla que implementa, y ninguna se escribe durante el corte.

### 8.1 Cómo se reparte

- **Primero, las piezas comunes.** Las pantallas las usan, así que van antes, en dos cortes de herramientas (P-1 y P-2).
- **Después, una pantalla por corte.** Dos cortes del mismo archivo `.astro` van uno detrás del otro. Los de archivos distintos pueden ir a la vez si son de módulos distintos.
- **Los textos comunes (C-10) no se migran de una vez.** P-2 agrega las claves `common.*` y `canal.*`. Cada corte de pantalla cambia a ellas en su pantalla, y el último que usa una clave vieja la borra. Así ningún corte toca una pantalla ajena.
- **`es.json` y `en.json` los tocan todos.** Para que no choquen al fusionar, cada corte agrega sus claves junto a las de su módulo, nunca al final del archivo.
- **Lo de T-UX-2 ya está hecho cuando empieza el pulido.** Los §0 de cada pantalla describen el orden completo, con lo de antes del 26 incluido, pero los cortes de pulido no lo repiten:
  - Sábanas: CG-6 (el número de versiones) y CG-10 (el plural), y el nombre «Sábanas» (D-1);
  - Cartera: CA-1 y CA-2 («Usar esta selección en»);
  - Generar carga: §1 completo (GC-1 y el diálogo de D-3), GC-4 y la introducción de D-1;
  - Columnas: CO-1 (§15 del motor);
  - MOWA MES: MC-2, MC-8 y MS-1, este último si la API ya guarda los datos.

  Si algo de eso no entró en T-UX-2, se suma al corte de su pantalla, y no a uno nuevo.
- **Las capturas son una sola ronda, al final de la entrega,** con todas las pantallas (§6). Cada corte deja sus pruebas mínimas y su axe, y no espera mi veredicto para que empiece el siguiente.

### 8.2 Herramientas (coordinator_herramientas)

| Corte | Qué | Regla | Archivos principales | Tamaño | Depende de |
|---|---|---|---|---|---|
| **P-1 Marco** | `page__head` (C-1), `.pie-guardado` (C-2), `.acciones--fijas` (C-3), `.canal-subtitulo`, `.canal-grupo` y `.canal-form__foot` (C-12), `SinConexion.astro` (C-9), índice de anclas (C-6), la barra de §1.5 (Herramientas ▾, Consultas, `prefijo` opcional) y `/generar-carga` en `lib/volver.ts` (C-8) | `interfaz-comun.md` §1.5, §3.1 a §3.3, §3.6, §3.8, §3.9 y §3.11 | `ui.css`, `components/`, `lib/navegacion.ts`, `lib/volver.ts` | M | — |
| **P-2 Piezas de canal** | «Antes de crear» (C-5; su fila del WhatsApp se activa con T-UX-3), la línea de resumen y «Editar en Cartera» de `SelectorSeleccion` compacto (C-7, lo que T-UX-2 no hizo), las claves `common.*` y `canal.*` (C-10) y las comillas en `format.ts` | §3.5, §3.7 y §3.10 | `components/`, `scripts/selector-seleccion.ts`, `lib/format.ts`, i18n | M | P-1 |
| **P-3 Sábanas, bloques** | §0 de Sábanas: `page__head`, bloques «La fecha» y «Versión», «Viendo», «Ir a una fecha», «Campos adicionales» como enlace y sin conexión | `cargas-interfaz.md` §0, puntos 1 a 5, y el `h2` del bloque de la versión (punto 6) | `pages/cargas.astro`, `console.css` | M | P-1 |
| **P-4 Sábanas, incidencias** | Resumen por tipo, conteos que filtran, sin la columna «Código» (CG-8, CG-9, CG-13) | `cargas-interfaz.md` §0, el resto del punto 6 | `pages/cargas.astro` | M | P-3 |
| **P-5 Cartera** | `page__head`, barra del resultado fija bajo 64rem (CA-3), CA-4 y CA-5 | `cartera-interfaz.md` §0 | `pages/cartera.astro`, `cartera.css` | S | P-1 |
| **P-6 Generar carga** | GC-3, GC-5 (barra fija), GC-6, GC-7 y las comillas | `generar-carga-interfaz.md` §0 y §2 a §6 | `pages/generar-carga.astro`, `scripts/generar-carga.ts` | S | P-1, P-2 |
| **P-7 Supervisores y Calendario** | SU-1 a SU-5 y CL-1 a CL-4 | `herramientas-interfaz.md` §1 y §2 | `pages/supervisores.astro`, `pages/calendario.astro` | S | P-1 |
| **P-8 Columnas** | CO-2 a CO-10 | `motor-texto-enriquecido-interfaz.md` §16 | `pages/columnas.astro` | L | P-1, T-UX-2 (CO-1) |
| **P-9 Portada** | PO-1 a PO-3 | `portada-interfaz.md` | `pages/index.astro` | S | P-1 |

Orden dentro del módulo: P-1, P-2, y después P-3, P-5, P-6 y P-7 en el orden que convenga, con P-4 detrás de P-3. P-8 y P-9 van al final.

### 8.3 MOWA MES (coordinator_mowa_mes)

| Corte | Qué | Regla | Archivos principales | Tamaño | Depende de |
|---|---|---|---|---|---|
| **M-1 Campaña** | Un panel por paso (MC-1, MC-3), «Antes de crear», el bloque del WhatsApp de la campaña (§4.2.1), «Así lo verá el cliente» con la muestra (MC-4), el orden de la previsualización (MC-5), el error arriba y el motivo unido al botón en la barra fija (MC-6), la ida a la configuración con vuelta (MC-7), y el aviso sin fecha de corte en tono neutro (`mowaMes.campana.guardia.sinFecha`) | `mowa-mes-interfaz.md` §0.1, `interfaz-comun.md` §4.2 y §4.2.1 | `pages/mowa-mes/campana.astro`, `mowa-mes.css` | L | P-1, P-2, T-UX-3 (backend) |
| **M-2 Seguimiento** | Filtro de mes en las dos vistas (MS-2), el detalle siempre visible (MS-3) y el estado vacío con enlace (MS-4) | §0.2 y §4.3 | `pages/mowa-mes/seguimiento.astro` | S | P-1, P-2 |
| **M-3 Configuración** | El orden de §4.4 (MK-1), un «Guardar» por panel (MK-2), el aviso de herramientas y `AvisoVolver` (MK-4), MB en lugar de bytes (MK-5), el índice y el pie fijo, y sin el panel del WhatsApp | §0.3 y §4.4 | `pages/mowa-mes/configuracion.astro` | M | P-1, T-UX-3 (pantalla `/contacto`) |

### 8.4 WhatsMKT (coordinator_whatsmkt)

| Corte | Qué | Regla | Archivos principales | Tamaño | Depende de |
|---|---|---|---|---|---|
| **W-1 Campaña** | Los pasos del patrón con el paso «Supervisión» (WC-1), el estado inicial neutro (WC-3), «Antes de crear» y el bloque del WhatsApp de la campaña | `whatsmkt-interfaz.md` §0.1, `interfaz-comun.md` §4.2 y §4.2.1 | `pages/whatsmkt/campana.astro`, `whatsmkt.css` | L | P-1, P-2, T-UX-3 (backend) |
| **W-2 Seguimiento** | Las claves comunes (WS-1), los controles con texto mientras carga (WS-2) y el detalle siempre visible (WS-3) | §0.2 y §4.3 | `pages/whatsmkt/seguimiento.astro` | S | P-1, P-2 |
| **W-3 Configuración** | La definición por defecto arriba con su enlace (WK-1), el índice (WK-2), el título y la línea de cada segmento (WK-3, WK-4), el pie fijo, sin el panel del WhatsApp (ya salió con T-WM-B17), y en «Macros de…» el hint de las filas sin etiqueta y el aviso si falla la lectura (§17.8) | §0.3, §4.4 y §17.8 | `pages/whatsmkt/configuracion.astro` | M | P-1, T-UX-3 (pantalla `/contacto`) |

En MOWA MES y en WhatsMKT, los tres cortes van uno detrás del otro: comparten el CSS del módulo y un solo coordinator. Los dos módulos pueden ir a la vez entre sí y con herramientas, en cuanto P-1 y P-2 estén en la rama de la entrega.

**T-UX-3 y los canales:** la adopción del WhatsApp compartido en las campañas y en las configuraciones toca los mismos archivos que M-1, M-3, W-1 y W-3. Conviene que T-UX-3 entregue el backend y la pantalla `/contacto`, y que cada uno de esos cuatro cortes haga la adopción en su pantalla. Así nadie toca dos veces el mismo archivo.

### 8.5 Las reglas de P-8 y P-9

Escritas el 2026-12-16:
- **Columnas, CO-2 a CO-10:** `motor-texto-enriquecido-interfaz.md` §16. CO-1 está en su §15.
- **Portada, PO-1 a PO-3:** `portada-interfaz.md`. Si Reportes trae un tablero, se decide antes si la portada pasa a ser ese tablero (§5.2).

### 8.6 Si no alcanza del 26 al 30

En este orden, se cae primero lo de abajo:
1. **Sin falta:** P-1, P-2, M-1, W-1, W-3 y P-6. Resuelven los hallazgos altos que quedan: MC-1, WK-1, GC-3 y las campañas en el patrón.
2. **Muy conveniente:** P-3, P-4, P-5, M-3 y P-7.
3. **Puede pasar a la siguiente entrega:** M-2, W-2, P-8 y P-9.

# T-HI-B15 — Bloques en la definición: cada segmento con sus columnas y su speech

Corte de backend del módulo herramientas (2026-12-22). Primer corte de [diseno-macros-por-speech.md](../../../diseno-macros-por-speech.md) (secciones 5, 8.2, 9, 12 y 14). Reemplaza a T-HI-F34, que el dueño no aprobó.

## Objetivo

- Una definición guarda un bloque global o un bloque por segmento, y cada bloque lleva sus columnas y, si la plataforma lo declara, su speech.
- Una carga por bloques sale en un archivo por cada speech y estructura distintos.
- La pantalla puede preguntar, sin guardar, qué segmentos salen juntos, qué falla y qué conviene avisar.
- Lo que hoy se guarda, se responde y se genera no cambia.

- **RF:** RF-50, RF-51, RF-54, RF-72; RF-09 (varios archivos).
- **Complejidad:** alta (contrato de la API y núcleo de todas las cargas). Lleva mutación a mano.
- **Base:** rama `feat-macros-por-speech`, sobre `6c258bd`. Sin migración: el contenido es JSONB.
- **Afecta a:** whatsmkt y mowa_mes usan el generador. Sus pruebas se corren sin cambiarlas.

## Interfaz pública

### 1. El JSON de una definición por bloques

Es la forma del pedido, de lo guardado (sin `nombre` ni `plataforma`) y de la respuesta:

```json
{
  "proteger_formulas": true,
  "columnas": [],
  "segmentacion": {"criterio": {"tipo": "calculado", "variable_dias": "…", "tabla": ["…"]}, "politica": "usar_por_defecto"},
  "bloques": [
    {"segmento": "preventiva", "speech": "Hola [$X1$]", "columnas": ["…"]},
    {"segmento": null, "speech": null, "columnas": ["…"]}
  ]
}
```

- `columnas` va siempre, y vacía si hay `bloques`. Así todo lector de `contenido["columnas"]` sigue leyendo una lista.
- Cada columna de un bloque tiene la forma de siempre. `variantes` va vacía (o falta en el pedido): dentro de un bloque no hay contenido por segmento. `origen` no se admite en un bloque.
- `segmento` es la clave del segmento. `null` es el bloque **global** (sin `segmentacion`) o el **común** (con `segmentacion`).
- `speech` es texto plano, tal cual se escribió, o `null`. Un texto vacío o en blanco se guarda como `null`.
- `nombre` y `orden` de columna son únicos dentro de su bloque; dos bloques pueden repetirlos. Las columnas se guardan ordenadas por `orden`. Los bloques se guardan en el orden del pedido.
- **Forma canónica de siempre:** un solo bloque global sin speech se guarda como `columnas`, sin la clave `bloques`. Una definición con el formato de hoy tampoco la gana.

Combinaciones que se rechazan con `definicion_invalida` y `campo: "bloques"`: `bloques` vacía (si no es una lista, el 422 de siempre, como `columnas`); `bloques` junto con `columnas` no vacías; sin `segmentacion`, más de un bloque o uno con `segmento`; un segmento repetido; un segmento que no está en la tabla de un criterio calculado; el bloque común con la política `excluir`; un criterio por campo sin ningún bloque con segmento; más de `MAXIMO_VARIANTES` (50) bloques (este, con `limite_excedido`).

### 2. Reglas de una plataforma (`app/core/entities/plataformas.py`)

```python
@dataclass(frozen=True)
class ReglasSpeech:
    marcador: str   # con `{n}`; por ejemplo "[$X{n}$]". n = 1 es la primera columna tras las fijas
    contexto: str   # clave en RegistroContextosGuardados, de texto plano, que valida {"texto": speech}
    maximo_columnas: int | None = None  # cuantas columnas distintas puede nombrar; informativo

ColumnaFija.admite_variantes: bool = True      # falso: el mismo contenido en todos los segmentos
ReglasPlataforma.speech: ReglasSpeech | None = None
ReglasPlataforma.admite_bloques: bool = False
```

- `admite_bloques` es falso por defecto: una plataforma ya registrada rechaza los bloques hasta que lo declare. Es lo que protege a `whatsmkt` sin tocar su código, hasta T-WM-B19.
- Una plataforma con `speech` y sin `admite_bloques` es un error de registro (`ValueError`), y un `marcador` sin `{n}` también.
- `maximo_columnas` es informativo: la pantalla muestra «3 / 5 macros». El núcleo no lo comprueba: lo rechaza el contexto de la plataforma, para que no salgan dos problemas por lo mismo.
- Una definición **sin plataforma** admite bloques, y no lleva speech.
- `DefinicionesColumnasService(repositorio, contexto, plataformas=None, contextos_guardados=None)`: el cuarto argumento es un `RegistroContextosGuardados`.

### 3. Códigos

Todo problema y todo aviso es un `ProblemaTextoRespuesta` de hoy. En un bloque:

- `segmento` es la clave del bloque (`null` en el global y el común);
- `columna` es la posición, desde 0, **dentro de la lista de ese bloque** en el pedido;
- `campo` nunca es nulo. **`campo: "speech"` es del speech, y solo entonces;** con `columna`, es de esa columna. Un problema del contenido de una columna lleva `campo: "expresion"`.

Los códigos nuevos van en `codigo_contexto`, con `codigo: "definicion_invalida"`. **No son valores nuevos de `CodigoTexto`:** cada valor de ese enum exige su texto es/en, y este corte no toca `frontend/`. Los textos llegan con T-HI-F36. Viven en `CodigoBloques(StrEnum)`, en `app/core/entities/definiciones_columnas.py`:

| `codigo_contexto` | Cuándo | `segmento` | `columna` | `campo` |
|---|---|---|---|---|
| `bloque_sin_columnas` | Un bloque con `columnas` vacía; un rango del criterio calculado sin bloque; o la política `usar_por_defecto` sin bloque común | el suyo | `null` | `columnas` |
| `plataforma_sin_bloques` | La plataforma no admite bloques | `null` | `null` | `bloques` |
| `plataforma_sin_speech` | Hay un speech, y la definición no tiene plataforma o la suya no lo lleva | el suyo | `null` | `speech` |
| `speech_columna_inexistente` | El speech nombra una columna que su bloque no tiene (también `n = 0`). Uno por cada `n` distinto, con `parametros: {"n": n}` | el suyo | `null` | `speech` |
| `speech_columnas_desordenadas` | Las columnas que nombra el speech no son 1, 2, 3… por orden de primera aparición (decisión 14.3). No se informa si ya hay una inexistente | el suyo | `null` | `speech` |
| `plataforma_columna_fija_varia` | Una fija con `admite_variantes` falso difiere de la del primer bloque que la tiene (todo cuenta menos la etiqueta), o lleva `variantes` en el formato de siempre. `nombre` es el de la columna | el del bloque que difiere | la suya | `plataforma` |
| **Aviso** `bloque_sin_speech` | La plataforma lleva speech y el bloque no lo tiene | el suyo | `null` | `speech` |
| **Aviso** `speech_columna_vacia` | Una columna que el speech nombra no tiene contenido (sin nodos, o solo texto en blanco) ni valor por defecto. `nombre` es el de la columna y `parametros: {"n": n}` | el suyo | la suya | `expresion` |
| `archivo_no_elegido`, `archivo_inexistente` | Solo en la descarga (sección 6) | — | — | — |

Lo que rechaza el contexto del speech sale con el código que dé ese contexto, su `segmento` y `campo: "speech"`. Todos los problemas de todos los bloques se informan juntos.

Las reglas de hoy (columnas fijas, tipo del resto, tope de `MAXIMO_COLUMNAS`, variables y funciones) valen **por bloque**.

### 4. API de definiciones

- `POST /definiciones-columnas` y `POST /definiciones-columnas/{id}/versiones` aceptan `bloques`. `GET /definiciones-columnas/{id}` los devuelve en `version.contenido.bloques`. La clave **no viaja** si la versión no tiene bloques.
- `GET /definiciones-columnas/plataformas`: `speech` (`{marcador, contexto, maximo_columnas}`, con `maximo_columnas` solo si no es nulo), `admite_bloques` y `admite_variantes` de una columna fija viajan **solo** si no tienen su valor por defecto.
- **`POST /definiciones-columnas/validacion`** (nuevo): revisa una definición **sin guardarla**. El cuerpo es el de crear, con su `plataforma`. Responde `200` siempre que el cuerpo tenga la forma del modelo:

  ```json
  {"problemas": [], "avisos": [], "archivos": [{"numero": 1, "segmentos": ["1_a_8", "9_a_30"]}]}
  ```

  - `problemas` son los mismos que daría guardar, menos los del `nombre`, que no se revisa.
  - `avisos` no bloquean: guardar no los rechaza ni los devuelve.
  - `archivos` dice con quién sale cada segmento. Sale de **la misma función** que agrupa al generar, y depende solo del speech y la estructura. Se calcula también si hay problemas, mientras la definición se pueda leer; si no se puede, va vacía. Un bloque sin columnas no entra. En el formato de siempre, y en un bloque global, es un solo archivo con `segmentos: [null]`.
  - `avisos` va vacía si la definición no se puede leer.
- **Duplicar (RF-51)** no necesita un endpoint: `GET` de la definición y `POST /definiciones-columnas` con ese `contenido`, un `nombre` nuevo y su `plataforma`.
- `POST /texto-enriquecido/previsualizacion` acepta la misma definición con bloques: cada fila se evalúa con el bloque de su segmento, y sus problemas llevan `segmento`. No conoce la plataforma, así que no revisa el speech.
- **Vista previa de un segmento:** `muestra.segmento`, opcional, en ese mismo endpoint. Da solo las filas que se arman con el bloque de ese segmento.
  - Ausente: no se pidió segmento, y todo responde como hoy. **`null` explícito:** el bloque común o el global. Se distinguen por si la clave viaja (`model_fields_set`), no por su valor.
  - Con `primeros_de_seleccion` son los primeros `cantidad` productos **de ese segmento** en toda la selección, no los que quedan de los primeros 5. Lee la selección por páginas y deja de leer al completar la cantidad. `disponibles` sigue siendo el total de la selección.
  - Sin ningún producto, o con un segmento que la definición no tiene: `filas` vacía, sin error. Los ejemplos por segmento no tienen una fila para el bloque común con criterio calculado: ahí también va vacía.
  - Sin `bloques` en la definición, o con una `expresion`: 422, como `fecha_envio` en una muestra de ejemplo.

### 5. Generación

- Cada producto usa el bloque de su segmento. Sin segmento, o con un valor sin bloque: se excluye con `sin_segmento`, o usa el bloque común, según la política.
- **Columnas que salen:** si el bloque tiene speech, las fijas y las que el speech nombra. Sin speech, todas, como hoy. Un error en una columna que no sale no cuenta. Una columna que no sale va después de las que salen y no puede repetir el encabezado de ninguna.
- **Un archivo por grupo de bloques** con el mismo speech, carácter por carácter, y la misma estructura: las columnas que salen, en orden, con el mismo encabezado, tipo, formato y celda de texto.
  - Cuenta solo el formato que el tipo aplica: el de fecha en una columna `fecha`, el financiero en una `financiero`.
  - No separan: el contenido, el valor por defecto, la etiqueta ni el `orden` numérico.
- Los archivos se numeran desde 1, por el primer bloque de cada grupo, según la definición y no según los productos: el número es el mismo en la validación, la previsualización y la descarga. Las filas conservan el orden de la selección.

### 6. `/archivos-carga`

`PeticionGeneracion` suma `archivo: int | None` (desde 1). «Varios archivos» quiere decir varios grupos en la definición, tengan o no productos.

**`POST /archivos-carga/previsualizacion`**

- **Con un solo archivo,** la respuesta y el costo son los de hoy: una muestra de 20 productos, y sin la clave `archivos`.
- `archivo` se ignora aquí, con cualquier número: la previsualización los muestra todos. La descarga sí lo comprueba.
- **Con varios,** suma siempre, vacía si ninguno tiene filas, `archivos: [{numero, segmentos, nombre_archivo, cabeceras, filas, generados}]`:
  - `generados` cuenta las filas del archivo en **toda la selección pedida**. Se cuenta por segmento, sin evaluar las columnas de todos los productos;
  - `filas` son las primeras 20 del archivo, que sí se evalúan;
  - un archivo sin filas no se lista, y los demás conservan su número;
  - `segmentos` son todos los del grupo, tengan o no productos; `null` es el bloque común;
  - arriba, `cabeceras` y `filas` van vacías, para que nadie tome uno por el todo; `generados` y `excluidos` son de toda la selección; `errores` y `completa`, de las filas que se evaluaron; `exclusiones`, las primeras 20.

**`POST /archivos-carga`** descarga el `archivo` pedido. No se guarda nada en el servidor.

- Con un solo archivo, `archivo` se puede omitir y todo responde como hoy.
- Con varios y sin `archivo`: `400` con `{"detail", "codigo": "definicion_invalida", "codigo_contexto": "archivo_no_elegido", "archivos": <cuántos hay>}`. Con un número que no existe, también con un solo archivo: lo mismo, con `archivo_inexistente`. Nunca se elige uno en silencio.
- Con varios, si el archivo pedido ya no tiene productos en esta selección, también es `archivo_inexistente`, y no un archivo vacío: los datos pudieron cambiar desde la previsualización. Con un solo archivo sin productos, como hoy.
- `X-Carga-Generados` y `X-Carga-Errores` son del archivo; las demás cabeceras, de toda la selección.
- Con varios archivos, el nombre de la tabla es `<numero> <claves de los segmentos> <definición>`, con las claves separadas por un espacio y `sin_segmento` para el bloque común. Es el que anuncia `nombre_archivo`. El número va primero porque `nombre_de_archivo` recorta el final a 80 caracteres. Con un solo archivo, el nombre es el de hoy.
- Una descarga marca la versión como usada; un `400`, no.

## Criterios de aceptación

**Igualdad con lo de hoy (la prueba que manda)**

1. Con la misma cartera sintética, el resultado de `143582b` y el de este corte son iguales, celda por celda (valor, tipo, formato de número de la celda, encabezados y orden), para: una definición en línea con plantillas; una guardada sin segmentar con texto, número, fecha, financiero, celda de texto y valor por defecto; una guardada con `variantes` por Segmento Financiero, con `excluir` y con `usar_por_defecto`; y una por campo. En XLSX, y en CSV y JSON byte por byte.
2. En esos casos, el JSON completo de la previsualización y las cabeceras `X-Carga-*` y `Content-Disposition` son iguales, sin claves nuevas.
3. El JSON canónico que se guarda para esas definiciones es igual, sin la clave `bloques`. `GET` y `POST` de una definición responden sin claves nuevas, y `GET /plataformas` responde lo mismo para `whatsmkt`.
4. Los rechazos de hoy (sin columnas, nombre repetido, variable desconocida, columna fija ausente, movida o de otro tipo) responden igual.

**Modelo y validación**

5. Una definición por Segmento Financiero con seis bloques de distinto número de columnas se guarda y vuelve igual por `GET`.
6. Un solo bloque global sin speech se guarda como `columnas`, sin `bloques`; también como versión nueva de una definición cuya plataforma tiene un revisor, sin error 500.
7. Un bloque global con speech se guarda como un bloque con `segmento: null`.
8. Cada combinación rechazada de la sección 1 responde 400 con el código y el `campo` indicados.
9. `bloque_sin_columnas` nombra el segmento en sus tres casos.
10. Los topes valen por bloque: 100 columnas en cada uno de dos bloques se aceptan; 101 en uno se rechaza y dice cuál.
11. Dos bloques pueden repetir nombres y órdenes de columna; dentro de uno, no.
12. Problemas en dos bloques distintos salen juntos, cada uno con su `segmento`, `columna` y `campo`. Con las columnas del pedido en otro orden que su `orden`, `columna` es la posición en el pedido.
13. Una columna de bloque con `variantes` no vacías o con `origen` se rechaza.
14. Guardar una versión con bloques sobre una con el formato de siempre crea la versión nueva y deja la anterior intacta y generable. Y al revés.
15. Duplicar: el `contenido` de un `GET`, con otro nombre, se crea y queda idéntico, con y sin bloques.

**Plataforma y speech** (con una plataforma registrada solo en las pruebas)

16. Una plataforma que declara `speech` y `admite_bloques` guarda sus speeches. El núcleo no importa ninguna plataforma.
17. Una definición `whatsmkt` con bloques por segmento se rechaza con `plataforma_sin_bloques`, al crear y al guardar una versión.
18. Un speech sin plataforma, o con una que no lo lleva, da `plataforma_sin_speech`.
19. El contexto declarado valida cada speech, y su rechazo lleva `segmento` y `campo: "speech"`. Un speech nulo o en blanco no se valida y se guarda como `null`.
20. `speech_columna_inexistente` y `speech_columnas_desordenadas`, según la tabla. Una columna que el speech no usa, si va al final, se acepta. Un marcador repetido no desordena.
21. Una fija con `admite_variantes` falso que difiere en un bloque se rechaza y nombra ese bloque. Si solo cambia la etiqueta, se acepta. Con `admite_variantes` verdadero, puede variar.
22. Las reglas de columnas fijas y de tipo del resto se revisan en cada bloque.

**Validación sin guardar**

23. `POST /validacion` no escribe nada, y da los mismos problemas que guardar, en el mismo orden, salvo los del nombre. No confunde un problema del speech con uno de una columna.
24. Los dos avisos salen con su código, segmento, columna y campo, aparte de los problemas, y la misma definición se guarda. Una columna vacía que el speech no usa, o vacía con valor por defecto, no avisa. Una plataforma sin speech no da avisos.
25. `archivos` coincide con los grupos y los números que después da la carga de esa misma definición guardada. Se informa también con un problema en otro bloque, y va vacía si la definición no se puede leer.

**Generación**

26. Cada producto sale con el contenido de su segmento. Cambiar, agregar o quitar una columna de un bloque no cambia las filas de los otros.
27. Mismo speech y misma estructura: un archivo, en el orden de la selección, aunque el dato de una columna sea distinto; cada fila lleva el de su segmento.
28. Separan, cada uno por su cuenta: el speech (también por un espacio), el encabezado, el orden, el tipo, el formato que aplica y la celda de texto. No separan: el contenido, el valor por defecto, la etiqueta, el formato que el tipo no aplica, ni una columna que el speech no usa.
29. Con speech salen solo las fijas y las que nombra; sin speech, todas.
30. Con `excluir`, un producto sin segmento sale en `exclusiones` con `sin_segmento`. Con `usar_por_defecto`, usa el bloque común, que se agrupa con los demás si coincide.
31. Con criterio por campo, un valor sin bloque sigue la política.
32. `generados + excluidos = min(disponibles, solicitados)`, sumando todos los archivos.

**API de cargas**

33. La previsualización trae cada archivo con filas, con sus segmentos y su cuenta sobre toda la selección, también uno cuyos productos están después de los primeros 20. Uno sin filas no se lista, y no cambia el número de los demás.
34. Contar no evalúa las columnas de todos los productos: con varios archivos, un error de contenido en un producto fuera de las primeras 20 filas de su archivo no aparece en `errores`.
35. Con un solo archivo por bloques, la previsualización tiene la forma de hoy, sin `archivos`, y lee solo la muestra.
36. Cada archivo se descarga por separado: sus primeras filas, sus cabeceras, su nombre y su número de filas son los que anunció la previsualización. Una definición de 120 caracteres con dos archivos da dos nombres distintos, que empiezan por su número y sus segmentos.
37. `archivo` ausente con varios da `archivo_no_elegido`; fuera de rango, `archivo_inexistente`. Ninguno marca la versión como usada. Con uno solo se puede omitir. Con varios, uno que existe en la definición y no tiene productos da `archivo_inexistente`; con uno solo sin productos, el archivo sale vacío como hoy.
38. `proteger_formulas` y la celda de texto rigen en cada archivo.
39. `POST /texto-enriquecido/previsualizacion` con bloques evalúa cada fila con su bloque, con criterio calculado y por campo.

**Ajustes de la regla de pantalla** (leader_architec, 2026-12-22)

40. `muestra.segmento` da solo las filas de ese segmento. En `primeros_de_seleccion` encuentra las que están después de los primeros 5 productos, respeta `cantidad` y el orden, no lee más páginas al completarla, y no cambia `disponibles`.
41. Con `segmento: null` da las del bloque común, y sin la clave, todas. Un segmento sin productos da `filas` vacía, sin error. Sin bloques, 422.
42. `maximo_columnas` se publica en `GET /plataformas` solo si se declara, y el núcleo no rechaza un speech que lo pasa.
43. `archivo` por encima de lo que hay, con un solo archivo: la previsualización lo ignora y la descarga da `archivo_inexistente`. Es a propósito.

**Contrato**

44. `contratos/openapi.json` y `contrato-api.d.ts` están regenerados, `npm run tipos` pasa sin tocar otro archivo de `frontend/`, y ningún valor de `CodigoTexto` es nuevo.

## Verificación

| Capa | Quién |
|---|---|
| ruff, núcleo, API, contrato, espejos i18n (`test_i18n_*`, `test_codigos_*`), `test_datos_sinteticos` | dev y audit |
| pytest completo sin base (incluye whatsmkt y mowa_mes) | dev al terminar |
| `npm run contrato:comprobar`, `npm run tipos` | dev |
| Mutación a mano de lo que agrupa, reparte y rechaza | audit |
| `@postgres`: guardar y leer bloques en JSONB, y la cadena completa con varios archivos | la escribe el audit; la corre leader_architec |
| `-ConBase`, Vitest y Playwright completos | leader_architec |

## Fuera del corte

- El speech de WhatsMKT, su migración, la campaña, las etiquetas distintas de una misma columna en una carga unida y el retiro de RF-WM-56: T-WM-B19.
- La pantalla y los textos es/en de los códigos nuevos: T-HI-F36. «Generar carga» con varios archivos: T-HI-F37.
- Ordenar solas las macros: lo hace la pantalla (T-HI-F36). El servidor solo rechaza un orden que no cumple.
- Bloques en la definición **en línea** de `/archivos-carga`, que conserva su forma de hoy.

## Plan del dev

El audit no lee esta sección.

1. **Entidades.** `BloqueCarga(segmento, campos, speech=None)` y `DefinicionCarga.bloques = ()` en `mapeo.py`; `CodigoBloques` en `definiciones_columnas.py`; las reglas en `plataformas.py`.
2. **Reutilizar, no duplicar.** Que `DefinicionLeida` dé la vista de cada bloque como otra `DefinicionLeida` (sus campos, `posiciones` y `ordenes`), y que `diagnosticar_leida`, `problemas_de_plataforma` y `_problemas_de_limites` se apliquen a cada vista, poniendo después `segmento` y `campo`. En el generador, un `GeneradorCargas` interno por bloque.
3. **Dos funciones puras, una sola copia de cada regla:** la que deja en cada bloque solo las columnas que salen (necesita las reglas de la plataforma: las fijas y las que nombra el speech) y la que agrupa los bloques en archivos. Las usan `cargar()`, `POST /validacion`, la previsualización y la descarga.
4. **Contar** usa solo el segmento del producto (`segmento_de`) y el grupo de su bloque. La descarga evalúa solo los productos de su archivo. Los días ajustados se calculan si los usa el criterio o una columna.
5. **Trampas conocidas:**
   - `_sin_origenes` lee los orígenes de `columnas`; con un bloque global que se vuelve `columnas`, la lista de orígenes queda vacía y `origenes[p]` revienta;
   - `diagnosticar` construye el generador: los rechazos con código propio van antes, y no se informan dos veces;
   - los campos nuevos de respuesta usan `exclude_if` y `json_schema_serialization_defaults_required=False`, como `ProblemaTextoRespuesta`;
   - `_a_json` descarta los nulos: `segmento: null` y `speech: null` llegan ausentes al lector;
   - `previsualizar_texto.py` recorre `definicion.campos` en `_funciones_no_admitidas` y en `_ejemplos_por_segmento`.
6. **De T-HI-F34** (`auto_cusco_wt_hif34`, solo lectura) sirve la regla de la columna fija y sus pruebas, con el código en `codigo_contexto`.

## Cierre

- **Archivos del dev:**
  - nuevos: `backend/app/core/services/mapeo_campos/bloques.py` (qué columnas salen y qué bloques comparten archivo) y `backend/tests/test_definiciones_bloques.py`;
  - en `backend/app/core/`: `entities/{mapeo,plataformas,definiciones_columnas}.py`, `services/mapeo_campos/{serializacion,generador,diagnostico}.py`, `services/definiciones_columnas/{plataformas,servicio}.py`, `services/generacion_cargas/servicio.py` y `services/previsualizar_texto.py`;
  - en `backend/app/api/`: `archivos_carga.py`, `definiciones_columnas.py` y `texto_enriquecido.py`;
  - `contratos/openapi.json` y `frontend/src/lib/contrato-api.d.ts`, regenerados;
  - `backend/tests/test_contrato_openapi.py`: seis campos más en la lista de los que a veces no viajan.
- **Archivos del audit** (`backend/tests/`): `test_hi_b15_{igualdad,definiciones,generacion,bordes,postgres}_aceptacion.py`, `test_hi_b15_igualdad_referencia.json`, `hi_b15_comun.py` y `hi_b15_igualdad_generador.py`.
- **Documentos técnicos validados:** ninguno.
- **Capas corridas** (leader_architec, 2026-12-22): pytest completo sin base, 6151 pasan y 476 se saltan; `@postgres` sobre `auto_cusco_test`, 476; `alembic upgrade head` y `alembic check`, sin cambios; Vitest, 2221; `ruff`, `contrato:comprobar` y `npm run tipos`, en verde.
- **Comparación con lo guardado:** las dos versiones del código sobre `auto_cusco_revision`, con las definiciones y campañas que hay en ella: 76 respuestas y archivos iguales, 133 564 filas, ninguna diferencia.
- **Volumen** (dos sábanas sintéticas de 46 000 filas): descargar, 2,3 s, igual que con el contenido por segmento de hoy; previsualizar varios archivos, 2,2 s; `muestra.segmento`, 0,2 s, y 2,2 s si el segmento no tiene productos.
- **No corridas:** Playwright, porque del frontend solo cambian los tipos generados; lo corre el CI.
- **Audit:** los criterios 1 a 44 pasan, y la igualdad con `143582b`, 56 de 56. Primer veredicto (2026-12-22): no aprobado, por un solo rojo: con varios archivos y ninguno con filas, `archivos` no viajaba. El dev lo corrigió en la primera vuelta y la prueba pasa.
  - **Mutación,** en una copia fuera del worktree: 41 mutantes, 39 muertos. Los otros dos son equivalentes: la política ignorada, porque un bloque común con `excluir` no se puede guardar, y el conteo de solo los archivos evaluados, que no se ve desde fuera. Fue antes de la corrección de la vuelta 1.
  - **Pruebas débiles:** el criterio 40 depende de que la cartera de la prueba sea mayor que una página.
- **Pruebas con base, corregidas al correrlas:** tres de `test_hi_b15_postgres_aceptacion.py` fallaban por su montaje (el speech iba en la columna y faltaba el contexto que lo valida), no por el código.
- **Pendiente aparte:** `scripts/medir_generacion.py` no corre desde que la ingesta usa `LectorTabla`: le pasa `LectorCalamine`.
- **Definición sin columnas:** responde igual que en `143582b`, en línea (422) y guardada (400), comparado corriendo los dos códigos.
- **Diseño:** sin pantalla.
- **OK del dueño:** 2026-12-23, para subirlo, abrir el PR y fusionarlo con el CI en verde. No cambia ninguna pantalla.

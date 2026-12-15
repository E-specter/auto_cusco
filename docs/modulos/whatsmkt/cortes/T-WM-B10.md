# T-WM-B10 — Resolver las variables del mensaje en columnas de macro, y el tope de 5 macros

- **Origen:** fase B del motor, aprobada por el dueño; encargo de leader_architec del 2026-12-15.
- **RF:** RF-WM-46, RF-WM-47 (la parte del guardado), RF-WM-49 y RF-WM-50. Reglas técnicas: §6.1 de [plan.md](../plan.md).
- **Complejidad:** normal. Núcleo puro y un validador: sin migración, sin endpoint nuevo y sin concurrencia.
- **Worktree:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_wmb10`, rama `feat-wm-b10`, desde `main` (`cf40dfb`).
- **Va en paralelo con T-WM-D2.** Lo que este corte usa de D2 es solo el texto del código nuevo (ver «Textos»).

## Objetivo

1. Una función pura que convierte la expresión del editor del mensaje en el texto plano que se guarda, y dice qué columnas de macro agrega a la definición y cuáles reusa.
2. El guardado de un mensaje rechaza el que use más de 5 macros distintas.

T-WM-B11 arma la API de resumen y de guardado conjunto sobre esta función.

## Interfaz pública

### `resolver_macros`

Módulo `app.core.services.plataformas.whatsmkt.macros`:

```python
def resolver_macros(
    definicion: DefinicionLeida,
    expresion: Expresion,
    etiquetar: Callable[[NodoVariable], str | None] = lambda _: None,
) -> MacrosResueltas: ...

@dataclass(frozen=True)
class ColumnaDeMacro:
    numero: int              # n de [$MACROn$]: la columna n + 1 de la definición
    variable: NodoVariable   # la variable con sus funciones que lleva la columna

@dataclass(frozen=True)
class MacrosResueltas:
    texto: str                          # el mensaje en texto plano, con [$MACROn$] y [whatsapp]
    definicion: DefinicionLeida         # la definición con las columnas nuevas al final
    nuevas: tuple[ColumnaDeMacro, ...]  # en el orden en que se agregaron
    reusadas: tuple[ColumnaDeMacro, ...]  # columnas que ya estaban, sin repetir, en el orden del texto
```

- `DefinicionLeida` es la de `app.core.services.mapeo_campos.serializacion`. Su columna 1 es `número`; la columna `k + 1` es la macro `k` (RF-WM-11).
- `Expresion`, `NodoTexto`, `NodoVariable` y `LlamadaFuncion` son las de `app.core.entities.texto_enriquecido`.
- **Cada nodo se convierte así:**
  - `NodoTexto`: su valor, tal cual.
  - `NodoVariable` llamada `macroN`, con N un entero sin ceros a la izquierda desde 1 (`macro[1-9][0-9]*`), sin funciones: `[$MACRO<N>$]` (p. ej. `macro7` da `[$MACRO7$]`). No se comprueba que la macro exista; eso sigue en `macro_inexistente` (RF-WM-25). Un nombre como `macro0`, `macro01` o `macro` no es una macro: se trata como variable de la cartera.
  - `NodoVariable` llamada `whatsapp`, sin funciones: `[whatsapp]` (RF-WM-51).
  - Cualquier otra `NodoVariable` (una variable de la cartera, con o sin funciones): `[$MACROk$]`, donde `k` es la columna reusable idéntica o, si no hay, una columna nueva.
- **Columna reusable** (§6.1 del plan): una columna de macro (no `número`) cuya `expresion` tiene un solo nodo, una `NodoVariable` igual a la del mensaje (mismo nombre, mismas funciones en el mismo orden, mismos parámetros y misma `obligatoria`), sin `variantes` y sin `valor_por_defecto`. Si hay varias, la de menor número. Una columna sin `expresion`, compuesta, con texto fijo o con valor por defecto nunca se reusa.
- **Columna nueva:** va al final, con `nombre` `[$MARCROk$]` (`ENCABEZADO_MACRO` de `plataforma.py`), `tipo` texto, `celda_texto=True`, `plantilla=""`, `expresion` con ese único nodo, `etiqueta = etiquetar(nodo)`, y `orden` el mayor de `ordenes` más 1. Su `posiciones` sigue la misma cuenta.
- **Errores:** `macroN` o `whatsapp` con funciones lanza `ExpresionInvalida` con un `Problema(CodigoTexto.FUNCION_NO_ADMITIDA, …, nodo=<índice del nodo>, funcion=<posición>, nombre=<función>)` por cada función, como `problemas_de_funciones` del motor. No hay código nuevo para esto.
- **La etiqueta de una columna nueva** la da `etiquetar`. T-WM-D2 (§17.4 de `whatsmkt-interfaz.md`) la fija como la expresión completa del nombre accesible de la píldora, sin comillas: «Titular, con mayúsculas, primeros caracteres 8». Ese texto lo arma el frontend con sus traducciones (§13.5 del motor), así que el núcleo no lo produce: **F5 la envía y B11 la pasa por `etiquetar`.** En este corte, por defecto, la columna nueva va sin etiqueta.
- **Valor por defecto:** la columna nueva va sin valor por defecto (§6.1 del plan); un producto sin el dato se excluye con `macro_vacia`. El dueño lo confirmó el 2026-12-15 (D2-2).

### El tope de 5 macros

- `app.core.entities.whatsmkt`:
  - constante `MAXIMO_MACROS_POR_MENSAJE = 5`, con comentario `DU-WM-1`;
  - código nuevo `CodigoWhatsmkt.DEMASIADAS_MACROS = "demasiadas_macros"`, con parámetros `{n, maximo}`: `n` es la cantidad de macros distintas del mensaje y `maximo` el tope.
- `app.core.services.plataformas.whatsmkt.mensaje.validar_tope_macros(texto: str, maximo: int = MAXIMO_MACROS_POR_MENSAJE) -> None`: lanza `ErrorWhatsmkt` con ese código si el texto usa más de `maximo` macros distintas. Una macro repetida cuenta una vez y `[whatsapp]` no cuenta (S-WM-11).
- `reglas_del_mensaje` (en `contexto.py`) suma esta regla después de emojis y largo: se aplican las tres aunque falle una. Al guardar un texto del contexto `whatsmkt.mensaje`, el problema sale como `REGLA_DEL_CONTEXTO`, con `codigo_contexto="demasiadas_macros"` y `parametros={"n": …, "maximo": 5}`, por el mismo camino que `mensaje_largo` (el 400 `texto_guardado_invalido` que ya existe para guardar un texto, con sus problemas).

## Textos

- La clave `whatsmkt.codigo.demasiadas_macros` (es y en) **la escribe leader_designer en T-WM-D2.** Hasta que esté, `test_codigos_whatsmkt.py::test_cada_codigo_tiene_su_traduccion` falla, y es lo esperado: este corte no inventa el texto ni toca `es.json` / `en.json`.
- Los parámetros de esa clave son `{n}` y `{maximo}`.

## Criterios de aceptación

**Conversión a texto plano**

1. Una expresión de solo texto devuelve ese texto, la definición sin cambios y `nuevas` y `reusadas` vacías.
2. `macroN` sin funciones se convierte en `[$MACRO<N>$]`, y `whatsapp` en `[whatsapp]`, sin tocar la definición, aunque la macro N no exista en ella.
3. El orden y el contenido del texto se conservan: texto, macros, `[whatsapp]` y variables de la cartera salen en el orden de los nodos, sin espacios ni separadores agregados.

**Columnas nuevas y reusadas (RF-WM-46, RF-WM-49)**

4. Una variable de la cartera sin columna idéntica agrega una columna al final de la definición, y el texto lleva `[$MACROk$]`, donde `k` es el número de esa macro (la cantidad de columnas de macro que ya había más 1). La columna nueva tiene nombre `[$MARCROk$]`, tipo texto, celda de texto, la expresión con ese único nodo, la etiqueta que da `etiquetar` y el orden siguiente al mayor.
5. Una variable de la cartera con una columna idéntica la reusa: el texto lleva su `[$MACROk$]`, la definición no cambia y la columna sale en `reusadas`.
6. No es idéntica, y por tanto se agrega una nueva, una columna con la misma variable y: otra función, las mismas funciones en otro orden, otro parámetro, texto fijo además de la variable, otra variable además, un valor por defecto, variantes por segmento u otro valor de `obligatoria`.
7. Si hay varias columnas idénticas, se reusa la de menor número.
8. La misma variable repetida en el mensaje agrega una sola columna, y las dos apariciones llevan el mismo `[$MACROk$]`. Dos variables distintas sin columna agregan dos columnas, en el orden en que aparecen.
9. Una columna nueva creada por un nodo anterior del mismo mensaje se reusa en uno posterior idéntico, y sale solo en `nuevas`, no en `reusadas`.

**Propiedades (RF-WM-49, RF-WM-50)**

10. **Nunca modifica una columna existente:** las columnas de la definición de entrada, con su orden, salen iguales y en las mismas posiciones en la de salida; solo se agregan al final. La definición de entrada no cambia (es inmutable).
11. **Idempotencia:** resolver otra vez la misma expresión sobre la definición devuelta no agrega columnas (`nuevas` vacía) y da el mismo texto.
12. **Ida y vuelta:** cada `[$MACROk$]` del texto que viene de una variable de la cartera apunta a una columna de la definición devuelta cuya expresión es exactamente esa variable con sus funciones.
13. **Serializable:** la definición devuelta pasa por `definicion_a_dict` y `definicion_desde_dict` (con `TABLA_RANGOS_POR_DEFECTO` y `VARIABLE_DIAS_AJUSTADOS`), y su `definicion` y sus `ordenes` vuelven iguales.

**Errores**

14. `macroN` o `whatsapp` con una función lanza `ExpresionInvalida` con `funcion_no_admitida`, ubicada en su nodo y la posición de la función. No se devuelve un resultado a medias.

**Tope de 5 macros (RF-WM-47)**

15. `validar_tope_macros` acepta un texto con 5 macros distintas y rechaza uno con 6, con `demasiadas_macros` y `{n: 6, maximo: 5}`.
16. Una macro repetida cuenta una vez: un texto con `[$MACRO1$]` siete veces pasa. `[whatsapp]` no cuenta: 5 macros y `[whatsapp]` pasan.
17. Guardar un texto del contexto `whatsmkt.mensaje` con 6 macros distintas se rechaza con el problema `regla_del_contexto` y `codigo_contexto="demasiadas_macros"`, con sus parámetros. Con 5, se guarda.
18. Las tres reglas del mensaje se informan juntas: un texto con emoji, largo de más y 6 macros devuelve los tres problemas, en el orden emoji, largo y macros.
19. El enum tiene 31 códigos y el nuevo está entre ellos (se actualiza `test_codigos_whatsmkt.py::test_son_30_codigos…`).

## Capas

- **Núcleo:** pytest de `resolver_macros` y `validar_tope_macros`, con dobles. Las propiedades 10 a 13 sin Hypothesis (el proyecto no lo tiene): con un generador propio de expresiones y definiciones sintéticas, con `random.Random(semilla)` fija y al menos 200 casos.
- **Validador del contexto:** pytest del servicio de textos guardados con el contexto `whatsmkt.mensaje` (criterio 17), en memoria.
- **Suite sin base completa,** con turno `pytest`.
- **Formato:** `ruff format` y `ruff check`.
- **Contrato:** no cambia la forma de ningún endpoint, pero `CodigoWhatsmkt` sale como enum en `contratos/openapi.json`: el código nuevo lo cambia. Se regenera `openapi.json` (solo suma `demasiadas_macros`), y leader_architec corre `npm run tipos`.
- **No aplican:** `@postgres` (no hay SQL), Vitest, Playwright y capturas (no hay pantalla).
- **Mutación a mano:** el audit, en una copia desechable.

## Fuera del corte

- **El contexto del editor con funciones** (`admite_funciones=True` y las variables de la cartera en `whatsmkt.mensaje`, §6.2 del plan). Prenderlo sin el guardado conjunto deja insertar en `main` variables que todavía no se pueden guardar. Va con T-WM-B11 o T-WM-F5.
- **El tope al crear y al previsualizar la campaña** (RF-WM-47). Hoy la previsualización avisa sin bloquear (`whatsmkt-interfaz.md` §14.3, provisional). Decide leader_architec con leader_designer.
- La API de resumen y de guardado conjunto, la versión base y el 409 (T-WM-B11).
- El formato de la etiqueta de una columna nueva (T-WM-D2, y lo pasa T-WM-B11).
- La clave i18n del código nuevo (T-WM-D2).

## Cierre

- **Fecha:** 2026-12-15. Rama `feat-wm-b10`, desde `cf40dfb`.
- **Qué entra:**
  - de dev_backend_whatsmkt:
    - `macros.py` (nuevo);
    - `validar_tope_macros` en `mensaje.py`;
    - la regla en `contexto.py`;
    - `MAXIMO_MACROS_POR_MENSAJE` y `DEMASIADAS_MACROS` en `entities/whatsmkt.py`;
    - `test_whatsmkt_macros.py` (nuevo);
    - `test_codigos_whatsmkt.py` (31 códigos);
    - `contratos/openapi.json` (solo suma `demasiadas_macros` al enum).
  - de audit_whatsmkt: `test_whatsmkt_macros_aceptacion.py`, `test_whatsmkt_macros_propiedades_aceptacion.py` y `test_api_whatsmkt_macros_aceptacion.py`.
  - de coordinator_whatsmkt: este corte, y sus filas en `tareas.md` y el README.
- **Vueltas:** dos de corrección sobre la entrega inicial.
  1. Regenerar el contrato, que el corte había dado por no afectado.
  2. Corregir H1 del audit: `\d` aceptaba dígitos Unicode en `macroN`.
- **Verificación:**
  - `ruff format` y `ruff check` limpios;
  - suite sin base con turno: 5569 passed, 431 skipped y 1 failed, el esperado (`test_cada_codigo_tiene_su_traduccion`, que espera la clave de D2);
  - mutación a mano: 16 mutantes y 2 de repetición de M16 en una copia desechable, todos atrapados;
  - los sha256 de los archivos del dev no cambiaron durante la auditoría.
- **Lo que hizo leader_architec:**
  - la clave `whatsmkt.codigo.demasiadas_macros` en `es.json` y `en.json`, con el texto de D2 (§17.9);
  - `npm run contrato` para el enum nuevo: `contrato-api.d.ts` cambia una línea y `contrato:comprobar` coincide.
- **Verificación final (leader_architec), con los archivos tal como entran:**
  - suite sin base: 5570 pasan, 431 saltadas y ninguna falla; incluye los espejos de textos y `test_codigos_whatsmkt`;
  - Vitest completo: 1865 de 1865;
  - `npm run tipos` (`astro sync` y `tsc`): sin errores;
  - no se corrieron `@postgres`, porque no hay SQL, ni Playwright, porque no hay pantalla nueva. El e2e completo lo corre el CI.
- **OK del dueño:** 2026-12-15, con el túnel sobre `auto_cusco_revision`: el mensaje con 6 macros distintas no se guarda.

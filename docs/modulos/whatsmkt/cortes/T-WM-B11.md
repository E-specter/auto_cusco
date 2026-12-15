# T-WM-B11 — El resumen y el guardado conjunto del mensaje con sus columnas, con el 409 de la carrera

- **Origen:** fase B del motor; encargo de leader_architec del 2026-12-15.
- **RF:** RF-WM-45 (el contexto con funciones), RF-WM-46, RF-WM-47 (la campaña), RF-WM-48 y RF-WM-49. Reglas: §6.1 de [plan.md](../plan.md) y §17.1, §17.5 a §17.7 de [whatsmkt-interfaz.md](../../../whatsmkt-interfaz.md).
- **Complejidad:** alta. Cambia el contrato de la API y tiene concurrencia. Sin migración.
- **Worktree:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_wmb11`, rama `feat-wm-b11-f5`, desde `feat-wm-b10` (`050e7a5`). T-WM-F5 sigue en esta misma rama: los dos entran a `main` en el mismo PR.
- **Usa** `resolver_macros` de T-WM-B10 (`plataformas/whatsmkt/macros.py`), sin cambiar su firma.

## Objetivo

1. Un endpoint que dice, sin escribir nada, qué pasaría al guardar el mensaje: su versión, la de la definición y las columnas nuevas y reusadas.
2. Un endpoint que guarda primero la definición y después el mensaje, sobre la versión de la definición que vio el usuario, y responde 409 si cambió.
3. El contexto del editor `whatsmkt.mensaje` con funciones y las variables de la cartera.
4. `demasiadas_macros` en la previsualización y la creación de la campaña.
5. `[$MACROn$]` solo con dígitos ASCII en `mensaje.py`.

## Interfaz pública

Router nuevo `app/api/whatsmkt_mensajes.py`, prefijo `/whatsmkt/mensajes`, registrado en `main.py`. Dependencia de FastAPI `obtener_servicio_guardado_de_mensaje`. Servicio `GuardadoDeMensajeService` en `app.core.services.plataformas.whatsmkt.guardado`, con métodos `resumen(...)` y `guardar(...)`. Los modelos Pydantic de respuesta llevan `Whatsmkt` en el nombre y no repiten el de otro módulo.

### Cuerpo común (`PeticionGuardadoWhatsmkt`)

```json
{
  "texto_id": 12,
  "nombre": "Preventivo",
  "expresion": { "nodos": [ ... ] },
  "etiquetas": { "1": "Titular, con mayúsculas" }
}
```

- `texto_id`: el mensaje (texto guardado del contexto `whatsmkt.mensaje`) o `null` si es nuevo.
- `nombre`: obligatorio si `texto_id` es `null`, con las reglas de nombre de los textos guardados; se ignora si hay `texto_id`.
- `expresion`: la del editor, con la forma `ExpresionEntrada` del motor (`app/api/texto_enriquecido.py`).
- `etiquetas`: opcional. Clave, el índice (desde 0, en texto) de un nodo de `expresion`; valor, la etiqueta de la columna nueva que ese nodo cree (§17.4: el nombre accesible de la píldora, sin comillas). Se pasa a `resolver_macros` por `etiquetar`. Una etiqueta vacía, solo de espacios o de más de `LARGO_MAXIMO_ETIQUETA` (120) caracteres es un 422. Un índice que no es una variable de la cartera se ignora, y una columna nueva sin etiqueta va sin ella. Si la misma variable aparece dos veces, vale la etiqueta del primer nodo.
- En el guardado se suman `definicion_id` (entero o `null`) y `version_base` (entero o `null`): la definición y la versión sobre las que se armó el resumen, tal como las devolvió `definicion.id` y `definicion.version_actual`.

### `POST /whatsmkt/mensajes/resumen-guardado` → 200 `ResumenGuardadoWhatsmktRespuesta`

No escribe nada: ni la definición, ni el mensaje, ni `usada_en`.

```json
{
  "texto": "Hola [$MACRO3$], tu cuota vence el [$MACRO2$]",
  "mensaje": { "id": 12, "nombre": "Preventivo", "version_actual": 2, "version_nueva": 3 },
  "definicion": { "id": 5, "nombre": "Contactos WhatsMKT", "version_actual": 4, "version_nueva": 5 },
  "nuevas":   [ { "macro": 3, "columna": 4, "etiqueta": "Titular, con mayúsculas" } ],
  "reusadas": [ { "macro": 2, "columna": 3, "etiqueta": "Vencimiento" } ]
}
```

- `texto`: el que se guardaría, el de `resolver_macros`.
- `mensaje.version_actual` es `null` y `version_nueva` es 1 si el mensaje es nuevo.
- `definicion`: la definición por defecto de la configuración (S-WM-10), o `null` si no hay. `version_nueva` es `null` si no hay columnas nuevas.
- `nuevas` y `reusadas`: en el orden de `resolver_macros`. `macro` es el `n` de `[$MACROn$]` en la definición; `columna`, su posición en la definición, contando `número` como la 1 (`columna = macro + 1`). `etiqueta` puede ser `null`.

### `POST /whatsmkt/mensajes/{texto_id}/guardar-con-columnas` y `POST /whatsmkt/mensajes/guardar-con-columnas` → 200 `ResumenGuardadoWhatsmktRespuesta`

El primero agrega una versión al mensaje `texto_id`; el segundo crea un mensaje nuevo con `nombre` (versión 1). Responden con lo que quedó guardado, en la misma forma del resumen: `version_nueva` es la versión escrita y `definicion.version_nueva` es `null` si no se agregaron columnas.

**La regla de concurrencia:**

1. Todo guardado conjunto corre dentro de un **candado de whatsmkt** (`candado`, ver abajo), así que dos guardados conjuntos nunca se intercalan.
2. Dentro del candado, si la definición por defecto de ahora no es `definicion_id`, o su versión vigente no es `version_base`, responde **409 `definicion_desactualizada`** y no escribe nada.
3. Recalcula en el servidor `resolver_macros` sobre la definición vigente: nunca toma números de columna del cliente.
4. Valida todo lo que puede fallar antes de escribir: la expresión, las reglas del mensaje sobre el texto final, el texto (existe, es del contexto, está habilitado) o el nombre nuevo (válido y no repetido), y la definición con sus columnas nuevas.
5. Escribe la definición con `DefinicionesColumnasService.agregar_version`, solo si hay columnas nuevas, y después el mensaje con `TextosGuardadosService` (`agregar_version` o `crear`).
6. Si la definición se escribió y el mensaje no (`soloDefinicion`, §17.7), responde el error del mensaje con su estado y su cuerpo de siempre, más `definicion_guardada: {id, nombre, version}`. La definición queda con columnas que nadie usa todavía (RF-WM-25 lo permite), y un resumen nuevo sobre esa versión las muestra en `reusadas`.

**El candado:** `GuardadoDeMensajeService` recibe `candado: Callable[[], AbstractContextManager[object]]`. En producción es un candado de PostgreSQL tomado en una transacción propia del adaptador de whatsmkt (`pg_advisory_xact_lock` con una clave fija del módulo, o `SELECT … FOR UPDATE` de la fila de configuración), que se suelta al salir. En las pruebas, `threading.Lock` o `contextlib.nullcontext`.

**Límite conocido:** el candado ordena los guardados conjuntos entre sí. Un guardado del constructor de columnas (herramientas) que caiga entre el paso 2 y el 5 no se detecta, porque `agregar_version` de las definiciones no tiene versión base. Cerrarlo pide a herramientas un `version_base` opcional en `agregar_version`; queda como pedido, fuera del corte.

### Errores

| Estado | `codigo` | Cuándo | Cuerpo |
|---|---|---|---|
| 400 | `texto_guardado_invalido` (`CodigoTexto`) | La expresión no vale en el contexto (variable desconocida, función o parámetro inválidos, `funcion_no_admitida` en una macro o en `[whatsapp]`), el texto no cumple las reglas del mensaje (vacío, emoji, largo, `demasiadas_macros`) o el nombre nuevo no vale | El de `POST /textos-guardados`: `{detail, codigo, problemas}` con su ubicación |
| 404 | el de los textos guardados | `texto_id` no existe, o es de otro contexto | `{detail, codigo}` |
| 409 | `texto_guardado_deshabilitado` / `nombre_repetido` | Como en los textos guardados | `{detail, codigo}` |
| 409 | `definicion_desactualizada` (`CodigoWhatsmkt`, **nuevo**) | Solo en el guardado: la regla de concurrencia, paso 2 | `{detail, codigo, definicion_id, nombre, version}` de la definición por defecto de ahora; los tres van `null` si ya no hay |
| 422 | — | Cuerpo mal formado, o una etiqueta inválida | El 422 de FastAPI |
| 400 | `definicion_invalida` (`CodigoTexto`) | La definición con sus columnas nuevas no pasa el validador del constructor (se pre-valida antes de escribir) | El 400 del constructor, con sus problemas |
| 500 | — | Un error que no es de dominio (p. ej. la base) al escribir el mensaje, con la definición ya escrita | El 500 genérico, **sin** `definicion_guardada`. No se pierde nada: un resumen nuevo muestra esas columnas en `reusadas` (decisión del coordinator, 2026-12-15, hallazgo del audit) |

Con una definición por defecto, una variable de la cartera es válida; sin ella, es `variable_desconocida` (§17.2: sin definición no hay dónde agregar columnas).

### El contexto del editor (RF-WM-45, §6.2 del plan)

`contexto_mensaje_texto` y `ConstructorContextoMensaje` (`contexto_texto.py`):

- `admite_funciones=True`;
- con definición por defecto, las variables son: sus macros (tema «Columnas del archivo», como hoy), las variables de la cartera (las mismas del contexto `cartera`: nombre, tipo, clave de etiqueta y tema) y el «Enlace de WhatsApp»;
- sin definición por defecto, solo el «Enlace de WhatsApp»;
- `clave_alcance=None`: se retira la línea `textoEnriquecido.alcance.whatsmkt.mensaje` (§17.2). La clave de `es.json` / `en.json` la retira F5.

Para pasar el catálogo de la cartera al constructor puede hacer falta tocar la línea de `obtener_constructor_contexto_mensaje_whatsmkt` en `app/api/texto_enriquecido.py` (de herramientas), como ya hace `contexto_speech`. Solo esa línea, y se dice en el informe.

### La campaña (RF-WM-47, §17.5)

`previa.py` suma `mensaje.validar_tope_macros` a las reglas del mensaje de cada campaña, después del largo. El problema sale en `problemas` con `codigo=demasiadas_macros`, su segmento y `{n, maximo}`. Como `crear` exige una previsualización sin problemas, la creación también se rechaza.

### `mensaje._MACRO`

`[$MACROn$]` se reconoce solo con dígitos ASCII (`[0-9]`), como `_MACRO_ESCRITA` desde H1 de B10.

## Textos

- `whatsmkt.codigo.definicion_desactualizada` en `es.json` y `en.json`, con el texto de §17.9: es `La definición {nombreCitado} cambió mientras tanto: ahora está en la versión {version}. Revisa el resumen: los números de columna pueden ser otros.` El backend manda `nombre` y `version`; el frontend arma `{nombreCitado}` con las comillas del idioma. La escribe el dev (su hook lo permite), para que pase `test_codigos_whatsmkt`.
- Las claves `whatsmkt.guardado.*`, `whatsmkt.aviso.*` y `whatsmkt.macro.*` son del frontend: las suma F5.

## Criterios de aceptación

**Resumen**

1. El resumen de un mensaje existente con una variable de la cartera sin columna idéntica da el texto con `[$MACROk$]`, `mensaje.version_nueva = version_actual + 1`, `definicion.version_nueva = version_actual + 1`, y la columna en `nuevas` con su `macro`, su `columna` (`macro + 1`) y la etiqueta enviada.
2. Con una columna idéntica, esa columna sale en `reusadas`, `nuevas` va vacía y `definicion.version_nueva` es `null`.
3. Para un mensaje nuevo (`texto_id: null`), `mensaje.id` y `version_actual` son `null` y `version_nueva` es 1.
4. El resumen no escribe nada: después de pedirlo, la definición y el mensaje tienen las mismas versiones y la misma vigente, y no se creó ningún texto.
5. Sin definición por defecto, una expresión con solo texto y `[whatsapp]` da `definicion: null`; con una variable de la cartera da 400 `texto_guardado_invalido` con `variable_desconocida`.
6. Una expresión que no vale (función inexistente, parámetro inválido, función sobre `macroN` o `whatsapp`) da 400 `texto_guardado_invalido` con el problema ubicado en su nodo.
7. Un texto final con más de 5 macros distintas da 400 `texto_guardado_invalido` con `regla_del_contexto` / `demasiadas_macros` y `{n, maximo: 5}`, en el resumen y en el guardado, y en el guardado no escribe nada.
8. Una etiqueta vacía, de solo espacios o de 121 caracteres da 422. Una de 120 vale y llega a la columna nueva.

**Guardado**

9. Con la versión base vigente, guarda la definición con las columnas nuevas al final y, después, el mensaje con el texto de `resolver_macros`. La respuesta coincide con el resumen pedido justo antes, con las versiones escritas.
10. **Orden:** la versión nueva de la definición existe antes de que se escriba el mensaje. Si escribir el mensaje falla, la definición nueva queda guardada (ver 13).
11. Sin columnas nuevas, no se escribe ninguna versión de la definición y sí el mensaje; `definicion.version_nueva` es `null`.
12. **409:** si la versión vigente no es `version_base`, o la definición por defecto no es `definicion_id`, responde 409 `definicion_desactualizada` con `definicion_id`, `nombre` y `version` de la de ahora, y no escribe ni la definición ni el mensaje.
13. **`soloDefinicion`:** si la definición se escribió y el mensaje falló, responde el error del mensaje con `definicion_guardada: {id, nombre, version}`. Un resumen nuevo sobre esa versión muestra esas columnas en `reusadas` y `nuevas` vacía.
14. **La carrera:** dos guardados conjuntos a la vez, desde la misma versión base y con variables distintas, terminan con uno en 200 y el otro en 409. La definición final tiene las columnas del primero y el mensaje del primero apunta a su columna. Ninguna columna cambia de expresión.
15. Crear con `POST /whatsmkt/mensajes/guardar-con-columnas` deja un texto nuevo del contexto `whatsmkt.mensaje`, versión 1. Sin `nombre`, o con uno repetido, no escribe nada.
16. Un `texto_id` inexistente o de otro contexto da 404, y uno deshabilitado 409 `texto_guardado_deshabilitado`, sin escribir la definición.
17. El servidor no usa números de columna del cliente: el texto guardado sale de `resolver_macros` sobre la definición vigente.

**Contexto, campaña y regex**

18. El contexto `whatsmkt.mensaje` con definición por defecto admite funciones y ofrece sus macros, las variables de la cartera y `whatsapp`; sin definición, solo `whatsapp`. No lleva `clave_alcance`.
19. La previsualización de una campaña cuyo mensaje tiene 6 macros distintas lleva el problema `demasiadas_macros` con su segmento y `{n: 6, maximo: 5}`, y crear esa campaña se rechaza. Con 5, no hay problema.
20. `[$MACRO١$]` (un dígito no ASCII) no es una macro: no cuenta para el tope, `renumerar` y `vista` lo dejan igual, y `marcadores_del_texto` no lo devuelve.
21. `CodigoWhatsmkt` tiene 32 códigos, con `definicion_desactualizada`, y su clave existe en `es.json` y `en.json`.
22. `contratos/openapi.json` está al día (`test` de contrato del backend en verde), y ningún esquema nuevo repite el nombre de otro.

## Capas

- **Núcleo:** pytest de `GuardadoDeMensajeService` con dobles en memoria (definiciones, textos, whatsmkt y el candado).
- **API:** `TestClient`, sustituyendo la dependencia.
- **Concurrencia en memoria:** la carrera del criterio 14 con dos hilos y `threading.Lock` como candado, con un doble que detiene la escritura de la definición para forzar el cruce.
- **`@postgres`** (las corre solo leader_architec, sobre `auto_cusco_test`): el candado real, el orden de escritura, el 409 real y la carrera con dos conexiones. Limpian lo que crean.
- **Suite sin base completa,** con turno `pytest`. Incluye `test_codigos_whatsmkt`, los `test_i18n_*` y `test_datos_sinteticos`.
- **Formato:** `ruff format` (no solo `--check`) y `ruff check`.
- **Contrato:** se regenera `contratos/openapi.json`; leader_architec corre `npm run contrato` y `npm run tipos`.
- **Mutación a mano:** el audit, en una copia desechable, con los sha256 de los archivos del dev antes y después.
- **No aplican:** Vitest, Playwright y capturas (no hay pantalla; van en F5). Migración: no hay.

## Fuera del corte

- La pantalla: el diálogo del resumen, el 409 y `soloDefinicion` (T-WM-F5).
- El uso de cada macro por mensaje (RF-WM-50, `GET` para T-WM-F6): el §6.2 del plan lo ponía aquí; va con F6 o en un corte propio.
- La versión base del mensaje: dos ediciones del mismo mensaje a la vez siguen como hoy (la última gana).
- `version_base` en `agregar_version` de las definiciones (herramientas), que cierra el límite conocido.
- B15 (numeración por orden de aparición) y B16 (macro en uso en el constructor).

## Cierre

- **Fecha:** 2026-12-15. Rama `feat-wm-b11-f5`, desde `feat-wm-b10` (`050e7a5`). Sin migración.
- **Qué entra:**
  - de dev_backend_whatsmkt: `guardado.py` y `app/api/whatsmkt_mensajes.py` (nuevos); `mensaje.py` (`[0-9]`), `previa.py` (tope), `contexto_texto.py` (funciones y cartera), `entities/whatsmkt.py` (32 códigos), `repositorio_whatsmkt_postgres.py` (`bloquear_guardado_de_mensaje`, `pg_advisory_xact_lock`), `main.py`; `app/api/texto_enriquecido.py` (de herramientas: solo la dependencia del constructor del contexto); `contratos/openapi.json`; `es.json` y `en.json` (suma `whatsmkt.codigo.definicion_desactualizada`, retira `textoEnriquecido.alcance.whatsmkt.mensaje`); `frontend/e2e/datos/catalogo-whatsmkt-mensaje.json` (regenerado); pruebas `test_whatsmkt_guardado.py`, `test_api_whatsmkt_mensajes.py`, `ayudas/guardado_whatsmkt.py`, `test_whatsmkt_guardado_postgres.py`, y los ajustes de `test_codigos_texto_enriquecido.py`, `test_codigos_whatsmkt.py`, `test_whatsmkt_catalogo_fixture_frontend.py`, `test_whatsmkt_contexto_texto.py`, `test_whatsmkt_crear.py`, `test_whatsmkt_mensaje.py`, `test_whatsmkt_previa_mensaje.py`.
  - de audit_whatsmkt: `test_api_whatsmkt_guardado_aceptacion.py`, `test_whatsmkt_guardado_aceptacion.py`, `test_whatsmkt_guardado_carrera_aceptacion.py`, `test_whatsmkt_guardado_contexto_campana_aceptacion.py`, `test_whatsmkt_guardado_postgres_aceptacion.py`, y `test_whatsmkt_macros_aceptacion.py` (31 → 32 códigos).
  - de coordinator_whatsmkt: este corte, y sus filas en `tareas.md` y el README.
- **Vueltas:** ninguna al dev. El audit corrigió 4 pruebas suyas que había señalado el dev (fixture con `primeros` sobre una fecha, el criterio 7, el filtro del criterio 22 y el conteo de B10).
- **Lo que halló el audit y el dev no:** un error que no es de dominio al escribir el mensaje da 500 sin `definicion_guardada`; se acepta y queda en la tabla de errores. Sumó pruebas propias para crear con 6 macros (criterio 19) y la etiqueta del primer nodo.
- **Verificación:**
  - `ruff format` y `ruff check` limpios;
  - suite sin base con turno: 5696 pasan, 440 deseleccionadas (`postgres`), ninguna falla;
  - mutación a mano: 11 mutantes en una copia desechable, todos atrapados; los sha256 de los archivos del dev no cambiaron.
- **Pendiente de leader_architec:** las 9 `@postgres` sobre `auto_cusco_test`, `npm run contrato` y `npm run tipos`. Vitest (`whatsmkt-mensaje-catalogo-real.test.ts`) y la API falsa de los e2e esperan todavía el contexto sin funciones: los adapta F5, en esta misma rama.
- **Lo que hizo leader_architec:**
  - corrió las 9 `@postgres` del corte sobre `auto_cusco_test`. Falló una del dev: `test_la_definicion_queda_guardada_antes_que_el_mensaje_y_el_mensaje_apunta_a_su_columna` comparaba la respuesta del guardado con el resumen previo, pero en un mensaje nuevo el guardado trae el `id` creado y el resumen, `null`, como dice la interfaz. Se corrigió la prueba, no el código: compara todo menos ese `id` y exige que el guardado traiga uno. Después pasaron las 9, y las 107 `@postgres` de WhatsMKT;
  - `npm run contrato` y `npm run tipos`: sin errores;
  - Vitest: 1861 pasan y 4 fallan, las esperadas de `whatsmkt-mensaje-catalogo-real.test.ts`, que espera el contexto sin funciones. Las actualiza F5;
  - aceptó el cambio de una línea en `backend/app/api/texto_enriquecido.py` (herramientas). El `version_base` y la validación pública pasan a T-HI-B9, y el `GET` del uso de cada macro, a F6.
- **OK del dueño:** OK 2026-12-15, tras revisarlo con el túnel junto con el grupo A de F5, que entra en el mismo PR.

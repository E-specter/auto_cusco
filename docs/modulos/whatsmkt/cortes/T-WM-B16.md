# T-WM-B16 — Una macro en uso no cambia de número, y el guardado conjunto usa la versión base

- **Origen:** decisión del dueño D2-1 (2026-12-15) y encargo de leader_architec del 2026-12-16. Adopta T-HI-B9, T-HI-B10 y T-HI-F24.
- **Complejidad:** alta (concurrencia). Mutación solo para lo crítico: el veto, el 409 y los bloqueos.
- **RF y regla:**
  - [requerimientos-whatsmkt.md](../../../requerimientos-whatsmkt.md): RF-WM-56, S-WM-12, RF-WM-11, RF-WM-48.
  - [whatsmkt-interfaz.md](../../../whatsmkt-interfaz.md) §17.9 y §17.12; [motor-texto-enriquecido-interfaz.md](../../../motor-texto-enriquecido-interfaz.md) §17.2.
  - El gancho: [T-HI-B10](../../herramientas/cortes/T-HI-B10.md) y `backend/app/core/entities/plataformas.py` (`CambioDeVersion`, `ProblemaDeCambio`).
- **Worktree:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_wm-b16`, rama `feat-wm-b16`, sobre `entrega-integracion` (`bf10187`).

## Vocabulario

- **Macro `i`:** la columna de índice `i` (desde 0) de una definición `whatsmkt`; la 0 es `número`. Su número de columna para el usuario es `i + 1`.
- **Macro en uso:** la nombra `[$MACROi$]` en la versión vigente de algún mensaje de `whatsmkt.mensaje`, habilitado o no (`uso_de_macros`, T-WM-B15).

## Decisiones

- **D1. Qué columna es cuál** (regla de leader_architec, cambiada el 2026-12-16: el encabezado por defecto es la posición, así que el nombre no identifica a la columna):
  - una columna nueva con `origen` desciende de esa columna de la base;
  - para las que no traen `origen`, en este orden:
    1. si la columna de la base en su misma posición tiene el mismo **contenido** y nadie la reclama, es esa;
    2. si no, si una sola columna de la base sin reclamar tiene ese contenido, es esa: se movió;
    3. si no, si la de su misma posición tiene el mismo nombre y nadie la reclama, es esa, editada en su lugar;
    4. si no, es nueva.
  - Cada paso se resuelve para todas las columnas antes de pasar al siguiente: el resultado no depende del orden en que se recorren. **Reclamada** es nombrada como `origen` por otra columna o asignada en un paso anterior.
  - En el paso 2 no se adivina: con dos candidatas en la base, o con dos columnas nuevas que reclamarían la misma, se sigue con el paso 3.
  - **El contenido** es todo lo guardado de la columna menos `nombre` y `orden`, que es la posición. Lo demás se compara tal cual: la base y la nueva se guardan con la misma forma canónica (`definicion_a_dict`), y no hace falta normalizar nada.
    - **Límite conocido:** el orden de la lista `variantes` sí cuenta. Una columna sin `origen` cuyas variantes se reordenaron y que además se movió puede pasar sin veto. Leído en el código, no probado. Se acepta: las pantallas mandan `origen` en lo normal, y solo «Guardar los míos» y «Usar como base» van sin él.
- **D2. Cuándo hay veto.** Una macro en uso que existe en la base queda **afectada** si ninguna columna nueva desciende de ella, o si la que desciende está en otra posición. Sin afectadas no hay veto, aunque se borren o muevan otras. Cambiar el contenido, la etiqueta o el nombre de una columna con `origen` en su lugar no es un veto.
- **D3. Qué se informa.** Los números de columna son los de la versión base, la que está guardada.
  - **`macro_en_uso_borrar`,** uno por cada columna `d` borrada (sin descendiente) que afecta a alguna macro en uso: ella misma si está en uso, y las macros en uso posteriores que siguen en la definición y quedaron en otra posición. `n = d + 1`, `lista` = los mensajes de todas esas macros, `columna = None` (ya no hay fila: la pantalla dice «En la definición»).
  - **`macro_en_uso_mover`,** uno por cada macro en uso `i` afectada que sigue en la definición y cuya posición nueva **no** se explica solo por los borrados, es decir, es distinta de `i` menos las columnas borradas antes de ella. Cubre reordenar y también insertar o duplicar una columna antes de ella. `n = i + 1`, `lista` = los mensajes de esa macro, `columna` = su índice en `nuevo["columnas"]`.
  - Orden: primero los `borrar` y después los `mover`, cada grupo de menor a mayor `n`.
- **D4. `lista`** es un texto, porque los parámetros de un problema son `str | int`: los nombres entre «», cada mensaje una sola vez, ordenados como en `uso_de_macros` (por nombre) y separados por `, ` sin conjunción, para que sirva igual en es y en. Confirmado por leader_designer (§17.9).
- **D5. `detalle`** es la frase en español de §17.9, ya con sus valores. Los textos los cambió leader_designer el 2026-12-16 (entrega `8ee7f05`), para que digan que el número es el de la versión guardada:
  - `borrar`, es: «No se puede borrar la columna {n} de la versión guardada: cambiaría las macros de {lista}. Edita primero esos mensajes.»; en: "Column {n} of the saved version cannot be deleted: it would change the macros of {lista}. Edit those messages first.";
  - `mover`, es: «Este cambio movería la columna {n} de la versión guardada: cambiaría las macros de {lista}. Edita primero esos mensajes.»; en: "This change would move column {n} of the saved version: it would change the macros of {lista}. Edit those messages first.". Sirve también para insertar y duplicar.
- **D6. Los códigos** son los valores de `codigo_contexto` en `macros_en_uso.py`. No entran a `CodigoWhatsmkt`: no los emite la API de WhatsMKT, y el contrato no cambia. Las claves `whatsmkt.codigo.macro_en_uso_*` ya estaban en es y en; aquí cambia su texto.
- **D7. Los bloqueos.** El orden es uno solo: **1)** el candado del guardado conjunto (`pg_advisory_xact_lock`), **2)** la fila de la definición, **3)** la fila del texto. El constructor entra por el 2.
  - El revisor corre dentro del 2 y **solo lee** los textos, con consultas sin `FOR UPDATE` ni candados: en PostgreSQL una lectura así no espera a nadie. **Nunca toma el candado 1:** sería el orden inverso, y ese interbloqueo cruza conexiones, así que PostgreSQL no lo detecta.
  - El revisor lee los textos solo si alguna macro de la base se borró o cambió de posición. Un guardado que no mueve nada no hace esa lectura.
- **D8. El guardado conjunto y el revisor.** El guardado conjunto agrega su versión por el mismo camino, así que el revisor corre. Solo suma columnas al final y manda las demás sin `origen`: por D1 son las mismas, no hay afectadas, no se leen los textos y no se veta.
- **D9. El 409.** Si la definición cambia entre la comparación del guardado conjunto y su escritura, `agregar_version(..., version_base=...)` lanza `VersionVigenteCambio`, que sale como `DefinicionDesactualizada` con los datos de la definición por defecto **de ese momento**. La API responde el 409 `definicion_desactualizada` de hoy, sin cambiar de forma, y no se escribe nada.

## Interfaz pública

- **Núcleo,** módulo nuevo `app/core/services/plataformas/whatsmkt/macros_en_uso.py`:
  - `MACRO_EN_USO_BORRAR = "macro_en_uso_borrar"` y `MACRO_EN_USO_MOVER = "macro_en_uso_mover"`;
  - `revisor_de_macros(textos: Callable[[], TextosGuardadosService]) -> RevisarCambio`. `textos` se llama solo cuando hace falta leer (D7).
- **Registro:** `obtener_registro_plataformas()` (`app/api/definiciones_columnas.py`) sigue sin argumentos, y su registro tiene revisor para `whatsmkt`. Es la única línea del corte en un archivo de herramientas: el sitio donde «cada módulo agrega las suyas».
- **`GuardadoDeMensajeService`:** la firma del constructor no cambia. `guardar` pasa `version_base`, y el plan valida con `validar_version`.
- **HTTP:** sin endpoints ni formas nuevas. El veto sale por `POST /definiciones-columnas/{id}/versiones` como 400 `definicion_invalida`, con problemas `regla_de_la_plataforma`. `contratos/openapi.json` no cambia.
- **Claves i18n:** ninguna nueva. Cambia el texto de las dos `whatsmkt.codigo.macro_en_uso_*` (D5).

## Criterios de aceptación

Ejemplo base: la definición tiene `número`, titular (macro 1), vencimiento (2), cuota (3) y saldo (4). «Preventivo» usa `[$MACRO1$]` y `[$MACRO3$]`; «Cobranza», deshabilitado, usa `[$MACRO3$]`.

**El veto**

1. Borrar la cuota: un `macro_en_uso_borrar` con `n = 4`, `lista = «Cobranza», «Preventivo»` y columna `None`. No se escribe ninguna versión.
2. Borrar el vencimiento, que nadie usa: un `macro_en_uso_borrar` con `n = 3` y los dos mensajes, porque la cuota pasaría a ser la macro 2.
3. Borrar el saldo, la última y sin uso: se guarda.
4. Intercambiar la cuota y el saldo: un `macro_en_uso_mover` con `n = 4`, los dos mensajes y `columna` = 4, la posición nueva de la cuota. El saldo, sin uso, no da problema.
5. Insertar o duplicar una columna antes de la cuota y después del titular: `macro_en_uso_mover` con `n = 4`. Agregarla al final: se guarda.
6. Borrar el vencimiento y poner otra columna en su lugar: se guarda, porque ninguna macro en uso cambia de número.
7. Con varias causas sale un problema por cada una, en el orden de D3, y nunca una columna borrada que no afecta a nadie.
8. Cambiar en su lugar el contenido, la etiqueta o el nombre de una columna en uso, con su `origen`: se guarda.
9. Cuenta la versión vigente de cada mensaje, habilitado o no; una macro que solo usa una versión anterior no cuenta. Un mensaje que usa una macro que la base no tiene no provoca un veto.
10. **Sin `origen` (D1):**
    - a) todo en `null`, las mismas columnas en el mismo orden, o una más al final: se guarda;
    - b) todo en `null`, con los encabezados por defecto renumerados, se borra una columna intermedia y una macro posterior está en uso: veto `borrar` de la columna borrada;
    - c) todo en `null` y se mueve una columna en uso: veto `mover`;
    - d) todo en `null` y el contenido de una columna en uso editado en su lugar: se guarda. Lo mismo si solo cambia su nombre;
    - e) todo en `null`, con otro nombre **y** otro contenido en la posición de una macro en uso: veto;
    - f) dos columnas con el mismo contenido y todo en `null`, sin mover nada: se guarda;
    - g) con `origen`, duplicar una columna no confunde a la original: al final se guarda, y antes de una macro en uso es un veto `mover` de esa macro;
    - h) el resultado no depende del orden en que se recorren las columnas.
11. Vale para toda definición `whatsmkt`, sea o no la de por defecto, y para ninguna de otra plataforma o sin plataforma.
12. Por HTTP, el 400 trae `codigo: "definicion_invalida"` y el problema con `codigo: "regla_de_la_plataforma"`, `codigo_contexto`, `parametros: {n, lista}`, `columna` y `detalle`. Con `parametros`, las dos claves de es y en quedan sin llaves.
13. El registro real tiene revisor para `whatsmkt`.
14. Un guardado que no borra ni cambia de posición ninguna macro no llama a `textos`.

**El guardado conjunto**

15. Con columnas nuevas, la definición recibe `version_base` igual a la versión sobre la que se armó el plan.
16. Si la definición cambia entre la comparación y la escritura: 409 `definicion_desactualizada` con el id, el nombre y la versión de ahora. No queda columna, versión ni mensaje nuevos.
17. Con el registro real, el guardado conjunto agrega sus columnas sin veto, también si hay macros en uso, y no lee los textos por el revisor.
18. Lo que ya fijaban las pruebas de T-WM-B11 sigue igual. `guardado.py` no usa ningún `_validar` de otro servicio.
19. Ningún doble de WhatsMKT de `agregar_version` de **definiciones** se queda con la firma de dos argumentos.

**Los bloqueos (`@postgres`, los corre leader_architec)**

20. El veto y el guardado permitido se cumplen con los repositorios reales.
21. Con el candado del guardado conjunto tomado por otra conexión, un guardado del constructor que mueve una macro termina: responde su 400 sin esperar.
22. Con la fila del mensaje bloqueada por otra conexión (`FOR UPDATE`), el revisor lee y responde sin esperar.
23. Un guardado conjunto y uno del constructor cruzados sobre la misma definición terminan los dos, sin interbloqueo: gana uno, y el otro recibe su 409 sin escribir.
24. El criterio 16 se cumple con dos conexiones reales.

**Frontend**

25. `repintarLasPiezas()` (`whatsmkt-mensajes.ts`) ya no espera a que el foco salga del panel si T-HI-F24 lo cubre: con el panel de una píldora abierto y el foco dentro, un cambio de las macros o de la definición repinta en el momento, y el foco sigue en el mismo control. El cambio de idioma queda fuera: el propio editor común rehace el panel (`alCambiarIdioma`, en `editor-texto.ts`) y pierde el foco, con la espera o sin ella. Se pide a herramientas. Lo escrito en un campo de parámetro no se pierde. Si algo de esto no se cumple sin la espera, la espera se queda, y el dev dice por qué.
26. El `requestAnimationFrame` de `antesDeGuardar` (~751) **no es una espera de foco:** vacía la región `role="status"` para que la misma frase se anuncie dos veces. Se queda.

## Reparto

- **dev_backend:** `macros_en_uso.py`, `guardado.py`, la línea del registro, sus pruebas unitarias y el doble de `test_whatsmkt_guardado.py:485`. Sus `@postgres` de los criterios 20 a 24, si el audit no las cubre, no hacen falta.
- **dev_frontend:** el criterio 25, con su prueba, y el comentario viejo de `frontend/tests/nucleo/i18n-codigos-whatsmkt.test.ts:23`.
- **audit:** las pruebas de aceptación de los criterios 1 a 24, incluidas las `@postgres` sin correr; los dobles de `test_api_whatsmkt_guardado_aceptacion.py:365` y `test_whatsmkt_guardado_carrera_aceptacion.py:43`; y la verificación del 25.

## Capas

- Núcleo con dobles: 1 a 11, 14 a 19. API con `TestClient`: 12, 13, 16 y 17.
- `@postgres`: 20 a 24, sin correr, con su lista de mutaciones.
- Contrato: la prueba de `openapi.json` sigue en verde sin regenerar.
- Extremo a extremo: 25, más las specs que ya existían de los mensajes y del editor de WhatsMKT.
- Mutación: el veto, el 409 y los bloqueos.
- Espejos i18n del backend e `i18n-codigos-whatsmkt.test.ts`, por los dos textos. Sin capturas: van al cierre de la entrega.

## Límites conocidos

- **Sin `origen`, hay casos que no se distinguen.** Si se mueve una columna y además se cambia su contenido, se ve como borrada, y la de su posición nueva como editada. Con columnas de contenido idéntico, el veto puede nombrar a otra de ellas. En los dos casos la regla prefiere vetar.
- **Una ventana corta entre la lectura y la escritura,** aceptada por leader_architec. Un mensaje guardado entre la lectura del revisor y el fin de ese guardado no se ve. Tampoco se detecta un guardado conjunto que solo reusa columnas mientras el constructor las cambia: no escribe la definición, así que no pasa por `version_base`.
- **El revisor usa una segunda conexión** mientras la primera tiene el bloqueo.

## Fuera del corte

- Quitar el `shortcut:` de `definiciones_columnas/servicio.py`: lo hace herramientas cuando esto entre.
- T-WM-F14, T-WM-F9, T-WM-F10 y lo del pulido.

## Mutación

- **En memoria:** 10 del dev y 8 del audit, sobre copias. Todas mueren: el veto de borrar y el de mover, la regla del `null`, la lectura sin necesidad, `version_base`, el 409 sin traducir o con datos viejos, y el registro sin revisor.
- **Regla D1 (2026-12-16),** en copias: 10 del dev con sus pruebas, 9 del audit con las suyas, y las dos que pidió leader_architec, corridas por coordinator_whatsmkt solo con las de aceptación. Todas mueren:
  - sin el paso 2: `test_criterio_10b_…_borrar_una_intermedia_…` y `test_criterio_10c_…_mover_una_en_uso_veta`;
  - el paso 3 antes del 2: las mismas dos.
- **Pantalla:** con la espera de foco de antes, `whatsmkt-repintado-panel.spec.ts` falla 3 de 3.
- **PostgreSQL,** corridas por leader_architec el 2026-12-16. Las cinco mueren, cada una en las pruebas previstas; P4 mata además la primera del 23. Todas en `test_whatsmkt_macros_en_uso_postgres_aceptacion.py`:
  - **P1:** el revisor toma `pg_advisory_xact_lock(CLAVE_BLOQUEO_GUARDADO_DE_MENSAJE)`. `test_criterio_21_con_el_candado_tomado_el_constructor_responde_sin_esperar` y `test_criterio_23_constructor_que_mueve_en_cola_primero_no_se_interbloquea`.
  - **P2:** `listar` u `obtener` de los textos con `FOR UPDATE`. `test_criterio_22_con_la_fila_del_mensaje_bloqueada_el_revisor_responde_sin_esperar`.
  - **P3:** `agregar_version` del repositorio no compara `version_base`. `test_criterio_23_guardado_y_constructor_cruzados_terminan_sin_interbloqueo_y_gana_uno` y `test_criterio_24_con_dos_conexiones_el_guardado_desde_la_version_vieja_recibe_409`.
  - **P4:** `guardado.py` no pasa `version_base`. `test_criterio_24_…`.
  - **P5:** el repositorio no llama a `bajo_bloqueo`. `test_criterio_20_el_veto_con_repositorios_reales_responde_400_y_no_escribe`, el del 21, el del 22 y el segundo del 23.

## Cierre

- **Fecha:** 2026-12-16. Rama `feat-wm-b16`, sobre `entrega-integracion` (`bf10187`).
- **dev_backend_whatsmkt,** en `backend/`: `app/core/services/plataformas/whatsmkt/macros_en_uso.py` (nuevo), `app/core/services/plataformas/whatsmkt/guardado.py`, `app/api/definiciones_columnas.py` (solo el registro), `tests/test_whatsmkt_macros_en_uso.py` (nuevo) y `tests/test_whatsmkt_guardado.py`.
- **dev_frontend_whatsmkt,** en `frontend/`: `src/scripts/whatsmkt-mensajes.ts`, `e2e/whatsmkt-repintado-panel.spec.ts` (nuevo) y `tests/nucleo/i18n-codigos-whatsmkt.test.ts` (un comentario).
- **audit_whatsmkt,** en `backend/tests/`: `test_whatsmkt_macros_en_uso_aceptacion.py`, `test_whatsmkt_guardado_version_base_aceptacion.py` y `test_whatsmkt_macros_en_uso_postgres_aceptacion.py` (nuevos), y los dobles de `test_api_whatsmkt_guardado_aceptacion.py` y `test_whatsmkt_guardado_carrera_aceptacion.py`.
- **Textos del veto (D5),** por dev_backend_whatsmkt: las dos claves en `frontend/src/i18n/es.json` y `en.json`.
- **coordinator_whatsmkt:** este archivo, `README.md`, `tareas.md` e `historial/tareas-hechas.md`.
- **Cambio de una prueba del dev a propósito:** `test_sin_candado_la_misma_carrera_si_se_pisa` pasa a `test_sin_candado_la_version_base_frena_igual_al_segundo_guardado`. Con `version_base`, sin el candado ya no se pisan.
- **Veredicto del audit:** pasa con reservas. Los criterios 1 a 19 y el 25, en verde. Del 20 al 24 son `@postgres`: leader_architec las corrió después, con las de `whatsmkt`, las definiciones y los textos, 191 en verde.
- **Corridas:** backend sin base, 6002 en verde y 503 saltadas (el dev, antes de los últimos cambios del audit en sus pruebas), y 1526 del conjunto del corte después de ellos; Playwright, 3 de la spec nueva y 216 de las que ya existían; Vitest, solo `i18n-codigos-whatsmkt.test.ts`; `astro check`, `tsc --noEmit`, `ruff` y los espacios, limpios. El contrato no cambia.
- **Corridas tras el cambio de D1 y D5:** el conjunto del corte, con los espejos i18n, el contrato y los datos sintéticos, 1540 en verde y 166 saltadas; Vitest, las 10 de i18n de `tests/nucleo`, 332 en verde; `ruff` y los espacios, limpios. La suite completa del backend y Playwright no se repitieron.
- **Cobertura parcial del 25:** la spec prueba un camino al repintado, la segunda lectura de la definición. Los demás pasan por la misma función.
- **OK del dueño:** con el rescate (abajo).

## Rescate (2026-12-21)

- **De dónde viene:** la otra cuenta dejó el corte en `feat-wm-b16` (`44ccfd1`, etiqueta `respaldo-cuenta-nueva/feat-wm-b16`), sobre `entrega-integracion`. leader_architec lo trajo a `feat-wm-b16`, sobre T-HI-F32 (#38).
- **Lo que entra con él:**
  - la regla de leader_designer que aclara los textos del veto (`ec81a65`), con su firma;
  - `uso.ninguno` vuelve a invitar a borrar la columna, en `whatsmkt-interfaz.md` §17.8, §17.9 y §17.12, puesto al día por leader_designer.
- **Conflictos:** los textos de es y en, donde se quedan los de B16 (D5), y el tablero. No entra la fila de T-WM-B17, que sigue en la otra cuenta.
- **Retoque de diseño (r1, 1),** por herramientas:
  - el veto de borrar sale «En la definición», porque su columna ya no está, y su «Ir al problema» llevaba al nombre de la definición;
  - ahora un problema de la definición lleva ese botón solo si es del nombre (`agregarItem` con `ir` opcional, en `columnas.astro`; motor §17.2);
  - lo hizo dev_frontend_herramientas, y audit_herramientas escribió `frontend/e2e/hi-wmb16-ir-al-problema-aceptacion.spec.ts`: 8 en verde, y las dos mutaciones (el botón para todos, sin botón para el nombre) mueren.
- **Las specs del uso de macros** (`whatsmkt-uso-macros.spec.ts` y su `-aceptacion`) fijaban el texto corto de `uso.ninguno`: pasan a la frase larga, como estaban en la otra cuenta.
- **Capas,** corridas por leader_architec el 2026-12-21 sobre el rescate:
  - backend sin base, 5935 en verde y 473 saltadas; `@postgres` contra `auto_cusco_test`, 473 en verde; `ruff format` y `ruff check`, limpios;
  - `astro check`, 0 errores; `tsc`, limpio; Vitest, 2221 en verde;
  - Playwright de whatsmkt, columnas, hi-b10, hi-f2, hi-f32, editor-texto, textos-guardados y mowa-mes: 1722 en verde, 1 `fixme` (T-HI-F33) y 2 que fallaban por el texto corto de `uso.ninguno`, que con la frase larga pasan (30 de 30 en sus dos specs);
  - mutación con base, P1 a P5: las cinco mueren en las pruebas previstas;
  - después del retoque, el audit corrió su spec con hi-b10, hi-f32, columnas y editor-texto: 273 en verde, 1 `fixme`.
- **Capturas:** `evidencias/whatsmkt/T-WM-B16/r1/`, contra la API falsa. Diseño: r1 con retoques (1) y r2 aprobada (`evidencias/whatsmkt/T-WM-B16/r2/`).
- **OK del dueño:** 2026-12-22, tras probarlo por el túnel. En la revisión reportó que «Ir al problema» no funcionaba: se arregló en T-HI-F33, que entra en la misma rama.

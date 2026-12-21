# T-HI-B10 — Punto de extensión del constructor: origen de cada columna, versión base en la API y gancho por plataforma

Corte de backend y frontend del módulo herramientas (2026-12-16), rescatado el 2026-12-21. Lo necesita después T-WM-B16 (RF-WM-56: no borrar ni mover una macro en uso), que no es de este corte.

## Objetivo

- `POST /definiciones-columnas/{id}/versiones` recibe la versión base y el origen de cada columna, y responde 409 si la vigente cambió.
- Una plataforma puede registrar una revisión del paso de la versión base a la nueva, que corre dentro del guardado, bajo el bloqueo, y veta el cambio con sus propios códigos.
- Columnas de carga manda la base y los orígenes, y muestra el 409 y el veto (§17 de `motor-texto-enriquecido-interfaz.md`) sin perder lo editado.

- **RF:** RF-51 (versionado de definiciones), RF-72 (reglas de la plataforma). Prepara RF-WM-56.
- **Complejidad:** alta (contrato y concurrencia). Lleva mutación.
- **Base:** rama `feat-hi-b10`, sobre T-HI-B9 y T-HI-F23 a F25. B9 ya está en la base (`VersionVigenteCambio`, `version_base` en el servicio y en el puerto).
- **Interfaz HTTP:** la fijó leader_architec. No se cambia sin consultarlo.

## Interfaz pública

### HTTP

`POST /definiciones-columnas/{id}/versiones`. El cuerpo es el de hoy (`DefinicionColumnasEntrada`) más:

- `version_base: int | None` (opcional);
- en cada columna, `origen: int | None` (opcional; ausente es `null`): el **índice desde 0** de esa columna en la lista de columnas de la versión base, o `null` si la columna es nueva.

Reglas:

- **Sin `version_base`,** la base es la vigente leída bajo el bloqueo, y `origen` se refiere a ella.
- **Con `version_base` distinta de la vigente:** 409, cuerpo
  `{"detail": "...", "codigo": "version_desactualizada", "version_base": <la pedida>, "vigente": <la de ahora>}`. Los dos números van **siempre**.
- **Un `origen` fuera de rango** (negativo, o mayor o igual que el número de columnas de la base) **o repetido** entre columnas: 400 `definicion_invalida`, con un problema de código `definicion_invalida`, `campo: "origen"` y la `columna` de la columna nueva que lo trae. Varios `null` no son repetidos.
- **Veto de la plataforma:** 400 `definicion_invalida` (el cuerpo de siempre, con `problemas`), donde cada problema de la plataforma lleva `codigo: "regla_de_la_plataforma"`, su `codigo_contexto`, su `columna` (o `null`), sus `parametros` (la clave se omite si no hay, como en todos los problemas) y su `detalle`. Una `columna` que no es un índice de las columnas nuevas sale como `null`.
- El 201, el 404 y el 400 de contenido no cambian.
- `version_base` y `origen` **no se guardan:** el contenido de la versión nueva es el mismo que hoy.
- `POST /definiciones-columnas` (crear) no cambia su contrato.
- Orden de las comprobaciones: 1) el contenido, como hoy, antes del bloqueo; 2) bajo el bloqueo, la versión base (409); 3) los orígenes contra la base (400 `origen`); 4) la revisión de la plataforma (400 `regla_de_la_plataforma`); 5) se inserta.

**Modelos de respuesta:**
- el 409 se documenta con un modelo propio que hereda de `DetalleErrorTexto` (`api/texto_enriquecido.py`), con `version_base: int` y `vigente: int`, y se arma con `respuesta_de_error(409, CodigoTexto.VERSION_DESACTUALIZADA, ..., version_base=…, vigente=…)`. Nombre fijado: **`DetalleVersionDesactualizadaColumnas`** (no repite ningún nombre de otro módulo; comprobarlo con grep en `backend/app/api/`);
- el modelo de entrada que suma `version_base` y `origen` es solo de este endpoint: el de crear no los lleva.

### Códigos nuevos en `CodigoTexto`

- `VERSION_DESACTUALIZADA = "version_desactualizada"`;
- `REGLA_DE_LA_PLATAFORMA = "regla_de_la_plataforma"`.

Los espejos `test_codigos_texto_enriquecido.py` piden `textoEnriquecido.codigo.<codigo>` en es y en. El texto de `regla_de_la_plataforma` está en §17.3. El de `version_desactualizada` **no está en la regla de interfaz**: la pantalla no lo usa (muestra el aviso de §17.1). Si el espejo exige la clave, se pide el texto a leader_designer por medio de leader_architec; mientras tanto, el dev deja el texto del título del aviso (`columnas.desactualizada.titulo`) y lo marca como provisional en su informe.

### Núcleo

En `app/core/entities/plataformas.py`:

```python
@dataclass(frozen=True)
class CambioDeVersion:
    definicion_id: int
    version_base: int                 # el numero de la base, ya comparada bajo el bloqueo
    base: Mapping[str, Any]           # el contenido guardado de la version base
    nuevo: Mapping[str, Any]          # el contenido que se va a insertar
    origenes: tuple[int | None, ...]  # uno por columna de `nuevo`, en su orden

@dataclass(frozen=True)
class ProblemaDeCambio:
    codigo_contexto: str
    detalle: str
    columna: int | None = None        # indice en `nuevo["columnas"]`; el servicio lo lleva a la posicion del pedido
    parametros: Mapping[str, str | int] | None = None

RevisarCambio = Callable[[CambioDeVersion], Sequence[ProblemaDeCambio]]
```

- `RegistroPlataformas.registrar(reglas, revisar_cambio: RevisarCambio | None = None)`. Sin `revisar_cambio`, todo como hoy.
- `RegistroPlataformas.revisor(clave) -> RevisarCambio | None`: el de esa plataforma, o `None`.
- `DefinicionesColumnasService.agregar_version(definicion_id, dato, version_base=None)` lee los `origen` de `dato` (y los quita antes de validar el contenido) y, si la definición tiene plataforma con revisor, corre la revisión. La revisión y los orígenes se comprueban **bajo el mismo bloqueo** que la versión base: el repositorio recibe una función que corre bajo el bloqueo con la versión base leída ahí, antes de insertar (`BajoBloqueo`, documentada en el puerto). Un problema de la revisión o de los orígenes lanza `DefinicionInvalida` y no escribe nada.
- `RepositorioDefinicionesPort.agregar_version`, el repositorio Postgres y el de memoria (`backend/tests/definiciones_memoria.py`) siguen la misma regla. Las firmas de B9 siguen funcionando (los dobles de whatsmkt con dos argumentos no se rompen).
- **En este corte ninguna plataforma real registra un revisor.** Las pruebas usan una plataforma de prueba.

### Frontend (Columnas de carga, `pages/columnas.astro` y sus `lib/` y `scripts/`)

- El guardado manda `version_base` y el `origen` de cada columna:
  - al abrir la vigente, cada columna tiene `origen` = su índice;
  - una columna agregada o **duplicada** lleva `origen: null` (la original conserva el suyo);
  - mover una columna conserva su `origen`; quitarla lo saca;
  - `version_base` es el número de la vigente que la pantalla abrió;
  - **«Usar como base» de una versión vieja (§5.1):** `version_base` es la vigente, y todas las columnas van con `origen: null` (su contenido no desciende columna a columna de la vigente). Decisión del coordinator, abierta para leader_architec;
  - **«Guardar los míos» tras un 409:** `version_base` es la `vigente` del 409, y todas las columnas van con `origen: null`, por el mismo motivo. Decisión abierta igual.
- **409 `version_desactualizada`:** el aviso de §17.1, con sus dos acciones, el hint del pie con los números nuevos, el foco y lo que no hace.
- **Veto:** los problemas `regla_de_la_plataforma` en el resumen de la pantalla (§9.4 y §17.2), con el texto en el orden de §17.2.
- **Lo editado nunca se pierde** con un 409 o un 400.
- Claves i18n de §17.3, junto a las de su módulo en es.json y en.json (nunca al final).

## Criterios de aceptación

**Backend**

1. Sin `version_base` ni `origen`, `POST .../versiones` responde como hoy (201, la vigente + 1).
2. Con `version_base` igual a la vigente, responde 201 con la vigente + 1.
3. Con `version_base` distinta (menor o mayor), responde 409 con `codigo: "version_desactualizada"`, `version_base` igual a la pedida y `vigente` igual a la de ahora, y no escribe nada (versiones y `actualizado_en` iguales).
4. El 409 trae siempre `version_base` y `vigente` como enteros, y su esquema en `contratos/openapi.json` es `DetalleVersionDesactualizadaColumnas` con los dos campos requeridos.
5. Un `origen` mayor o igual que el número de columnas de la base, o negativo: 400 `definicion_invalida` con un problema `campo: "origen"` en la columna que lo trae. No escribe.
6. Dos columnas con el mismo `origen` (no nulo): 400 igual al criterio 5, en la segunda. Dos o más `null`: válido.
7. Sin `version_base`, el rango de `origen` se mide contra la vigente leída bajo el bloqueo.
8. Con un dato inválido **y** `version_base` desactualizada: 400 de contenido, como en B9 (criterio 6 de B9). Con un dato válido, `version_base` desactualizada y un `origen` fuera de rango: 409 (la base se compara antes que los orígenes).
9. `version_base` y `origen` no se guardan: el contenido leído de la versión nueva es igual al que se guarda hoy con el mismo cuerpo sin esos campos.
10. `POST /definiciones-columnas` (crear) no acepta `version_base` en su esquema, y su contrato no cambia.
11. **Gancho:** con una plataforma de prueba que registra un revisor, el revisor recibe un `CambioDeVersion` con `definicion_id`, `version_base` (la comparada), el contenido de la base, el contenido nuevo y los `origenes` en el orden de las columnas nuevas (`null` para las nuevas).
12. Si el revisor devuelve problemas: 400 `definicion_invalida` con un problema por cada uno, `codigo: "regla_de_la_plataforma"`, su `codigo_contexto`, su `columna` (o `null`), sus `parametros` (o `null`) y su `detalle`. No escribe.
13. Si el revisor no devuelve problemas: 201, como sin revisor.
14. El revisor no corre si el contenido es inválido, si la base está desactualizada (409) o si un `origen` es inválido.
15. Una definición sin plataforma, o de una plataforma sin revisor, no corre ninguno.
16. El revisor de una plataforma no corre para una definición de otra plataforma.
17. `registrar` sin `revisar_cambio` deja todo como hoy; registrar la misma clave dos veces sigue siendo `ValueError`.
18. `version_desactualizada` y `regla_de_la_plataforma` están en `CodigoTexto`, y los espejos `test_codigos_*` y `test_i18n_*` pasan con sus claves es/en.
19. **Concurrencia (`@postgres`):** el revisor corre bajo el bloqueo de la definición: con el bloqueo tomado desde otra conexión, el guardado espera; y el `base` que recibe es la versión que se comparó (si otra conexión guarda antes, el segundo guardado con la misma `version_base` recibe 409 y su revisor no corre).
20. **Postgres, caso simple:** los criterios 2, 3, 5, 12 y 13 se cumplen con `RepositorioDefinicionesPostgres`.
21. `contratos/openapi.json` y `frontend/src/lib/contrato-api.d.ts` regenerados; la prueba del contrato y `npm run tipos` en verde.
22. Las pruebas de whatsmkt que usan `agregar_version` o `definiciones_memoria.py` siguen en verde sin tocar su código.

**Frontend**

23. Guardar la vigente sin cambios de estructura manda `version_base` igual a la vigente abierta y `origen` igual al índice de cada columna.
24. Agregar y duplicar una columna manda `origen: null` en la nueva; mover conserva los `origen`; quitar una columna la saca del cuerpo.
25. «Usar como base» de una versión vieja manda `version_base` igual a la vigente y todos los `origen` en `null`.
26. Con un 409, aparece el aviso de §17.1 (`notice--warning`, `role="alert"`, con foco) con título, cuerpo y las dos acciones con los números del 409; el hint del pie dice la versión siguiente nueva; lo editado sigue en pantalla, campo por campo.
27. «Guardar los míos» (y «Guardar» del pie) reintenta con `version_base` igual a la `vigente` del 409 y todos los `origen` en `null`; si choca otra vez, el aviso se actualiza con los números nuevos.
28. «Descartar los míos» pide la confirmación de siempre; con «Seguir editando» nada cambia; al confirmar, abre la vigente nueva, editable, y el foco va al `select` de la definición.
29. El aviso se va al guardar, al descartar o al elegir otra definición o versión. Si el segundo guardado trae un veto, el aviso se va y queda el resumen de problemas. Nunca hay dos `role="alert"` a la vez.
30. Un veto sale en el resumen de problemas con su columna («Columna {numero} ({nombre})») o «En la definición», e «Ir al problema» funciona como con cualquier 400.
31. El texto del veto, en orden: `<plataforma>.codigo.<codigo_contexto>` con sus parámetros; si no existe, el `detalle`; si no hay `detalle`, `textoEnriquecido.codigo.regla_de_la_plataforma`.
32. Con un 409 no se vuelve solo al canal de `?volver=`.
33. A 360 px, las dos acciones del aviso van una bajo la otra, a todo el ancho, primero «Guardar los míos».
34. axe sin violaciones con el aviso a la vista y con un veto en el resumen, en claro y oscuro, a 360 y a 1280.

## Capas

- **Núcleo con dobles** (servicio, registro y repositorio en memoria): criterios 5 a 9, 11 a 17.
- **API con `TestClient`:** criterios 1 a 10 y 12.
- **Contrato:** criterios 4, 10 y 21 (`openapi.json`, `contrato-api.d.ts`, `npm run tipos`).
- **Espejos i18n del backend:** `test_codigos_*`, `test_i18n_*` y `test_datos_sinteticos.py`.
- **`@postgres`** (criterios 19 y 20): las escriben dev y audit, **las corre leader_architec**, con su lista de mutaciones.
- **Frontend:** `astro check`, `tsc --noEmit`, Vitest de lo que toque `lib/`, y Playwright de los criterios 23 a 34 con la API falsa, con 1 worker y su `PLAYWRIGHT_PUERTO`.
- **Mutación** (concurrencia, gancho y contrato): el audit rompe a propósito el servicio, el registro, el repositorio en memoria y el armado del 409 y del veto, y corre sus pruebas. Para el repositorio Postgres deja la lista de mutaciones y lo que se espera de cada una.
- `ruff format`, `ruff check`, `git diff --check` (y `--no-index` para los nuevos).
- **De otros módulos:** las pruebas de whatsmkt sobre `agregar_version` y `definiciones_memoria.py` (`test_whatsmkt_guardado*.py`, `test_api_whatsmkt_*`).
- **Capturas:** el aviso del 409 y el veto, en claro y oscuro, a 1280 y 360, en es y en.

## Fuera del corte

- La regla `uso_de_macros` de WhatsMKT (T-WM-B16) y cualquier revisor real.
- Que `validar_version` (B9) corra el revisor: no tiene bloqueo ni base.
- Mostrar qué cambió la otra persona (§17.1, «Lo que no hace»).
- CO-1 (§15): va después, en su propio corte (T-UX-2-CO-1).

## Mutación

- **Backend** (servicio, registro, repositorio en memoria y API): 39 mutaciones del audit, todas mueren.
- **Pantalla:** 10 mutaciones del audit, todas mueren.
- **Repositorio Postgres,** para leader_architec con las `@postgres` (corridas al rescatarla, 2026-12-21):
  - **P1:** el revisor corre antes del bloqueo. La matan `19a` del audit y `test_criterio_19_el_guardado_espera_el_bloqueo_y_el_revisor_no_corre_antes`.
  - **P2:** quitar `.with_for_update()`. `19a`, `19b` y `19c` del audit, y la misma del dev.
  - **P3:** la base sale de una lectura previa al bloqueo. `test_criterio_19_sin_version_base_el_revisor_recibe_la_base_leida_bajo_el_bloqueo`.
  - **P4:** tragarse lo que lanza el gancho. Las del veto del criterio 20.
  - **P5:** el revisor corre antes de comparar la base. `19c` y `test_criterio_20_otra_version_base_es_409_sin_revisor_y_sin_escribir`.
  - **P6:** el veto mueve `actualizado_en`. Las del veto del criterio 20.
  - **P7:** soltar el bloqueo antes de insertar. `19b`.
  - **D1:** el repositorio no llama al gancho. Las de «sin problemas guarda» del criterio 20.
  - **D2:** el rango de `origen` se mide contra una base leída antes del bloqueo. `test_criterio_19_sin_version_base_el_origen_se_mide_contra_la_base_de_bajo_el_bloqueo`.
  - Insertar antes del gancho y dejar que el rollback lo deshaga es equivalente.

## Cierre

- **dev_backend_herramientas:**
  - en `backend/app/`: `core/entities/plataformas.py`, `core/entities/texto_enriquecido.py`, `core/ports/repositorio_definiciones_port.py`, `core/services/definiciones_columnas/plataformas.py`, `core/services/definiciones_columnas/servicio.py`, `adapters/persistence/repositorio_definiciones_postgres.py` y `api/definiciones_columnas.py`;
  - en `backend/tests/`: `definiciones_memoria.py`, `test_codigos_texto_enriquecido.py`, `test_exportacion_segura.py`, `test_definiciones_version_origen.py`, `test_api_definiciones_version_origen.py` y `test_definiciones_version_origen_postgres.py`;
  - `contratos/openapi.json`, `frontend/src/lib/contrato-api.d.ts` y las dos claves `textoEnriquecido.codigo.*` de es.json y en.json.
- **dev_frontend_herramientas,** en `frontend/`: `src/pages/columnas.astro`, `src/styles/columnas.css`, `src/lib/constructor-columnas.ts`, `src/lib/constructor-version.ts`, `src/lib/api-definiciones.ts`, `src/lib/plataformas-texto.ts`, `src/i18n/es.json`, `src/i18n/en.json`, `tests/nucleo/variables-en-uso.test.ts`, `tests/nucleo/version-base-y-origen.test.ts` y `e2e/columnas-version-base.spec.ts`.
- **audit_herramientas:** `backend/tests/test_definiciones_b10_{version_base,revisor,codigos,postgres}_aceptacion.py`, `frontend/e2e/hi-b10-version-base-aceptacion.spec.ts` y `frontend/e2e/hi-b10-veto-aceptacion.spec.ts`.
- **coordinator_herramientas:** este archivo y las filas de `tareas.md`.
- **Veredicto del audit:** aprobado. Criterios 1 a 18 y 21 a 34 en verde. Los criterios 19 y 20 son `@postgres` y quedan para leader_architec.
- **Corridas:** backend sin base, 601 en el conjunto del corte tras el último arreglo (la suite completa, 5878, fue antes de ese arreglo y de adelantar la rama); Vitest, 2232; Playwright, 421 en las specs del corte y las que ya existían de Columnas, la vuelta, el guardado de WhatsMKT y accesibilidad.
- **Abierto:**
  - el texto de `textoEnriquecido.codigo.version_desactualizada` repite el título del aviso a propósito: leader_designer lo dio por cerrado al rescatarla (§17.3);
  - «Usar como base» y el reintento tras un 409 mandan todos los `origen` en `null`. Para `uso_de_macros` (T-WM-B16), eso se verá como si todas las columnas de la base se hubieran borrado, y puede vetar ese guardado si hay macros en uso;
  - un cliente que no manda `origen` se ve igual que uno con todas las columnas nuevas.
- **Al rescatarla** (leader_architec, 2026-12-21, desde la etiqueta `respaldo-cuenta-nueva/hi-b10`, con `9d07e19` y `ea2f5a8` de la regla, sin cambios en el código):
  - **regla:** en `motor-texto-enriquecido-interfaz.md`, §17 conserva su número y §15 y §16 quedan reservadas para T-UX-1, que espera D-1 a D-4. §2.6 (T-HI-F26) entra marcada «Sin código todavía». Lo acordó leader_designer;
  - **capas:** `ruff format` y `ruff check`; pytest completo sin base, 5864, con los espejos `test_i18n_*`; `@postgres` contra `auto_cusco_test`, 465. Después de rebasarla sobre `main` (con F23 a F25), backend, contrato y textos es/en quedaron idénticos a los probados, y se repitió el frontend: `astro check` sin errores y `tsc`; Vitest completo, 2221; Playwright de `hi-f2*`, `hi-b10`, `columnas`, `editor-texto`, `textos-guardados`, `whatsmkt` y `mowa-mes`, 1694, con 1 worker; `test_datos_sinteticos`, 3. No se probó en Firefox ni en Safari
  - **mutación sin base:** 13 mutantes (7 del servicio y la API, 6 de la pantalla y sus librerías), todos mueren;
  - **`@postgres` (P1 a P7, D1, D2):** las `@postgres` de todo el backend pasan contra `auto_cusco_test` (465, con las de B9 y B10). Los 9 mutantes mueren, cada uno con las pruebas que dice la lista de arriba o con más; P7 solo con `19b`;
  - **retoque de diseño (r1):** con el aviso del 409, el `select` de versión llamaba «(vigente)» a la base. Ahora no lo hace mientras la pantalla sabe que la vigente es otra (§17.1, `columnas.astro`), con su prueba en `columnas-version-base.spec.ts`;
  - **diseño:** r1 con un retoque y r2 aprobada por leader_designer (2026-12-21), con capturas en `evidencias/herramientas/T-HI-B10/`;
  - **OK del dueño:** el dueño lo revisó por el túnel, contra `auto_cusco_revision`, el 2026-12-21: el aviso del 409 con dos pestañas («listo, ya revisé B10, está bien»). El veto no se puede provocar en la app real hasta T-WM-B16, porque ninguna plataforma registra todavía un revisor: lo cubren las capturas y las pruebas.

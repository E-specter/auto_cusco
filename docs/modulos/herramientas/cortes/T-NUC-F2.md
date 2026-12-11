# T-NUC-F2 — Aviso de archivo repetido antes de registrar (V-6)

Corte del núcleo (ingesta de sábanas) que lleva coordinator_herramientas mientras el núcleo no tenga coordinator. Es el punto 1 de T-NUC-S1, decidido por el dueño el 2026-12-11.

## Objetivo

Hoy un archivo idéntico (misma huella SHA-256) a una versión ya registrada de la misma fecha se registra y se procesa igual, y el aviso llega después, con solo «Entendido». Después del corte, el aviso sale **antes** de registrar: el backend responde `409 archivo_identico` con las versiones idénticas y no crea nada; el cliente reintenta con una confirmación explícita si el usuario la da. Es el patrón de `confirmar_limite` de MOWA MES.

- **RF y reglas:** V-6 y el flujo de §4.4 de `docs/versionado-sabanas.md`; V-1 (cada registro confirmado es una versión nueva); V-4 y C-1 (la vigente no cambia sola).
- **Complejidad:** `alta` (contrato de la API y concurrencia).
- **Pantalla:** sí, `/cargas`. Regla de interfaz: `docs/cargas-interfaz.md` §1 (leader_designer).

## Interfaz pública

### `POST /cargas` (multipart)

- Campo nuevo de formulario `confirmar_identico` (booleano, por defecto `false`).
- Orden de las respuestas: `400` (archivo vacío) y `413` (demasiado grande) como hoy; después, si hay versiones idénticas en la fecha y `confirmar_identico` no es `true`, `409`; si no, `202` como hoy.

### `POST /cargas/desde-borrador` (JSON, `ConfirmacionEntrada`)

- Campo nuevo `confirmar_identico: bool = false`.
- Orden: `404` (borrador inexistente, vencido o ya confirmado) → `422 mapeo_con_problemas` → `409 archivo_identico` → `202`.
- El `409` no toca nada: el borrador sigue existiendo (se puede reintentar con el mismo `borrador_id`), no se guardan los recordados y no hay versión nueva.

### Cuerpo del `409` (los dos endpoints)

Modelo de respuesta `ArchivoIdenticoRespuesta`, con su `VersionIdenticaRespuesta` (nombres nuevos, que no repiten ningún esquema de otro módulo):

```json
{
  "detail": "El archivo es identico a otra version de la misma fecha",
  "codigo": "archivo_identico",
  "fecha_corte": "2026-01-05",
  "versiones_identicas": [
    {
      "id": 11,
      "version": 1,
      "nombre_archivo": "sabana_sintetica.xlsb",
      "creado_en": "2026-01-05T13:00:00Z",
      "vigente": true,
      "estado": "terminada"
    }
  ]
}
```

- `versiones_identicas` va en orden de `version` ascendente y trae **todas** las versiones de la fecha con la misma huella, sea cual sea su estado (`en_cola`, `procesando`, `terminada`, `fallida`).
- `estado` es el de `EstadoCarga`; la etiqueta «Fallida» de la pantalla sale de `estado == "fallida"` y «Vigente» de `vigente`.
- El `409` figura en `contratos/openapi.json` en los dos endpoints, con ese modelo.

### Respuesta `202` (sin cambios de forma)

`CargaCreadaRespuesta` sigue igual (`versiones_identicas: list[int]` y `aviso`). Con `confirmar_identico: true` sobre un archivo repetido, `versiones_identicas` trae los números de las idénticas, como hoy.

### Núcleo

- `app.core.entities.carga`:
  - `CodigoErrorCarga` (enum de texto) con `ARCHIVO_IDENTICO = "archivo_identico"`;
  - `VersionIdentica` (dataclass congelada: `id`, `version`, `nombre_archivo`, `creado_en`, `vigente`, `estado`);
  - excepción `ArchivoIdentico`, con `fecha_corte` y `versiones: list[VersionIdentica]`.
- `IngestaSabanaService.registrar_carga(..., confirmar_identico: bool = False)` y `registrar_desde_borrador(..., confirmar_identico: bool = False)` lanzan `ArchivoIdentico` sin crear nada cuando hay idénticas y no se confirmó. La comprobación va **dentro de la transacción y después de `bloquear_fecha`**, para que dos subidas de la misma fecha se vean entre sí.

### Pantalla (`/cargas`)

Lo fija `docs/cargas-interfaz.md` §1: diálogo `data-dialog="duplicate"` antes de registrar, encima del de subida, con la línea `una`/`varias`, la lista de versiones y la consecuencia; botones «No registrar» (`.btn`, foco inicial, también Escape) y «Registrar de todas formas» (`.btn--primary`, reintenta con `confirmar_identico: true`, con `data-loading` y los dos botones inactivos mientras reintenta). Al cancelar, el foco vuelve a «Confirmar y cargar» y el paso del mapeo sigue con lo elegido. Al registrar, el flujo de siempre (`alRegistrar`) sin aviso posterior.

Hoy la pantalla solo registra por el borrador (`confirmarCarga`, `POST /cargas/desde-borrador`); `subirSabana` (`POST /cargas`) no se usa desde ninguna página, así que el diálogo se prueba por el camino del borrador.

### Claves i18n (de `docs/cargas-interfaz.md` §1.5)

| Clave | es | en |
|---|---|---|
| `console.duplicate.title` | Este archivo ya está registrado | This file is already registered |
| `console.duplicate.una` | Es idéntico a esta versión del corte del {fecha}: | It is identical to this version of the {fecha} cut-off: |
| `console.duplicate.varias` | Es idéntico a estas versiones del corte del {fecha}: | It is identical to these versions of the {fecha} cut-off: |
| `console.duplicate.subida` | subida el {fecha} | uploaded on {fecha} |
| `console.duplicate.consecuencia` | Si lo registras, queda como una versión nueva y se procesa. La versión vigente no cambia sin que lo confirmes. | If you register it, it becomes a new version and is processed. The current version does not change unless you confirm it. |
| `console.duplicate.cancelar` | No registrar | Do not register |
| `console.duplicate.confirmar` | Registrar de todas formas | Register anyway |

Se reusan `console.day.version`, `console.day.isVigente` y `estado.fallida`. Se **borran** `console.duplicate.body` y `console.duplicate.dismiss`, en es y en en.

## Criterios de aceptación

### API y núcleo

1. `POST /cargas` con un archivo idéntico a una versión de la misma fecha y sin `confirmar_identico` responde `409` con el cuerpo de arriba (`codigo == "archivo_identico"`, `fecha_corte`, y por cada idéntica `id`, `version`, `nombre_archivo`, `creado_en`, `vigente`, `estado`), y no crea versión: la lista de versiones de la fecha no cambia y no se lanza procesamiento.
2. Con dos o más idénticas, la lista las trae todas, en orden de `version`; una vigente lleva `vigente: true` y una fallida `estado: "fallida"`.
3. El mismo `POST /cargas` con `confirmar_identico=true` responde `202`, crea **una** versión nueva (número siguiente) y la procesa; `versiones_identicas` de la respuesta trae los números de las idénticas.
4. Un archivo distinto, o idéntico a una versión de **otra** fecha, responde `202` directo, con o sin `confirmar_identico`.
5. `POST /cargas/desde-borrador` con un borrador cuyo archivo es idéntico a una versión de la misma fecha y sin `confirmar_identico` responde `409` con el mismo cuerpo. El borrador sigue existiendo, no se guardan los recordados ni se crea versión.
6. Reintentar el mismo `borrador_id` con `confirmar_identico: true` responde `202` y crea una sola versión; un segundo reintento con el mismo `borrador_id` responde `404` (el borrador ya se consumió) y no crea otra.
7. En `desde-borrador`, unas asignaciones con problemas responden `422 mapeo_con_problemas` aunque el archivo sea idéntico y no se confirme (el `422` va antes que el `409`); un borrador inexistente responde `404`.
8. **Concurrencia (subir):** dos `POST /cargas` idénticos y simultáneos, sin confirmar, de una fecha sin versiones: uno responde `202` y el otro `409` con la versión del primero; queda una sola versión.
9. **Concurrencia (borrador):** dos reintentos confirmados simultáneos del mismo `borrador_id` dejan una sola versión nueva: uno responde `202` y el otro `404`.
10. **C-1 intacta:** registrar confirmado un archivo idéntico a la vigente no cambia la vigente (sigue siendo la anterior al terminar el procesamiento), y en la pantalla la pregunta de V-4 abre con «mantener la vigente actual» marcada.
11. El `409` de los dos endpoints figura en `contratos/openapi.json` con `ArchivoIdenticoRespuesta`, y el campo `confirmar_identico` figura en las dos entradas; `test_contrato_openapi` pasa.

### Pantalla

12. Confirmar un mapeo cuyo archivo es idéntico abre el diálogo «Este archivo ya está registrado» **antes** de registrar, encima del diálogo de subida, y la lista de versiones de la consola no cambia mientras está abierto.
13. Con una idéntica sale la línea `console.duplicate.una`; con dos, `console.duplicate.varias`, con la fecha una sola vez, y la lista muestra las dos en orden con «Versión N», el nombre en mono, «subida el …» y la etiqueta «Vigente» o «Fallida» cuando corresponde (las demás sin etiqueta).
14. El foco empieza en «No registrar». «No registrar» y Escape cierran sin enviar nada, devuelven el foco a «Confirmar y cargar» y el diálogo de subida sigue en el paso del mapeo con la fecha y lo elegido intactos.
15. «Registrar de todas formas» reintenta con `confirmar_identico: true`; mientras reintenta, el botón lleva `data-loading` y los dos botones están inactivos. Al registrar, se cierra el de subida, se elige la fecha, se sigue el procesamiento y **no** sale ningún aviso después.
16. Si el reintento falla, el diálogo se cierra y el error sale donde sale hoy el error de registrar.
17. Un archivo sin idénticas registra directo, sin diálogo.
18. `console.duplicate.body` y `console.duplicate.dismiss` no existen ni en `es.json` ni en `en.json` ni en el código; las siete claves de la tabla existen en los dos idiomas con esos textos.
19. axe sin violaciones con el diálogo abierto, en claro, oscuro y a 360 px.
20. La espera de la pregunta de V-4 «hasta que se cierre el aviso de V-6» deja de existir: ya no hay aviso después de registrar.
21. **Retoque de diseño (r1 → r2).** Cada versión idéntica es un `<li>` con tres líneas apiladas, sin « · » entre las partes: la primera, «Versión N» en peso 600 y a su lado la etiqueta «Vigente» o «Fallida» si tiene; la segunda, el nombre del archivo en mono con `overflow-wrap: anywhere`; la tercera, «subida el {fecha}» con `formatDateTime` tal cual. Entre versiones va `var(--space-2)`. Ningún renglón termina en «·». No hay claves nuevas.

## Capas de verificación

- **Núcleo** con el repositorio en memoria (dev, en `backend/tests/test_ingesta_*`).
- **API** con `TestClient` (dev, en los tests existentes de `test_api_cargas.py` y `test_api_mapeador.py`, que hoy afirman el aviso posterior; audit, en archivo propio).
- **Integración `@postgres`:** criterios 1, 2, 5, 6, 8 y 9 contra PostgreSQL (la búsqueda por huella con sus columnas reales, el bloqueo por fecha y el borrador que sobrevive al `409`). Las escriben dev y audit; **las corre solo leader_architec**.
- **Contrato:** `contratos/openapi.json` regenerado, `contrato-api.d.ts`, `npm run tipos` y `test_contrato_openapi`.
- **Frontend:** `astro check`, `tsc --noEmit`, Vitest si se toca `src/lib/`, Playwright (1 worker, puerto propio) y axe en `frontend/e2e/accesibilidad.spec.ts`.
- **Textos:** espejos del backend (`test_i18n_*`, `test_codigos_*`, `test_espejo_i18n.py`, `test_datos_sinteticos.py`).
- `ruff format` y `ruff check`.
- No aplican: migraciones (sin cambio de esquema), rendimiento con volumen (una consulta por huella con índice ya existente o sin él sobre pocas filas por fecha), regresión visual (no configurada).

## Fuera del corte

- Quitar `aviso` y `versiones_identicas` de la respuesta `202`: siguen como están.
- Un botón de subir sin mapeo en la pantalla (`subirSabana` no se usa hoy).
- Cambiar V-4, V-5 o la asignación de la vigente.
- Los documentos generales: `docs/modules.md:132` y `docs/versionado-sabanas.md` §4.4 y §4.5 los ajusta leader_architec.

## Cierre

- **Worktree y rama:** `auto_cusco_wt_nucf2`, `feat-nuc-f2`, sobre `ac8f571`.
- **Archivos de dev_backend_herramientas:**
  - `backend/app/core/entities/carga.py`, `backend/app/core/ports/repositorio_cargas_port.py`, `backend/app/adapters/persistence/repositorio_cargas_postgres.py`, `backend/app/core/services/ingesta_sabana/servicio.py` y `backend/app/api/cargas.py`;
  - `contratos/openapi.json`;
  - pruebas: `backend/tests/test_ingesta_servicio.py`, `test_mapeador_ciclo.py`, `test_api_cargas.py`, `test_api_mapeador.py`, `test_contrato_mapeador.py`, `test_repositorio_cargas_postgres.py` y el nuevo `test_archivo_identico_postgres.py` (`@postgres`).
- **Archivos de dev_frontend_herramientas:**
  - `frontend/src/pages/cargas.astro`, `frontend/src/lib/carga-mapeada.ts`, `frontend/src/lib/dialogs.ts` (solo un comentario), `frontend/src/styles/console.css`, `frontend/src/i18n/es.json`, `frontend/src/i18n/en.json` y `frontend/src/lib/contrato-api.d.ts` (regenerado con `npm run contrato`);
  - pruebas: `frontend/tests/nucleo/carga-mapeada.test.ts`, `frontend/e2e/api-falsa-carga-mapeada.ts`, `consola-cargas.spec.ts`, `carga-mapeada.spec.ts` y `accesibilidad.spec.ts`;
  - la fila de r1 en `evidencias/INDICE.md`.
- **Archivos de audit_herramientas:** `backend/tests/test_cargas_archivo_identico_aceptacion.py` y `frontend/e2e/cargas-archivo-identico.spec.ts`, y su memoria en `.claude/agent-memory/audit_herramientas/` del árbol principal.
- **Archivos del coordinator:** este corte y `docs/modulos/herramientas/README.md`.
- **Veredicto del audit:** con observaciones.
  - Backend: 16 pasan y las 8 mutaciones (M01 a M08) están atrapadas.
  - Pantalla: la línea base pasa 18 de 18, y F1 a F8 están atrapadas. F8 (el error del reintento no llega a la pantalla) no la atrapaba la primera versión de la spec, y se endureció.
  - Segunda vuelta, a pedido de leader_architec: se sumaron las aserciones de los criterios 15 (la fecha registrada queda elegida en la regla de fechas), 10 (confirmar V-4 con «mantener» no pide `/vigente` y la «Vigente» sigue en la versión 1) y 19 (axe en oscuro × 360). Las atrapan las mutaciones F9, F10 y F11.
  - Retoque de diseño r1 → r2 (criterio 21): tres líneas apiladas por versión, sin « · » entre partes. Lo atrapa la mutación F12, que vuelve a unir las partes en una línea.
  - Spec final: 21 de 21. F1 a F12 atrapadas, cada una por la prueba prevista.
  - Quedan sin mutar: los roles y los nombres accesibles en oscuro a 360 (solo se mutó el contraste) y el panel del día después de elegir la fecha (solo se comprueba la regla de fechas).
- **Capas corridas:**
  - `ruff format` y `ruff check`;
  - la suite del backend sin `@postgres` (dev, 4991 pasan, y las 2 que fallaban eran de la spec del audit, ya corregidas) y la aceptación del audit (16);
  - `test_contrato_openapi`, los espejos i18n (`test_i18n_*`, `test_codigos_*`, `test_espejo_i18n`) y `test_datos_sinteticos` (121);
  - `astro check`, `npm run tipos` y `tsc --noEmit`;
  - Vitest completo (1658), corrido antes de dos retoques menores de `cargas.astro` y no repetido;
  - Playwright de `consola-cargas`, `carga-mapeada` y `accesibilidad` (186 en r1). En r2, `consola-cargas` y `accesibilidad` otra vez en verde, y la spec del audit 21 de 21. `astro check` y `npm run tipos` limpios después del retoque.
  - `@postgres` contra `auto_cusco_test` (leader_architec): todas, 317 pasan. Mutaciones con la base: M09 (sin `bloquear_fecha` en `registrar_carga`) la atrapa la concurrencia del audit; M10 (sin el filtro por fecha en `versiones_con_huella`) la atrapan 3 pruebas. Las dos, restauradas byte a byte;
  - Playwright de leader_architec sobre el código final de r2, con 1 worker: `consola-cargas`, `carga-mapeada`, `cargas-archivo-identico`, `accesibilidad`, `gestion-campos-adicionales`, `mapeador`, `bienvenida` y `navegacion`, 278 pasan;
- **No corridas:**
  - las migraciones de `-ConBase`: el corte no cambia el esquema;
  - el Playwright de los otros módulos: lo corre el CI del PR;
  - regresión visual y propiedades: el proyecto no las tiene.
- **Capturas:**
  - `evidencias/nucleo/T-NUC-F2/r1/`: claro × 1280 × es, claro × 1280 × en y oscuro × 360 × es. Diseño: «retoques (1)».
  - `evidencias/nucleo/T-NUC-F2/r2/`: claro × 1280 × es y oscuro × 360 × es.
- **Diseño:** r1 «retoques (1)»; r2 aprobado (leader_designer).
- **OK del dueño:** 2026-12-11, con las capturas de `r1` y `r2`, y el commit en la rama.

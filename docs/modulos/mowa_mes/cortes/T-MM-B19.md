# T-MM-B19 — MOWA MES usa el WhatsApp de contacto compartido: servicios, API y migración

Corte de backend de T-UX-3 en MOWA MES, en la entrega de integración. La pantalla es [T-MM-F20](T-MM-F20.md).

## Objetivo

D-2, decisión del dueño del 2026-12-16: hay un solo WhatsApp de contacto, en Herramientas › Datos de contacto. MOWA MES deja de guardar el suyo y lee el compartido, que creó [T-HI-B11](../../herramientas/cortes/T-HI-B11.md).

- **RF:** RF-02, RF-MM-16.
- **Complejidad:** alta (migración y contrato de la API). Lleva mutación en la migración y en de dónde sale el número.
- **Base:** rama `feat-mm-b19-f20`, desde `entrega-integracion` `6337050`, en `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_mm-b19`. La cabeza de Alembic de la base es `b6e1c9d3a847`.

## Interfaz pública

- **Constructores.** El puerto `RepositorioContactoPort` entra como parámetro obligatorio:
  - `ConfiguracionMowaMesService(repositorio, contacto, catalogo=None)`;
  - `CampanasMowaMesService(consulta, mowa_mes, contacto, supervisores, campanas, escritor, reloj=...)`.
  - Las dependencias de FastAPI (`obtener_servicio_mowa_mes` y `obtener_servicio_campanas`) les pasan `RepositorioContactoPostgres`.
- **Entidad `ConfiguracionMowaMes`:** pierde `whatsapp_contacto`. `CampoConfiguracion` pierde `WHATSAPP_CONTACTO`.
- **API:**
  - `GET /mowa-mes/configuracion`: la respuesta ya no trae `whatsapp_contacto`.
  - `PUT /mowa-mes/configuracion`: el cuerpo ya no lo tiene. Si llega, se ignora, como toda clave desconocida: no cambia el número compartido ni da error.
  - `POST /mowa-mes/speech/previsualizacion`: sin `whatsapp` usa el compartido; con `whatsapp`, ese. El campo `whatsapp` de la respuesta dice cuál se usó.
  - `POST /mowa-mes/campanas/previsualizacion` y `POST /mowa-mes/campanas`: sin `whatsapp` usan el compartido; con `whatsapp`, ese. Sin ninguno, y con productos en un segmento que lleva el enlace, el error `falta_whatsapp` de hoy.
- **No cambian:** la variable `whatsapp_contacto` del speech (nombre, función y ejemplo), los códigos `falta_whatsapp` y `whatsapp_invalido`, ni la columna `whatsapp` de la campaña.
- **Migración** `<rev>_mowa_mes_sin_whatsapp_de_contacto.py`, con `down_revision = "b6e1c9d3a847"`:
  - **upgrade:** si `mowa_mes_configuracion.whatsapp_contacto` tiene un número y no es el de `contacto` (también si `contacto` no tiene número o no tiene fila), falla sin cambiar nada. El mensaje nombra la configuración de MOWA MES y Datos de contacto, dice cómo resolverlo y no imprime ningún número. Si no, quita la columna con su CHECK.
  - La regla es un solo bloque SQL (`DO $$ ... RAISE EXCEPTION ... $$`), el mismo con conexión y con `--sql`: no hay dos ramas.
  - **downgrade:** vuelve a crear la columna `String(9)` nula con su CHECK `ck_mowa_mes_configuracion_whatsapp_valido`, y la llena con el número de `contacto`.
  - Es autocontenida: no importa nada de `app`.

## Criterios de aceptación

1. `GET /mowa-mes/configuracion` no trae `whatsapp_contacto`. El resto de los campos sigue igual.
2. `PUT /mowa-mes/configuracion` con `whatsapp_contacto` en el cuerpo, válido o no, responde `200`, no lo devuelve y no cambia el número compartido.
3. La previsualización del speech sin `whatsapp` usa el número compartido; con `whatsapp`, ese. Sin ninguno de los dos, los segmentos con el enlace salen con `falta_whatsapp`.
4. Al cambiar el número compartido, la siguiente previsualización del speech usa el nuevo.
5. La previsualización y la creación de una campaña sin `whatsapp` usan el número compartido: los mensajes llevan `https://wa.me/+51` y ese número, y la campaña lo guarda en `whatsapp`.
6. Con `PeticionCampana.whatsapp`, la campaña usa ese número, y el compartido no cambia.
7. Sin número en ninguno de los dos, y con productos en un segmento que lleva el enlace, la campaña tiene el error `falta_whatsapp`.
8. **Una campaña ya creada conserva su número:** después de cambiar o quitar el compartido, `GET /mowa-mes/campanas/{id}` devuelve el número con que se creó, y sus filas y sus archivos no cambian. Con dobles, y **`@postgres`** de punta a punta.
9. La variable del speech sigue siendo `whatsapp_contacto | enlace_whatsapp`, y los mensajes de oro no cambian.
10. La migración cuelga de `b6e1c9d3a847` y hay una sola cabeza. El SQL generado de la subida, con `--sql`, comprueba antes de quitar la columna y no trae ningún número.
11. **`@postgres`, migración:** desde `b6e1c9d3a847`, con datos sintéticos:
    - columna igual al compartido, columna sin número (con compartido o sin él) y configuración sin fila → la columna ya no está, y `contacto` no cambia;
    - columna con un número distinto, compartido sin número y `contacto` sin fila → el `upgrade` falla; el error no trae ningún número; la columna sigue con su valor, y `alembic_version` sigue en `b6e1c9d3a847`.
12. **`@postgres`, baja:** bajar a `b6e1c9d3a847`, por su nombre, vuelve a crear la columna con el número compartido (o `NULL`) y con su CHECK, que rechaza `800000000`. Volver a subir funciona.
13. **`@postgres`:** el SQL de la subida con `--sql`, ejecutado contra la base, sigue la misma regla de 11.
14. `contratos/openapi.json` y `frontend/src/lib/contrato-api.d.ts` están regenerados, y la prueba que compara el contrato sigue en verde.

## Capas

- Núcleo con dobles: 3 a 9. API con `TestClient`: 1 a 8.
- Integración `@postgres` contra `auto_cusco_test`: 8 y 11 a 13. **Las corre leader_architec.**
- Contrato: 14. Migración sin base: 10.
- `test_datos_sinteticos.py`, `ruff format` y `ruff check`.
- El `tsc` del frontend queda roto hasta T-MM-F20, que quita el campo de la pantalla. Los dos cortes van en la misma rama.

## Fuera del corte

- La pantalla y los textos: T-MM-F20.
- La columna de WhatsMKT: la quita whatsmkt.
- Las pruebas de otros módulos que suponen la columna en `head`: se piden a leader_architec.

## Mutación

**Local** (audit, fase 2, en una copia desechable): 12 mutaciones, mueren las 12.

- **De dónde sale el número:** la campaña ignora el compartido; la petición pierde contra el compartido; el speech ignora el compartido; el speech ignora el `whatsapp` del cuerpo; la lectura de la campaña devuelve el compartido de ahora; el `PUT` de la configuración escribe el compartido.
- **Migración, sin base:** sin la comprobación; la comprobación después de quitar la columna; la baja sin el `UPDATE`; la baja sin el CHECK; el CHECK más flojo; otro `down_revision`.

**PostgreSQL,** corrida por leader_architec el 2026-12-16 en un esquema temporal de `auto_cusco_test`: mueren las 7, cada una por la prueba que se indica. Todas están en `test_mowa_mes_contacto_postgres_aceptacion.py`:

- **P1:** la subida sin `op.execute(_COMPROBAR_NUMERO)`. `test_la_subida_falla_sin_mostrar_numeros_y_sin_cambiar_nada` y `test_el_sql_de_la_subida_contra_la_base_falla_sin_numeros`, con `[numeros_distintos]`, `[compartido_sin_numero]` y `[contacto_sin_fila]`.
- **P2:** `IS DISTINCT FROM` pasa a `<>`. Las mismas dos, `[compartido_sin_numero]` y `[contacto_sin_fila]`.
- **P3:** la comprobación sin `IS NOT NULL`. `test_la_subida_quita_la_columna_y_no_cambia_contacto[sin_numero_con_compartido]` y `test_el_sql_de_la_subida_contra_la_base_sigue_la_regla_de_la_subida[sin_numero_con_compartido]`.
- **P4:** la baja sin el `UPDATE`. `test_la_baja_por_nombre_recrea_la_columna_con_su_check[con_numero_compartido]`.
- **P5:** el CHECK de la baja más flojo (`^[0-9]{9}$`). La misma prueba, en sus dos casos.
- **P6:** la baja sin el CHECK. La misma prueba, en sus dos casos.
- **P7:** `obtener` de la campaña devuelve el compartido de ahora. `test_una_campana_creada_conserva_su_numero_sus_filas_y_sus_archivos`.

## Cierre

- **Worktree y rama:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_mm-b19`, `feat-mm-b19-f20`.
- **Archivos del dev** (dev_backend_mowa_mes):
  - nuevos: `backend/migrations/versions/c5a9d2e7f418_mowa_mes_sin_whatsapp_de_contacto.py`, `backend/tests/test_mowa_mes_sin_whatsapp_migracion.py`, `backend/tests/test_mowa_mes_whatsapp_compartido.py`;
  - cambiados, en `backend/app/`: `adapters/persistence/modelos.py`, `adapters/persistence/repositorio_mowa_mes_postgres.py`, `api/mowa_mes.py`, `api/mowa_mes_campanas.py`, `core/entities/mowa_mes.py`, `core/entities/mowa_mes_campana.py`, `core/services/plataformas/mowa_mes/campana.py`, `core/services/plataformas/mowa_mes/configuracion.py`;
  - cambiados, en `backend/tests/`: `test_api_mowa_mes_adicionales.py`, `test_api_mowa_mes_campanas.py`, `test_api_mowa_mes_conciliacion_v2.py`, `test_api_mowa_mes_configuracion.py`, `test_api_mowa_mes_speech_administracion.py`, `test_api_mowa_mes_speech_v2.py`, `test_mowa_mes_adicionales.py`, `test_mowa_mes_archivo_oro.py`, `test_mowa_mes_campana.py`, `test_mowa_mes_campanas_postgres.py`, `test_mowa_mes_campos_cartera.py`, `test_mowa_mes_configuracion_postgres.py`, `test_mowa_mes_exclusion_campos_postgres.py`, `test_mowa_mes_speech.py`, `test_mowa_mes_speech_administracion.py`, `test_mowa_mes_speech_constantes.py`;
  - otros: `backend/scripts/medir_campana_mowa_mes.py`, `contratos/openapi.json`, `frontend/src/lib/contrato-api.d.ts`.
- **Archivos del audit:** `backend/tests/test_mowa_mes_contacto_servicios_aceptacion.py`, `test_mowa_mes_contacto_api_aceptacion.py`, `test_mowa_mes_contacto_migracion_aceptacion.py`, `test_mowa_mes_contacto_postgres_aceptacion.py`, `test_mowa_mes_contacto_contrato_aceptacion.py`.
- **coordinator_mowa_mes:** este archivo, `docs/mowa-mes.md` y `docs/modulos/mowa_mes/tareas.md`.
- **Documentos técnicos validados:** ninguno.
- **Capas corridas:** la suite completa del backend sin base (dev, sin las pruebas del audit): 5863 en verde. Las de mowa_mes, contacto, contrato y datos sintéticos, con las del audit: 1116 en verde y 151 saltadas. `ruff` sobre todo `backend/`. leader_architec corrió en `auto_cusco_test` las `@postgres` de los cuatro archivos del corte (64 en verde, criterios 8 y 11 a 13), la subida y la baja reales, y `alembic check` (sin cambios). Con T-HI-F28 dentro corrió todas las `@postgres` del sistema: 516 en verde. **No corrido:** el script `medir_campana_mowa_mes.py`.
- **Audit:** aprobado en 1 a 7, 9, 10 y 14, y en 8 con dobles. El 8 de punta a punta y los 11 a 13, en verde contra la base.
- **Diseño:** no aplica, sin pantalla.
- **OK del dueño:** pendiente.

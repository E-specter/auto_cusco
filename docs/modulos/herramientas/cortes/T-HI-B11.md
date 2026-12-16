# T-HI-B11 — Un solo WhatsApp de contacto: tabla, API y migración

Corte de backend del módulo herramientas, base de T-UX-3, en la entrega de integración (2026-12-16). La pantalla es [T-HI-F27](T-HI-F27.md).

## Objetivo

D-2, decisión del dueño del 2026-12-16: hay un solo WhatsApp de contacto para todos los canales, en Herramientas › Datos de contacto ([herramientas-interfaz.md](../../../herramientas-interfaz.md) §3). Este corte crea el dato compartido, su API y la migración que lo llena con el valor de hoy de las configuraciones de MOWA MES y WhatsMKT.

- **RF:** RF-02 (teléfono de 9 dígitos que empieza con 9). D-2.
- **Complejidad:** alta (migración y contrato de la API). Lleva mutación en la migración y su regla.
- **Base:** rama `hi-b11-f27`, desde `entrega-integracion` `38c4f41`, en `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-b11-f27`. La cabeza de Alembic de la base es `d7b3f9a1e254`.

## Interfaz pública

- **Tabla `contacto`,** de una sola fila: `id` `SmallInteger` PK con `CHECK (id = 1)`, y `whatsapp_contacto` `String(9)` nulo con el CHECK de RF-02 de las configuraciones (`whatsapp_contacto IS NULL OR whatsapp_contacto ~ '^9[0-9]{8}$'`, constraint `whatsapp_valido`). Modelo `Contacto` en `app/adapters/persistence/modelos.py`.
- **Puerto** `RepositorioContactoPort` (`app/core/ports/repositorio_contacto_port.py`):
  - `obtener_whatsapp() -> str | None`: sin fila, `None`;
  - `guardar_whatsapp(numero: str | None) -> None`: deja una sola fila (`id = 1`).
- **Adaptador** `RepositorioContactoPostgres(engine)` (`app/adapters/persistence/repositorio_contacto_postgres.py`).
- **Excepción** `WhatsappContactoInvalido` en `app/core/entities/contacto.py`.
- **Servicio** `ContactoService(repositorio)` (`app/core/services/contacto/servicio.py`):
  - `obtener_whatsapp() -> str | None`;
  - `guardar_whatsapp(numero: str | None) -> str | None`: recorta espacios; `None`, vacío o solo espacios quita el número y devuelve `None`; un número que no es de 9 dígitos empezando con 9 lanza `WhatsappContactoInvalido` y no escribe nada; si no, lo guarda y lo devuelve recortado. La validación es `numero_valido` de `app/core/entities/telefono.py`, la misma de las configuraciones de hoy.
- **API** (`app/api/contacto.py`, tag `contacto`, dependencia `obtener_servicio_contacto`):
  - `GET /contacto` → `200 {"whatsapp": str | null}`;
  - `PUT /contacto`, cuerpo `{"whatsapp": str | null}` (la clave es obligatoria; sin ella, el `422` de FastAPI) → `200 {"whatsapp": str | null}`, con el valor guardado;
  - número inválido → `400 {"detail": str, "codigo": "telefono_invalido"}` (`ErrorConCodigo` con `CodigoTexto.TELEFONO_INVALIDO`, declarado con `respuestas_de_error_con_codigo(400)`).
  - Modelos Pydantic: `ContactoEntrada` y `ContactoRespuesta`. No repiten un nombre de otro módulo.
- **Migración** `<rev>_whatsapp_de_contacto_compartido.py`, con `down_revision = "d7b3f9a1e254"`:
  - **upgrade:** crea `contacto` e inserta la fila `id = 1` con el valor que sale de `mowa_mes_configuracion.whatsapp_contacto` y `whatsmkt_configuracion.whatsapp_contacto` (una configuración sin fila cuenta como sin número):
    - si los dos son iguales, ese;
    - si solo uno tiene número, ese;
    - si ninguno tiene, `NULL`;
    - si son distintos, **la migración falla** con un mensaje que nombra las dos configuraciones y no imprime ningún número.
    - En modo `--sql` (sin conexión) la regla va dentro del SQL generado: con dos números distintos, PostgreSQL corta con su propio error (SQLSTATE 21000), que no nombra las configuraciones ni imprime números.
  - **downgrade:** borra `contacto`.
  - Las columnas viejas de las dos configuraciones **no se tocan**.

**Código de error.** Las configuraciones de hoy responden con códigos de su módulo (`400 {campo: "whatsapp_contacto"}` en MOWA MES, `422 {codigo: "whatsapp_invalido"}` en WhatsMKT), que una API de herramientas no puede usar. Este corte reusa `telefono_invalido`, del catálogo de herramientas (`CodigoTexto`), que ya tiene su texto en `textoEnriquecido.codigo.telefono_invalido`. No suma ningún código. Es la propuesta que va al leader.

## Criterios de aceptación

1. `GET /contacto` sin fila responde `200 {"whatsapp": null}`.
2. `PUT /contacto {"whatsapp": "900000123"}` responde `200 {"whatsapp": "900000123"}`, y un `GET` posterior devuelve lo mismo.
3. `PUT` con `" 900000123 "` guarda y devuelve `"900000123"`.
4. `PUT` con `null`, `""` o `"   "` quita el número: responde `200 {"whatsapp": null}` y el `GET` posterior también.
5. `PUT` con 8 dígitos, 10 dígitos, 9 dígitos que no empiezan con 9, o con letras, `+`, guiones o espacios en medio responde `400` con `codigo` `telefono_invalido`, y no cambia lo guardado.
6. `PUT` sin la clave `whatsapp` responde `422`.
7. El servicio cumple 1 a 5 con un repositorio en memoria: el inválido lanza `WhatsappContactoInvalido` sin llamar a `guardar_whatsapp`.
8. **`@postgres`:** el repositorio lee `None` sin fila; guarda, lee lo guardado; guardar dos veces deja una sola fila con el último valor; guardar `None` lo deja en `NULL`.
9. **`@postgres`:** la base rechaza por su CHECK un `whatsapp_contacto` inválido escrito directo (`800000000`, `90000012`) y una segunda fila (`id = 2`).
10. **`@postgres`, migración:** desde `d7b3f9a1e254`, con datos sintéticos (`900000xxx`) en las dos configuraciones:
    - iguales → la fila de `contacto` tiene ese número;
    - solo MOWA MES → el de MOWA MES; solo WhatsMKT → el de WhatsMKT;
    - ninguno con número (sin número, o sin fila, en las dos) → `NULL`; sin fila en una y número en la otra → ese número;
    - distintos → el `upgrade` falla; el mensaje no contiene ninguno de los dos números; `contacto` no existe y `alembic_version` sigue en `d7b3f9a1e254`.
11. **`@postgres`, migración:** tras el `upgrade`, las columnas `whatsapp_contacto` de las dos configuraciones siguen con su valor. `upgrade`, `downgrade -1` y `upgrade` funcionan, y el `downgrade` deja las configuraciones intactas.
12. La migración nueva baja de `d7b3f9a1e254` y es la única cabeza.
13. `contratos/openapi.json` y `frontend/src/lib/contrato-api.d.ts` están regenerados, y la prueba que compara el contrato con la API sigue en verde.

## Capas

- Núcleo con dobles: criterio 7. API con `TestClient` y el servicio sustituido o un repositorio en memoria: 1 a 6.
- Integración `@postgres` contra `auto_cusco_test`: 8 a 11. **Las corre leader_architec,** al cerrar, con la lista de mutaciones de abajo.
- Contrato: 13. Migración: 12, y el ida y vuelta de 11.
- Espejos del backend (los corre el dev de frontend, que toca es/en): `test_i18n_*`, `test_codigos_*`, `test_espejo_i18n.py`, `test_datos_sinteticos.py`.
- `ruff format` y `ruff check`.

## Fuera del corte

- Que MOWA MES y WhatsMKT lean el número compartido, quitar sus paneles y sus columnas viejas, y los textos `mowaMes.plataforma.sinWhatsapp` y `whatsmkt.configuracion.sinWhatsapp`: son de la adopción en cada módulo.
- El WhatsApp de la campaña (`interfaz-comun.md` §4.2.1).

## Mutación

**Local** (audit, fase 2; migración, servicio y API): 17 mutaciones, 16 mueren. Sobrevive una, que solo se ve con PostgreSQL: P1.

**PostgreSQL,** para leader_architec. Sin correr. Las pruebas están en `test_contacto_migracion_aceptacion.py` (P1 a P4, P7 y P8) y en `test_contacto_postgres_aceptacion.py` (P5, P6 y P9 a P12):

- **P1:** en la subida con conexión, `_numero("whatsmkt_configuracion")` pasa a `None`. `test_el_upgrade_toma_el_numero_segun_la_regla[solo_whatsmkt]`.
- **P2:** `whatsapp_unico` sin el `raise`. `test_numeros_distintos_paran_la_migracion_sin_imprimir_ninguno`.
- **P3:** `--sql` con `UNION ALL`. `test_el_sql_sin_conexion_toma_el_numero_o_ninguno[iguales_se_repiten_y_UNION_deja_uno]`.
- **P4:** `--sql` sin los `IS NOT NULL`. La misma prueba, `[solo_mowa_mes]`.
- **P5:** CHECK de RF-02 más flojo (`^[0-9]{9}$`). `test_la_base_rechaza_lo_que_la_regla_no_admite[nueve_digitos_sin_nueve_inicial]`.
- **P6:** sin el CHECK `id = 1`. La misma prueba, `[segunda_fila]`.
- **P7:** `downgrade` sin `drop_table`. `test_las_configuraciones_no_cambian_y_el_ida_y_vuelta_funciona`.
- **P8:** el `upgrade` borra la columna vieja de MOWA MES. La misma prueba.
- **P9:** el upsert del repositorio como `insert` simple. `test_guardar_dos_veces_deja_una_sola_fila_con_el_ultimo_valor`.
- **P10:** `on_conflict_do_nothing`. La misma prueba.
- **P11:** `guardar_whatsapp(None)` no escribe. `test_guardar_none_deja_null_en_la_unica_fila`.
- **P12:** `obtener_whatsapp` devuelve `""` sin fila. `test_sin_fila_el_repositorio_lee_none`.

## Cierre

- **Worktree y rama:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-b11-f27`, `hi-b11-f27`, desde `entrega-integracion` `38c4f41`.
- **Archivos del dev** (dev_backend_herramientas):
  - nuevos: `backend/app/core/entities/contacto.py`, `backend/app/core/ports/repositorio_contacto_port.py`, `backend/app/core/services/contacto/__init__.py`, `backend/app/core/services/contacto/servicio.py`, `backend/app/adapters/persistence/repositorio_contacto_postgres.py`, `backend/app/api/contacto.py`, `backend/migrations/versions/b6e1c9d3a847_whatsapp_de_contacto_compartido.py`, `backend/tests/test_contacto.py`, `backend/tests/test_contacto_migracion.py`, `backend/tests/test_contacto_postgres.py`;
  - cambiados: `backend/app/adapters/persistence/modelos.py`, `backend/app/main.py`, `contratos/openapi.json`, `frontend/src/lib/contrato-api.d.ts`.
- **Archivos del audit:** `backend/tests/test_contacto_api_aceptacion.py`, `test_contacto_servicio_aceptacion.py`, `test_contacto_postgres_aceptacion.py`, `test_contacto_migracion_aceptacion.py`, `test_contacto_contrato_aceptacion.py`.
- **coordinator_herramientas:** este archivo.
- **Documentos técnicos validados:** ninguno.
- **Capas corridas:** núcleo, API, contrato, migración sin base y espejos (129 en verde, 30 `@postgres` saltadas); las pruebas que generan SQL sin conexión (376 en verde); `ruff`. La suite completa del backend corrió en la primera vuelta (5852 en verde), antes del arreglo de `--sql`. **No corridas:** las `@postgres` (criterios 8 a 11), `alembic check` y la subida real: son de leader_architec.
- **Audit:** aprobado en los criterios 1 a 7, 12 y 13; los criterios 8 a 11 dependen de las `@postgres`. Mutaciones, arriba.
- **Diseño:** no aplica, sin pantalla.
- **OK del dueño:** pendiente.

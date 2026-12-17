# T-GES-B1 — MOWA MES guarda por fila cargada si se envió

Corte de backend, base del historial de gestiones. El diseño está en [gestiones.md](../../../gestiones.md), secciones 3, 4, 7 y 8.

## Objetivo

Hoy una campaña de MOWA MES guarda solo el total de enviados (`enviados_conciliados`). Con este corte cada fila cargada guarda además si se envió, para que la vista `gestion` (T-GES-B2) lo lea sin repetir en SQL el emparejamiento de RF-MM-22.

- **RF:** base de RF-07; RF-MM-21 y RF-MM-22.
- **Complejidad:** normal, fijada por leader_architec. La lógica es crítica: lleva mutación.
- **Base:** rama `feat-ges-b1`, desde `entrega-integracion` `5ad4958`, en `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_ges-b1`. La cabeza de Alembic de la base es `c5a9d2e7f418`.

## Interfaz pública

- **Columna** `mowa_mes_fila_cargada.enviado`: `BOOLEAN`, nula, sin valor por defecto. `NULL` = la campaña no tiene reporte; `TRUE` = enviada según la conciliación (E-1); `FALSE` = hay reporte y no figura como enviada.
- **`Conciliacion.enviadas: tuple[bool, ...]`:** una marca por fila cargada, en el mismo orden que recibe `conciliar(cargadas, reporte)`. Es la única definición de «enviado» por fila. Incluye supervisión.
- **`reportes.enviados_de(cargadas, reportes) -> Sequence[bool]`:** devuelve `conciliar(cargadas, reportes).enviadas`, en vez del número.
- **Puerto:** `MarcadorDeEnviados = Callable[[Sequence[FilaCarga], Sequence[FilaReporte]], Sequence[bool]]` reemplaza a `ContadorDeEnviados`. Sigue siendo el cuarto parámetro posicional de `guardar_reportes`, ahora `marcar_enviados`. El repositorio guarda las marcas en las filas y su suma en `enviados_conciliados`: el total no llega por otro lado.
- **Migración** `<rev>_enviado_por_fila_cargada_de_mowa_mes.py`, con `down_revision = "c5a9d2e7f418"`:
  - **upgrade:** crea la columna y la llena para cada campaña con filas de reporte, activa o descartada, con las filas del reporte en el orden del repositorio (`mes_id`, `fila`). No toca `enviados_conciliados`.
  - **downgrade:** quita la columna.
  - Es autocontenida: no importa nada de `app`. Su copia congelada de la regla es la función pura `filas_enviadas(cargadas, reporte) -> list[bool]`, con `cargadas` como tuplas `(numero, dni, mensaje)` y `reporte` como tuplas `(celular, dni, mensaje, estado)`.
  - Con `--sql` solo emite el DDL: los datos necesitan conexión, como en `d3a9c5e1b742`.
- **No cambian:** ningún endpoint ni `contratos/openapi.json`, el valor de `enviados_conciliados`, las cifras de la conciliación, la pantalla ni WhatsMKT.

## Criterios de aceptación

1. `conciliar()` devuelve una marca por fila cargada, en orden, y `sum(enviadas)` es siempre `total.enviados`. Las marcas de las filas de producto suman `productos.enviados`, y las de supervisión, `supervision.enviados`. Vale con supervisión, filas idénticas, filas sin correspondencia, filas sobrantes en el reporte y varios ids de MES.
2. Una fila emparejada con un estado distinto de `enviado` queda en falso. `enviado` no distingue mayúsculas ni espacios en los extremos.
3. **Filas idénticas** (mismo número, DNI y mensaje): con un solo envío en el reporte, queda enviada la primera de la carga. Con un `fallido` y un `enviado`, cada fila del reporte cuenta para una sola fila cargada, en orden.
4. **`@postgres`.** Al importar un reporte, todas las filas de la campaña quedan en verdadero o falso, ninguna nula, y cada marca está en la fila que le toca, no solo la cantidad.
5. **`@postgres`.** Después de cada paso (importar, importar un segundo id, reemplazar, mover un id), la cantidad de filas en verdadero es igual a `enviados_conciliados` y al `total.enviados` de `GET /mowa-mes/campanas/{id}/conciliacion`. Un reporte con cero enviados deja todas las filas en falso y el total en 0.
6. **`@postgres`.** Reemplazar un reporte que estaba en otra campaña recalcula las filas de las dos. Si a la primera le queda otro id, sus filas se recalculan con lo que queda; si se queda sin reporte, todas vuelven a nulo, nunca a falso. Las demás campañas no cambian.
7. **`@postgres`.** Una campaña recién creada, sin reporte, tiene todas sus filas en nulo.
8. **`@postgres`.** Si la importación falla, o si el marcador devuelve más o menos marcas que filas cargadas, no cambia nada: ni el reporte, ni las filas, ni el total.
9. La migración cuelga de `c5a9d2e7f418`, hay una sola cabeza, no importa nada de `app`, y con `--sql` la subida agrega la columna nula y la baja la quita.
10. **La copia congelada da lo mismo que `conciliar().enviadas`** con las mismas filas: tildes, espacios, mayúsculas del estado, filas idénticas, supervisión, varios ids y sobrantes.
11. **`@postgres`, migración:** con reportes ya importados, bajar a `c5a9d2e7f418` quita la columna, y subir de nuevo deja cada fila igual que la importación. También en una campaña descartada. Una campaña sin reporte queda toda en nulo.
12. **`@postgres`.** La migración no cambia `enviados_conciliados` ni las otras columnas. En una campaña con reporte importado antes de B8 (total en `NULL`, ver «Por decidir»), llena las filas y deja el total como estaba.
13. `contratos/openapi.json` no cambia, y ninguna respuesta trae `enviado` ni `enviadas`.

## Capas

- Núcleo con dobles: 1 a 3. API con `TestClient` y contrato: 13. Migración sin base: 9 y 10.
- Integración `@postgres` contra `auto_cusco_test`: 4 a 8, 11 y 12. **Las corre leader_architec.**
- Mutación en una copia: 1 a 3, 9 y 10. Las mutaciones del repositorio y de los datos de la migración solo se ven con base.
- `test_datos_sinteticos.py`, `ruff format` y `ruff check`.

## Fuera del corte

- La vista `gestion`, sus índices y quien la lee: T-GES-B2.
- El total de las campañas anteriores a B8.

## Decidido

**Campañas con reporte importado antes de B8** (`c3d9f5a17e28`, 2026-09-28). Esa migración no llenó `enviados_conciliados` (`mowa-mes.md` §16.1), así que hoy tienen reporte y el total en `NULL`, y la pantalla las muestra como pendientes. Este corte les llena las filas, porque el reporte existe, y no toca el total: en ellas, y solo en ellas, la cantidad de filas no es igual al total. Se resuelve solo si se reemplaza el reporte. La base de trabajo no tiene ninguna (conteo de solo lectura, 2026-12-16), así que el total no se toca.

## Mutación

**Local** (audit, fase 2, en una copia desechable): 20 mutaciones, mueren las 20.

- **`conciliar()`:** ignora el estado; sin `casefold`; sin `strip` en el estado; marca una fila sin correspondencia; no consume la cola; toma la última en vez de la primera; excluye supervisión.
- **Copia congelada:** sin quitar tildes; sin `strip` en el mensaje, el número, el DNI y el estado, por separado; sin `casefold`; no consume la cola; `pop` en vez de `popleft`.
- **Migración, sin base:** otro `down_revision`; columna `NOT NULL`; columna con valor por defecto; la baja no quita la columna; importa `app`.

**PostgreSQL:** corridas por leader_architec el 2026-12-16. Las 11 mueren, cada una en la prueba prevista. Las pruebas están en `test_mowa_mes_enviado_postgres_aceptacion.py` (R) y `test_mowa_mes_enviado_migracion_postgres_aceptacion.py` (M).

En `guardar_reportes`, del repositorio:

| | Cambio | Debe caer |
|---|---|---|
| R1 | `sorted({campana_id, *duenas})` → `sorted({campana_id})` | `test_reemplazar_un_reporte_recalcula_las_dos_campanas_y_sin_reporte_vuelve_a_nulo` |
| R2 | el `update(_FILA)` sin su `.where(...)` | la misma |
| R3 | `enviado = total = None` → `enviado, total = False, None` | la misma |
| R4 | `strict=True` → `strict=False` | `test_un_marcador_con_mas_o_menos_marcas_que_filas_no_cambia_nada` |
| R5 | `total = len(enviadas)` → `total = len(marcas)` | `test_las_verdaderas_coinciden_con_el_conteo_guardado_y_con_la_conciliacion` y `test_un_reporte_con_cero_enviados_deja_todas_las_filas_en_falso_y_el_total_en_cero` |
| R6 | `_FILA.c.posicion == any_(` → `!=` | `test_al_importar_todas_las_filas_quedan_en_verdadero_o_falso_y_cada_una_en_su_fila` |

En la migración `a7d3e1c8f025`:

| | Cambio | Debe caer |
|---|---|---|
| M1 | `ORDER BY r.mes_id, f.fila` → `ORDER BY r.mes_id DESC, f.fila` | `test_una_fila_en_dos_ids_la_decide_el_id_menor_al_importar_y_al_subir` |
| M2 | `ORDER BY posicion` → `ORDER BY posicion DESC` | `test_dos_filas_identicas_con_un_envio_marcan_solo_la_de_menor_posicion_al_importar_y_al_subir` |
| M3 | solo las campañas con `descartada_en IS NULL` | `test_bajar_quita_la_columna_y_subir_deja_cada_fila_como_la_importacion` |
| M4 | escribe también `enviados_conciliados` | `test_la_subida_llena_las_filas_y_no_cambia_el_total_ni_las_demas_columnas` |
| M5 | el `UPDATE` sin `WHERE campana_id = :c` | `test_bajar_quita_la_columna_y_subir_deja_cada_fila_como_la_importacion` |

M1 y M2 invierten el orden en vez de quitarlo: sin `ORDER BY`, PostgreSQL puede devolver las filas en el mismo orden por el índice, y el mutante sobreviviría sin que la prueba sea débil.

## Cierre

- **Worktree y rama:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_ges-b1`, `feat-ges-b1`.
- **Archivos del dev** (dev_backend_mowa_mes):
  - nuevos: `backend/migrations/versions/a7d3e1c8f025_enviado_por_fila_cargada_de_mowa_mes.py`, `backend/tests/test_mowa_mes_enviado_migracion.py`;
  - cambiados, en `backend/app/`: `adapters/persistence/modelos.py`, `adapters/persistence/repositorio_campanas_mowa_mes_postgres.py`, `core/entities/mowa_mes_reporte.py`, `core/ports/repositorio_campanas_mowa_mes_port.py`, `core/services/plataformas/mowa_mes/conciliacion.py`, `core/services/plataformas/mowa_mes/reportes.py`;
  - cambiados, en `backend/tests/`: `test_mowa_mes_campana.py`, `test_mowa_mes_campanas_postgres.py`, `test_mowa_mes_conciliacion.py`.
- **Archivos del audit,** en `backend/tests/`: nuevos, `test_mowa_mes_enviado_nucleo_aceptacion.py`, `test_mowa_mes_enviado_migracion_aceptacion.py`, `test_mowa_mes_enviado_api_aceptacion.py`, `test_mowa_mes_enviado_postgres_aceptacion.py` y `test_mowa_mes_enviado_migracion_postgres_aceptacion.py`; cambiado, `test_mowa_mes_contacto_migracion_aceptacion.py`, que ya no supone que la migración de T-MM-B19 es la cabeza.
- **coordinator_mowa_mes:** este archivo, `docs/mowa-mes.md` (§16.1) y `docs/modulos/mowa_mes/README.md`.
- **Documentos técnicos validados:** ninguno.
- **Capas corridas:** la suite completa del backend sin base, con las pruebas del audit: 6039 en verde y 530 saltadas (las `@postgres`). `ruff format` y `ruff check` sobre `backend/`. leader_architec corrió después todas las `@postgres` del sistema (530 en verde, con las 14 nuevas) y `alembic check`, sin cambios. **No corrido:** `medir_campana_mowa_mes.py`, así que no hay medición del `UPDATE` de filas con una campaña grande.
- **Audit:** aprobado en 1, 2, 3, 9, 10 y 13. Los criterios 4 a 8, 11 y 12, que dependen de la base, quedaron en verde en la corrida de leader_architec.
- **Diseño:** no aplica, sin pantalla.
- **OK del dueño:** pendiente.

# T-GES-B2 — La vista `gestion` y quien la lee

Corte de backend del núcleo, en la entrega de integración (2026-12-16). Es la base de RF-07 (T-GES-B3) y del buscador (T-GES-B4).

- **Diseño:** `docs/gestiones.md`, secciones 2, 3, 4 y 7. Ya está decidido.
- **Complejidad:** normal. Hay una migración, sin datos que mover.
- **Base:** rama `ges-b2`, desde `entrega-integracion` `ea0b5b3`, en `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_ges-b2`.

## Interfaz pública

- **Migración `b8e4f2d9a136`,** que cuelga de `d4f8b1e6a273` (T-WM-B17). Nació sobre `a7d3e1c8f025` y leader_architec la reordenó al fusionar. Ninguna prueba supone que esta es la cabeza ni baja con `-1`.
- **La vista `gestion`,** con las columnas `canal`, `plataforma`, `campana_id`, `posicion`, `campana`, `pagare`, `numero`, `fecha` y `estado`, en ese orden.
  - MOWA MES: `sms` / `mowa_mes`. El estado sale de `mowa_mes_fila_cargada.enviado`: nulo es `sin_reporte`.
  - WhatsMKT: `whatsapp` / `whatsmkt`. `sin_reporte` si la campaña no tiene fila en `whatsmkt_reporte`; si la tiene, `realizada` cuando el número está en `whatsmkt_reporte_fila`. `numero` son los 9 últimos dígitos.
- **Índices,** declarados en `modelos.py`: `pagare` en `mowa_mes_fila_cargada` y en `whatsmkt_fila_cargada`; `(reporte_id, numero)` en `whatsmkt_reporte_fila`; y `documento_numero` en `carga_fila`.
- **`app/core/entities/gestiones.py`:**
  - `CanalGestion` (`sms`, `whatsapp`) y `EstadoGestion` (`realizada`, `no_realizada`, `sin_reporte`), los dos `StrEnum`;
  - `Gestion(canal, plataforma, campana_id, posicion, campana, pagare, numero, fecha, estado)`;
  - `FiltroGestiones(pagares=None, documento=None, numero=None, canales=(), desde=None, hasta=None, estados=())`. Los criterios se combinan con «y»; `None` o `()` en uno no filtra, salvo `pagares=()`, que no devuelve nada. `desde` y `hasta` se incluyen;
  - `PaginaGestiones(total, gestiones)`.
- **`app/core/ports/repositorio_gestiones_port.py`:** `RepositorioGestionesPort.buscar(filtro: FiltroGestiones, limite: int, desplazamiento: int = 0) -> PaginaGestiones`. Ordena por `fecha` descendente y luego por `plataforma`, `campana_id` y `posicion`.
- **`app/adapters/persistence/repositorio_gestiones_postgres.py`:** `RepositorioGestionesPostgres(engine)`.
  - El documento se resuelve antes a sus pagarés, con las filas de las cargas **vigentes** de cualquier fecha. Un documento sin pagarés no devuelve nada.

## Criterios de aceptación

**La vista** (`@postgres`)

1. Cada producto de una campaña activa sale una vez, con sus nueve columnas. Los registros de supervisión, los excluidos y las campañas descartadas no salen.
2. **MOWA MES y su `conciliar()` dan lo mismo,** producto por producto: con mensajes con tildes, un teléfono con dos productos y el mismo mensaje, una fila del reporte con otro estado y una que no figura.
3. **WhatsMKT y su `conciliar()` dan lo mismo,** producto por producto: un número que cubre dos productos es `realizada` en los dos, un número repetido en el informe no duplica filas, y uno que no figura es `no_realizada`.
4. Una campaña sin reporte da `sin_reporte` en todos sus productos, nunca `no_realizada`, en los dos canales. Un informe de WhatsMKT que no trae ninguno de sus números da `no_realizada`.
5. Descartar saca sus gestiones de la vista, restaurar las devuelve, eliminar las borra y reemplazar el reporte cambia sus estados, sin escribir nada más. Se hace con los repositorios de cada canal, no con SQL a mano.
6. `numero` son 9 dígitos en los dos canales, y `fecha` es la fecha de envío de la campaña.

**El repositorio** (`@postgres`)

7. Busca por uno o varios pagarés, por documento y por número. Con dos criterios, se cumplen los dos.
8. El documento se resuelve con las cargas vigentes de cualquier fecha, y no con una versión reemplazada. Un documento desconocido o `pagares=()` devuelve total 0.
9. Filtra por canal, fechas (con los dos extremos) y estado, solos y combinados.
10. `total` cuenta todo lo que cumple el filtro, no solo la página. Las páginas no repiten ni saltan gestiones, también con varias de la misma fecha. Una página más allá del final conserva el total.

**La migración**

11. Subir crea la vista y los cuatro índices; bajar los quita y deja el esquema de antes. Subir, bajar y volver a subir funciona con datos (`@postgres`), y con `--sql` sale el mismo DDL (sin base).
12. `alembic check` queda sin cambios. Hay una sola cabeza, y la migración no importa nada de `app`.

## Capas

- Núcleo y migración sin base: pytest. Los criterios 1 a 11, con `@postgres`: los escriben el dev y el audit, y los corre leader_architec con las mutaciones de la vista que deja el audit.
- Las que ya existían: `test_modelos_persistencia.py`, `test_*_migracion*.py`, y las de reportes e informes de los dos canales.
- `ruff format` y `ruff check`. Sin contrato: no hay endpoint.

## Fuera del corte

- Los campos de Cartera (T-GES-B3), el endpoint (T-GES-B4) y las pantallas.
- Un índice por número de teléfono: la sección 7 del diseño no lo pide. Sin él, buscar por número recorre las filas cargadas.

## Cierre

- **Worktree y rama:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_ges-b2`, `ges-b2`.
- **Veredicto del audit:** aprobado. Lo que dependía de la base quedó confirmado con la corrida de leader_architec del 2026-12-16.
- **Corridas sin base:** suite completa del backend, 6118 en verde y 587 saltadas. `ruff format --check` y `ruff check` limpios en `app`, `tests` y `migrations`. Mutaciones sin base (índices, DDL y árbol): 9 de 9 detectadas.
- **Con base** (leader_architec, 2026-12-16): 606 `@postgres` de todo el sistema en verde, `alembic check` sin cambios y 24 mutaciones, de las que solo sobrevive R12, la del hueco conocido de abajo.
- **Corregido al correr con base,** solo en pruebas; el código del corte no cambió:
  - la limpieza del repositorio mandaba una tupla donde PostgreSQL espera un arreglo;
  - dos campañas de canales distintos pueden tener el mismo `campana_id`, así que las pruebas las nombran por plataforma y `campana_id`;
  - el speech ya sale en GSM-7, sin tildes: la prueba del criterio 2 le pone la tilde al mensaje guardado, como en una campaña anterior a ese cambio.
  - `test_whatsmkt_contacto_postgres_aceptacion.py` (T-WM-B17) suponía que su migración era la última.
- **Hueco conocido:** ninguna prueba comprueba que el total y la página salgan de la misma foto de los datos (`REPEATABLE READ`); haría falta una escritura concurrente.
- **Dato a saber:** una fila de MOWA MES sin pagaré guardado sale en la vista con `pagare` nulo. Se encuentra por número, no por pagaré ni por documento.
- **Si cambia el orden de las migraciones:** además de `down_revision`, hay que cambiar `REVISION_ANTERIOR` en `test_gestion_vista_migracion.py` y `test_gestiones_migracion_aceptacion.py`.
- **OK del dueño:** al cerrar la entrega.

# Historial de gestiones de todos los canales

Diseño de T-GES-0 (leader_architec, 2026-12-16). Es la base de RF-07 (control de gestiones en Cartera), del buscador de gestiones y de los reportes de la Fase 5. Hecho el 2026-12-16: T-GES-B1, la marca por fila de MOWA MES, y T-GES-B2, la vista y el repositorio que la lee.

## 1. Qué es una gestión

Un contacto con un producto por un canal: un SMS, un WhatsApp, una llamada o un correo (RF-07). En el sistema, cada gestión es **un producto de una campaña**.

- **Cuentan** los productos de las campañas activas de cada canal.
- **No cuentan** los registros de supervisión (RF-41), los productos excluidos ni las campañas descartadas (RF-MM-31, RF-WM-41).

## 2. Decisión: una vista, no una tabla nueva

Cada canal sigue guardando sus filas en sus tablas. Una vista de PostgreSQL, `gestion`, las junta con las mismas columnas.

| Opción | A favor | En contra |
|---|---|---|
| **A. Vista sobre las tablas de cada canal (elegida)** | No hay datos repetidos. Descartar, restaurar, eliminar una campaña o reemplazar su reporte se reflejan solos | Cada canal nuevo agrega su parte a la vista con una migración |
| B. Una tabla de gestiones que cada canal llena | Consulta más directa | Cada canal tendría que mantenerla al crear, descartar, restaurar, eliminar e importar. Si uno falla, el historial miente |

Si la vista resulta lenta con datos reales, se pasa a una vista materializada sin cambiar a quien la lee.

## 3. Columnas de la vista

| Columna | Contenido |
|---|---|
| `canal` | `sms`, `whatsapp`; después `voip` y `correo` |
| `plataforma` | `mowa_mes`, `whatsmkt`; después `konnexia` |
| `campana_id`, `posicion` | Con `plataforma`, identifican la gestión |
| `campana` | La descripción de la campaña en MOWA MES o su nombre en WhatsMKT |
| `pagare` | El producto |
| `numero` | 9 dígitos. WhatsMKT lo guarda con el prefijo 51, que la vista quita |
| `fecha` | La fecha de envío de la campaña |
| `estado` | Ver la sección 4 |

**La fecha es la de la campaña, no la del reporte.** Es la que ya define el mes de gestión (RF-MM-32), y existe aunque todavía no haya reporte. Si el operador envía otro día, la gestión queda con la fecha planeada.

## 4. Estado

| Estado | Cuándo |
|---|---|
| `realizada` | El reporte de la plataforma confirma el envío |
| `no_realizada` | Hay reporte, y el producto no figura como enviado |
| `sin_reporte` | La campaña no tiene reporte importado: no se sabe si salió |

`sin_reporte` va aparte a propósito. Contarlo como realizado puede dejar fuera a alguien a quien nunca se contactó; contarlo como no realizado puede contactarlo dos veces. Cada pantalla lo muestra y el usuario decide.

Cada canal conserva su propia definición de «enviado»:

- **MOWA MES** (RF-MM-22) empareja número, DNI y mensaje sin tildes, en Python. SQL no puede repetirlo, así que el resultado se guarda por fila: columna `enviado` de `mowa_mes_fila_cargada`, nula sin reporte. La escribe la misma transacción que ya escribe `enviados_conciliados`, y las dos salen de la misma conciliación.
- **WhatsMKT** (RF-WM-39) compara números, y eso sí lo hace la vista: el producto está enviado si su número está en el informe. Una prueba comprueba que la vista y `conciliar()` dan lo mismo.

## 5. Cómo lo usa cada pantalla

- **Cartera (RF-07).** Tres campos más en el catálogo, que se filtran, ordenan y muestran como los demás:
  - `gestion_mes`: `realizada`, `sin_reporte` o `ninguna`. El mes actual es el de hoy en America/Lima. Si un producto tiene varias gestiones, gana `realizada`; si solo tiene `no_realizada`, es `ninguna`;
  - `gestiones_mes`: cuántas realizadas tuvo en el mes;
  - `ultima_gestion`: la fecha de la última realizada, de cualquier mes.
  - **La lista de valores de estos tres campos no se guarda en memoria** (`cache_valores.py`): cambia al crear una campaña o importar un reporte, sin una sábana nueva.
  - **No se ofrecen como variables** de texto ni de columnas de carga: sirven para elegir a quién contactar, no para escribirle.
  - **El mes es siempre el de hoy,** también al mirar una sábana de otro mes, y la pantalla lo dice. Una selección guardada con este filtro puede dar otro resultado otro día.
- **Buscador de gestiones.** Busca por pagaré, por documento del titular o por teléfono, con filtros por canal, fechas y estado. El documento se resuelve a sus pagarés con `carga_fila`.
- **Reportes (RF-20 a RF-24).** Leen la vista como una fuente más.

## 6. Cómo entra un canal nuevo

Konnexia guarda sus filas en sus tablas y agrega su `SELECT` a la vista. Si una llamada necesita más datos que un envío (duración, resultado, intentos), se definen con los ejemplos del dueño, en T-KX-0.

## 7. Cortes

| ID | Qué | Quién | Depende de |
|---|---|---|---|
| T-GES-B1 (hecho) | MOWA MES guarda por fila si se envió: columna `enviado`, su escritura al importar, y la migración que la llena para los reportes ya importados | coordinator_mowa_mes | — |
| T-GES-B2 (hecho) | La vista `gestion`, sus índices, y el puerto y el repositorio que la leen | coordinator_herramientas (núcleo) | T-GES-B1 |
| T-GES-B3 | RF-07: los tres campos de Cartera | coordinator_herramientas (núcleo) | T-GES-B2 |
| T-GES-B4 | `GET /gestiones`, la API del buscador | coordinator_herramientas (núcleo) | T-GES-B2 y el OK del dueño al alcance |
| T-GES-F1 | El filtro de Cartera y la pantalla del buscador | coordinator_herramientas, con la regla de leader_designer | T-GES-B3 y B4 |

**Índices de T-GES-B2:** `pagare` en las filas cargadas de los dos canales, `(reporte_id, numero)` en las filas del informe de WhatsMKT y `documento_numero` en `carga_fila`.

**Rendimiento.** T-GES-B3 mide Cartera con datos sintéticos: 50 000 productos y 20 campañas del mes de 10 000 filas. Si el filtro de gestiones suma más de un segundo, la parte de WhatsMKT pasa a una columna por fila, como la de MOWA MES.

## 8. Límites conocidos

- **MOWA MES, filas idénticas.** Si dos productos comparten número, DNI y mensaje, y el reporte trae un solo envío, queda como enviado el primero de la carga. Desde el reporte no se pueden distinguir.
- **Correo.** No hay fuente todavía.
- **Gestiones hechas fuera del sistema.** No aparecen: solo se ven las campañas creadas aquí.

## 9. Por confirmar con el dueño

1. El alcance del buscador de la sección 5.
2. Si el filtro de Cartera distingue el canal («sin WhatsApp este mes») o basta con «gestionado este mes» por cualquier canal.
3. Si el filtro de Cartera separa `no_realizada` («se intentó y no salió») de `ninguna`. Hoy el diseño los junta. Los puntos 2 y 3 cambian los campos de T-GES-B3, así que se deciden antes de empezarlo.

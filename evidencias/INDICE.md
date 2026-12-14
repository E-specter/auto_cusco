# Índice de evidencias

Las capturas de cada corte viven en `evidencias/`, dentro del repo y **fuera de git**. Solo se versiona este índice: qué corte, dónde están sus capturas, qué muestran y quién las aprobó.

## Convención

```
evidencias/<módulo>/<corte>/r<ronda>/<pantalla>-<estado>-<tema>-<ancho>-<idioma>.png
```

- **módulo:** `herramientas`, `whatsmkt`, `mowa_mes` o el que venga. Para lo compartido (navegación, `ui.css`), `comun`.
- **corte:** el id del tablero, tal cual: `T-WM-F4`, `T-HI-F12`.
- **r\<ronda\>:** `r1`, `r2`… Cada vuelta de revisión es una carpeta nueva; nunca se pisan las capturas de una ronda anterior. La que vale es la de la ronda aprobada.
- **pantalla:** la ruta o el componente, en minúscula y con guiones: `configuracion`, `campana`, `seguimiento`, `columnas`, `editor-texto`.
- **estado:** lo que muestra, en una o dos palabras con guiones: `limpio`, `errores`, `pasa-el-tope`, `dialogo-reemplazar`, `buscador-abierto`. Si es el estado por defecto, `limpio`.
- **tema:** `claro` u `oscuro`.
- **ancho:** `1280` o `360`. Otro ancho, solo si la regla lo pide.
- **idioma:** `es` o `en`.

Ejemplo: `evidencias/whatsmkt/T-WM-F4/r2/configuracion-errores-claro-1280-es.png`.

- **Recortes:** un recorte de una captura larga lleva el mismo nombre con `-recorte-<n>` al final, y se guarda junto a la original. El índice nombra la original.
- **Datos:** siempre sintéticos. Una captura con datos reales no se guarda, ni siquiera fuera de git.

## Cómo se llena

Una fila por ronda. Va en el `INDICE.md` del worktree del corte y entra con su commit: nadie edita el índice del árbol principal. La escribe quien toma las capturas (el dev o el audit del corte). leader_designer completa «Diseño» al revisar y leader_architec completa «Usuario» y «Commit».

- **Diseño:**
  - `aprobado`;
  - `retoques` (aprobado con retoques que no necesitan otra ronda, nombrados en Notas);
  - `no` (pidió cambios: va una ronda nueva).
- **Usuario:** `OK` con la fecha, o vacío mientras no lo vea.
- **Pantallas:** las combinaciones que cubre la ronda, en corto. Si son todas, `todas (claro/oscuro × 1280/360 × es/en)`.

## Registro

| Corte | Ronda | Fecha | Carpeta | Pantallas y estados | Diseño | Usuario | Commit | Notas |
|---|---|---|---|---|---|---|---|---|
| T-MM-F13 | r1 | 2026-11-03 | `mowa_mes/T-MM-F13/r1/` | Legado: 3 archivos con nombres anteriores a la convención | — | — | e1081be | Migrada el 2026-12-10 desde la carpeta temporal de una sesión |
| T-HI-B5 | r1 | 2026-11-03 | `herramientas/T-HI-B5/r1/` | Legado: 4 archivos con nombres anteriores a la convención | — | — | faa2df0 | Migrada el 2026-12-10 desde `capturas_hi_b5` |
| T-HI-F1 | r1 | 2026-11-03 | `herramientas/T-HI-F1/r1/` | Legado: 4 archivos con nombres anteriores a la convención | — | — | da49926 | Migrada el 2026-12-10 desde `capturas_hi_f1` |
| T-HI-F2a | r1 | 2026-11-02 | `herramientas/T-HI-F2a/r1/` | Legado: 8 archivos con nombres anteriores a la convención | — | — | f72b846 | Migrada el 2026-12-10 desde `capturas_hi_f2a` |
| T-HI-F2b | r1 | 2026-11-03 | `herramientas/T-HI-F2b/r1/` | Legado: 5 archivos con nombres anteriores a la convención | — | — | 04771e5 | Migrada el 2026-12-10 desde `capturas_hi_f2b` |
| T-HI-F3 | r1 | 2026-11-03 | `herramientas/T-HI-F3/r1/` | Legado: 6 archivos con nombres anteriores a la convención | — | — | 1d9c423 | Migrada el 2026-12-10 desde `capturas_hi_f3` |
| T-HI-F4 | r1 | 2026-11-03 | `herramientas/T-HI-F4/r1/` | Legado: 3 archivos con nombres anteriores a la convención | — | — | e44660a | Migrada el 2026-12-10 desde `capturas_hi_f4` |
| T-HI-F8 | r1 | 2026-11-05 | `herramientas/T-HI-F8/r1/` | Legado: 6 archivos con nombres anteriores a la convención | — | — | 4af8969 | Migrada el 2026-12-10 desde `capturas_hi_f8` |
| T-HI-F9 | r1 | 2026-11-05 | `herramientas/T-HI-F9/r1/` | Legado: 4 archivos con nombres anteriores a la convención | — | — | e3f365a | Migrada el 2026-12-10 desde `capturas_hi_f9` |
| T-HI-F10 | r1 | 2026-11-05 | `herramientas/T-HI-F10/r1/` | Legado: 4 archivos con nombres anteriores a la convención | — | — | 6211a8c | Migrada el 2026-12-10 desde `capturas_hi_f10` |
| T-HI-F11 | r1 | 2026-11-05 | `herramientas/T-HI-F11/r1/` | Legado: 6 archivos con nombres anteriores a la convención | — | — | b7cf8ad | Migrada el 2026-12-10 desde `capturas_hi_f11` |
| T-HI-F12 | r1 | 2026-11-05 | `herramientas/T-HI-F12/r1/` | Legado: 40 archivos con nombres anteriores a la convención | — | — | 9b6170c | Migrada el 2026-12-10 desde `capturas_hi_f12` |
| T-WM-F1a | r1 | 2026-11-03 | `whatsmkt/T-WM-F1a/r1/` | Legado: 43 archivos con nombres anteriores a la convención | — | — | 7ad6784 | Migrada el 2026-12-10 desde `auto_cusco_wt_wmf1a_capturas` |
| T-WM-F1b1 | r1 | 2026-11-03 | `whatsmkt/T-WM-F1b1/r1/` | Legado: 18 archivos con nombres anteriores a la convención | — | — | e6bd3a1 | Migrada el 2026-12-10 desde `auto_cusco_wt_wmf1b1_capturas` |
| T-WM-F1b2 | r1 | 2026-11-03 | `whatsmkt/T-WM-F1b2/r1/` | Legado: 8 archivos con nombres anteriores a la convención | — | — | 87d5aae | Migrada el 2026-12-10 desde `auto_cusco_wt_wmf1b2_capturas` |
| T-WM-F2a1 | r1 | 2026-11-03 | `whatsmkt/T-WM-F2a1/r1/` | Legado: 16 archivos con nombres anteriores a la convención | — | — | b8ae381 | Migrada el 2026-12-10 desde `auto_cusco_wt_wmf2a_capturas` |
| T-WM-F2a2 | r1 | 2026-11-03 | `whatsmkt/T-WM-F2a2/r1/` | Legado: 9 archivos con nombres anteriores a la convención | — | — | 8a90258 | Migrada el 2026-12-10 desde `auto_cusco_wt_wmf2a2_capturas` |
| T-WM-F2b | r1 | 2026-11-04 | `whatsmkt/T-WM-F2b/r1/` | Legado: 7 archivos con nombres anteriores a la convención | — | — | 2ed1e2e | Migrada el 2026-12-10 desde `auto_cusco_wt_wmf2b_capturas` |
| T-WM-F3a | r1 | 2026-11-04 | `whatsmkt/T-WM-F3a/r1/` | Legado: 8 archivos con nombres anteriores a la convención | — | — | 16b9c55 | Migrada el 2026-12-10 desde `auto_cusco_wt_wmf3a_capturas` |
| T-WM-F3a | r2 | 2026-11-04 | `whatsmkt/T-WM-F3a/r2/` | Legado: 2 archivos con nombres anteriores a la convención | — | — | 16b9c55 | Migrada el 2026-12-10 desde `auto_cusco_wt_wmf3a_capturas2` |
| T-WM-F3b | r1 | 2026-11-04 | `whatsmkt/T-WM-F3b/r1/` | Legado: 11 archivos con nombres anteriores a la convención | — | — | 0128b85 | Migrada el 2026-12-10 desde `auto_cusco_wt_wmf3b_capturas` |
| T-WM-F4 | r1 | 2026-11-05 | `whatsmkt/T-WM-F4/r1/` | Legado: 27 archivos con nombres anteriores a la convención | — | — | d23a8ce | Migrada el 2026-12-10 desde `auto_cusco_wt_wmf4_capturas` |
| T-WM-F7 | r1 | 2026-12-10 | `whatsmkt/T-WM-F7/r1/` | Campaña, «Subir una foto» con 422 `foto_medidas` (640 × 480), bajo el campo: claro × 1280 × es y en | aprobado | | | Capturas tomadas por audit_whatsmkt contra la API falsa, con datos sintéticos |
| T-NUC-F1 | r1 | 2026-12-11 | `nucleo/T-NUC-F1/r1/` | Cartera, panel «Segmentación» con el segmento por días de atraso y las dos filas de fuera de rango: claro × 1280 × es y en, claro × 360 × es; `select` con la lista expandida (`size`) para mostrar el orden de las opciones: claro × 1280 × es | aprobado | OK 2026-12-11 | | Capturas tomadas por dev_frontend_herramientas contra la API falsa, con datos sintéticos. El `select` nativo abierto no se captura: se expandió a lista para ver el orden. Retomadas el 2026-12-11 con el control apilado a menos de 48rem y el hint alineado |
| T-NUC-F5 | r1 | 2026-12-11 | `nucleo/T-NUC-F5/r1/` | Cartera, tabla «Productos de la selección» con las columnas por defecto (segmento por días de atraso en lugar de `segmento_financiero`) y filas de varios rangos, una de más de 120 días y una sin dato: claro × 1280 × es y en, claro × 360 × es; con «Columnas» abierto: claro × 1280 × es | retoques (1) | | OK 2026-12-12 | Capturas tomadas por dev_frontend_herramientas contra la API falsa, con datos sintéticos |
| T-NUC-F5 | r2 | 2026-12-11 | `nucleo/T-NUC-F5/r2/` | Cartera, tabla «Productos de la selección» con las columnas por defecto, desde el borde superior del panel con su título y su cabecera completa, filas de varios rangos, una de más de 120 días y una sin dato: claro × 360 × es | aprobado | | OK 2026-12-12 | Retoque de r1 (la captura de 360 empezaba en «· Calendario laboral»); datos sintéticos, API falsa |
| T-NUC-F2 | r1 | 2026-12-11 | `nucleo/T-NUC-F2/r1/` | `/cargas`, aviso de archivo idéntico antes de registrar (dos versiones, una vigente y una fallida, sobre el diálogo de subida): claro × 1280 × es, claro × 1280 × en, oscuro × 360 × es | retoques (1) | OK 2026-12-11 | | Capturas tomadas por dev_frontend_herramientas contra la API falsa, con datos sintéticos (nombre largo en la versión 2 para ver cómo se parte a 360) |
| T-NUC-F2 | r2 | 2026-12-11 | `nucleo/T-NUC-F2/r2/` | `/cargas`, aviso de archivo idéntico con cada versión en tres líneas apiladas (retoque de r1): claro × 1280 × es, oscuro × 360 × es | aprobado | OK 2026-12-11 | | Capturas tomadas por dev_frontend_herramientas contra la API falsa, con datos sintéticos: dos versiones, una vigente y una fallida de nombre largo |
| T-NUC-F3 | r1 | 2026-12-11 | `nucleo/T-NUC-F3/r1/` | `/cargas`, panel «Entradas y salidas»: «Entraron» y «Salieron» con datos (claro × 1280 × es), «Salieron» claro × 1280 × en, claro × 360 × es (tabla apilada) y oscuro × 1280 × es, y el estado sin corte anterior (claro × 1280 × es) | retoques (2) | | OK 2026-12-12 | Capturas tomadas por dev_frontend_herramientas contra la API falsa, con datos sintéticos. Sin capturar: oscuro × 360, en × 360, sin vigente |
| T-NUC-F3 | r2 | 2026-12-11 | `nucleo/T-NUC-F3/r2/` | `/cargas`, panel «Entradas y salidas» con la línea «frente» en tamaño sm (retoque de r1), con el puntero fuera de la página: «Entraron» claro × 1280 × es, «Salieron» claro × 1280 × en | aprobado | | OK 2026-12-12 | Capturas tomadas por dev_frontend_herramientas contra la API falsa, con datos sintéticos |
| — | — | 2026-12-10 | `comun/entregables/` | Páginas de la organización multiagente (HTML), copia local de las publicadas | — | — | — | Migrada el 2026-12-10 desde `entregables_auto_cusco` |
| T-HI-F17 | r1 | 2026-12-11 | `comun/T-HI-F17/r1/` | Cabecera cerrada y con WhatsMKT abierto: claro/oscuro × 360 × es/en, y claro × 1280 × es; Supervisores (3 procedencias) y nombre de la versión del speech: claro × 360 y 1280 × es | retoques (2) | OK 2026-12-11 | | Datos sintéticos, API falsa de los e2e. Subir/Bajar sin efecto quedan ocultos pero ocupan su lugar |
| T-HI-F17 | r2 | 2026-12-11 | `comun/T-HI-F17/r2/` | Cabecera con WhatsMKT abierto: claro/oscuro × 360 × es/en, y claro × 1280 × es; nombre de la versión del speech: claro × 1280 × es | retoques (2, sin nueva ronda) | OK 2026-12-11 | | Retoques de r1: capturas sin animación; botones alineados con el input a 1280. Las otras 9 de r1 siguen valiendo |
| T-WM-F8 | r1 | 2026-12-11 | `whatsmkt/T-WM-F8/r1/` | Configuración con el aviso de volver (claro × 1280 × es y en; oscuro × 360 × es), confirmación de descartar, llegada a un segmento; campaña con «Editar en la configuración» de cada fila (claro × 1280 y 360 × es) y del mensaje global (claro × 1280 × es) | retoques (2) | OK 2026-12-11 | | Capturas tomadas por audit_whatsmkt contra la API falsa, con datos sintéticos |
| T-WM-F8 | r2 | 2026-12-11 | `whatsmkt/T-WM-F8/r2/` | Campaña con «Editar en la configuración» de cada fila (claro × 1280 y 360 × es) y del mensaje global (claro × 1280 × es), con el enlace al inicio del campo y con la fuente y el peso de los demás botones | aprobado | OK 2026-12-11 | | Retoques 1 y 2 de r1. Las otras 5 capturas de r1 (configuración) siguen valiendo. Tomadas contra la API falsa, con datos sintéticos |
| T-NUC-F6 | r1 | 2026-12-12 | `nucleo/T-NUC-F6/r1/` | Cartera (segmentación, tabla de productos, «Columnas» abiertas) e Incidencias de una versión con la advertencia `dias_atraso_no_cuadra`: claro × 1280 × es y en; claro × 360 × es. Sin oscuro ni 360 en inglés (la regla no los pide); sin criterio de Columnas de carga ni muestra de MOWA MES (§3.5, no pedidas en este encargo) | retoques (3) | OK 2026-12-13 | — | API falsa de los e2e; datos sintéticos |
| T-NUC-F6 | r2 | 2026-12-12 | `nucleo/T-NUC-F6/r2/` | Retoques de r1: «Columnas» abierta, tabla de productos (pantalla de 360 desde el borde superior del panel con su título) e Incidencias apilada: claro × 360 × es; criterio de segmentación de Columnas de carga y muestra de una campaña de MOWA MES con «Segmento Financiero»: claro × 1280 × es | retoques (2) | OK 2026-12-13 | — | API falsa de los e2e; datos sintéticos |
| T-NUC-F6 | r3 | 2026-12-12 | `nucleo/T-NUC-F6/r3/` | Retoques de r2: muestra de una campaña de MOWA MES con las etiquetas de Cartera («Preventiva», «9 a 30 días», «31 a 60 días») e Incidencias de `/cargas` con el panel entero, hasta «Valor original»: claro × 1280 × es la muestra; claro × 360 × es Incidencias | aprobado | OK 2026-12-13 | — | API falsa de los e2e; datos sintéticos |
| T-WM-F11 | r1 | 2026-12-13 | `whatsmkt/T-WM-F11/r1/` | Configuración: panel «Segmentos y mensajes» (claro × 1280 × es y en; claro × 360 × es) y «Mensaje de cada segmento» con el sexto rango elegido (claro × 1280 y 360 × es); campaña: previsualización de un lote de seis campañas con la sexta elegida (claro × 1280 × es y en; claro × 360 × es), fichas del lote creado (claro × 360 × es) y exclusiones con «Fuera de los rangos» (claro × 1280 × es); seguimiento: lista con campañas de antes y de ahora (claro × 1280 × es y en). Sin oscuro (la regla no lo pide) | retoques (3) | OK 2026-12-13 | — | Tomadas por dev_frontend_whatsmkt contra la API falsa de los e2e, con datos sintéticos. El filtro de segmento del seguimiento va cerrado: sus optgroup los cubre la spec, no hay captura |
| T-WM-F11 | r2 | 2026-12-13 | `whatsmkt/T-WM-F11/r2/` | Retoques de r1: configuración, «Mensaje de cada segmento» con un texto que es el mensaje de dos rangos, y la opción lo nombra con los dos (claro × 1280 × es); campaña, sección «Mensaje» por segmento con sus seis filas y sin «Días de atraso» (claro × 1280 y 360 × es); seguimiento, lista con «API · EN LÍNEA» (claro × 1280 × es y en) | aprobado | OK 2026-12-13 | — | Tomadas por dev_frontend_whatsmkt contra la API falsa de los e2e, con datos sintéticos. Las otras capturas de r1 siguen valiendo |
| T-WM-F12 | r1 | 2026-12-13 | `whatsmkt/T-WM-F12/r1/` | Campaña: previsualización con la muestra renumerada y su aviso (claro × 1280 × es y en; claro × 360 × es), ficha del lote con «Texto del mensaje» y su aviso (claro × 1280 y 360 × es); seguimiento: detalle de una campaña renumerada (claro × 1280 × es). Sin oscuro (la regla no lo pide); el aviso de más de 5 macros y el axe los cubren las specs, sin captura | retoques (3) | OK 2026-12-13 | — | Tomadas por dev_frontend_whatsmkt contra la API falsa de los e2e (definición de 4 macros), con datos sintéticos |
| T-WM-F12 | r2 | 2026-12-13 | `whatsmkt/T-WM-F12/r2/` | Retoques de r1: campaña, previsualización con los encabezados `[$MARCRO1$]` a `[$MARCRO3$]` y «Así lo verá el cliente» sin marcadores sin reemplazar (claro × 1280 × es); seguimiento, detalle de una campaña renumerada con «La macro 3 (Saldo)» en la exclusión de macro vacía (claro × 1280 × es) | aprobado | OK 2026-12-13 | — | Tomadas por dev_frontend_whatsmkt contra la API falsa de los e2e (definición de 4 macros), con datos sintéticos. Las otras capturas de r1 siguen valiendo |

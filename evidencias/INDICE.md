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
| T-NUC-F2 | r1 | 2026-12-11 | `nucleo/T-NUC-F2/r1/` | `/cargas`, aviso de archivo idéntico antes de registrar (dos versiones, una vigente y una fallida, sobre el diálogo de subida): claro × 1280 × es, claro × 1280 × en, oscuro × 360 × es | retoques (1) | OK 2026-12-11 | | Capturas tomadas por dev_frontend_herramientas contra la API falsa, con datos sintéticos (nombre largo en la versión 2 para ver cómo se parte a 360) |
| T-NUC-F2 | r2 | 2026-12-11 | `nucleo/T-NUC-F2/r2/` | `/cargas`, aviso de archivo idéntico con cada versión en tres líneas apiladas (retoque de r1): claro × 1280 × es, oscuro × 360 × es | aprobado | OK 2026-12-11 | | Capturas tomadas por dev_frontend_herramientas contra la API falsa, con datos sintéticos: dos versiones, una vigente y una fallida de nombre largo |
| T-NUC-F3 | r1 | 2026-12-11 | `nucleo/T-NUC-F3/r1/` | `/cargas`, panel «Entradas y salidas»: «Entraron» y «Salieron» con datos (claro × 1280 × es), «Salieron» claro × 1280 × en, claro × 360 × es (tabla apilada) y oscuro × 1280 × es, y el estado sin corte anterior (claro × 1280 × es) | retoques (2) | | OK 2026-12-12 | Capturas tomadas por dev_frontend_herramientas contra la API falsa, con datos sintéticos. Sin capturar: oscuro × 360, en × 360, sin vigente |
| T-NUC-F3 | r2 | 2026-12-11 | `nucleo/T-NUC-F3/r2/` | `/cargas`, panel «Entradas y salidas» con la línea «frente» en tamaño sm (retoque de r1), con el puntero fuera de la página: «Entraron» claro × 1280 × es, «Salieron» claro × 1280 × en | aprobado | | OK 2026-12-12 | Capturas tomadas por dev_frontend_herramientas contra la API falsa, con datos sintéticos |
| — | — | 2026-12-10 | `comun/entregables/` | Páginas de la organización multiagente (HTML), copia local de las publicadas | — | — | — | Migrada el 2026-12-10 desde `entregables_auto_cusco` |

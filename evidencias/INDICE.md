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

Una fila por ronda. La escribe quien toma las capturas (el dev o el audit del corte). leader_designer completa «Diseño» al revisar y leader_architec completa «Usuario» y «Commit».

- **Diseño:**
  - `aprobado`;
  - `retoques` (aprobado con retoques que no necesitan otra ronda, nombrados en Notas);
  - `no` (pidió cambios: va una ronda nueva).
- **Usuario:** `OK` con la fecha, o vacío mientras no lo vea.
- **Pantallas:** las combinaciones que cubre la ronda, en corto. Si son todas, `todas (claro/oscuro × 1280/360 × es/en)`.

## Registro

| Corte | Ronda | Fecha | Carpeta | Pantallas y estados | Diseño | Usuario | Commit | Notas |
|---|---|---|---|---|---|---|---|---|

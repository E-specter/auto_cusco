# T-WM-F6 — La configuración marca qué mensajes usan cada macro

- **Origen:** fase B del motor (RF-WM-45 a 52). Se hizo el 2026-12-16 en otra sesión, se revirtió con el resto de ese trabajo y el dueño pidió rescatarla el 2026-12-19, en su propio PR.
- **Complejidad:** normal. Es una pantalla: no cambia el contrato ni la base, y no lleva mutación.
- **RF y regla:**
  - [requerimientos-whatsmkt.md](../../../requerimientos-whatsmkt.md): RF-WM-50 (quitar una variable no borra su columna; qué mensajes la usan) y RF-WM-52 (el constructor para lo avanzado, con su ir y volver).
  - [whatsmkt-interfaz.md](../../../whatsmkt-interfaz.md) §17.8 (el bloque), §17.9 (las claves `whatsmkt.uso.*`), §17.7 (la píldora sin definición conserva su nombre) y §17.10 (pruebas mínimas de F6).
- **Worktree:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_wmf6`, rama `feat-wm-f6`, sobre T-WM-B15.
- **Backend:** ya está. `GET /whatsmkt/mensajes/uso-macros` entró con T-WM-B15, y sus tipos están en `contrato-api.d.ts` (`UsoMacrosWhatsmktRespuesta`).
- **No incluye:**
  - un orden nuevo de los paneles de la configuración. El bloque va en el panel de la definición por defecto, donde esté hoy;
  - T-WM-B16, el bloqueo en el constructor de borrar o mover una macro en uso;
  - la adopción de la validación pública de T-HI-B9.

## Lo que hay hoy

- La configuración carga la definición por defecto guardada y la convierte en macros con `macrosDeLaDefinicionGuardada` (`lib/whatsmkt-mensaje-macros.ts`): la columna 1 es `número`, y las siguientes son `MACRO1`, `MACRO2`…, por posición.
- `GET /whatsmkt/mensajes/uso-macros` responde `{"macros":[{"n","mensajes":[{"id","nombre","deshabilitado"}]}]}`: una entrada por número usado por algún mensaje, de menor a mayor `n`, con los mensajes por nombre. Cuenta la versión vigente de cada mensaje, habilitado o no. Un `n` es una posición: la pantalla lo cruza con la definición que muestra.
- Ninguna pantalla lo usa todavía.
- **Dos pendientes de F5** (su acta, «Queda para después»):
  - sin definición por defecto, una píldora de la cartera pierde su nombre: el catálogo ya no trae la variable y se ve el nombre técnico;
  - en la API falsa de mensajes, la fila de ejemplo da una fecha para «Saldo de capital pendiente».

## Decisiones del coordinator

- **D1. Qué definición:** la **guardada** como definición por defecto de la configuración, no la elegida en el `select` sin guardar. Elegir otra en el `select` no cambia el bloque hasta guardar el panel.
- **D2. Las filas:** una por cada macro de esa definición (`macrosDeLaDefinicionGuardada`), en su orden. El `n` de la fila es el de la definición, y se cruza con el `n` del `GET`.
  - Un `n` del `GET` que la definición no tiene (un mensaje con una macro inexistente) no da fila.
  - **El nombre de la fila** es `whatsmkt.mensaje.macro` («MACRO1 · Nombres del titular») con la etiqueta de la columna. Sin etiqueta:
    - si la columna es reusable (una variable sola), va el nombre de su pieza, el mismo que tendría la píldora (`nombreAccesibleDePieza`, con los nombres del catálogo);
    - si no lo es, va el marcador solo, «MACRO3», como el catálogo del contexto.
    - Confirmada por leader_designer el 2026-12-19: ya está en la §17.8.
- **D3. Cuándo se lee el `GET`:**
  - al cargar la página, si hay definición por defecto;
  - después de guardar un mensaje de los paneles 1 o 2, con columnas nuevas o sin ellas, y después de deshabilitarlo o habilitarlo;
  - después de guardar el panel de la definición por defecto.
- **D4. Cuándo no se muestra:** sin definición por defecto guardada, mientras se cargan la definición o el uso, y si alguno de los dos falla. Si falla, no se inventa un «Ningún mensaje la usa». Confirmada por leader_designer el 2026-12-19: sin la respuesta no se sabe quién usa cada macro.
- **D5. Los mensajes de una fila** van en el orden del `GET`, cada uno entre las comillas del idioma (`camposAdicionales.nombreCitado`), y unidos con `Intl.ListFormat` del idioma (`type: 'conjunction'`). Uno deshabilitado va con `whatsmkt.uso.deshabilitado`.

## Interfaz pública

- **Cliente:** `api-whatsmkt.ts` suma una función que hace `GET /whatsmkt/mensajes/uso-macros` y devuelve `UsoMacrosWhatsmktRespuesta`.
- **El bloque**, dentro del panel de la definición por defecto (`aria-labelledby="wm-definicion-title"`), debajo del `select` y de «Editar en Columnas de carga»:
  - un contenedor con `data-uso-macros`, con `hidden` cuando no se muestra;
  - un `h3` con `id="wm-uso-titulo"`: `whatsmkt.uso.titulo`, «Macros de «Contactos WhatsMKT»»;
  - un `ul` con `aria-labelledby="wm-uso-titulo"`, con un `li` por fila;
  - en cada `li`, el nombre de la fila y, debajo, un `p.field__hint` con `whatsmkt.uso.mensajes` o `whatsmkt.uso.ninguno`.
- **Las claves** ya están en `es.json` y `en.json` desde F5: `whatsmkt.uso.titulo`, `whatsmkt.uso.mensajes`, `whatsmkt.uso.deshabilitado`, `whatsmkt.uso.ninguno` y `whatsmkt.mensaje.macro`. El corte solo cambia el texto de `whatsmkt.uso.ninguno` (retoque 1 de leader_designer, 2026-12-19).

| Clave | es |
|---|---|
| `whatsmkt.uso.titulo` | Macros de {nombreCitado} |
| `whatsmkt.uso.mensajes` | La usan: {lista}. |
| `whatsmkt.uso.deshabilitado` | {nombreCitado} (deshabilitado) |
| `whatsmkt.uso.ninguno` | Ningún mensaje la usa. |
| `whatsmkt.mensaje.macro` | MACRO{n} · {etiqueta} |

## Criterios de aceptación

Ejemplo base: la definición por defecto «Contactos WhatsMKT» tiene `número`, «Nombres del titular» (`MACRO1`), «Fecha de vencimiento» (`MACRO2`) y «Monto de la cuota» (`MACRO3`). El `GET` da `n=1` con «Preventivo» y «Tramo 1 a 8» (deshabilitado), y `n=3` con «Preventivo».

1. **El bloque.** Con el ejemplo base, el panel de la definición por defecto muestra el `h3` «Macros de «Contactos WhatsMKT»» y una lista de 3 filas, en el orden de la definición: «MACRO1 · Nombres del titular», «MACRO2 · Fecha de vencimiento» y «MACRO3 · Monto de la cuota».
2. **Quién la usa.** La fila de `MACRO1` dice «La usan: «Preventivo» y «Tramo 1 a 8» (deshabilitado).», y la de `MACRO3`, «La usan: «Preventivo».».
3. **Ninguno.** La fila de `MACRO2` dice el texto de `whatsmkt.uso.ninguno`.
4. **En inglés,** la fila de `MACRO1` une los dos mensajes con «and» y marca el deshabilitado con «(disabled)», con las comillas del inglés.
5. **Un `n` sin columna.** Si el `GET` trae además `n=7`, no hay fila para él y las tres de siempre no cambian.
6. **Sin definición por defecto,** el bloque no se muestra y la página no pide el `GET`.
7. **Sin etiqueta.** Una columna reusable sin etiqueta se nombra «MACROn · » seguido del nombre de su pieza, como el de la píldora; una no reusable sin etiqueta, solo «MACROn» (D2).
8. **Se actualiza al guardar.** Al guardar un mensaje con una columna nueva (`guardar-con-columnas`), el bloque suma la fila de la columna nueva y la marca como usada por ese mensaje, sin recargar la página.
9. **Se actualiza al deshabilitar.** Al deshabilitar un mensaje de los paneles 1 o 2, su nombre pasa a llevar «(deshabilitado)» en el bloque, sin recargar.
10. **La definición guardada.** Elegir otra definición en el `select` sin guardar no cambia el bloque. Al guardar el panel, el bloque pasa a la nueva definición, con su nombre y sus filas.
11. **Si el `GET` falla** (500 o red), el bloque no se muestra, y el resto del panel y los editores siguen funcionando.
12. **A 360 px** no hay desborde horizontal: las filas se apilan, y un nombre largo sin espacios se parte (`overflow-wrap: anywhere`).
13. **axe** sin violaciones en claro, oscuro y 360 px, con el bloque del ejemplo base.
14. **La píldora sin definición** (§17.7): después del 409 sin definición por defecto, al cerrar el diálogo, la píldora «Teléfono» conserva ese nombre en la píldora, en su nombre accesible y entre paréntesis en «Así lo verá el cliente». En ninguno de los tres aparece `telefono` ni `TELEFONO`.
15. **La fila de ejemplo de la API falsa:** en `api-falsa-whatsmkt-mensajes.ts`, el valor de ejemplo de «Saldo de capital pendiente» es un monto, no una fecha. Es un arreglo del dev, sin prueba del audit.

## Capas de verificación

- **Núcleo del frontend** (Vitest, con turno): solo los archivos que toca el corte, si suma lógica en `lib/`.
- **Extremo a extremo** (Playwright, con turno, 1 worker y su propio `PLAYWRIGHT_PUERTO`): las specs de la configuración de WhatsMKT (`whatsmkt-configuracion`, `whatsmkt-mensajes`, `whatsmkt-guardado`, `whatsmkt-guardado-aceptacion`, `whatsmkt-macros-editor-aceptacion`, `whatsmkt-macros-editor-axe-aceptacion`, `whatsmkt-accesibilidad`) y las nuevas del corte.
- **Accesibilidad automatizada:** el estado del bloque se suma a `whatsmkt-accesibilidad.spec.ts` (dev) y al axe del audit.
- **Tipos:** `tsc --noEmit`.
- **Espejos i18n del backend:** solo si cambia `es.json` o `en.json`. El plan no los toca.
- **No aplican:** pytest, `@postgres`, `-ConBase`, contrato (no cambia) y mutación (es una pantalla).
- **La suite completa** la corre el CI, en el PR.

## Reparto

- **dev_frontend_whatsmkt:** el cliente, el bloque, sus estilos, las relecturas, la píldora sin definición (criterio 14), la fila de ejemplo de la API falsa (criterio 15), la ruta del `GET` en las APIs falsas que usa la configuración, su spec y el estado del bloque en `whatsmkt-accesibilidad.spec.ts`.
- **audit_whatsmkt:** `e2e/whatsmkt-uso-macros-aceptacion.spec.ts` y, si le hace falta, `e2e/api-apoyo-uso-macros-aceptacion.ts`. No toca los archivos del dev.

## Cierre

- **Fecha:** 2026-12-16; rescatada el 2026-12-19 desde la etiqueta `respaldo-cuenta-nueva/feat-wm-f6` (`6c0bd19`), sobre T-WM-B15. Sin migración ni cambio de contrato, y sin claves i18n nuevas; cambia el texto de una.
- **Alcance:** los criterios 1 a 15.
- **Qué entra,** en `frontend/`:
  - de dev_frontend_whatsmkt:
    - nuevos: `src/lib/whatsmkt-uso-macros.ts`, `src/scripts/whatsmkt-uso-macros.ts`, `tests/nucleo/whatsmkt-uso-macros.test.ts` y `e2e/whatsmkt-uso-macros.spec.ts`;
    - cambiados: `src/lib/api-whatsmkt.ts`, `src/pages/whatsmkt/configuracion.astro`, `src/scripts/whatsmkt-mensajes.ts`, `src/styles/whatsmkt.css`, `e2e/api-falsa-whatsmkt.ts`, `e2e/api-falsa-whatsmkt-mensajes.ts`, `e2e/whatsmkt-accesibilidad.spec.ts`, `e2e/whatsmkt-mensajes.spec.ts` y `e2e/whatsmkt-guardado.spec.ts`;
  - de audit_whatsmkt:
    - nuevos: `e2e/whatsmkt-uso-macros-aceptacion.spec.ts` y `e2e/api-apoyo-uso-macros-aceptacion.ts`;
    - cambiados, por el criterio 14: una aserción de `e2e/whatsmkt-guardado-aceptacion.spec.ts` (prueba 16) y otra de `e2e/whatsmkt-macros-editor-aceptacion.spec.ts` («sin definición por defecto»). Fijaban el nombre técnico de la píldora sin definición, que la §17.7 cambia;
  - de coordinator_whatsmkt: este corte, `tareas.md` y el README.
- **Vueltas al dev:** una. El criterio 12 fallaba por el hint `mensajeDelSegmento` del panel de mensajes, que no partía un nombre largo a 360 px (80 px de desborde). Venía de antes de F6; se arregló con `overflow-wrap: anywhere` en `whatsmkt.css`, solo para ese hint.
- **Verificación:**
  - dev_frontend_whatsmkt: `tsc` limpio; Vitest de los archivos tocados, 68/68; Playwright de las specs de la configuración, 90/90 en la segunda corrida, y en la vuelta 1, 144/144 de `whatsmkt-uso-macros*`, `whatsmkt-mensajes*` y `whatsmkt-accesibilidad`;
  - audit_whatsmkt: Playwright de su spec, las dos de F5 cambiadas y las de la configuración, 346 pasan; tras la vuelta 1, la prueba 12 5/5 y su spec 17/17;
  - coordinator_whatsmkt: `tsc --noEmit` limpio; `git diff --check` limpio; sin teléfonos fuera de `900000xxx`.
- **Mutación a mano** (audit, en una copia): 12 mutantes, todos atrapados (el cruce del `n`, el deshabilitado, las relecturas, la definición guardada frente al `select`, el error, el nombre recordado, el `GET` sin definición, la columna sin etiqueta, `uso.ninguno` y el hint a 360 px). Sin mutante: criterios 1 y 13.
- **Queda para el CI:** la suite completa de Playwright y de Vitest, y `astro check`. No aplican pytest, `@postgres`, `-ConBase` ni los espejos i18n.
- **Al rescatarla** (leader_architec, 2026-12-19):
  - **Diseño:** r1 con dos retoques, ya hechos: `uso.ninguno` no invita a borrar la columna hasta T-WM-B16, porque nada impide todavía cambiar el número de una macro en uso; y el nombre de cada fila deja la negrita, para distinguirse del título. D2 y D4, confirmadas;
  - **capas:** Vitest completo, 2189 en verde; Playwright de la configuración y la accesibilidad de WhatsMKT, 346. Tras los retoques: Vitest de textos y WhatsMKT, 763; Playwright del bloque y la accesibilidad, 116; espejos de textos del backend, 58; tipos en verde;
  - **OK del dueño:** 2026-12-19, tras revisarla en el proyecto levantado sobre `auto_cusco_revision`.

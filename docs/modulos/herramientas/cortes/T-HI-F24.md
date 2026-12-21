# T-HI-F24 — El alto de la línea del editor común y el foco al repintar

Corte de frontend del módulo herramientas, (2026-12-16), rescatado el 2026-12-19. Va en la misma rama que T-HI-F23 y T-HI-F25.

## Objetivo

Dos de los tres ajustes de la fila T-HI-F24 de [tareas.md](../tareas.md):

- **(1)** `repintarPiezas()` rehace el panel abierto y, si el foco estaba adentro, queda en `body`. WhatsMKT lo evita esperando a que el foco salga del panel.
- **(3)** La caja de la línea crece hasta el mayor entre 10 líneas y la mitad de la ventana, y lo que tiene el foco queda a la vista dentro de ella. Regla de leader_designer: §13.5 de `docs/motor-texto-enriquecido-interfaz.md`, commit `f6ce92f`.

**El (2) queda fuera:** un parámetro que guarda una variable de un tipo incompatible muestra en su lista la primera opción, y no la guardada. Falta la regla de interfaz de qué se muestra ahí; se pidió a leader_designer.

- **RF:** los del motor de texto enriquecido (§13.5 y §14 de la interfaz).
- **Complejidad:** normal.
- **Base:** rama `feat-hi-f23-f25`, desde `main`.

## Interfaz pública

- `EditorTexto` (`frontend/src/lib/editor-texto.ts`, `frontend/src/components/EditorTexto.astro`) y su CSS `frontend/src/styles/editor-texto.css`. El controlador conserva `repintarPiezas(): void`.
- La línea: `max-block-size: max(calc(10lh + 2 * var(--space-2)), 50dvh)`. Pasado el tope, se desplaza por dentro.
- Página de prueba: `/pruebas/editor-texto`, con el controlador en `window.controladorPrueba` y `&ganchos=…` como en T-HI-F22.
- Sin claves i18n nuevas.

## Criterios de aceptación

**(1) El foco al repintar**

1. Con el panel de una píldora abierto y el foco en uno de sus controles, `repintarPiezas()` deja el panel abierto, de la misma píldora, y el foco en el control equivalente del panel rehecho: el mismo rol y el mismo nombre accesible.
2. Si ese control ya no está en el panel rehecho (por ejemplo, porque `decorarPieza` ahora pide `sinFunciones`), el foco va al primer control del panel. Nunca queda en `body`.
3. Con el foco fuera del panel (en el texto o fuera del editor), `repintarPiezas()` no lo mueve.
4. Sin panel abierto, `repintarPiezas()` no abre ninguno ni mueve el foco.

**(3) El alto de la línea**

5. La caja de la línea tiene `max-block-size` igual al mayor entre `10lh + 2 × --space-2` y `50dvh`. La prueba lo mide con sondas del token y de la ventana, no con un número fijo:
   - a 360 × 800, con un mensaje de muchas píldoras, la caja llega a la mitad de la ventana y no se corta al quinto o sexto renglón;
   - en una ventana baja, donde `50dvh` es menor que 10 líneas, el tope es el de 10 líneas.
6. Pasado el tope, la caja se desplaza por dentro (`overflow` en bloque) y la página no crece más que la caja.
7. Después de insertar una píldora al final de un mensaje que pasa el tope, la píldora (o el tramo donde queda el cursor, si se insertó con `[@`) queda entera dentro del rectángulo visible de la caja.
8. Al mover el foco con el teclado a una píldora fuera de la vista de la caja, la caja se desplaza hasta mostrarla entera.
9. Con un mensaje corto, la caja sigue creciendo con el texto desde 3 líneas, como hoy (§13.5).
10. Lo de §13.5 que ya cumplía la línea sigue igual: tramos y píldoras en línea mientras caben, y el criterio de las capturas («Hola [Titular · mayúsculas], vence el [Vencimiento de la cuota].» en 1 renglón a 1280 y en 3 como máximo a 360).

## Capas

- Extremo a extremo (Playwright, contra la API falsa, en `/pruebas/editor-texto`): criterios 1 a 10.
- Accesibilidad (axe) de la página de prueba con el panel abierto después de repintar.
- `astro check` y `tsc --noEmit`.
- Toca un componente común: las specs del editor en Columnas, MOWA MES y WhatsMKT (`editor-texto.spec.ts`, `hi-f22-*`, `whatsmkt-macros-editor-*`) las corre el CI en el PR.
- Regresión visual: el proyecto no la tiene; las capturas van al cerrar la entrega.

## Fuera del corte

- El (2) de la fila, hasta que leader_designer escriba qué muestra la lista del parámetro.
- Quitar en WhatsMKT la espera a que el foco salga del panel: es del módulo whatsmkt, cuando este corte entre a la entrega.
- El nombre de una píldora sin definición por defecto (§17.7 de `docs/whatsmkt-interfaz.md`, mismo commit `f6ce92f`): es de T-WM-F6.

## Cierre

- **dev_frontend_herramientas,** en tres vueltas: `frontend/src/scripts/editor-texto.ts` (`repintarPiezas` recuerda y devuelve el foco, enlaces incluidos; `insertar()` lleva la píldora nueva a la vista con `scrollIntoView({ block: 'nearest' })`), `frontend/src/styles/editor-texto.css` (el tope con `max()`), `frontend/src/pruebas/editor-texto.astro` (`window.sinFuncionesPrueba`, que `decorarPieza` lee en cada llamada, con `&ganchos=` distinto de `null`), `frontend/e2e/editor-texto-foco-alto.spec.ts` (prueba propia).
- **audit_herramientas:** `frontend/e2e/hi-f24-aceptacion.spec.ts` (criterios 1 a 10, el enlace del panel sin funciones y axe en claro, oscuro y 360).
- **Veredicto del audit:** no aprobado en la fase 2 por un solo caso (el enlace del panel perdía el foco al repintar). El dev lo corrigió en la vuelta 3 y la spec del audit quedó 23 de 23 en verde, corrida por el dev; el audit no la volvió a correr. Mutación: 11 de 12 mueren. Vive `50vh` en vez de `50dvh`: en Chromium de escritorio son iguales, se distingue solo en un móvil con barra dinámica.
- **Vuelta 2:** el criterio 7 con «Insertar variable» fallaba (el foco va al panel y nada llevaba la píldora a la vista).
- **Al rescatarla** (leader_architec, 2026-12-19, desde la etiqueta `respaldo-cuenta-nueva/hi-f23-f25`, sin cambios en el código):
  - **capas:** `astro check` sin errores y `tsc` en verde; Vitest completo, 2195 de 2195; Playwright de `hi-f2*`, `columnas`, `editor-texto`, `textos-guardados`, `whatsmkt` y `mowa-mes`, 1657 de 1657, con 1 worker; `test_datos_sinteticos` del backend. No toca `es.json` ni `en.json`: no aplican los espejos. No se probó en Firefox ni en Safari. Sin el arreglo fallan 9 de Playwright;
  - **diseño:** aprobado en r1 por leader_designer (2026-12-21), con capturas en `evidencias/herramientas/T-HI-F24/r1/`;
  - **OK del dueño:** el dueño lo revisó por el túnel, contra `auto_cusco_revision`, el 2026-12-21: «listo, ya revisé F24 y F25, están bien».

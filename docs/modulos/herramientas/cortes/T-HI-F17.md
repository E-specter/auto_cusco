# T-HI-F17 — Pulido de la interfaz a 360 px

Primer corte que aplica [interfaz-comun.md](../../../interfaz-comun.md) (§1, la barra de navegación, y §2, criterios comunes a 360 px), aprobada por leader_designer y en `main` desde `7b2eeb7`.

## Objetivo

1. **La barra de navegación** debajo de 48rem: cada sección en su fila, sin «|» ni «·»; el desplegable abierto va en el flujo y no tapa enlaces; cada enlace y botón mide al menos 44 px; la cabecera deja de ser fija. A 48rem o más, todo queda como hoy.
2. **Supervisores:** las acciones de cada procedencia (Subir, Bajar, Quitar) del mismo alto y alineadas con el campo (§2.1).
3. **El nombre de la versión del speech** (configuración de MOWA MES): «Vacío: se llamará Speech N» deja de ser `placeholder` y pasa a un `.field__hint` unido por `aria-describedby` (§2.2).

- **RF:** ninguno nuevo; es pulido de interfaz (regla de leader_designer).
- **Complejidad:** `normal`. Solo frontend: sin migración, sin contrato, sin concurrencia ni dinero. Toca la cabecera de todas las páginas, por eso la regresión a 1280 es parte de los criterios.
- **Pantalla:** sí. Capturas en `evidencias/comun/T-HI-F17/r1/`.
- **Otros módulos:** la página `frontend/src/pages/mowa-mes/configuracion.astro` es de mowa_mes; la regla (§2.2) asigna el cambio a este corte. `supervisores.astro` la usan las campañas de MOWA MES.

## Interfaz pública

Lo que el audit puede probar sin leer la solución:

- **Barra** (`frontend/src/components/Navegacion.astro`, dentro de `header.chrome` de `frontend/src/layouts/Shell.astro`):
  - `nav[data-navegacion]` con una `ul.nav__seccion` por sección (con `aria-label`);
  - divisores `.nav__divisor` y puntos `.nav__punto` (`aria-hidden`), que siguen en el DOM y se ocultan debajo de 48rem;
  - enlaces `.nav__enlace`, botones de desplegable `.nav__disparador[data-disparador]` con `aria-expanded` y `aria-controls`, panel `ul.nav__panel[data-panel]` con enlaces `.nav__item`. El de WhatsMKT es el `.nav__modulo[data-modulo]` cuyo botón dice «WhatsMKT».
  - El corte de 48rem es `(max-width: 47.99rem)` / `(min-width: 48rem)`: 360 px queda debajo y 1280 encima.
- **Supervisores** (`/supervisores`): lista `ol[data-procedencias]`, cada fila `li.supervisores-fila` con el número `.supervisores-fila__orden`, el campo `input[data-procedencia]` y las acciones en `.supervisores-fila__acciones`: «Subir», «Bajar» y «Quitar», en ese orden, con los `aria-label` de hoy (`supervisores.subirProcedencia`, `.bajarProcedencia`, `.quitarProcedencia`).
- **Nombre de la versión** (`/mowa-mes/configuracion`): `input#mm-speech-nombre`, sin atributo `placeholder` con texto; hint `#mm-speech-nombre-hint` (`.field__hint`, clave `mowaMes.speech.nombre.automatico`), visible solo cuando la versión es nueva, y en el `aria-describedby` del campo mientras se ve. Con un error, `aria-describedby` lleva el hint y `mm-speech-error`.
- **API falsa de los e2e:** la de siempre (`frontend/e2e/api-falsa*.ts`). No cambia la API.

## Claves i18n

No hay textos nuevos (§1.3). Se reutiliza `mowaMes.speech.nombre.automatico` («Vacío: se llamará Speech N» / «Empty: it will be named Speech N»). No se agrega ni se quita ninguna clave: `es.json` y `en.json` no cambian.

## Criterios de aceptación

**La barra a 360 px** (en `es` y en `en`, con el desplegable cerrado):

1. La página no desborda en horizontal (`scrollWidth` del documento ≤ ancho de la ventana).
2. Ningún «|» ni «·» es visible: cada `.nav__divisor` y `.nav__punto` tiene caja vacía o `display: none`.
3. Cada `ul.nav__seccion` empieza en su propia fila: la parte superior de cada sección está por debajo de la parte inferior de la anterior, en el orden de `navegacion.ts`.
4. Cada `.nav__enlace` y `.nav__disparador` visible mide al menos 44 px de alto.
5. `header.chrome` tiene `position: static`: al bajar hasta el final de una página larga, la cabecera sale de la vista.

**El desplegable de WhatsMKT abierto a 360 px:**

6. Ninguna caja de un enlace o botón de la barra se cruza con la caja del panel abierto, y el panel no se sale de la ventana a lo ancho.
7. Con el panel abierto, los `.nav__item` también miden al menos 44 px de alto.
8. Escape cierra el panel (`aria-expanded="false"`, panel oculto) y el foco vuelve a su botón. Al cerrarse, la barra vuelve al alto que tenía.

**A 1280 px, nada cambia:**

9. Se ven los dos «|» y los «·» entre entradas, las secciones están en una sola línea, el panel abierto flota (`position: absolute`) bajo su botón, y la cabecera sigue fija (`position: sticky`, a la vista al bajar).

**Supervisores a 360 px** (con al menos tres procedencias):

10. En cada fila, el número y el campo comparten fila; «Subir», «Bajar» y «Quitar» van debajo, en ese orden, los tres de 2.75rem (44 px) de alto y con su borde izquierdo alineado con el del campo. La página no desborda en horizontal.
11. A 1280, la fila se ve como hoy (número, campo y acciones en una sola fila) y los tres botones tienen el mismo alto.

**El nombre de la versión:**

12. Con una versión nueva, `#mm-speech-nombre` no tiene `placeholder` con texto y se ve el hint con el texto de `mowaMes.speech.nombre.automatico` en el idioma activo, unido por `aria-describedby`.
13. Al editar una versión existente, el hint no se ve y no está en `aria-describedby`.
14. Con el nombre en error, `aria-describedby` incluye el hint (si se ve) y `mm-speech-error`; al corregir, el error sale y el hint queda.
17. A 1280, con el hint visible y con una versión existente (hint oculto), el borde inferior de «Guardar» (`[data-speech-guardar]`) y el de «Descartar cambios» coinciden con el de `#mm-speech-nombre` (±1 px), y el hint queda por debajo del campo sin taparse con lo que sigue. Lo agregó el retoque 2 de leader_designer en r1.
18. A 1280, con el hint visible, la distancia entre el borde inferior de `#mm-speech-nombre` y el superior del hint es al menos el `row-gap` computado de `.field` (la de cualquier otro campo del sitio). Retoque de diseño sobre r2.
19. Sin hint y sin error, `#mm-speech-nombre` no tiene el atributo `aria-describedby` (ni vacío). Retoque de diseño sobre r2.

**Accesibilidad:**

15. axe sin violaciones WCAG AA en claro y oscuro, a 360 y a 1280, con el desplegable de WhatsMKT cerrado y abierto; y en `/supervisores` y `/mowa-mes/configuracion` a 360.

**Regresión:**

16. Las pruebas existentes de la barra, de Supervisores y de la configuración de MOWA MES siguen en verde. Las que afirmaban lo que este corte cambia (cabecera fija o panel flotante a 360) se actualizan a la regla nueva, nunca se borran sin reemplazo.

## Capas de verificación

- **Tipos:** `astro check` y `tsc --noEmit`.
- **Núcleo/DOM (Vitest):** solo si el dev toca `frontend/src/lib/`; si no, no aplica.
- **Extremo a extremo (Playwright, 1 worker, `PLAYWRIGHT_PUERTO` propio, con turno):** los criterios 1 a 14 y 16. El audit escribe los suyos en `frontend/e2e/interfaz-360.spec.ts`; el dev actualiza las specs existentes que la regla deja viejas.
- **Accesibilidad (axe):** criterio 15, en el archivo del audit.
- **Regresión visual:** aplica (toca la cabecera de todas las pantallas), pero el proyecto no la tiene configurada: la cubren las capturas a 1280 y el Playwright completo que corre leader_architec.
- **Espejos i18n del backend:** no aplican si `es.json` y `en.json` no cambian.
- No aplican: backend, contrato, `@postgres`, `-ConBase`.

## Fuera del corte

- Otras pantallas a 360 (§2.3 ya rige y no se reabre aquí).
- Cambiar la estructura de la navegación, los textos o el comportamiento del ratón a 1280.
- Un menú de hamburguesa u otro patrón de barra.

## Cierre

- **Archivos del dev:**
  - `frontend/src/components/Navegacion.astro` y `frontend/src/layouts/Shell.astro` (barra y cabecera bajo 48rem);
  - `frontend/src/styles/supervisores.css` (acciones de 2.75rem bajo 48rem; también la usa `/mowa-mes/campana`);
  - `frontend/src/pages/mowa-mes/configuracion.astro` (placeholder → hint `#mm-speech-nombre-hint` con `aria-describedby`);
  - `frontend/src/styles/mowa-mes.css` (r2: hint `absolute` a 48rem o más, botones alineados con el input; retoque: `margin-block-start: var(--space-2)` y reserva del pie `calc(var(--space-5) + var(--space-2))`);
  - retoque en `configuracion.astro`: `fijarDescribedbyNombre()` quita `aria-describedby` sin hint ni error;
  - `evidencias/INDICE.md`: filas de r1 y r2.
- **Archivos del audit:** `frontend/e2e/interfaz-360.spec.ts` (criterios 1 a 15 y 17 a 19). C14 se corrigió en la fase 2: era una carrera de la prueba con el error «pendiente» del editor, no un defecto del código.
- **Archivos del coordinator:** este corte, `README.md` y `tareas.md` del módulo.
- **Diseño:** r1 `retoques (2)`: las capturas con WhatsMKT abierto salieron a mitad de la animación, y a 1280 los botones del speech iban 20 px bajo el input. r2, en `evidencias/comun/T-HI-F17/r2/` (6 capturas): `retoques (2, sin nueva ronda)`, de código (criterios 18 y 19), sin capturas nuevas. Las otras 9 de r1 siguen valiendo.
- **Capas corridas:**
  - `astro check` y `tsc` en verde;
  - Playwright del dev en r2, con 1 worker: `mowa-mes-configuracion`, `mowa-mes-speech-v2`, `accesibilidad` e `interfaz-360`, 266 en verde;
  - en r1: `navegacion`, `supervisores` y `herramientas-volver`;
  - `git diff --check` limpio.
- **Veredicto del audit:** `aprobado`. Sobre el código final, `interfaz-360.spec.ts` pasa entera: 35 de 35. De las 11 roturas, 9 fallan donde debían. Las dos que sobreviven quedan registradas:
  - **M2,** sin `flex-basis: 100%`: C3 solo mide a 360, y a ese ancho las secciones ya van en filas sin la regla. No se probó cerca de 48rem.
  - **M8,** sin los 2.75rem en Supervisores: el botón se estira hasta el alto del input (43.88 px), dentro de la tolerancia de C10. La rotura es equivalente a este alto.

  La copia `_mut` ya está borrada.
- **No corridas:**
  - regresión visual: el proyecto no la tiene; la cubren las capturas a 1280;
  - el Playwright completo: lo corre el CI del PR. leader_architec corrió sobre el código final, con 1 worker, todas las `mowa-mes-*` (incluida `mowa-mes-campana`), `navegacion`, `whatsmkt-navegacion`, `whatsmkt-accesibilidad`, `accesibilidad`, `supervisores`, `herramientas-volver` e `interfaz-360`: 735 en verde;
  - Vitest y los espejos i18n: no aplican, porque no cambian `src/lib/` ni `es.json`/`en.json`.
- **OK del dueño:** 2026-12-11, con las capturas de `r1` y `r2`, y el commit en la rama.

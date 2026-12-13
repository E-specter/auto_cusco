# T-WM-F8 — Ir y volver a la configuración desde la campaña

- **Origen:** auditoría de completitud del 2026-12-10: dos enlaces simples donde la regla pide ir y volver.
- **Complejidad:** normal. Solo frontend: no cambia la API ni el contrato. Suma dos claves i18n ya escritas en la regla.
- **RF y regla:** [whatsmkt-interfaz.md](../../../whatsmkt-interfaz.md) §3.4 («Editar en la configuración»), §7 (`sin_whatsapp`, «Configurar el WhatsApp de contacto») y §5, «Llegar desde la campaña» (commit `3f808aa`). El marcado del aviso es el de §12.2 de [motor-texto-enriquecido-interfaz.md](../../../motor-texto-enriquecido-interfaz.md); el patrón de vuelta, el de Supervisores (§12.3).
- **Worktree:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_wmf8`, rama `feat-wm-f8` sobre `ac8f571`.

## Lo que hay hoy

- «Editar en la configuración» es un único enlace simple al pie del bloque de mensajes de la campaña (`frontend/src/pages/whatsmkt/campana.astro`, el `<a href="/whatsmkt/configuracion">` con el comentario `shortcut`).
- «Configurar el WhatsApp de contacto», en el resumen de la previsualización, apunta a `/whatsmkt/configuracion#wm-whatsapp` (`itemDeProblema`, `frontend/src/scripts/whatsmkt-campana.ts`).
- La configuración no lee `?volver=` ni `?ir=`, no tiene aviso de volver ni confirmación de descartar.

## Interfaz pública

- **Funciones puras**, en `frontend/src/lib/whatsmkt-vuelta.ts`:
  - `enlaceAConfiguracion(volver: string, ir: DestinoConfiguracion): string` → `/whatsmkt/configuracion?volver=<codificado>&ir=<valor>`;
  - `destinoDeLaUrl(busqueda: string): DestinoConfiguracion | null`, que lee `?ir=`: `segmento:<clave>` → `{ tipo: 'segmento', clave }`, `globales` → `{ tipo: 'globales' }`, `whatsapp` → `{ tipo: 'whatsapp' }`; cualquier otro valor, vacío o ausente → `null`. Que la clave de segmento exista lo decide la página contra los segmentos que listó la API: una clave desconocida se trata como `null`.
  - `type DestinoConfiguracion = { tipo: 'segmento'; clave: string } | { tipo: 'globales' } | { tipo: 'whatsapp' }`.
- **`volver`:** el de las herramientas (`volverActual()` de la campaña): `/whatsmkt/campana`, o `/whatsmkt/campana?seleccion=<id>` con una selección guardada. La configuración lo valida con `volverValido` (`lib/volver.ts`); uno inválido se ignora.
- **Campaña (`/whatsmkt/campana`):**
  - por segmento: cada fila de la tabla de mensajes (`tr[data-segmento="<clave>"]`) lleva en su celda «Mensaje» un enlace «Editar en la configuración» (`a[data-editar-config="<clave>"]`, `.btn--sm .btn--quiet`, `square-pen`), con `ir=segmento:<clave>`;
  - global: el campo `[data-mensaje-global]` lleva el suyo (`a[data-editar-config="global"]`), con `ir=globales`;
  - el enlace simple del pie desaparece;
  - «Configurar el WhatsApp de contacto», en el resumen de la previsualización (`itemDeProblema`), con `ir=whatsapp`.
  - El `href` de todos lleva el `volver` del momento: si la selección se guarda después de pintarlos, se actualiza.
- **Configuración (`/whatsmkt/configuracion`):**
  - el aviso: el componente `AvisoVolver` (sin cambios), arriba de `[data-herramientas]`, montado con `montarAvisoVolver` (sin cambios): línea `whatsmkt.configuracion.volver.aviso`, enlace `whatsmkt.configuracion.volver.enlace` (`claveEnlace`), destino `volver` tal como llegó;
  - la confirmación: un `dialog[data-dialog="descartar"]` con `selector.descartar.*` y sus botones `data-descartar-si` / `data-descartar-no`, por `confirmarDescartar` (sin cambios);
  - el destino: «Segmentos y mensajes» (`#wm-segmentos-title`) o el título de «Mensajes globales» con `tabindex="-1"`, a la vista y con el foco; el `.segmented` (`[data-segmentos-mensaje]`) con el botón de ese segmento en `aria-pressed="true"`; para `whatsapp`, el foco en `#wm-whatsapp`.
- **Claves i18n (nuevas en es y en, textos de §8 de la regla, tal cual):**
  - `whatsmkt.configuracion.volver.aviso`: «Llegaste desde la campaña. Guarda cada bloque que cambies antes de volver: lo que no guardes se pierde.» / «You came from the campaign. Save each section you change before going back: anything you do not save is lost.»;
  - `whatsmkt.configuracion.volver.enlace`: «Volver a la campaña» / «Back to the campaign».
  - Se reusan sin cambios: `whatsmkt.mensaje.editarEnConfiguracion`, `whatsmkt.previa.irWhatsapp`, `selector.descartar.*`.

## Criterios de aceptación

1. En la campaña, en modo por segmento, cada fila de la tabla de mensajes tiene su «Editar en la configuración», que apunta a `/whatsmkt/configuracion` con `ir=segmento:<clave de esa fila>` y `volver=/whatsmkt/campana`.
2. En modo global, el campo del `select` global tiene su «Editar en la configuración», con `ir=globales`. El enlace simple del pie ya no existe.
3. «Configurar el WhatsApp de contacto» (`sin_whatsapp`, en el resumen de la previsualización) apunta a la configuración con `ir=whatsapp` y el mismo `volver`.
4. Con una selección guardada (`id`), el `volver` de los tres enlaces es `/whatsmkt/campana?seleccion=<id>`, también si la selección se guardó después de pintar la tabla.
5. La configuración abierta con un `volver` válido muestra arriba, antes del aviso de las herramientas, un `.notice--info` con el texto de `whatsmkt.configuracion.volver.aviso` y el enlace «Volver a la campaña» (`chevron-left`), en es y en en, y el texto cambia al cambiar de idioma.
6. Sin cambios sin guardar, el enlace lleva a `volver` tal como llegó (con su `seleccion`), sin diálogo.
7. Con un cambio sin guardar en cualquier bloque (segmentos, WhatsApp, horarios, plantilla del nombre, definición, topes o un mensaje del editor), el enlace abre la confirmación `selector.descartar.*`: «Seguir editando» se queda en la configuración con el cambio; «Descartar cambios» vuelve a `volver`. Un bloque guardado deja de contar como cambio.
8. Un `volver` inválido (`//evil.com`, `https://evil.com/whatsmkt/`, `javascript:…`, `/cartera`) no muestra el aviso, y `ir` sigue valiendo.
9. `ir=segmento:<clave>` deja «Segmentos y mensajes» a la vista, con el foco en su título y el `.segmented` en ese segmento; `ir=globales`, el panel «Mensajes globales» a la vista con el foco en su título; `ir=whatsapp`, el foco en el campo del WhatsApp.
10. Un `ir` que no se reconoce (`ir=otro`, `ir=segmento:no_existe`, vacío) se ignora: la página se abre arriba, con el aviso si el `volver` es válido.
11. Sin `volver` ni `ir`, la configuración es la de siempre (regresión de sus specs, también la vuelta de Columnas de carga).
12. Las funciones `enlaceAConfiguracion` y `destinoDeLaUrl` cumplen lo de la interfaz pública (pruebas de núcleo).
13. Accesibilidad: axe sin violaciones en la configuración con el aviso de volver y en la campaña con los enlaces nuevos.

## Pruebas

- **dev_frontend_whatsmkt:** Vitest de núcleo de las dos funciones puras (archivo suyo, nuevo o el de `whatsmkt-vuelta`), y el ajuste de las specs existentes que dependan del enlace del pie, si las hay.
- **audit_whatsmkt:** specs e2e propias (archivo nuevo `frontend/e2e/whatsmkt-ir-volver-configuracion.spec.ts`, con lo que necesite de las APIs falsas, sin tocar los archivos del dev) para los criterios 1 a 11 y 13, y una prueba de núcleo propia para el 12. Rompe a propósito lo que cubren.

## Capas

- Núcleo del frontend (Vitest), `tsc --noEmit` y `astro check`, con turno donde cuente.
- Extremo a extremo (Playwright, 1 worker, puerto propio, con turno): las specs nuevas y `whatsmkt-campana`, `whatsmkt-configuracion`, `whatsmkt-vuelta`, `whatsmkt-mensajes`, `whatsmkt-whatsapp-definicion`, `whatsmkt-crear`, `whatsmkt-accesibilidad` y `herramientas-volver`.
- Espejos del backend, porque se tocan `es.json` y `en.json`: `backend/tests/test_i18n_*.py`, `test_codigos_*` y `test_datos_sinteticos.py`.
- No aplican: backend de negocio, contrato, migraciones.
- Queda para leader_architec: el Playwright completo y la verificación final.

## Capturas

En `evidencias/whatsmkt/T-WM-F8/r1/` del repo principal, contra la API falsa:

- `configuracion-volver-claro-1280-es.png` y `-en.png`: el aviso arriba;
- `configuracion-volver-oscuro-360-es.png`: el aviso en el teléfono;
- `configuracion-descartar-claro-1280-es.png`: la confirmación con un cambio sin guardar;
- `configuracion-ir-segmento-claro-1280-es.png`: llegada al segmento, con el `.segmented` en él;
- `campana-editar-config-claro-1280-es.png` y `campana-editar-config-claro-360-es.png`: la tabla de mensajes con el enlace en cada fila.

La fila de `evidencias/INDICE.md` va en este worktree.

## Fuera del corte

- Abrir un mensaje concreto en el editor (la regla lo deja para después).
- Un viaje encadenado: desde la configuración a la que se llegó con `volver`, ir a Columnas, Supervisores o Calendario y volver pierde el `volver` de la campaña, porque la configuración les pasa `/whatsmkt/configuracion` sin su query. La regla no lo pide; queda como T-WM-F10.
- Las demás tareas (T-WM-B12 y la fase B).

## Cierre

- **Archivos del dev** (dev_frontend_whatsmkt), en `frontend/`:
  - `src/lib/whatsmkt-vuelta.ts`, `src/scripts/whatsmkt-campana.ts`, `src/scripts/whatsmkt-mensajes.ts`;
  - `src/pages/whatsmkt/campana.astro`, `src/pages/whatsmkt/configuracion.astro`;
  - `src/i18n/es.json` y `en.json` (solo las dos claves `whatsmkt.configuracion.volver.*`);
  - `tests/nucleo/whatsmkt-ir-configuracion.test.ts` (nuevo);
  - `e2e/whatsmkt-campana.spec.ts` (una línea: el `href` esperado del enlace del WhatsApp);
  - en r2, `src/styles/whatsmkt.css` (la regla local `a[data-editar-config]`: al inicio del campo y con la fuente del `.btn`), y en `whatsmkt-campana.ts` los enlaces de WhatsApp y Supervisores de la lista de problemas (`data-enlace-problema`), que ahora se repintan con la selección sin esperar la previa.
- **Archivos del audit** (audit_whatsmkt):
  - `frontend/e2e/whatsmkt-ir-volver-configuracion.spec.ts` (48 pruebas, criterios 1 a 11 y 13, más el alineado y la fuente de los enlaces de r2);
  - `frontend/tests/nucleo/whatsmkt-destino-configuracion.test.ts` (criterio 12);
  - la fila de r1 de `evidencias/INDICE.md` (la de r2 la escribió el dev, que tomó esas capturas);
  - su memoria en `.claude/agent-memory/audit_whatsmkt/`.
- **Archivos del coordinator:** este corte, `tareas.md` (sale la fila), `historial/tareas-hechas.md` (entra) y `README.md` del módulo.
- **Documentos técnicos validados:** ninguno; el dev no escribió en `tecnico/`.
- **Capas corridas:**
  - el dev: `astro sync`, `tsc --noEmit` y `astro check` (0 errores); el Vitest completo (1669); Playwright de `whatsmkt-campana`, `whatsmkt-configuracion`, `whatsmkt-vuelta`, `whatsmkt-mensajes`, `whatsmkt-whatsapp-definicion` y `herramientas-volver` (193), todo en verde;
  - el audit, sobre el mismo código (sha256 sin cambios): el Vitest completo (1687), su spec (46), `whatsmkt-crear` y `whatsmkt-accesibilidad` (93), y `tsc` (0 errores);
  - en r2: el dev, `tsc` y `astro check` (0 errores) y Playwright de `whatsmkt-campana` y la spec del audit (89); el audit, su spec dos veces seguidas (48 y 48), `whatsmkt-campana` (43) y su Vitest (18);
  - leader_architec, sobre r1: todas las `whatsmkt-*`, `herramientas-volver`, `navegacion` y `accesibilidad` (563 en verde, 1 intermitente en `:245`, corregida en r2); y sobre r2, las mismas specs: 566 en verde;
  - el coordinator: los espejos del backend (`test_i18n_*`, `test_codigos_*`, `test_datos_sinteticos`), 50 en verde.
- **No corridas:** backend de negocio, contrato y migraciones (no aplican); el Playwright de los otros módulos, que corre el CI del PR.
- **Audit:** aprobado. Ocho roturas a propósito, todas atrapadas: seis en r1 y dos en r2 (el repintado sin los enlaces de problemas y la regla de estilo). La de quitar `volverValido` pasó en verde la primera vez, porque el aviso ya oculta lo que no empieza por un canal; el audit sumó `/whatsmkt/../cartera`, y con eso cae. En r2, la del alineado solo la atrapa la comparación de anchos, no la de `x`.
- **Hallazgo fuera del corte:** al montar el panel de mensajes, `elegirSegmento` despacha un `change` sintético que el guardia de `TextosGuardados` toma por una elección del analista. No incumple ningún criterio y viene del montaje anterior. Queda como [T-WM-F9](../tareas.md).
- **Diseño:** `r1`, retoques (2): el enlace global al inicio del campo y los de cada fila con la fuente del `.btn`. `r2` (`evidencias/whatsmkt/T-WM-F8/r2/`, 3 capturas de la campaña): `aprobado`. Las otras 5 de `r1` siguen valiendo. El corrimiento de 15 px del ícono del enlace global es el padding de hover del `.btn--quiet`, el mismo en todo el sitio, y no se toca.
- **OK del dueño:** 2026-12-11, con las capturas de `r1` y `r2`, y el commit en la rama.

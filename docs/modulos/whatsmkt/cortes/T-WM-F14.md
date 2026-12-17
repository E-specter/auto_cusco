# T-WM-F14 — Salir de la configuración sin perder cambios ni el camino de vuelta

- **Origen:** encargo de leader_architec del 2026-12-16, en la entrega de integración (PR #31). Junta T-WM-F14, T-WM-F10 y T-WM-F9, que tocan la misma pantalla.
- **Worktree:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_wm-f14`, rama `feat-wm-f14`, cortada de `entrega-integracion` (`67df95c`) y adelantada a `4cb464f`.
- **Estado:** terminado y sin commitear.
- **Complejidad:** normal. Solo frontend: sin backend, sin contrato, sin migración y sin textos nuevos.
- **Regla:** [interfaz-comun.md](../../../interfaz-comun.md) §3.8, «Salir con cambios sin guardar»; [whatsmkt-interfaz.md](../../../whatsmkt-interfaz.md) §5, «Llegar desde la campaña», y §17.13.

## Interfaz pública

Todo es en `/whatsmkt/configuracion`.

- **Enlaces propios de la pantalla.** Salen de la página y preguntan igual:
  - «Volver a…» del aviso (`[data-volver-enlace]`);
  - los tres enlaces a Columnas de carga que ya preguntaban (`a[data-columnas]`, el del diálogo del resumen y el del panel de una macro compuesta);
  - Columnas de carga, Supervisores y Calendario laboral del aviso de arriba (`[data-herramientas] a`);
  - «Datos de contacto» del aviso sin WhatsApp (`[data-sin-whatsapp] a`).
- **La pregunta** es el diálogo de siempre, «Hay cambios sin guardar» (`selector.descartar.*`).
- **Recargar, cerrar la pestaña o usar la barra de navegación:** pregunta el navegador, con `beforeunload`.
- **Qué es un cambio:** lo mismo que hoy pregunta «Volver a la campaña»: los horarios, la plantilla del nombre, la definición por defecto, los topes y los dos paneles de mensajes. Un archivo elegido y no subido en la biblioteca no cuenta, como hoy.
- **La vuelta.** El `volver` que la configuración pasa a Columnas, Supervisores, Calendario y Datos de contacto es su propia ruta con su consulta, sin `definicion` ni `version`. Abierta sin consulta, sigue siendo `/whatsmkt/configuracion`. El valor va codificado en el enlace.

## Criterios de aceptación

**Salir con cambios (T-WM-F14)**

1. Con un cambio sin guardar en cualquiera de los bloques (horarios, plantilla, definición, topes, mensaje de un segmento y mensaje global), recargar dispara la pregunta del navegador (`beforeunload`). Ir por un enlace de la barra, también.
2. Sin cambios, ni recargar ni la barra preguntan. Tampoco después de guardar el bloque cambiado, ni si el valor se devuelve a mano al guardado.
3. Con cambios, cada enlace propio de la pantalla abre el diálogo, y «Seguir editando» se queda en la página con el cambio intacto y el foco en el enlace.
4. «Descartar cambios» sale al destino del enlace **sin** una segunda pregunta del navegador.
5. Sin cambios, cada enlace propio sale directo, sin ninguna de las dos preguntas.
6. Con solo la definición elegida en su `select` y sin guardar, «Editar en Columnas de carga» de ese panel sale directo, sin ninguna de las dos preguntas. Cualquier otro enlace, y recargar, sí preguntan.
7. Un clic con modificador en un enlace propio es del navegador: la página no abre su diálogo y sigue protegida después. Con Ctrl o Mayús abre otra pestaña o ventana y nadie pregunta. Con Alt o Meta pasa lo que haga el navegador; si sale de la página, pregunta él.
8. Después de «Seguir editando», recargar sigue preguntando. Si el navegador devuelve la página de su caché (`pageshow`) después de haber descartado, vuelve a preguntar.

**El viaje encadenado (T-WM-F10)**

9. Abierta con `?volver=/whatsmkt/campana?seleccion=7` (codificado), los enlaces a Columnas, Supervisores, Calendario y Datos de contacto llevan un `volver` que apunta a la configuración y conserva dentro ese `volver`, con su `seleccion`.
10. El viaje completo: campaña → configuración → herramienta → «Volver a WhatsMKT» → la configuración muestra «Volver a la campaña», y ese enlace lleva a la campaña con su selección. Vale para Supervisores, Calendario y Columnas; en Columnas, tanto al volver sin guardar como después de guardar, con la definición guardada elegida en el `select`.
11. Al volver de Columnas con `definicion` y `version`, los enlaces de la configuración no las repiten en su `volver`.
12. Con un `volver` inválido (otro origen, `javascript:`, `/cartera`), no hay aviso al llegar ni al volver de la herramienta. Sin consulta, los enlaces son los de hoy.

**El montaje de los mensajes (T-WM-F9)**

13. Si el analista edita el mensaje que ya muestra el primer panel, antes de que termine el montaje de los dos, no sale «Hay cambios sin guardar», y su texto sigue en el editor al terminar. Vale al abrir sin `ir` y con `?ir=segmento:<clave>`, y el aviso de volver queda a la vista.
14. Sin ediciones, el montaje y `?ir=segmento:<clave>` abren el mensaje de su segmento, como hoy.
15. Si el analista elige otro segmento con cambios sin guardar, el panel sigue preguntando, como hoy.

**Accesibilidad**

16. axe sin violaciones con el diálogo de descartar abierto desde un enlace del aviso de herramientas, en claro y oscuro, a 360 y a 1280.

## Plan del dev

- `beforeunload` como en `columnas.astro`, con `hayCambiosSinGuardar()` y una marca `saliendo`. La marca se pone en **toda** salida por un enlace propio que ya se decidió, también cuando no hubo que preguntar: si no, el criterio 6 muestra la pregunta del navegador. Se quita en `pageshow`.
- Un solo manejador para los enlaces propios: ampliar el selector del que ya existe para Columnas.
- Una sola función para la vuelta, en `scripts/whatsmkt-vuelta.ts`, que usan la página y `whatsmkt-mensajes.ts` en lugar de sus dos constantes `VUELTA`. Reusa `destinoSinDefinicion` y `enlaceConVolver`. Se calcula al pintar el enlace: el `select` se pinta antes de limpiar la URL.
- En el montaje y en `irASegmento`, no elegir el texto del segmento si el panel ya tiene cambios. `TextosGuardados` no se toca: su `abrirTexto` mueve el foco al `select`, así que no sirve para el montaje.

## Reparto

- **audit:** `frontend/e2e/whatsmkt-salida-aceptacion.spec.ts` (nuevo), y las pruebas de aceptación viejas que cambien.
- **dev:** sus pruebas en las specs que ya son suyas. `whatsmkt-whatsapp-definicion.spec.ts` fija el `href` de «Datos de contacto» sin codificar: pasa a comparar el valor codificado.

## Capas

`astro check`, `tsc --noEmit`, Vitest completo, Playwright (las `whatsmkt-*` que tocan la configuración, las de ida y vuelta y `accesibilidad`), axe y mutación del guardia de cambios sin guardar. No aplican backend, contrato ni espejos i18n: no cambia ningún texto. La suite entera de Playwright la corre el CI.

## Límites conocidos

- **Los segundos del montaje.** Hasta que montan los dos paneles de mensajes, la página no sabe si el primero tiene cambios: salir en ese momento no pregunta. Y lo que el analista escriba mientras el panel todavía lee su lista o un mensaje se reemplaza con el mensaje que llega: el editor ya se deja escribir antes de tener su texto. Cerrarlo del todo pide que `TextosGuardados` acepte con qué texto empezar, y esa pieza es de herramientas.

## Fuera del corte

- T-WM-P1, T-WM-P2 y los cortes W-1 a W-3 del pulido. No se mueve ningún panel.
- Las piezas comunes: `ui.css`, `lib/volver.ts`, `AvisoVolver`, `TextosGuardados` y `EditorTexto`.

## Mutación

Solo del guardia de cambios sin guardar, en una copia y con `whatsmkt-salida-aceptacion.spec.ts`. Mueren los 14 mutantes:

- sin `beforeunload` (criterios 1 y 8); sin la marca en `beforeunload` (4); sin la marca en la salida que no pregunta (6); sin la marca al descartar (4 y 8); sin `pageshow` (8);
- la marca puesta antes de «Seguir editando» (8). Sobrevivió la primera vez: la prueba solo salía por el aviso. Se sumó una por cada enlace propio;
- `hayCambiosSinGuardar` sin los mensajes y sin cada uno de los 4 formularios (1);
- sin los enlaces del aviso de herramientas y sin «Datos de contacto» (3, 4 y 8);
- el montaje que pisa la edición (13).

## Cierre

- **Fecha:** 2026-12-17.
- **dev_frontend_whatsmkt,** en `frontend/`: `src/pages/whatsmkt/configuracion.astro`, `src/scripts/whatsmkt-mensajes.ts`, `src/scripts/whatsmkt-vuelta.ts`, `e2e/whatsmkt-vuelta.spec.ts`, `e2e/whatsmkt-mensajes.spec.ts` y `e2e/whatsmkt-whatsapp-definicion.spec.ts`.
- **audit_whatsmkt:** `frontend/e2e/whatsmkt-salida-aceptacion.spec.ts` (nuevo, 76 pruebas).
- **coordinator_whatsmkt:** este archivo, `README.md`, `tareas.md` e `historial/tareas-hechas.md`.
- **Veredicto del audit:** los 16 criterios, en verde, sin fallos de código.
- **Corridas sobre `4cb464f`:**
  - `tsc --noEmit` y `astro check`: sin errores;
  - Vitest completo: 2472 en verde;
  - Playwright: 1007 en verde. Son la spec del corte, las `whatsmkt-*` que tocan la configuración, `whatsmkt-campana`, `herramientas-volver`, las `hi-f28-*`, `hi-f27-contacto-aceptacion`, las de vuelta de P-1 y P-2, `accesibilidad`, `pagina` y `navegacion`.
- **Sobre `67df95c`:** la regresión del audit, con todas las `whatsmkt-*`, 1194 en verde, y la mutación.
- **Cambios a los criterios durante el corte:** el 7 separa Ctrl y Mayús de Alt y Meta, que en Windows no abren pestaña; el 13 dice que el panel ya muestra su mensaje. Antes de eso, es el límite conocido.
- **Sin verificar:** la caché real del navegador (el `pageshow` de la prueba se despacha a mano) y otro navegador que no sea Chromium. La suite entera de Playwright la corre el CI.
- **Quedan para después:** T-WM-F15 (el cambio de idioma pierde la definición elegida sin guardar) y T-WM-F16 (el límite del montaje).
- **Capturas y OK del dueño:** al cerrar la entrega.

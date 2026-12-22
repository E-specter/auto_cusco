# T-HI-F33 — Columnas de carga: «Ir al problema» de una columna llega siempre a un control

Corte de frontend del módulo herramientas (2026-12-22). El caso de la expresión lo encontró el audit de T-HI-F32. El dueño lo amplió al revisar T-WM-B16: «Los botones de ir al problema, no me funcionan».

## Objetivo

En `/columnas`, cada «Ir al problema» de una columna deja el foco en un control de esa columna, a la vista. Hoy el foco cae en `body` con un veto de plataforma, con un problema de la expresión y con uno del tipo o del formato.

- **Regla de interfaz:** `docs/motor-texto-enriquecido-interfaz.md` §9.1 («Ir al problema» en una fila no montada), §9.4 y §17.2.
- **RF:** RF-51 (constructor de columnas) y RF-WM-56 (el veto de una macro en uso).
- **Complejidad:** normal.
- **Base:** rama `feat-wm-b16`, sobre T-WM-B16 sin commitear.

## Interfaz pública

- **Pantalla:** `/columnas`. El resumen es `.cl-pie [data-resumen]:visible`, con un botón «Ir al problema» (`columnas.problemas.ir`) por problema.
- **Controles de una columna,** en su fila cerrada (`tr[data-columna]` dentro de `[data-filas]`): `[data-campo="nombre"]`, `[data-campo="tipo"]` y `[data-campo="valor_por_defecto"]`.
- **La fila abierta** es una `tr.table__detalle[data-detalle]` aparte: `[data-campo="etiqueta"]`, el editor (`#columna-editor`), la casilla `[data-variar]` y el formato (`[data-formato]`). El botón de la fila dice «Editar {nombre}» o «Cerrar {nombre}», con `aria-expanded`.
- **El problema** (`ProblemaTextoRespuesta`): `codigo`, `campo`, `columna` (desde 0), `segmento`, `ubicacion` y `detalle`. **`campo: null` no distingue nada por sí solo:** la API lo manda así en el veto de una plataforma (`codigo: 'regla_de_la_plataforma'`) y también en los problemas del contenido (por ejemplo, `variable_desconocida`, de `mapeo_campos/diagnostico.py`). Lo que separa los dos es el `codigo`.
- **API y claves i18n:** sin cambios.

## Criterios de aceptación

1. **Veto de plataforma.** Un problema de una columna con `codigo: 'regla_de_la_plataforma'` (con `campo: null`, como lo manda la API) o con `campo: 'plataforma'` lleva el foco al nombre de esa columna, sin abrir la fila.
2. **Contenido, con la fila cerrada.** Un problema del contenido de una columna, con `campo: 'expresion'` o con `campo: null` y un código que no es el veto, abre la fila y deja el foco dentro del editor de esa fila (`#columna-editor`). Vale para una columna de texto compuesto y para una de variable directa.
3. **En el tramo.** Si el editor tiene ese problema, el foco queda donde está: el panel o la píldora de la variable que falla, o el selector de la variable directa. Con dos problemas del contenido del mismo segmento, cada botón lleva al suyo.
4. **Si el editor no tiene ese problema** (su validación no lo encuentra, o falla la red), el foco queda igual dentro del editor.
5. **Con segmento.** Si el problema trae `segmento` y la columna varía por segmento, el editor queda con ese segmento elegido y el foco dentro. Con `segmento: null`, con el contenido por defecto elegido.
6. **Otros campos.** `tipo` lleva al selector de tipo de la fila, sin abrirla; `formato_fecha` y `formato_financiero`, al primer control del formato, con la fila abierta; `variantes`, a la casilla de variar por segmento, con la fila abierta. `orden`, `celda_texto` y cualquier otro valor no tienen un control propio: van al nombre de la columna.
7. **Nunca en `body`.** Si el control de los criterios 2 a 6 no existe o está deshabilitado (una columna fija de una plataforma, un tipo sin formato, sin segmentación), el foco va al nombre de la columna.
8. **A la vista.** En los criterios 1 a 7, el control con el foco queda entero dentro de la ventana, y ni la cabecera fija ni otro elemento lo tapan, a 1280 y a 360 de ancho.
9. **Dos veces.** Pulsar el mismo botón otra vez, con la fila ya abierta, no la cierra y deja el foco en el mismo lugar. También dos pulsaciones seguidas, sin esperar a que el editor termine de montarse, y pulsarlo con otra fila abierta: se abre la de la columna del problema.
10. **Lo que ya funcionaba no cambia.** `nombre` y `valor_por_defecto` se enfocan sin abrir la fila; `etiqueta` la abre y enfoca su campo; un problema de la definición solo lleva botón si es de su nombre.

## Capas

- Extremo a extremo (Playwright, API falsa, 1 worker): criterios 1 a 10. Specs: la nueva, `hi-wmb16-ir-al-problema`, `hi-f32`, `hi-b10`, `columnas` y `editor-texto`. Si cambia el editor común, también las de MOWA MES y WhatsMKT que lo usan.
- Vitest de lo tocado; `astro check` y `tsc --noEmit`.
- Accesibilidad: el cambio no agrega marcado; la cubre el axe de `hi-f32`.
- `test_datos_sinteticos` del backend: el corte escribe en `docs/`.
- No toca `es.json` ni `en.json` ni el backend. Sin capturas: ninguna pantalla cambia de aspecto.

## Fuera del corte

- El backend y los textos.
- Dónde se muestra el texto del veto en la fila (hoy, en la celda «Contenido»).

## Cierre

- **dev_frontend_herramientas:**
  - `frontend/src/pages/columnas.astro`: `irAlProblema` separa el veto por su `codigo`, enfoca primero el nombre y después el control del campo; `montaje` deja que una segunda pulsación espere al editor.
  - `frontend/src/scripts/editor-texto.ts`: `irAProblema` espera la primera validación si está pendiente (`irDespues`) y, si no encuentra el problema, enfoca el primer control (`enfocarInicio`).
  - `frontend/e2e/columnas-ir-al-problema.spec.ts`, nueva, 4 pruebas: en rojo antes del cambio. `frontend/e2e/columnas-version-base.spec.ts`: el veto de la definición ya no lleva botón (retoque de T-WM-B16).
- **audit_herramientas:** `frontend/e2e/hi-f33-aceptacion.spec.ts`, nueva, 40 pruebas; `hi-f32-aceptacion.spec.ts`, sin el `fixme`; `hi-b10-veto-aceptacion.spec.ts`, el criterio 30 espera el foco en el nombre y la fila cerrada, como pide §9.4, y no la fila abierta. Doce mutaciones en una copia desechable, todas muertas.
- **Veredicto del audit:** aprobado (2026-12-22), criterios 1 a 10.
- **Capas:** `tsc` y `astro check` sin errores; Vitest completo, 2221; Playwright, 381 con el código final (`hi-f33`, `columnas-ir-al-problema`, `hi-wmb16-ir-al-problema`, `hi-f32`, `hi-b10`, `columnas` y `editor-texto`) y, por el cambio del editor común, 847 de WhatsMKT y del speech y la configuración de MOWA MES; `test_datos_sinteticos`, 3. No se probó en Firefox ni en Safari
- **Diseño:** sin capturas; no cambia el aspecto de la pantalla.
- **Límite conocido:** mientras el editor valida, el foco pasa por el nombre de la columna y después salta al editor. Si el analista mueve el foco en esa espera, el editor se lo lleva.
- **OK del dueño:** 2026-12-22, tras probarlo por el túnel.

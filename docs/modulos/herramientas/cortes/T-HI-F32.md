# T-HI-F32 — Columnas de carga: el resumen de problemas y el aviso del 409, encima de «Guardar»

Corte de frontend del módulo herramientas (2026-12-21). Pedido del dueño al revisar T-HI-F23: «Hay que ajustar de mejor manera ese resumen. Ahora aparece dentro de la sección de COLUMNAS, pero me parece que debería estar justo encima del botón de Guardar, así se haría más intuitivo».

## Objetivo

En `/columnas`, el resumen de problemas (`[data-resumen]`) sale del panel «Columnas» y el aviso de otra versión de por medio (`[data-desactualizada]`, 409) sale de arriba de la página. Los dos pasan a ser el primer elemento del pie `.cl-pie`, después del panel «Vista previa» y antes de «Guardar», «Descartar cambios», el estado y el hint, a todo el ancho del pie. Son los mismos elementos, con su contenido, su foco y su «Ir al problema»: solo cambian de lugar.

- **Regla de interfaz:** `docs/motor-texto-enriquecido-interfaz.md` §9.4, bloque «Dónde va: encima de «Guardar»»; §17.1, primer punto; §17.4.
- **RF:** RF-51 (constructor de columnas); la pauta del resumen de problemas (D-9).
- **Complejidad:** normal.
- **Base:** rama `feat-hi-f32`, sobre T-HI-B10 (`61aa645`) y la regla de leader_designer (`0150843`).

## Interfaz pública

- **Pantalla:** `/columnas` (`frontend/src/pages/columnas.astro`, estilos en `frontend/src/styles/columnas.css`).
- **Selectores:**
  - `.cl-pie`: el pie de la pantalla;
  - `.cl-pie [data-resumen]`: el resumen de problemas, `notice--danger`, con `[data-resumen-titulo]`, `[data-resumen-lista]` y un botón «Ir al problema» por problema. Se busca dentro de `.cl-pie`: el editor abierto de una fila tiene su propio `[data-resumen]`, que no muestra nada (`resumen: 'ninguno'`);
  - `[data-desactualizada]`: el aviso del 409, `notice--warning`, con `[data-desactualizada-guardar]` y `[data-desactualizada-descartar]`;
  - `[data-guardar]`: el botón «Guardar» del pie; `[data-descartar]`, `[data-estado]` y `[data-guardar-hint]`, el resto del pie.
- **API:** la de siempre, sin cambios: `PUT`/`POST` de definiciones con 400 (problemas) y 409 `version_desactualizada` (T-HI-B10). La API falsa de los e2e ya los responde.
- **Claves i18n:** ninguna nueva. Se usan las que ya existen (`columnas.problemas.*`, `columnas.desactualizada.*`).

## Criterios de aceptación

1. **El resumen, en el pie.** Tras un guardado que falla con problemas, el resumen visible está dentro de `.cl-pie`, es su primer elemento visible y va antes de `[data-guardar]` en el DOM. (El aviso y el resumen comparten ese lugar y nunca están a la vez: cualquiera de los dos puede ir antes en el marcado.) No queda ningún resumen de la pantalla dentro del panel «Columnas» (`section[aria-labelledby="cl-columnas-title"]`).
2. **El resumen, en pantalla.** En ese estado, a 1280 y a 360, el borde inferior del resumen está por encima del borde superior de «Guardar», y el resumen ocupa todo el ancho del pie (su ancho coincide con el de `.cl-pie`, con 1 px de tolerancia).
3. **El aviso, en el pie.** Tras un guardado que recibe 409 `version_desactualizada`, el aviso visible está dentro de `.cl-pie`, es su primer elemento visible y va antes de `[data-guardar]` en el DOM y en pantalla, a todo el ancho del pie, a 1280 y a 360. No queda ningún aviso arriba de la página, antes del panel «Definición».
4. **Nunca los dos a la vez.** Con el aviso a la vista, el resumen está oculto, y al revés. Si un segundo guardado, después del 409, recibe un 400 con problemas (un veto), el aviso se oculta y queda el resumen. En todo momento hay como mucho un `role="alert"` a la vista en la pantalla.
5. **El foco tras un guardado que falla.** Con un 400, el foco queda dentro del resumen, en su primer «Ir al problema», como hoy. Con un 409, el foco queda en el aviso (`[data-desactualizada]`).
6. **«Ir al problema».** Cada «Ir al problema» del resumen, ahora en el pie, sigue haciendo lo de hoy (§9.4, precisado el 2026-12-21): lleva el foco al campo con el problema, y ese campo muestra su error en su lugar. Abre la fila y el segmento solo si el campo está dentro de ellos (la etiqueta o el contenido); un campo que ya se ve en la fila cerrada (el nombre, el valor por defecto, la plataforma) se enfoca sin abrirla. Un problema de la definición (por ejemplo, el nombre) lleva el foco al nombre de la definición. **Fuera de este corte:** con un problema de la expresión, el foco hoy cae en `body`, también en `main`; lo arregla T-HI-F33.
7. **El contenido no cambia.** El resumen conserva su `notice--danger`, su título de hoy (`columnas.problemas.resumen.uno` o `.otros`), un elemento por problema con su ubicación («Columna {numero} ({nombre})» o «En la definición») y su «Ir al problema». El aviso conserva su `notice--warning`, su título, su cuerpo y sus dos acciones con los números del 409. En es y en.
8. **A 360 px.** El pie se apila: el resumen o el aviso a todo el ancho, y debajo «Guardar», «Descartar cambios» y el hint. Las dos acciones del aviso van una debajo de la otra, a todo el ancho, primero «Guardar los míos». Ningún elemento del pie desborda el ancho de la pantalla (sin scroll horizontal).
9. **Sin regresiones.** Siguen en verde las pruebas de Columnas, del editor y de textos guardados, puestas al día solo en lo que fijaba el lugar anterior. axe sin infracciones con el resumen y con el aviso a la vista, en claro y oscuro, a 1280 y a 360.

## Capas

- Extremo a extremo (Playwright, contra la API falsa, 1 worker): criterios 1 a 9, en `/columnas`, a 1280 y a 360.
- Accesibilidad automatizada (axe): criterio 9.
- Núcleo del frontend (Vitest): solo si alguna prueba de núcleo fija el lugar; el Vitest completo corre igual.
- `astro check` y `tsc --noEmit`.
- `test_datos_sinteticos` del backend: el corte escribe en `docs/`.
- No toca `es.json` ni `en.json`: no aplican los espejos del backend.
- Regresión visual: el proyecto no la tiene; la cubren las capturas de la ronda.

## Capturas (§9.4)

En `evidencias/herramientas/T-HI-F32/r1/`, contra la API falsa de los e2e, sin la barra de herramientas de Astro:
- un guardado con dos problemas, uno de la definición y uno de una columna (`columnas-dos-problemas-…`): claro y oscuro, 1280 y 360, es y en;
- el aviso del 409 en el pie (`columnas-version-desactualizada-…`): claro, 1280 y 360, es;
- después de «Ir al problema», el campo con su error a la vista (`columnas-ir-al-problema-claro-1280-es`).

## Fuera del corte

- La campaña de WhatsMKT (`data-crear-error`): es T-WM-F17, del módulo whatsmkt.
- Cualquier cambio de backend o de textos.

## Cierre

- **dev_frontend_herramientas:** `frontend/src/pages/columnas.astro` (el aviso `[data-desactualizada]` y el resumen `[data-resumen]` pasan, con el mismo marcado, al principio de `.cl-pie`; la pantalla toma su resumen con `.cl-pie [data-resumen…]` para no confundirlo con el del editor abierto; la lógica no cambia), `frontend/src/styles/columnas.css` (`.cl-pie > .notice { flex: 1 1 100%; }`), la fila de r1 en `evidencias/INDICE.md`. Ninguna prueba suya fijaba el lugar anterior.
- **audit_herramientas:** `frontend/e2e/hi-f32-aceptacion.spec.ts`, 28 pruebas: los criterios 1 a 3 a 1280 y a 360, con una fila abierta; 4 y 5; 6 en sus tres casos; 7 en es y en; 8 a 360; y el axe del 9 en claro y oscuro, a 1280 y a 360, con el resumen y con el aviso. Mutación: el resumen de vuelta al panel, el aviso arriba de la página, sin la regla de ancho del pie, la consulta del resumen al pintar sin `.cl-pie`, el veto que no quita el aviso, el 409 que no limpia el resumen, sin foco al aviso, sin foco al primer «Ir al problema» y el nombre que abre la fila: todas mueren. La consulta al cargar sin `.cl-pie` sobrevive y es equivalente, porque se evalúa antes de que exista el editor de una fila
- **Veredicto del audit:** aprobado (2026-12-21), 27 en verde y 1 en `fixme`. La `fixme` es el caso de la expresión del criterio 6: el foco cae en `body`, también en `main` sin este corte (comprobado por leader_architec con las mismas pruebas), y pasa a T-HI-F33. Antes, el caso del nombre fallaba porque la prueba pedía abrir la fila. leader_designer decidió que un campo que ya se ve en la fila cerrada se enfoca sin abrirla (§9.4), y la prueba se ajustó a eso
- **Capas:** `astro check` sin errores y `tsc`; Vitest completo, 2221; Playwright de `hi-f2*`, `hi-f32`, `hi-b10`, `columnas`, `editor-texto` y `textos-guardados`, 521 y 1 en `fixme` (T-HI-F33), con 1 worker; `test_datos_sinteticos`, 3. No toca `es.json` ni `en.json`, así que no aplican los espejos del backend. No se probó en Firefox ni en Safari
- **Diseño:** r1 aprobada por leader_designer, sin retoques (11 capturas en `evidencias/herramientas/T-HI-F32/r1/`). Durante el audit, precisó §9.4: «Ir al problema» abre la fila y el segmento solo si el campo está dentro de ellos. Nota sin retoque: en inglés, los problemas de `definicion_invalida` salen con la frase del servidor, en español, hasta T-HI-B14
- **OK del dueño:** el dueño lo revisó por el túnel, contra `auto_cusco_revision`, el 2026-12-21 («listo, ya revisé F32, está bien»)

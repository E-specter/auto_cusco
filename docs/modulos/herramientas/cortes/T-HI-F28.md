# T-HI-F28 — Volver a «Datos de contacto», su propio aviso y el enlace dentro de un texto

Corte de frontend del módulo herramientas, más un ajuste de una prueba `@postgres`, en la entrega de integración (2026-12-16). MOWA MES lo espera para su adopción (T-MM-F20).

- **Reglas:** `interfaz-comun.md` §3.8; `motor-texto-enriquecido-interfaz.md` §12 (aviso de `/contacto`); `herramientas-interfaz.md` §3.3, «El enlace `{enlace}`».
- **Complejidad:** normal. Sin contrato ni migración.
- **Base:** rama `hi-f28`, desde `entrega-integracion` `742308f`, en `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-f28`.

## Interfaz pública

- **`lib/volver.ts`:**
  - `volverValido` acepta además `/contacto` como **ruta exacta**, con su consulta;
  - `origenDeVolver` devuelve `'mowa-mes' | 'whatsmkt' | 'contacto' | null`.
- **`scripts/aviso-volver.ts`:**
  - `canalDeVolver('/contacto')` es `null`, porque no es un canal;
  - `montarAvisoVolver`, con el origen `contacto`, pinta `contacto.volver.aviso` y `contacto.volver.enlace` en lugar de la línea y el enlace que le pasa la página. Así la configuración de WhatsMKT no cambia su código.
- **Cartera y Columnas** solo aceptan como `volver` la ruta de un canal: con `/contacto` se abren normales, sin aviso, y **al guardar no salen de la página**. Cartera ya lo hace con `canalDeVolver`; Columnas toma la misma guarda.
- **`lib/texto-con-enlace.ts`:** `pintarConEnlace(elemento: HTMLElement, texto: string, enlace: { texto: string; href: string }): void`.
  - Deja en `elemento` el texto partido en `{enlace}`, con un `<a>` real en ese lugar. Todo va como texto, nunca como HTML.
  - Sin el marcador, deja solo el texto, sin enlace.
  - Repintar no duplica el enlace, y si el `<a>` tenía el foco, lo conserva.
- **`/contacto`** monta `AvisoVolver` bajo el encabezado, con `herramientas.volver.contacto` y `herramientas.volver.volver`, solo si `volver` es de un canal. Con cambios sin guardar, el enlace pasa antes por la confirmación de siempre, como Supervisores; al confirmar, el navegador no pregunta otra vez (`beforeunload`).
- **Claves nuevas** (es / en, textos exactos de las reglas): `contacto.volver.aviso`, `contacto.volver.enlace` y `herramientas.volver.contacto`. `canal.contacto.enlace` la crea MOWA MES, no este corte.

## Criterios de aceptación

1. `volverValido`: pasan `/contacto` y `/contacto?x=1` (con su consulta). No pasan `/contactos`, `/contacto/`, `/contacto/x`, `/contacto/../cartera`, `//evil.example/contacto` ni `https://evil.example/contacto`. Las rutas de los canales siguen como hoy.
2. `origenDeVolver` da `contacto` para `/contacto` y `/contacto?x=1`, y lo de hoy para los canales y lo ajeno.
3. `/whatsmkt/configuracion?volver=/contacto` muestra `contacto.volver.aviso` y `contacto.volver.enlace`, en es y en en, sin nombrar un canal ni la campaña. El enlace lleva a `/contacto`, y cambiar de idioma lo repinta.
4. `/whatsmkt/configuracion` desde la campaña (`?volver=/whatsmkt/campana`) muestra lo de hoy.
5. `/cartera?volver=/contacto` y `/columnas?volver=/contacto` no muestran el aviso, y al guardar se quedan en la página.
6. Supervisores y Calendario con `?volver=/contacto` no muestran un texto de canal ni un `{canal}` sin reemplazar.
7. `pintarConEnlace` con el marcador al medio, al final y al principio pone un solo `<a>` con su texto y su `href`, y el texto completo se lee en orden.
8. Sin marcador, queda el texto, sin `<a>`.
9. Repintar con otro idioma no duplica el enlace y conserva su foco. Un texto o una etiqueta con `<b>` se ven literales.
10. `/contacto?volver=/mowa-mes/configuracion` y `?volver=/whatsmkt/configuracion` muestran la línea de §12 con el nombre del canal y «Volver a {canal}», en es y en en, y el enlace lleva a esa ruta.
11. `/contacto` sin `volver`, con uno ajeno (`https://evil.example/whatsmkt/`, `/cartera`) o con `/contacto` no muestra el aviso.
12. En `/contacto`, con un número sin guardar, el enlace pide confirmar: «Seguir editando» deja todo igual, y confirmar sale sin otra pregunta del navegador. Sin cambios, sale directo. Guardar no vuelve solo.
13. axe sin violaciones en `/contacto` con el aviso, en claro y oscuro, a 360 y a 1280.
14. **`backend/tests/test_contacto_migracion_aceptacion.py` (lo ajusta el audit, que es su autor):** las pruebas que escriben `whatsapp_contacto` en las tablas de configuración corren con la base en `b6e1c9d3a847`, bajada por su nombre, y la base vuelve a `head` al terminar, aunque fallen. Otra prueba de `test_contacto_*` que suponga esas columnas en `head` se ajusta igual. Con la cabeza de hoy siguen pasando: las corre leader_architec.

## Capas

- Vitest: criterios 1, 2 y 7 a 9. Playwright (1 worker): 3 a 6 y 10 a 13.
- **Las que ya existían de lo que se toca:** las de `volver` y `aviso-volver`, `contacto*`, `herramientas-volver.spec.ts`, `cartera.spec.ts`, `columnas.spec.ts`, `columnas-plataforma.spec.ts` y las de la configuración de WhatsMKT que usan `volver`.
- `astro check`, `tsc --noEmit` y los espejos i18n del backend.
- `@postgres` (criterio 14): leader_architec.
- Sin mutación obligatoria, salvo `volverValido`, que es una frontera de seguridad (redirección abierta).
- Sin capturas (ciclo por entrega).

## Fuera del corte

- `/generar-carga` en `volver.ts` (P-1) y la configuración de MOWA MES.
- Los avisos que usan `{enlace}`: los adoptan MOWA MES y WhatsMKT.

## Mutación

Nueve mutaciones del audit, todas mueren: la ruta de contacto por prefijo, sin comparar el origen, `innerHTML`, duplicar el enlace, perder el foco, sin la guarda de Columnas, sin la de `/contacto` sobre sí misma, sin `saliendo` y el texto de la página en lugar del de contacto.

## Cierre

- **Worktree y rama:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-f28`, `hi-f28`.
- **dev_frontend_herramientas,** en `frontend/`: `src/lib/volver.ts`, `src/lib/texto-con-enlace.ts`, `src/scripts/aviso-volver.ts`, `src/pages/columnas.astro`, `src/pages/contacto.astro`, `src/i18n/es.json`, `src/i18n/en.json`, `tests/nucleo/volver.test.ts`, `tests/dom/aviso-volver.test.ts`, `tests/dom/texto-con-enlace.test.ts`, `e2e/hi-f28-volver-contacto.spec.ts` y `e2e/mowa-mes-editar-en-cartera.spec.ts`.
- **audit_herramientas:** en `frontend/`, `tests/nucleo/hi-f28-volver-aceptacion.test.ts`, `tests/dom/hi-f28-texto-con-enlace-aceptacion.test.ts`, `e2e/hi-f28-{volver,herramientas-volver,contacto-salida,contacto-axe}-aceptacion.spec.ts` y `e2e/hi-f27-contacto-aceptacion.spec.ts`; y `backend/tests/test_contacto_migracion_aceptacion.py`.
- **coordinator_herramientas:** este archivo.
- **Veredicto del audit:** aprobado. Criterios 1 a 13 en verde. El 14 es `@postgres` y lo corre leader_architec.
- **Corridas:** Vitest completo, 2236; Playwright, 16 archivos, con 518 en verde y 2 rojas por un título en español en una prueba en inglés, corregida (su archivo, 13 de 13); backend sin base, 116 de contacto, códigos, i18n y datos sintéticos, más 5 del espejo; `tsc` y `astro check` sin errores.
- **No corrido:** las demás specs de Playwright, que corre el CI.
- **OK del dueño:** al cerrar la entrega.

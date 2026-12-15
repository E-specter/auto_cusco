# T-MM-F14 y T-MM-F16 — Sin el aviso de transición y sin claves sin uso

Corte de mowa_mes que lleva coordinator_mowa_mes. Solo frontend.

- **Complejidad:** baja.
- **Base:** `main` (`cf40dfb`), rama `mm-f14-f16`, worktree `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_mmf14`.
- **Tareas:** T-MM-F14 y T-MM-F16, con el mismo dev (`tareas.md`).

## Objetivo

- **T-MM-F14.** Quitar de `/mowa-mes/configuracion` el aviso de transición «Los supervisores y el calendario laboral ahora tienen su propia pantalla: Supervisores · Calendario laboral.». Lo decidió leader_designer: ya pasó su tiempo (antecedente en `historial/coordinador/revision-c10.md`). Supervisores y Calendario laboral siguen en el menú. `docs/mowa-mes-interfaz.md` no describe el aviso, así que no hay regla de interfaz nueva.
- **T-MM-F16.** Quitar dos claves sin uso: `mowaMes.campana.previsualizacion.pendiente` y `mowaMes.plataforma.whatsapp.invalido`.

No cubre RF nuevos: es limpieza de la pantalla de configuración (RF-37 a RF-41 siguen igual).

## Interfaz pública

- **Ruta:** `/mowa-mes/configuracion`, sin cambios salvo el aviso.
- **Claves i18n que dejan de existir** en `frontend/src/i18n/es.json` y `en.json`:
  - `mowaMes.config.pantallasNuevas` (el texto del aviso);
  - `mowaMes.campana.previsualizacion.pendiente`;
  - `mowaMes.plataforma.whatsapp.invalido`.
- **Claves que siguen:** `nav.supervisores` y `nav.calendario`, que usa el menú.
- **Estilo que deja de existir:** la regla `[data-pantallas-nuevas] a` de `frontend/src/styles/mowa-mes.css`.
- **Marcador que deja de existir:** `data-pantallas-nuevas`.
- Ninguna clave nueva. Ningún endpoint cambia.

## Criterios de aceptación

1. En `/mowa-mes/configuracion`, con la API falsa de los e2e, el aviso no está: no hay elemento `[data-pantallas-nuevas]` ni texto «Los supervisores y el calendario laboral ahora tienen su propia pantalla».
2. Con el idioma en inglés, tampoco está el texto del aviso en inglés.
3. Dentro del contenido de la configuración no quedan enlaces a `/supervisores` ni a `/calendario`; el menú sigue llevando a las dos pantallas.
4. Las claves `mowaMes.config.pantallasNuevas`, `mowaMes.campana.previsualizacion.pendiente` y `mowaMes.plataforma.whatsapp.invalido` no existen en `es.json` ni en `en.json`, y los dos archivos siguen teniendo las mismas claves.
5. Ningún archivo de `frontend/src`, `frontend/e2e` ni `frontend/tests` nombra esas tres claves ni `data-pantallas-nuevas`.
6. `mowa-mes.css` no tiene la regla `[data-pantallas-nuevas]`.
7. El resto de la configuración sigue igual: los paneles de plataforma (límite mensual y WhatsApp) y los demás de la pantalla cargan y guardan como antes (las pruebas existentes de `mowa-mes-configuracion.spec.ts` siguen en verde, salvo las del aviso, que se ajustan).
8. axe no informa violaciones en la configuración, ni en claro ni en oscuro, y la prueba de `accesibilidad.spec.ts` espera a un elemento que sí está (no al aviso).
9. A 360 de ancho, la configuración no tiene desplazamiento lateral.
10. A 360 de ancho, ningún campo del panel Plataforma sobresale de su tarjeta (lo que sobra a la derecha es 0), y a 1280 el panel sigue con tres columnas. Regla de leader_designer (r1): la grilla `.mm-plataforma` de `mowa-mes.css` pasa de `minmax(18rem, 1fr)` a `minmax(min(18rem, 100%), 1fr)`, sin tocar nada más.

## Capas

- Sin turno: `astro sync` (worktree nuevo), `tsc --noEmit` y `astro check`.
- Con turno: Vitest completo.
- Con turno, 1 worker y `PLAYWRIGHT_PUERTO` propio: `mowa-mes-configuracion.spec.ts`, la parte de MOWA MES de `accesibilidad.spec.ts` y las specs del audit.
- Con turno, espejos del backend, porque cambian `es.json` y `en.json`: `backend/tests/test_i18n_*.py`, `test_codigos_*` y `test_datos_sinteticos.py`, con el python del repo principal desde `backend/` del worktree (nunca `uv run`).
- No aplican: contrato (no cambia la API), migraciones, `@postgres`.

## Capturas (ronda r1)

En `C:/Users/ASUS 2/Documents/projects/auto_cusco/evidencias/mowa_mes/T-MM-F14/r1/`, con la API falsa de los e2e, la parte de arriba de la pantalla:

- `configuracion-limpio-claro-1280-es.png`, `configuracion-limpio-oscuro-1280-es.png`;
- `configuracion-limpio-claro-360-es.png`, `configuracion-limpio-oscuro-360-es.png`;
- `configuracion-limpio-claro-1280-en.png`.

La fila va en el `evidencias/INDICE.md` del worktree.

## Documentos

- `docs/mowa-mes.md`, líneas del calendario y de los supervisores: ya no dicen que la configuración enlaza con un aviso de transición. Lo actualiza coordinator_mowa_mes.

## Fuera del corte

- El aviso parecido de WhatsMKT (`whatsmkt.configuracion.herramientas`).
- El menú y las pantallas `/supervisores` y `/calendario`.

## Cierre

- **Qué entró:**
  - dev_frontend_mowa_mes: sin el aviso en `configuracion.astro`; sin la regla `[data-pantallas-nuevas] a` en `mowa-mes.css`; sin las tres claves en `es.json` y `en.json`; `mowa-mes-configuracion.spec.ts` sin las aserciones del aviso ni su prueba en inglés; la prueba de axe de la configuración en `accesibilidad.spec.ts` espera al encabezado «Plataforma»;
  - audit_mowa_mes: `frontend/e2e/mowa-mes-configuracion-sin-aviso.spec.ts` (criterios 1, 2, 3, 7, 8 y 9) y `frontend/tests/nucleo/mowa-mes-configuracion-sin-aviso.test.ts` (criterios 4, 5 y 6), y la fila r1 de `evidencias/INDICE.md`;
  - coordinator_mowa_mes: este corte, las líneas 24 y 32 de `docs/mowa-mes.md`, `tareas.md` y el README del módulo.
- **Vueltas:** dos rondas de capturas. El audit aprobó la r1 a la primera; la r2 suma el arreglo del desborde de 360 que pidió leader_designer.
- **Verificación del dev:**
  - `astro sync` y `tsc --noEmit`: sin errores. `astro check`: 0 errores, 0 advertencias y 13 hints;
  - Vitest completo: 1865 de 1865;
  - Playwright, 1 worker: `mowa-mes-configuracion.spec.ts` y la parte de MOWA MES de `accesibilidad.spec.ts`, 67 en verde;
  - espejos del backend (`test_i18n_*`, `test_codigos_*` y `test_datos_sinteticos`): 50 de 50;
  - `git diff --check`: limpio.
- **Verificación del audit (veredicto: aprobado):**
  - su spec: 7 de 7. Su prueba de núcleo: 12 de 12;
  - `mowa-mes-configuracion.spec.ts`: 37 de 37. axe de MOWA MES en `accesibilidad.spec.ts`: 8 de 8;
  - Vitest completo: 1877 de 1877, con sus 12 casos;
  - espejos del backend: 50 de 50;
  - sha256 de los archivos del dev: idéntico antes y después de las mutaciones.
- **Mutaciones (en una copia desechable del worktree, ya borrada):**

  | Mutación | Dónde | Pruebas que fallan | Motivo |
  |---|---|---|---|
  | A: la clave `pendiente` solo en `es.json`, `whatsapp.invalido` solo en `en.json`, y la regla `[data-pantallas-nuevas]` repuesta | Vitest | criterio 4 (las dos claves y «mismas claves»), criterio 5 (las dos claves y el marcador en el CSS) y criterio 6 | Diccionario y CSS: 7 fallos |
  | B: el aviso completo, con su marcador y con las dos claves en ambos diccionarios | Playwright | 1, 2, 3 y 8 en claro | Marcador y texto |
  | C: el aviso con su texto, sin el marcador | Playwright | 1 y 2 por el texto, 3, y 8 en claro | El chequeo de texto tiene dientes |
  | D: un bloque de 480 px en la página y un botón sin nombre | Playwright | 8 en claro y oscuro (`button-name`), 9 (141 px de desborde) | Axe y desborde a 360 |

  Las cuatro fallaron por el motivo correcto.
- **Fuera del corte o sin cubrir:**
  - el criterio 7 (el resto de la configuración sigue igual) no lo atrapó ninguna mutación, aunque pasa en el código real. Lo cubren también las 37 pruebas existentes de `mowa-mes-configuracion.spec.ts`;
  - `docs/modulos/herramientas/plan.md:916` todavía nombra `mowaMes.config.pantallasNuevas`. Es un plan viejo de otro módulo y no se toca.
- **Capturas:** `evidencias/mowa_mes/T-MM-F14/r1/`, cinco PNG. **Diseño:** aprobado por leader_designer, que pidió arreglar en este corte el desborde de 2 px a 360 del panel Plataforma (criterio 10).
- **Ronda r2 (criterio 10):**
  - dev_frontend_mowa_mes: en `mowa-mes.css`, la grilla `.mm-plataforma` pasa a `minmax(min(18rem, 100%), 1fr)`. `tsc` y `astro check`: limpios (0 errores, 13 hints). `mowa-mes-configuracion.spec.ts`: 37 de 37. `accesibilidad.spec.ts -g "MOWA"`: 30 de 30;
  - audit_mowa_mes: su spec mide `sobraDerecha = 0` a 360 y comprueba las tres columnas a 1280. su spec pasa de 7 a 9 pruebas: 9 de 9, y con `mowa-mes-configuracion.spec.ts`, 46 de 46. Mutación E, en una copia: vuelve a `minmax(18rem, 1fr)` y cae la prueba de 360, con 12 medidas de 1,8125 px (6 `.field` y 6 `input`); la de 1280 y el criterio 9 siguen en verde, como deben. sha256 de los archivos del dev idéntico antes y después. Veredicto: aprobado;
  - captura: `evidencias/mowa_mes/T-MM-F14/r2/configuracion-plataforma-claro-360-es.png`. **Diseño:** aprobado por leader_designer.
- **Verificación final (leader_architec), con los archivos tal como entran:**
  - `tsc` y `astro check`: 0 errores (311 archivos, 13 hints);
  - Vitest completo: 1877 de 1877;
  - Playwright, 1 worker: las 17 specs de MOWA MES (con la del audit) y `accesibilidad.spec.ts` completa, 587 de 587;
  - backend sin base: 5498 pasan y 431 saltadas, con los espejos de textos;
  - `git diff --check`: limpio.
- **OK del dueño:** 2026-12-15, con el túnel sobre `auto_cusco_revision`.

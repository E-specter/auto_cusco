# T-HI-F23 — Columnas de carga traduce los problemas por su código

Corte de frontend del módulo herramientas, (2026-12-16), rescatado el 2026-12-19. Va en la misma rama que T-HI-F24 y T-HI-F25.

## Objetivo

La pantalla Columnas de carga muestra los problemas que no son `plataforma_*` con el texto de `textoEnriquecido.codigo.<codigo>`, y la frase del servidor (`detalle`) solo si esa clave no existe, como ya hace el diálogo de WhatsMKT (RF-WM-43; §4 de `docs/motor-texto-enriquecido-interfaz.md`). Hoy `textoDeProblema` (`frontend/src/lib/plataformas-texto.ts`) solo traduce los `plataforma_*` y devuelve `detalle` para el resto.

- **RF:** RF-51, RF-72; RF-WM-43 como pauta.
- **Complejidad:** normal.
- **Base:** rama `feat-hi-f23-f25`, desde `main`.

## Interfaz pública

- `textoDeProblema(problema: Pick<ProblemaDefinicion, 'codigo' | 'detalle' | 'nombre'>): string` en `frontend/src/lib/plataformas-texto.ts`, la misma firma. La pauta es `traducirPorPrefijo('textoEnriquecido.codigo', codigo, detalle)` (`frontend/src/lib/i18n.ts`).
- Lo usan en `frontend/src/pages/columnas.astro` la lista de problemas de la definición, el problema propio de un campo y el resumen de problemas.
- **Claves i18n:** las `textoEnriquecido.codigo.*` que ya existen en `es.json` y `en.json`. No se suma ninguna.

## Criterios de aceptación

1. Un problema con un código que tiene clave `textoEnriquecido.codigo.<codigo>` (por ejemplo `variable_desconocida` o `tipo_incompatible`) se muestra con el texto de esa clave, en el idioma de la interfaz, y no con `detalle`.
2. Un problema con un código sin clave se muestra con su `detalle`, tal cual.
3. Los `plataforma_*` siguen como hoy: el texto de su clave con `{nombre}` reemplazado por el nombre de la columna.
4. En `/columnas`, un 400 al guardar con un problema `variable_desconocida` y un `detalle` distinto al texto de la clave muestra el texto de la clave, en la lista de problemas y junto al campo que marca. Al cambiar de idioma, el texto cambia con él.
5. Ningún texto de la pantalla muestra la clave cruda (`textoEnriquecido.codigo.…`).
6. Un problema con código `definicion_invalida` se muestra con su `detalle`, tal cual, y no con el texto de su clave; sin `detalle`, con el texto de la clave (§4 de `motor-texto-enriquecido-interfaz.md`). Vale en `/columnas` para la lista de problemas, el campo que marca (el nombre de una columna o el de la definición) y el resumen. Sumado en la ronda r2, al rescatarla.

## Capas

- Núcleo del frontend (Vitest, `node`): criterios 1 a 3 y 6.
- Extremo a extremo (Playwright, contra la API falsa): criterios 4 a 6, en `/columnas`.
- `astro check` y `tsc --noEmit`.
- No toca `es.json` ni `en.json`: no aplican los espejos del backend.

## Fuera del corte

- Cambiar los textos de las claves: son de leader_designer.

## Cierre

- **dev_frontend_herramientas:** `frontend/src/lib/plataformas-texto.ts`, `frontend/tests/nucleo/plataformas.test.ts` (la expectativa de `nombre_repetido` pasa al texto de su clave, como pide el criterio 1).
- **audit_herramientas:** `frontend/e2e/hi-f23-aceptacion.spec.ts`, `frontend/tests/nucleo/hi-f23-aceptacion.test.ts`.
- **Veredicto del audit:** aprobado. Criterios 1 a 5 en verde; rojos en `8de6541` los que cubren el defecto. Mutación: 4 de 4 mueren.
- **Al rescatarla** (leader_architec, 2026-12-19, desde la etiqueta `respaldo-cuenta-nueva/hi-f23-f25`):
  - **ronda r2, criterio 6:** probada contra la API real, F23 mostraba el texto genérico de `definicion_invalida` («…Revisa los contenidos por segmento…») ante una columna o una definición sin nombre. leader_designer eligió que ese código no se traduzca. leader_architec cambió `textoDeProblema` y los dos sitios de `columnas.astro` que mostraban `detalle` sin pasar por ella (el nombre de la definición y `marcarNombresRepetidos`). audit_herramientas escribió `frontend/tests/nucleo/hi-f23-definicion-invalida.test.ts` y `frontend/e2e/hi-f23-definicion-invalida.spec.ts`, en rojo antes del arreglo (1 Vitest y 4 Playwright, solo por el criterio 6). Veredicto: aprobado. Con el arreglo pasan sus 3 de Vitest y 7 de Playwright y los criterios 1 a 5; las tres rupturas (`textoDeProblema` y cada sitio de `columnas.astro`) mueren por el motivo esperado;
  - **tarea aparte:** T-HI-B14, códigos propios en el backend en lugar de `definicion_invalida`;
  - **capas:** `astro check` sin errores y `tsc` en verde; Vitest completo, 2195 de 2195; Playwright de `hi-f2*`, `columnas`, `editor-texto`, `textos-guardados`, `whatsmkt` y `mowa-mes`, 1657 de 1657, con 1 worker; `test_datos_sinteticos` del backend. No toca `es.json` ni `en.json`: no aplican los espejos. No se probó en Firefox ni en Safari. Sin el arreglo fallan 1 de Vitest y 3 de Playwright; sin el del criterio 6, 1 y 4 más;
  - **diseño:** r1 aprobado por leader_designer (2026-12-21), con capturas en `evidencias/herramientas/T-HI-F23/r1/`; r2, contra la API real, aprobado por leader_designer (2026-12-21), con capturas en `evidencias/herramientas/T-HI-F23/r2/`;
  - **OK del dueño:** el dueño lo revisó por el túnel, contra `auto_cusco_revision`, el 2026-12-21, ya con la ronda r2: «listo, ya revisé F23, está bien». Pidió además subir el resumen de problemas junto a «Guardar», que queda como T-HI-F32.

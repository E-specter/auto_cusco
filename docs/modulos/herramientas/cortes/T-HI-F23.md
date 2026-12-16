# T-HI-F23 — Columnas de carga traduce los problemas por su código

Corte de frontend del módulo herramientas, en la entrega de integración (2026-12-16). Va en el mismo worktree que T-HI-F24 y T-HI-F25.

## Objetivo

La pantalla Columnas de carga muestra los problemas que no son `plataforma_*` con el texto de `textoEnriquecido.codigo.<codigo>`, y la frase del servidor (`detalle`) solo si esa clave no existe, como ya hace el diálogo de WhatsMKT (RF-WM-43; §4 de `docs/motor-texto-enriquecido-interfaz.md`). Hoy `textoDeProblema` (`frontend/src/lib/plataformas-texto.ts`) solo traduce los `plataforma_*` y devuelve `detalle` para el resto.

- **RF:** RF-51, RF-72; RF-WM-43 como pauta.
- **Complejidad:** normal.
- **Base:** rama `hi-f23-f25`, desde `entrega-integracion` `8de6541`, en `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-f23-f25`.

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

## Capas

- Núcleo del frontend (Vitest, `node`): criterios 1 a 3.
- Extremo a extremo (Playwright, contra la API falsa): criterios 4 y 5, en `/columnas`.
- `astro check` y `tsc --noEmit`.
- No toca `es.json` ni `en.json`: no aplican los espejos del backend.

## Fuera del corte

- Cambiar los textos de las claves: son de leader_designer.

## Cierre

- **Worktree y rama:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-f23-f25`, `hi-f23-f25`, desde `entrega-integracion` `8de6541`. Comparte rama con T-HI-F24 y T-HI-F25.
- **dev_frontend_herramientas:** `frontend/src/lib/plataformas-texto.ts`, `frontend/tests/nucleo/plataformas.test.ts` (la expectativa de `nombre_repetido` pasa al texto de su clave, como pide el criterio 1).
- **audit_herramientas:** `frontend/e2e/hi-f23-aceptacion.spec.ts`, `frontend/tests/nucleo/hi-f23-aceptacion.test.ts`.
- **Veredicto del audit:** aprobado. Criterios 1 a 5 en verde; rojos en `8de6541` los que cubren el defecto. Mutación: 4 de 4 mueren.

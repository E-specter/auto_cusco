# T-HI-F25 — El nombre vacío de un texto nuevo dice qué falta

Corte de frontend del módulo herramientas, en la entrega de integración (2026-12-16). Va en el mismo worktree que T-HI-F23 y T-HI-F24.

## Objetivo

Al guardar un texto nuevo sin nombre (o con uno de más de `{max}` caracteres), TextosGuardados muestra `textosGuardados.nombreInvalido` («Escribe un nombre de 1 a {max} caracteres.») junto al nombre, como ya pasa al renombrar, y no la frase general de `texto_guardado_invalido`. Pasa en todos los módulos que usan TextosGuardados (Columnas, MOWA MES y WhatsMKT).

- **RF:** los de textos guardados (`docs/textos-guardados.md`).
- **Complejidad:** normal.
- **Base:** rama `hi-f23-f25`, desde `entrega-integracion` `8de6541`, en `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-f23-f25`.

## Interfaz pública

- El componente `frontend/src/components/TextosGuardados.astro` y su lógica en `frontend/src/lib/textos-guardados.ts` (`clasificarError`, `problemasPorCampo`).
- **Claves i18n,** que ya existen: `textosGuardados.nombreInvalido` (con `{max}`) y `textoEnriquecido.codigo.texto_guardado_invalido`. No se suma ninguna.
- `{max}` es el mismo largo máximo que ya usa el renombrar.
- La API falsa de los e2e: `frontend/e2e/api-falsa-textos-guardados.ts`.

## Criterios de aceptación

1. Guardar como texto nuevo con el nombre vacío (o solo espacios) muestra «Escribe un nombre de 1 a {max} caracteres.», con `{max}` reemplazado, asociado al campo del nombre (su `aria-describedby` o el patrón de error de campo que ya usa el renombrar), y el foco queda en el nombre.
2. Lo mismo con un nombre de `{max} + 1` caracteres, si el servidor lo rechaza con un problema de `campo: 'nombre'`.
3. En los casos 1 y 2 no aparece la frase general de `texto_guardado_invalido`.
4. Si el servidor rechaza solo el contenido (problemas sin `campo: 'nombre'`), todo sigue como hoy: los problemas del contenido en el editor, y el nombre sin error. (Corregido en la fase 1: en `8de6541` un rechazo solo del contenido no muestra la frase general.)
5. Si rechaza el nombre y el contenido a la vez, el nombre lleva `nombreInvalido` y el contenido, lo de hoy.
6. El renombrar sigue igual.
7. En inglés, el texto es el de `en.json`.

## Capas

- Núcleo o DOM del frontend (Vitest): la decisión de qué texto va dónde, si queda en `lib/`.
- Extremo a extremo (Playwright, contra la API falsa): criterios 1 a 7, en la página de prueba de TextosGuardados o en `/columnas`.
- `astro check` y `tsc --noEmit`.
- No toca `es.json` ni `en.json`.
- De otros módulos: las specs e2e de MOWA MES y WhatsMKT que guardan textos (las corre el CI en el PR #31).

## Fuera del corte

- El guardado propio de la pantalla de mensajes de WhatsMKT (`frontend/src/scripts/whatsmkt-mensajes.ts` y `whatsmkt-mensajes-guardado.ts`), que no pasa por el componente: si tiene el mismo hueco, es de whatsmkt.

## Cierre

- **Worktree y rama:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-f23-f25`, `hi-f23-f25`, desde `entrega-integracion` `8de6541`.
- **dev_frontend_herramientas:** `frontend/src/scripts/textos-guardados.ts` (`pintarProblemas`), `frontend/e2e/textos-guardados.spec.ts` (prueba nueva del nombre vacío).
- **audit_herramientas:** `frontend/e2e/hi-f25-aceptacion.spec.ts`.
- **Veredicto del audit:** aprobado con una observación. Criterios 1 a 7 en verde. Mutación: 9 de 9 mueren. Premisa comprobada: el guardado sin nombre llega al servidor y su 400 trae `campo: 'nombre'`.
- **Observación, de otro módulo:** `frontend/e2e/whatsmkt-macros-editor-aceptacion.spec.ts:819` espera «Revisa el nombre» y ahora recibe «Escribe un nombre de 1 a 120 caracteres.». Falla solo por esa línea; con el texto nuevo pasa. El cambio, con el comentario de las líneas 817 y 818, es de whatsmkt.

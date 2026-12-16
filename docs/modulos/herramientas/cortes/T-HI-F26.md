# T-HI-F26 — Un parámetro que guarda una variable que no sirve

Corte de frontend del módulo herramientas, en la entrega de integración (2026-12-16). Es el punto (2) de T-HI-F24.

## Objetivo

Un parámetro en modo «Otra variable» cuya variable guardada no está entre las compatibles muestra esa variable, elegida y con `disabled`, con el porqué y un hint de advertencia, en lugar de aparentar que usa la primera compatible. Y el caso sin ninguna compatible se explica.

- **Regla:** `motor-texto-enriquecido-interfaz.md` §2.6, junto a §2.3.
- **RF:** RF-46 (errores en su lugar), RF-47.
- **Complejidad:** normal. Sin backend ni contrato.
- **Base:** rama `hi-f26`, desde `entrega-integracion` `7e4fb2a`, adelantada a `6fa7771`, en `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-f26`.
- **Archivo principal:** `frontend/src/scripts/editor-texto.ts` (el `select` de las variables compatibles, hoy cerca de la línea 1343).

## Interfaz pública

- **Claves nuevas** (es / en, textos de §2.6, junto a las `editorTexto.parametro.*` de hoy, nunca al final del archivo):
  - `editorTexto.parametro.incompatible`: «{variable} · es {tipoVariable}, no sirve aquí» / "{variable} · it is {tipoVariable}, it doesn't fit here";
  - `editorTexto.parametro.noExiste`: «{nombre} · ya no existe» / "{nombre} · no longer exists";
  - `editorTexto.parametro.incompatible.hint`: «Este valor pide una variable de tipo {tipoPedido}. Elige otra o usa un valor fijo.» / "This value needs a variable of type {tipoPedido}. Choose another one or use a fixed value.";
  - `editorTexto.parametro.sinCompatibles`: «No hay variables de tipo {tipoPedido}. Usa un valor fijo.» / "There are no variables of type {tipoPedido}. Use a fixed value.".
- `{variable}` es la etiqueta del catálogo (`etiquetaVariable`); `{nombre}`, el nombre guardado tal cual; `{tipoVariable}` y `{tipoPedido}`, `editorTexto.tipo.*`, o el nombre del tipo tal cual si no tiene clave.
- **Caso de prueba con la API falsa:** `sumar_dias` tiene el parámetro `dias` (número, `acepta_variable`). Un texto que guarda `{"variable": <una de fecha>}` en `dias` es el caso «de otro tipo»; `{"variable": "no_existe_xyz"}`, el caso «ya no existe». El audit los arma en sus propios archivos o fixtures; el dev, en los suyos.

## Criterios de aceptación

1. Un parámetro en «Otra variable» que guarda una variable de fecha donde se pide un número muestra en su lista, **primero**, esa variable, elegida (`selected`) y con `disabled`, con el texto «{etiqueta} · es fecha, no sirve aquí».
2. En el caso 1, la primera compatible **no** aparece elegida, y las compatibles siguen debajo en el orden de hoy.
3. Una variable guardada que no está en el catálogo dice «{nombre} · ya no existe», con el nombre guardado tal cual.
4. En los casos 1 y 3, bajo la lista va un `field__hint` con el color `--color-warning-text`: «Este valor pide una variable de tipo número. Elige otra o usa un valor fijo.», unido al `select` por `aria-describedby` (junto con el error, si lo hay).
5. Al elegir una compatible, la opción de la guardada desaparece, el hint se va, y la expresión guarda la nueva variable.
6. Si el **guardado** trae un `parametro_invalido` en ese parámetro, se ve su error en el campo, como hoy, y el hint no se muestra. (La previsualización hoy no pinta su `parametro_invalido` en el campo; si debe hacerlo, es una duda abierta para leader_designer y queda fuera de este corte. Decisión del coordinator en la fase 2.)
7. Al pasar a «Valor fijo», todo como hoy. Al volver a «Otra variable», entra la primera compatible, no la que no servía, y sin opción inválida ni hint.
8. Sin ninguna compatible y con una guardada: la lista lleva solo la opción de la guardada (elegida, `disabled`), y el hint dice «No hay variables de tipo número. Usa un valor fijo.».
9. En «Otra variable», sin compatibles y sin guardada: la lista queda vacía y con `disabled`, con el hint de «No hay variables de tipo…».
10. Un tipo sin clave `editorTexto.tipo.*` se muestra con su nombre tal cual.
11. En solo lectura, lo mismo, con el `select` inactivo.
12. Una variable guardada que sí es compatible se ve como hoy: elegida, sin opción extra ni hint.
13. En inglés, los cuatro textos salen en en.
14. axe sin violaciones con la opción inválida elegida, en claro y oscuro.

## Capas

- Núcleo o DOM del frontend (Vitest) si la lógica queda en una función pura de `lib/`.
- Playwright de los criterios 1 a 14 con la API falsa, con 1 worker y su `PLAYWRIGHT_PUERTO`.
- `astro check` y `tsc --noEmit`.
- **Espejos i18n del backend** (toca es.json y en.json): `backend/tests/test_i18n_*.py`, `test_codigos_*` y `test_datos_sinteticos.py`, con el intérprete del repo principal.
- Las pruebas de whatsmkt y mowa_mes que usan el editor común (el editor es compartido): `editor-texto*.spec.ts`, `hi-f2*-aceptacion.spec.ts`, y las de los canales que abren el panel de una pieza.
- Sin mutación (lógica de interfaz, no crítica). Sin capturas (ciclo por entrega).

## Fuera del corte

- Cambiar qué variables son compatibles o el orden de la lista.
- El backend: el `parametro_invalido` ya existe.

## Cierre

- **Worktree y rama:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-f26`, `hi-f26`.
- **dev_frontend_herramientas,** en `frontend/`: `src/scripts/editor-texto.ts`, `src/styles/editor-texto.css`, `src/i18n/es.json`, `src/i18n/en.json` y `e2e/editor-texto-variable-incompatible.spec.ts`.
- **audit_herramientas,** en `frontend/e2e/`: `hi-f26-fixtures.ts`, `hi-f26-parametro-aceptacion.spec.ts` y `hi-f26-parametro-axe-aceptacion.spec.ts`.
- **coordinator_herramientas:** este archivo.
- **Veredicto del audit:** aprobado con observaciones. Los 14 criterios en verde, y 14 mutaciones de 14 mueren.
- **Corridas sobre `6fa7771`:** Playwright, 329 en verde (`editor-texto*.spec.ts` completas y `hi-f2*-aceptacion.spec.ts`); espejos i18n del backend, 55 en verde. Vitest completo (2206) y `whatsmkt-guardado.spec.ts`, sobre `7e4fb2a`.
- **No corrido:** las demás specs de WhatsMKT y de MOWA MES que abren el panel de una pieza.
- **Abierto, para leader_designer:**
  - §2.6 dice que el error de la previsualización va en el campo «como hoy», pero hoy solo lo hace el del guardado. Con un `parametro_invalido` de la previsualización se ve el hint;
  - si el parámetro no pide un tipo fijo, no hay hint, porque la regla no da un texto sin `{tipoPedido}`.
- **OK del dueño:** al cerrar la entrega.

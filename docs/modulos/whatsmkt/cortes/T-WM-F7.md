# T-WM-F7 — El texto de los errores de adjunto, con todos sus parámetros

- **Origen:** auditoría de completitud del 2026-12-10. Prioridad alta: es un error visible.
- **Complejidad:** normal. Solo frontend: no cambia la API, ni el contrato, ni las claves i18n.
- **RF:** RF-WM de adjuntos y foto de perfil ([requerimientos-whatsmkt.md](../../../requerimientos-whatsmkt.md)); regla de interfaz: [whatsmkt-interfaz.md](../../../whatsmkt-interfaz.md), §11 («la foto con sus tres errores»; «los errores de tipo y peso van bajo su `select`»).
- **Worktree:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_wmf7`, rama `fix-wm-f7` sobre `5714351`.

## El error

Al subir una foto con medidas incorrectas desde la campaña («Subir una foto», `#wm-foto`), el texto bajo el campo sale «La foto mide {ancho} × {alto} píxeles: …», con las llaves sin llenar. El servidor manda `ancho` y `alto` en el 422, pero el helper que pinta los errores de adjunto no los pasa a `t()`, que deja literal el parámetro que falta.

## Interfaz pública

- **API (sin cambios):** la subida de adjuntos responde 422 con `{detail, codigo, peso, maximo, tipo, ancho, alto, …}` (esquema `ErrorWhatsmktRespuesta` en `contratos/openapi.json`). `peso` y `maximo` van en bytes; `ancho` y `alto`, en píxeles; `tipo`, como `video`, `audio`, `pdf`, `imagen_jpeg`, `imagen_png`.
- **Función:** `textoDeErrorAdjunto(error: ErrorWhatsmkt): string`, en `frontend/src/lib/whatsmkt.ts`. Los pesos salen legibles (`tamanoLegible`: «2.5 MB», «800 KB»), el tipo en frase (`tipoEnFrase`), y las medidas como el número que mandó el servidor.
- **Pantallas y rutas:**
  - campaña (`/whatsmkt/campana`): «Subir una foto» (entrada `[data-subir-entrada="foto"]`, error en `[data-subir-error="foto"]`) y «Subir un archivo» del adjunto (`[data-subir-entrada="adjunto"]`, error en `[data-subir-error="adjunto"]`);
  - biblioteca de la configuración (`/whatsmkt/configuracion`), su subida.
- **Claves i18n (ya existen, en es y en, con los mismos parámetros):**
  - `whatsmkt.codigo.foto_formato`: sin parámetros;
  - `whatsmkt.codigo.foto_medidas`: `{ancho}`, `{alto}`;
  - `whatsmkt.codigo.foto_peso`: `{peso}`;
  - `whatsmkt.codigo.adjunto_tipo`, `whatsmkt.codigo.adjunto_danado`: sin parámetros;
  - `whatsmkt.codigo.adjunto_peso`: `{peso}`, `{tipo}`, `{maximo}`.

## Criterios de aceptación

1. Con un 422 `foto_medidas` (`ancho` 640, `alto` 480) al «Subir una foto» desde la campaña, el error bajo el campo dice «La foto mide 640 × 480 píxeles: tiene que medir 200 × 200.», sin ninguna llave; en inglés, «The photo is 640 × 480 pixels: …».
2. Con un 422 `foto_peso`, el error dice el peso legible que mandó el servidor (no bytes, no llaves).
3. Con un 422 `foto_formato`, el error dice el texto de su clave.
4. Con un 422 `adjunto_peso` al «Subir un archivo» desde la campaña, el error dice el peso, el tipo en frase y el máximo, legibles y sin llaves.
5. La misma comprobación por la subida de la biblioteca, para los códigos que esa subida puede recibir según el tipo de archivo que acepta.
6. Para cada clave `whatsmkt.codigo.*` que pinta `textoDeErrorAdjunto`, cada `{parámetro}` de su texto, en es y en en, lo llena el helper: una prueba lo cruza leyendo `es.json` y `en.json`, no una copia.
7. Si el servidor no manda un parámetro (`null`), el texto cae al `detail` del servidor o no muestra llaves: nunca «{ancho}».
8. El resto de los errores de adjunto no cambia (regresión de las specs existentes de campaña y biblioteca).

## Pruebas

- **dev_frontend_whatsmkt:** la prueba de núcleo en Vitest (`frontend/tests/nucleo/whatsmkt.test.ts` o un archivo nuevo suyo), que falla antes del arreglo.
- **audit_whatsmkt:** specs e2e propias (archivo nuevo `frontend/e2e/whatsmkt-errores-adjunto.spec.ts`, con lo que necesite de la API falsa) para los criterios 1 a 5, y la prueba de cruce del criterio 6 (Vitest, archivo propio). Rompe a propósito el helper y comprueba que fallan.

## Capas

- Núcleo del frontend (Vitest), `tsc --noEmit` y `astro check`, con turno donde cuente.
- Extremo a extremo (Playwright) de las specs nuevas y de `whatsmkt-campana`, `whatsmkt-crear` y `whatsmkt-biblioteca`, con 1 worker, su propio `PLAYWRIGHT_PUERTO` y turno.
- No aplican: backend, contrato, i18n del backend (no se tocan `es.json` ni `en.json`), migraciones.
- Queda para leader_architec: el Playwright completo de WhatsMKT y la verificación final.

## Capturas

Dos, en `evidencias/whatsmkt/T-WM-F7/r1/` del repo principal: `campana-foto-medidas-claro-1280-es.png` y `campana-foto-medidas-claro-1280-en.png`, con el error bajo su campo. La fila de `evidencias/INDICE.md` va en este worktree.

## Fuera del corte

- La ruta de «Crear» (`whatsmkt-campana.ts`, el error del 422 al crear pasa los parámetros crudos a `textoDeCodigo`): si un código de adjunto llegara ahí, el peso saldría en bytes. Se anota como hallazgo; no se toca sin evidencia de que ocurra.
- Las demás tareas de la auditoría (T-WM-F8, T-WM-D3, T-WM-B12).

## Cierre

- **Archivos del dev:** `frontend/src/lib/whatsmkt.ts` y `frontend/tests/nucleo/whatsmkt-error-adjunto.test.ts` (3 pruebas).
- **Archivos del audit:**
  - `frontend/tests/nucleo/whatsmkt-cruce-codigos-adjunto.test.ts` (29 pruebas, criterio 6);
  - `frontend/e2e/whatsmkt-errores-adjunto.spec.ts` (9 specs, criterios 1 a 5 y 7);
  - la fila de `evidencias/INDICE.md`;
  - su memoria en `.claude/agent-memory/audit_whatsmkt/`.
- **Documentos técnicos validados:** ninguno.
- **Capas corridas** (leader_architec): `tsc --noEmit`, `astro check`, el Vitest completo (1656) y las 350 specs de WhatsMKT, todo en verde. **No corridas:**
  - backend, contrato e i18n del backend, porque no se tocan;
  - el Playwright de los otros módulos, que corre el CI del PR.
- **Audit:** aprobado. Rompió a propósito `textoDeErrorAdjunto` y sus pruebas fallaron.
- **Diseño:** aprobado en `r1` por leader_designer.
- **OK del dueño:** 2026-12-11, las dos capturas de `r1` (es y en) y el commit en la rama.

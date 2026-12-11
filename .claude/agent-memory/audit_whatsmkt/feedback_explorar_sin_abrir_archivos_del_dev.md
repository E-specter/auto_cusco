---
name: explorar-sin-abrir-archivos-del-dev
description: Al mirar qué hay en las carpetas de pruebas del worktree de un corte, listar solo nombres; nunca abrir (ni head) un archivo sin seguimiento del dev
metadata:
  type: feedback
---

Al preparar las pruebas de un corte (fase 1), no abro ningún archivo que el dev esté escribiendo, ni siquiera para ver su cabecera. Para saber qué hay en una carpeta de pruebas, solo nombres: `ls` o `git status --short`.

**Why:** en el corte T-WM-F8, hice `head` sobre `frontend/tests/nucleo/` y, al ver un archivo nuevo, leí sus primeras 30 líneas: `whatsmkt-ir-configuracion.test.ts`, la prueba de núcleo del dev, sin seguimiento. Ya no puedo escribir mi prueba de núcleo sin esa contaminación, y hay que decirlo en el informe.

**How to apply:** en un worktree de dev, `git status --short` da los nombres sin contenido. Si el nombre de un archivo del dev coincide con el que yo iba a crear, cambio el mío (p. ej. `whatsmkt-destino-configuracion.test.ts`) y lo anoto como riesgo de independencia. Relacionado con [[feedback-probar-base-con-worktree-en-curso]].

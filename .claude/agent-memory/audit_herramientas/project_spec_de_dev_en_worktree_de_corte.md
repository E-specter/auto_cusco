---
name: spec-de-dev-en-worktree-de-corte
description: En el worktree de un corte puede aparecer un spec sin commit que escribió el dev (p. ej. columnas-fila-por-contenido.spec.ts en hi-co1, 2026-12-16); la prueba de aceptación es del audit, así que se avisa al coordinator y no se toca
metadata:
  type: project
---

El 2026-12-16, durante la fase 1 de T-UX-2-CO-1 en `auto_cusco_wt_hi-co1`, apareció `frontend/e2e/columnas-fila-por-contenido.spec.ts` sin commit, no estaba cuando hice el primer listado de specs, y su cabecera lo sitúa en el corte. Usa clases que la regla no nombra (`.cl-contenido`, `.cl-abrir`) y cubre lo mismo que mis criterios 1 a 11. Además, `columnas.spec.ts` y `columnas-plataforma.spec.ts` figuraban como modificados en el árbol, y no era yo quien los tocaba.

**Why:** el rol separa al dev, que implementa, del audit, que escribe la prueba de aceptación desde los criterios (`docs/modulos/herramientas/...`, skill `rol-audit`, y `operacion-multiagente` §2). Una prueba escrita por el dev que pasa por aceptación no prueba nada nuevo, y puede tener la misma visión que el código.

**How to apply:** si en un worktree aparece un spec de aceptación sin mi nombre de corte, no leerlo a fondo ni borrarlo: decirlo en el informe al coordinator para que lo resuelva. No leer el diff de los archivos que el dev modifica (el corte pide no hacerlo). Mis specs llevan el prefijo del corte (`co1-…`), así se distinguen.

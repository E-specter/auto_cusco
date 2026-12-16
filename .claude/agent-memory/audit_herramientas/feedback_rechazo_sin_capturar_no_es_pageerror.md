---
name: rechazo-sin-capturar-no-es-pageerror
description: Un rechazo de promesa no capturada (void miFuncionAsync()) no llega al «pageerror» de Playwright; para verlo, escuchar unhandledrejection en la página y esperar un ciclo antes de leer
metadata:
  type: feedback
---

En T-HI-F22 la prueba del rechazo de `antesDeGuardar` usaba `page.on('pageerror')` y pasaba aunque el componente relanzara el error (mutación M23). El clic llama a `void guardar()`, así que el rechazo queda como promesa no capturada, y Playwright no lo reporta como error de página en esta versión.

**Why:** la copia con el `throw` pasó 10 de 10 hasta que la prueba escuchó `unhandledrejection`. Sin eso, la mutación sobrevivía y el criterio «el rechazo queda capturado» no tenía prueba real. Además, el evento se dispara en una tarea posterior al cambio de estado: leer la lista justo después de que el botón deje de estar ocupado la encuentra vacía aunque el rechazo ocurra.

**How to apply:**
- Para un rechazo que el componente debe capturar: `page.addInitScript` que escucha `unhandledrejection` y guarda `String(evento.reason)` en un arreglo de `window`; registrarlo antes del `goto`.
- Antes de leer el arreglo: `page.evaluate(() => new Promise<void>((r) => setTimeout(r, 0)))`. Así el evento ya llegó.
- Confirmar la prueba con la mutación que relanza (el `catch` que hace `throw`): debe fallar con «Error: <mensaje>» en la lista.
- Relacionado: [[jsdom-marcado-astro-y-capas]] (Vitest sí tiene `process.on('unhandledRejection')`, pero no mide el DOM real).

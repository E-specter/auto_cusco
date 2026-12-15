---
name: textos-guardados-sin-gancho-de-guardado
description: TextosGuardados no tiene gancho antesDeGuardar ni abrirTexto(id); en T-WM-F5 el guardado con resumen intercepta el click en captura
metadata:
  type: project
---

`scripts/textos-guardados.ts` llama `crearTexto`/`agregarVersion` dentro de su propio `guardar()` al click de `[data-textos-guardar]`, y no expone cómo abrir un texto por id. El guardado con resumen de WhatsMKT (T-WM-F5, `whatsmkt-mensajes.ts`) lo rodea: listener `click` en captura sobre el panel que, con piezas sin columna, hace `stopImmediatePropagation()` y corre su flujo; después reabre el texto escribiendo en `[data-textos-select]` y disparando `change`. Es un apoyo, no un diseño.

**Why:** el corte prohibía tocar lo compartido.

**How to apply:** si otro módulo necesita lo mismo, proponer `antesDeGuardar?: () => Promise<boolean>` y `abrirTexto(id)` en `ControladorTextos` y migrar este flujo a ellos. El foco tras guardar no puede volver al «Guardar» (queda inactivo sin cambios): va a `[data-textos-select]`.

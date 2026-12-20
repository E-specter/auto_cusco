---
name: repintar-panel-pierde-el-foco
description: Estado del editor a 2026-12-15 (T-HI-F22 r3): repintarPiezas() reconstruye el panel abierto y, con el foco dentro, el foco cae a body
metadata:
  type: project
---

En `editor-texto.ts`, `repintarPiezas()` llama a `pintarPanel()`, que reemplaza el panel entero. Si el foco estaba dentro del panel (Cerrar, Enlace, Agregar función o la casilla Obligatoria), tras la llamada queda en `body`. Medido en el navegador (sonda de la copia, sin criterio): 4 de 4 casos.

**Why:** el criterio 63 pide que `repintarPiezas()` no mueva el foco, pero solo lo cubre para el tramo que se escribe. El panel no está en esa prueba. Lo medí en la ronda 3 de T-HI-F22, como observación.

**How to apply:** al auditar cualquier llamada a `repintarPiezas()` con el panel abierto, comprobar `document.activeElement` antes y después. Si un criterio nuevo pide conservar el foco en el panel, es un defecto del producto que hay que llevar al coordinator, no a la prueba.

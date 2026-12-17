---
name: huecos-del-audit-verificar
description: Los «sin cubrir» del informe del audit pueden ser falsos; cruzarlos con sus registros antes de escribir el cierre o relanzar
metadata:
  type: feedback
---

Antes de llevar al cierre un hueco que declara el audit, comprobarlo en la spec y en el registro de la corrida.

**Why:** en M-3 dijo que el criterio 19 no cubría 1280, que faltaba la prueba exhaustiva de MB y que no sabía qué archivos había corrido. Las tres cosas estaban hechas: la spec itera los dos anchos, la exhaustiva es del dev, y el registro lista los archivos.

**How to apply:** buscar el criterio en la spec y contar los archivos del registro con `grep`. También cuadrar los totales: un filtro de Playwright como `accesibilidad` trae specs de otros módulos (`playwright test --list`).

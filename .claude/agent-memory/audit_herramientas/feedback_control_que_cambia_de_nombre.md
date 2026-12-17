---
name: control-que-cambia-de-nombre
description: Un mismo control que cambia de nombre al abrir (Editar→Cerrar) o en solo lectura (Editar→Ver) se localiza con dos getByRole exactos unidos por .or(); las specs viejas que hacen clic por el nombre anterior se rompen
metadata:
  type: feedback
---

Cuando el nombre accesible de un botón depende de su estado (abierta o cerrada la fila, versión editable o de solo lectura), el spec no puede buscarlo con un solo nombre. Usar `page.getByRole('button', { name: N1, exact: true }).or(page.getByRole('button', { name: N2, exact: true }))` con los dos estados, y no una regex: el hook de patrones pide comentario en cada regex.

**Why:** en T-UX-2-CO-1, «Editar mensaje» pasa a «Cerrar mensaje» al abrir y a «Ver mensaje» en una versión antigua (§15.2). `columnas.spec.ts` de HEAD, en el test «el editor se abre sin poder editarse hasta «Usar como base»», hace clic en «Editar mensaje_v2» dentro de la versión 2 de solo lectura: esa prueba se rompe con la regla nueva y hay que pasarla a «Ver mensaje_v2». Lo encontré buscando en HEAD (`git grep`) los clics por nombre dentro de versiones antiguas, no en el árbol de trabajo.

**How to apply:** antes de dar por bueno un criterio que cambia un nombre, buscar en HEAD (`git show HEAD:frontend/e2e/<spec>`) las pruebas que pulsan ese nombre cerca de un `selectOption` de versión. Son las que hay que ajustar, y se listan en el informe del criterio 14, sin tocarlas en la fase 1.

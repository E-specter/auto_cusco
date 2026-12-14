---
name: esperas-y-etiquetas-con-nota-en-dialogos
description: En specs de diálogo, leer radios con evaluateAll no espera; una etiqueta con nota no casa con exact; un aviso de página resuelve también el de un diálogo cerrado
metadata:
  type: feedback
---

Tres trampas que costaron la primera corrida de T-NUC-F8 (11 fallas, casi todas de mi spec, no del código):

1. `locator.evaluateAll(...)` no espera. Leer el estado de los radios justo después de abrir el diálogo devolvió lista vacía (la prueba falló) o la aserción `some(...) === false` pasó en vacío. Antes de leer, `await expect(radios).toHaveCount(n)`.
2. `getByLabel(texto, { exact: true })` no casa cuando la etiqueta del control incluye su nota (p. ej. «Pasar a la versión 2» + «La cartera, el historial…» dentro del `<label>`). Buscar por el título sin `exact`, o por el control con su nombre completo.
3. `page.locator('.notice--danger[role="alert"]')` resuelve también el aviso vacío y oculto de otro diálogo cerrado: strict mode lo rompe. Acotar al diálogo abierto con `page.getByRole('dialog').locator(...)`.

Y una cuarta: una prueba de cartera o movimientos con `apiVacia()` no tiene versiones para el mock de movimientos, que responde 404 «sin vigente». Hay que dar `api.versiones` aparte del estado de partes.

**Why:** en T-NUC-F8 ronda 2 (2026-12-14) la corrida dio 97/108 y tras corregir estas cuatro, 108/108. La mutación de M5 sobre el recorte también atrapó la prueba 4 por la validación de «solo espacios».

**How to apply:** en cada spec nueva de diálogo, antes de leer un estado de control, esperar su número; al buscar una etiqueta, mirar si lleva nota en el DOM; al buscar un aviso, acotar al diálogo abierto; al montar movimientos o cartera, verificar que el mock tenga versiones.

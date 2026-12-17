---
name: getbytext-ambiguo-con-region-viva
description: getByText de un anuncio que es también el resumen de un details resuelve a dos elementos (strict mode). Usar el locator del elemento real.
metadata:
  type: feedback
---

«Antes de crear» repite «Todo listo para crear» en el `summary` del `details` y en la región `role="status"` con el anuncio. Un `page.getByText('Todo listo para crear')` falla con «strict mode violation» (2 elementos), y lo hizo en cuatro pruebas de axe.

**Why:** en P-2, la prueba de axe usó un texto que el componente muestra en dos sitios a propósito (visible y anuncio). No era un fallo de producto.

**How to apply:** para afirmar un texto repetido, usa el locator del elemento que la prueba quiere (aquí `resumenDeLaLista(page)`, el `summary`), y no un texto suelto. Contrasta con [[feedback_aserto_debil_selector_generico]]: el selector demasiado genérico también puede dar falsos verdes.

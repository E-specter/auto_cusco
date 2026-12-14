---
name: aserto-debil-selector-generico
description: En specs de pantalla, comprobar el error con el selector del campo real (p. ej. [data-confirmar-error]), no con getByRole('alert').first(), que cualquier aviso satisface
metadata:
  type: feedback
---

Un criterio que dice «el error sale donde sale el de registrar» no se prueba con `getByRole('alert').first()`: cualquier aviso de la página lo cumple. Se prueba con el elemento real del error (`[data-confirmar-error]`) y que no esté vacío.

**Why:** En T-NUC-F2 la prueba 8 pasaba con ese selector genérico; una mutación que quitara el error del reintento fallido no lo habría atrapado. Lo encontré al releer la spec, no con una mutación, y lo endurecí y añadí F8.

**How to apply:** Al revisar una spec de pantalla contra sus criterios, busca `getByRole('alert')`, `.first()` y `toBeVisible()` sin dueño; cada uno que pueda pasar con otro elemento es un aserto débil. Confírmalo con una mutación que quite justo ese elemento. Mismo criterio para «la lista no cambia»: compara el contenido del contenedor (`[data-versions]`) antes y después, no solo las peticiones.

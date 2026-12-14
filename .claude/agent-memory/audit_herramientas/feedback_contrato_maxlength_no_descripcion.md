---
name: contrato-maxlength-no-descripcion
description: Para comprobar un límite en el contrato OpenAPI, buscar el maxLength en el esquema; buscar un número en la descripción pasa con cualquier texto que lo contenga
metadata:
  type: feedback
---

Una prueba que comprueba un límite en `app.openapi()` no debe aceptar un «40» en la descripción como prueba del máximo. Una descripción con ese número (o con «2040») pasa aunque el esquema no tenga el límite.

**Why:** la primera versión de `test_el_maximo_de_40_figura_en_las_dos_entradas_de_parte` aceptaba `maxLength: 40` o `"40"` en cualquier descripción del subárbol. Así una descripción que dijera «40» hacía pasar la prueba aunque el límite se hubiera quitado. Se corrigió al verificar que ambos campos (multipart y JSON) ya traen `anyOf[{type: string, maxLength: 40, minLength: 1}, {type: null}]`.

**How to apply:** en pruebas de contrato, resolver `$ref`, bajar a la rama `anyOf` y exigir la clave del esquema (`maxLength`, `enum`, `required`), no texto libre. Si la descripción también debe decir el límite, se prueba aparte con un texto exacto.

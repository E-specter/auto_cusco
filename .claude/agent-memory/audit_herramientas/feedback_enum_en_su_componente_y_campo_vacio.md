---
name: enum-en-su-componente-y-campo-vacio
description: Al probar el contrato, un valor de un enum compartido se busca en su componente (CodigoErrorCarga), no en el modelo; un campo de formulario vacio llega como "" y no como ausente
metadata:
  type: feedback
---

En el contrato de OpenAPI, un valor nuevo de un código compartido (por ejemplo `pagare_en_otra_parte`
en `CodigoErrorCarga`) no aparece dentro del modelo que lo usa (`PagareEnOtraParteRespuesta`): ahí
solo hay un `$ref`. La aserción tiene que leer el componente del enum. Si no, la prueba falla aunque
el contrato sea correcto (T-NUC-F7, fase 1).

**Why:** en la fase 1 de T-NUC-F7 una prueba buscaba el código dentro del modelo y fallaba sin que
el contrato estuviera mal. Lo vi al colectar y corregí la aserción.

**How to apply:** en pruebas de contrato, resolver el `$ref` del campo o leer el componente del enum
por su nombre. Y en pruebas de formulario multipart, `parte=` (campo vacío) llega como cadena vacía,
no como ausencia: una regla «vacía → 422» tiene que probarse con `""` además de con espacios, porque
el endpoint puede tratar `""` como ausente y responder 202.

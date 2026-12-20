---
name: eventos-de-teclear-antes-del-enter
description: En el editor, lo que se teclea tras `[@` emite sus propios eventos de expresión; contar la inserción desde el Enter, con la misma palabra en los dos casos
metadata:
  type: feedback
---

Al comparar cuántos eventos sale una inserción con `[@`, lo tecleado para buscar emite un evento por tecla antes de la inserción. Si la palabra de un caso es más larga que la del otro, el conteo difiere sin que la opción cambie nada.

**Why:** en T-HI-F22 r3, la prueba de la regla 50 tecleaba `telefono` en un caso y `saldo` en el otro: 11 contra 8 eventos, y el primer evento era de una tecla, no de la inserción. Con el botón no pasa, porque escribir en el buscador no toca la expresión.

**How to apply:** en `[@`, escuchar los eventos después de `escribirArroba` y antes del Enter, con la misma palabra en los dos casos. El primer evento tras el Enter es el de la inserción. No llames dos veces a un ajuste que añade un `window.addEventListener` (se duplican los oyentes): recarga la página (`irAlCaso`) entre casos.

Ver [[feedback_aserto_debil_selector_generico]] para aserciones que no prueban lo que dicen.

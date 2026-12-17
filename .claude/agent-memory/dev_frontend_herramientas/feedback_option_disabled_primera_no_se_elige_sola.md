---
name: option-disabled-primera-no-se-elige-sola
description: una opcion inicial disabled en un select no queda seleccionada por defecto; hay que marcarla selected a mano
metadata:
  type: feedback
---

Un `<select>` cuyo primer `<option>` es `disabled` arranca con la primera opción NO deshabilitada elegida, no con esa.

**Why:** en P-2 la opción «Elige una selección guardada» (`exigeGuardada`) tiene que verse elegida sin selección; por la regla de HTML, sin `option.selected = true` el navegador mostraría la primera selección guardada con el resumen vacío (no lo vi fallar: lo previne al escribirlo).

**How to apply:** al armar la lista, `nueva.selected = s.guardada === null` en el mismo sitio donde se pone `disabled`.

---
name: esquina-redondeada-inset
description: Al medir si un control queda sin tapar en sus esquinas, una píldora tiene la esquina fuera de la forma a 2 px; medir a inset + radio·(1 − √½) con el radio acotado a la mitad del lado
metadata:
  type: feedback
---

Comprobar `elementFromPoint` en las cuatro esquinas a un inset fijo (por ejemplo 2 px hacia dentro) falla en falso con controles redondeados: una píldora (`border-radius` grande) deja su esquina fuera de la forma, `elementFromPoint` devuelve el contenedor y la prueba da `false` aunque nada tape el control.

**Why:** en T-HI-F33, criterio 8 («a la vista, sin tapar»), la pieza del editor fallaba con 2 px en las esquinas. El punto de la diagonal de una esquina redondeada cae dentro de la forma si está a `inset + radio·(1 − √½)` de cada borde.

**How to apply:** lee los cuatro `border*Radius` con `getComputedStyle` del elemento visible, tómalos como `Math.min(Math.max(...radios), ancho·0.5, alto·0.5)` y mide cada esquina a `inset + radio·(1 − Math.SQRT1_2)`. Así una cabecera que tapa de verdad una esquina sigue fallando, y una píldora sana pasa. Comprueba que la mutación de la cabecera fija (o de quitar `scrollIntoView`) sigue matando la prueba.

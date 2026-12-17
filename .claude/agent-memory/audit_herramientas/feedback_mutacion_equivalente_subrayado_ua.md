---
name: mutacion-equivalente-subrayado-ua
description: quitar un text-decoration que el navegador ya pone por defecto en <a> no cambia el estilo calculado; la rotura real es text-decoration: none
metadata:
  type: feedback
---

Quitar `text-decoration: underline` de un enlace sobrevive a todas las pruebas, porque el `a` ya se subraya por su estilo de navegador y el estilo calculado no cambia. Es una mutación equivalente, no una prueba débil. La rotura observable es ponerle `text-decoration: none`.

**Why:** en T-HI-F30 la regla `.notice a:not(.btn)` declaraba `text-decoration: underline`, y no había ningún reset de enlaces que lo quitara. La mutación que quitaba esa línea dio 60/60. Con `text-decoration: none` en el mismo selector, fallan 20 pruebas (8 del criterio 1, 8 del 3 y 4 de MOWA del 6).

**How to apply:** antes de contar un sobreviviente como prueba débil, mira si el valor que quitas es el por defecto del navegador (subrayado de `a`, margen de un `p`, etc.). Si lo es, muta a un valor visible y dilo en la tabla como equivalente. Ver también [[feedback_barreras_en_cascada_cada_una_su_caso]].

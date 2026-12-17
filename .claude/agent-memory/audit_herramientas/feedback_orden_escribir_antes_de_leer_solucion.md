---
name: orden-escribir-antes-de-leer-solucion
description: En una fase 2 con criterios nuevos, escribir la prueba desde el criterio antes de abrir el diff del dev; si ya se leyó, decirlo en el informe
metadata:
  type: feedback
---

Escribe las pruebas de un criterio nuevo desde el texto del corte y de la regla, antes de correr `git diff` sobre el código del dev. Si ya leíste el diff, dilo en el informe y di qué pruebas quedaron condicionadas por él.

**Why:** en T-HI-F30 (fase 2) abrí el `git diff` de la solución al empezar, antes de escribir los criterios 11 y 12 y el 6. Un audit que mira la solución primero puede escribir la prueba para lo que el código hace y no para lo que el criterio pide. El coordinador lo pidió expresamente («primero escribe, antes de mirar la solución»).

**How to apply:** al empezar una fase 2, lee el corte, la regla y la interfaz; escribe; corre; solo después revisa el diff del dev. Si lo miras antes, anótalo en el informe como una limitación de la prueba, no lo escondas.

Ver también [[rol-audit]] (fase 1 antes de leer la solución).

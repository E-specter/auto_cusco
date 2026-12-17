---
name: mutacion-k-y-turno-en-bucle
description: Expresiones -k con espacios van en un solo argumento; el turno de mutación se pide en bucle y solo corre si tomar concede (T-WM-B16 fase 2)
metadata:
  type: feedback
---

Un `.split()` sobre una línea de pytest con `-k "a or b"` parte la expresión en varios argumentos: pytest responde rc=4 "no tests ran" y la mutación parece "sin muerte" cuando en realidad no corrió nada. Pasar `-k` y su expresión como elementos separados de la lista de argumentos.

Los ids cortos (`::test_criterio_01`) no sirven: pytest exige el nombre completo; usar `-k` o el nombre entero.

El turno de tipo `mutacion` o `pytest` se pide en bucle `tomar` con espera; el resto (`pytest ... ; soltar`) va en el mismo comando, así que sin turno no corre nada. Un `tomar` fallido deja el `&&` sin ejecutar y el `soltar` posterior no quita el turno ajeno (responde que no es suyo).

**Why:** en la fase 2 de T-WM-B16 tres mutaciones dieron rc=4 por el split y hubo que repetirlas con turno; el turno lo tomaban otros agentes cada pocos minutos.

**How to apply:** en mutaciones, listar cada prueba con su nombre completo o `-k` como argumento único; verificar que la línea "N passed/failed" no sea "no tests ran" antes de dar por muerta una mutación.

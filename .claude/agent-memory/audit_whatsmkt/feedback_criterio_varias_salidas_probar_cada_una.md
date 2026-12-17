---
name: criterio-varias-salidas-probar-cada-una
description: Un criterio con varias salidas (enlaces propios) se prueba por cada una; el aviso sale por su propia vía y un mutante del manejador de enlaces sobrevivió (T-WM-F14 fase 2)
metadata:
  type: feedback
---

Cuando un criterio dice «cada enlace», la prueba se parametriza por todos los enlaces (una lista), no solo por el del aviso.

**Why:** el criterio 8 («tras Seguir editando, recargar sigue preguntando») solo corría desde el aviso «Volver a la campaña», que sale por `montarAvisoVolver`. El mutante que quitaba la marca en el manejador de los demás enlaces (M6) sobrevivió 70 de 70. Al parametrizar por los seis enlaces propios, murió con 5 fallos.

**How to apply:** al escribir o revisar un criterio con lista de disparadores, mira qué código maneja cada uno (aquí, dos caminos distintos) y que haya una prueba por camino. Un mutante que sobrevive señala el camino sin cubrir.

Relacionada: [[feedback_volver_traversal_y_canal]].

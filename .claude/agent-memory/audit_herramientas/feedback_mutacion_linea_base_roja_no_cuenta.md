---
name: mutacion-linea-base-roja-no-cuenta
description: En un lote de mutación que cuenta solo los fallos nuevos frente a la línea base, un criterio ya rojo en el código del dev no puede matar ninguna mutación; hay que decirlo y rechazar el criterio, no leer la muerte por otra prueba como cobertura
metadata:
  type: feedback
---

El harness de mutación de T-HI-F22 (`mutar.mjs`) marca «MATADA» solo si aparecen fallos que no estaban en la línea base (las pruebas sobre el código del dev, sin mutar). El criterio 2 (el aviso vacío no mueve la línea ni la vista previa) ya fallaba en la base: la vista previa baja 12,94 px (un `--space-3` de rejilla). Por eso ninguna mutación del aviso puede contar por esa prueba, y M14 (alto de 1 línea en el aviso vacío) solo la mata la aserción de alto 0 de otra prueba.

**Why:** el conteo ocultaba un criterio rojo. Sin verlo, el informe habría dado el criterio por cubierto. El dev también dejó el margen negativo `:empty` creyendo que compensaba la separación; la medida muestra que no la cancela.

**How to apply:**
- Antes de lanzar un lote, correr la línea base y anotar qué criterios ya fallan. Si uno es clave para una mutación, el veredicto es «no cumple», no «cubierto por otra prueba».
- Leer la muerte de cada mutación: si la prueba que la mata es de otro criterio, decirlo en la tabla.
- Para medir un criterio rojo, comparar la página con y sin el nodo (ver [[como-hoy-quitar-el-elemento]]), no solo con el aviso vacío.

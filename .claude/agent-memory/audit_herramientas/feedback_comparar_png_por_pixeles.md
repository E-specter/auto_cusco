---
name: comparar-png-por-pixeles
description: Para decir si una captura cambió, comparar píxeles con el decodificador PNG que trae playwright-core (utilsBundle), no el sha de los bytes; el sha solo dice que son distintas
metadata:
  type: feedback
---

En T-HI-F22 (fase 4), dos capturas de 1280 px daban sha distinto frente a las de r1, pero las de 360 px eran idénticas en bytes. Con el sha no se puede decir si lo que se ve cambió. Con una comparación de píxeles salió: 5 y 13 píxeles distintos, diferencia máxima de 1 y 2 niveles de 255, todos en el borde superior de una píldora (ruido de rasterizado). El aviso y el resto de la escena eran iguales.

**Why:** el PNG cambia por detalles de codificación o de rasterizado que no se ven. Un sha distinto obliga a una decisión (retomar la captura) sin decir si el cambio se ve. La decisión que pide el corte («si altera lo que se ve, retomarla; si no, decirlo») necesita la medida.

**How to apply:**
- Decodificar con `PNG.sync.read` de `playwright-core/lib/utilsBundle.js` (está en el `node_modules` del frontend; `require` por ruta absoluta desde un script en Temp, no en el repo). Ver el archivo de comparación en `C:/Users/ASUS 2/AppData/Local/Temp/hif22/comparar-png.cjs` si sigue ahí.
- Reportar los píxeles distintos, la diferencia máxima y la caja donde caen. Si la caja cae en un borde y la diferencia es de uno o dos niveles, es ruido; si cubre una pieza entera o un texto, es un cambio.
- El pixelmatch no está exportado en ese bundle en esta versión: no contar con él.

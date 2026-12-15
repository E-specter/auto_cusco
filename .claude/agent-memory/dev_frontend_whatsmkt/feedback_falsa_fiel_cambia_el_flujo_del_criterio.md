---
name: falsa-fiel-cambia-el-flujo-del-criterio
description: Una API falsa que escribe lo que escribiría el backend cambia el flujo que la spec de aceptación daba por hecho (criterio 17 de T-WM-F5)
metadata:
  type: feedback
---

Cuando la falsa escribe de verdad la definición (columnas y versión) tras un `definicion_guardada`, la página relee la definición, la píldora ya cae en una columna conocida y «Guardar» guarda **sin resumen**. Un resumen con `reusadas` solo vuelve si el texto trae además otra variable nueva (en T-WM-F5, `Región`: reusadas 2, 3 y 4, columna nueva 5).

**Why:** la spec del audit (criterio 17) usa un guion con el resumen ya armado (`resumenReusada`) sobre una falsa que no escribe la definición; ahí la página sigue viendo la píldora como pendiente. Con la falsa fiel, el criterio tal como está redactado no se reproduce.

**How to apply:** al hacer fiel una falsa, buscar qué specs de aceptación dependían de que NO lo fuera, y decirlo en el informe en vez de forzar el flujo. Una variable de la cartera sin definición queda en el editor como píldora desconocida con su nombre en mayúsculas (`MONTO_CUOTA`, «no existe en este contexto»): sobrevive al 409 sin definición.

---
name: feedback_version_correlativa_por_fecha
description: En versionado de sábanas el número de versión es correlativo por fecha, no por parte; las pruebas toman el número que devuelve cada subida
metadata:
  type: feedback
---

El número de versión de una carga es correlativo por fecha de corte, sin importar la parte: si la parte Alfa sube primero y Beta después el mismo día, Beta es la v2. No fijar `1` ni `2` a mano en las aserciones de vigencia, listados ni eliminación.

**Why:** en T-NUC-F7 cuatro pruebas esperaban `{'Pg7 Beta': 1}` y el código daba `2`. El código cumplía `docs/versionado-sabanas.md` §4.6 (V-11); el error estaba en la prueba, que había supuesto un contador por parte.

**How to apply:** guardar lo que devuelve cada subida (`alfa = _subir(...)`) y comparar con `alfa["version"]`, como ya hace la prueba del criterio 8. Revisar en cada prueba de vigencia por parte que ningún número esté escrito a mano salvo que se haya insertado en la base a propósito.

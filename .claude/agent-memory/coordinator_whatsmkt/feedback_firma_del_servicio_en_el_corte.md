---
name: firma-del-servicio-en-el-corte
description: Un corte con servicio nuevo fija en su interfaz pública la firma completa del constructor, y los fixtures de prueba se validan contra el validador real
metadata:
  type: feedback
---

Si el corte crea un servicio que el audit tiene que montar con dobles, la interfaz pública lleva la firma completa del constructor, con cada parámetro y su valor por defecto, no solo el nombre de la clase.

**Why:** en T-WM-B11 el audit tuvo que suponer la firma de `GuardadoDeMensajeService` (su asunción A1), y el dev terminó ajustando la suya a la del audit. Además, 11 pruebas del audit fallaron por un fixture que el validador real de definiciones rechaza (`primeros` sobre una variable de fecha), y solo lo detectó el dev.

**How to apply:** al escribir `cortes/<ID>.md`, pon la firma del constructor. Al lanzar al audit, pídele que construya sus fixtures de definición pasándolos por el servicio real (`DefinicionesColumnasService`), no a mano.

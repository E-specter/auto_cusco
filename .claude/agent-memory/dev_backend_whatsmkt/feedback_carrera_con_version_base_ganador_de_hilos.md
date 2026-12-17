---
name: carrera-con-version-base-ganador-de-hilos
description: con version_base en agregar_version, una carrera de dos hilos sin candado ya no tiene ganador fijo; el doble en memoria necesita un Lock
metadata:
  type: feedback
---

Una prueba de carrera sin candado que antes aseguraba «A gana, B se pisa» deja de ser determinista cuando la escritura lleva `version_base`: gana el hilo que llegue primero a la escritura.

**Why:** en T-WM-B16 `test_sin_candado_...` fallo solo en la suite completa (pasaba aislada). El `RepositorioEnMemoria` compara y escribe en pasos separados, asi que ademas puede dejar pasar a los dos.

**How to apply:** afirmar «exactamente un ganador y un `DefinicionDesactualizada`» y envolver la escritura del doble en un `threading.Lock`. Correr el archivo varias veces y la suite completa antes de entregar una prueba con hilos.

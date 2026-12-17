---
name: lista-mutaciones-al-cerrar-fase
description: Al cerrar la fase 1 de un corte con mutacion, guardar la lista de mutaciones (M) y de la revision de postgres (P) en el corte o en memoria; en T-HI-B9 no quedo en ningun archivo y en fase 2 hubo que reconstruirla
metadata:
  type: feedback
---

La lista de mutaciones que escribe el audit en la fase 1 (M1..Mn sobre servicio y doble en memoria, y P1..Pn sobre el repositorio postgres) se guarda al cerrar la fase: en el archivo del corte (`## Mutacion`) o en el scratchpad con nombre propio, en el mismo turno en que se escribe. En T-HI-B9 solo quedaron los logs de las corridas de fase 1; la lista no se encontro en ningun archivo y en fase 2 tuvo que reconstruirse desde el criterio y el codigo, y el informe lo marca como reconstruida.

**Why:** la fase 2 consiste en correr esas mismas mutaciones contra el codigo del dev. Sin la lista, no hay forma de demostrar que se corrieron las que se prometieron, ni comparar la numeracion.

**How to apply:**
- Al terminar la fase 1, la tabla de mutaciones (id, cambio exacto, sobre que archivo) va al corte o a un archivo de memoria antes de devolver el informe.
- En fase 2, si la lista existe, se corre tal cual; si no, se dice en el informe que es nueva y se explica que se reconstruyo.
- Relacionado: [[feedback_mutacion_copia_y_alturas]], [[feedback_lote_mutacion_un_turno]].

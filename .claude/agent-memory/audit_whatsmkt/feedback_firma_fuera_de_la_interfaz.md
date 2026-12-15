---
name: firma-fuera-de-la-interfaz
description: Cuando la firma del constructor o de los metodos de un servicio nuevo no esta en la interfaz del corte, la prueba la supone en una sola funcion marcada (asuncion), todo lo demas por HTTP, y lo reporta; no la inventa dispersa (T-WM-B11 fase 1)
metadata:
  type: feedback
---

La interfaz de T-WM-B11 nombra `GuardadoDeMensajeService` con `resumen(...)` y `guardar(...)`, pero no los argumentos ni los colaboradores del constructor. Para no inventarlos en cada prueba:

- Un solo punto de montaje (`montar`) con la firma supuesta, documentada como ASUNCION A1 en el docstring y en el informe.
- Las pruebas de comportamiento van por HTTP (rutas, cuerpos y codigos que sí estan en la interfaz), de modo que solo `montar` depende de la firma.
- El import del modulo nuevo va dentro de la funcion (no a nivel de modulo), para que la recoleccion de la fase 1 no falle antes de que el dev entregue.
- Los codigos de error se comparan como texto del cuerpo (`"definicion_desactualizada"`), no como miembros de un enum nuevo.

**Why:** en la fase 1 el dev trabaja en el mismo worktree y la firma real aun no existe. Una firma inventada que luego no coincide obliga a reescribir todo; una sola funcion marcada se cambia en un minuto en la fase 2.

**How to apply:** al escribir pruebas de un corte cuya interfaz nombra clases sin firma completa, listar la asuncion en el informe como ambiguedad, pedir al coordinator que la confirme, y no tocar ese punto desde las pruebas de comportamiento.

Ver tambien [[feedback_carrera_con_puerta_y_llegadas]].

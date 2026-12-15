---
name: validacion-del-motor-trae-origen-usuario
description: el evento del editor tras la validación de 500 ms sigue con origen 'usuario'; para saber si hubo edición hay que comparar la expresión con la anterior
metadata:
  type: feedback
---

En `EditorTexto`, `s.origen` pasa a `'usuario'` en cada edición y solo vuelve a `'externo'` con `fijarExpresion`. La validación que llega 500 ms después emite el mismo evento, con la misma expresión y `origen: 'usuario'`.

**Why:** el hallazgo H1 del audit de T-WM-F5: `alEvento` vaciaba `refusados` (y el aviso de macros) con esa validación, y un guardado rechazado dentro de la ventana perdía su resumen de errores.

**How to apply:** en la página, `origen === 'usuario'` no basta para decir «el usuario editó»: añadir `!iguales(controlador.expresion(), anterior)` (`iguales` está en `lib/textos-guardados.ts`). La prueba que lo reproduce espera la respuesta de `/texto-enriquecido/validacion` tras el rechazo y comprueba que el resumen sigue (con el arreglo quitado, falla porque el resumen queda oculto).

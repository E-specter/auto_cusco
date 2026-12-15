---
name: feedback-guion-con-fallback-a-la-falsa
description: Para forzar 409, soloDefinicion, definicion_invalida o un error de red sin tocar la API falsa del dev, registrar un manejador de guion después de la falsa que responde en orden y cae a la falsa con route.fallback(); cuenta las llamadas
metadata:
  type: feedback
---

Cuando un criterio pide una respuesta que la API falsa del módulo todavía no sabe dar, no se espera a que el dev la agregue ni se reescribe la falsa: se registra un manejador de guion (`e2e/api-falsa-<modulo>-<tema>-aceptacion.ts`) **después** de `montar…` de la falsa. Playwright responde primero el último manejador registrado, así que:

- el guion responde las peticiones que el criterio fuerza (estado y cuerpo, `aborta` para la red, `pausa` con una compuerta, `alResponder` para cambiar el servidor antes de contestar);
- cada guion se consume una vez y en orden; sin `estado` ni `aborta`, el guion hace `route.fallback()` y la falsa del dev responde el caso normal;
- el manejador cuenta cada petición (cuerpo de resumen; ruta y cuerpo de guardado) en un objeto que se lee en vivo, así «no se escribe nada» se prueba con un conteo de cero, no con una espera.

**Why:** la prueba de aceptación depende de la falsa por su interfaz, pero a la fase 1 la falsa no tiene los endpoints ni sus guiones. Esperar al dev bloquea la escritura; inventarle la forma a la falsa la desalinea con el dev. Con el guion, la forma de cada respuesta sale del contrato y el caso normal sigue siendo el del dev. T-WM-F5 fase 1.

**How to apply:**
- registrar el guion después de la falsa, y llamar `route.fallback()` para todo lo que no sea del criterio (las demás rutas siguen su cadena);
- en el informe, decir qué casos fuerza el guion y que el caso normal lo responde la falsa del dev, para que el dev sepa qué debe servir;
- cuando la falsa tenga los guiones, retirar el módulo y pasar la prueba a sus mandos (la lección cierra con el informe de la fase 2).
- Una compuerta (`compuerta()`) para mirar un estado transitorio (botón ocupado, `aria-busy`) mientras la respuesta espera; soltarla con `abrir()` después de comprobarlo.

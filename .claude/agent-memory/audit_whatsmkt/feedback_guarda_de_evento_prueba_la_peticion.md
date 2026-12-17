---
name: guarda-de-evento-prueba-la-peticion
description: Una guarda en un manejador de evento (no enviar si el valor es inválido) la mata solo el e2e que mira la petición que sale; Vitest sobre el estado la deja viva (W-1 F5, T-WM-W1 fase 2)
metadata:
  type: feedback
---

En W-1, el mutante que quita el `if (!valido) return` de `alCambiar` sobrevivió a los 73 tests de Vitest (el estado y los textos seguían bien) y lo mató solo el criterio 18 de Playwright, al mirar que ninguna petición sale con el número inválido.

**Why:** el manejador deja el estado correcto aunque lance la petición de más; un test sobre el estado o sobre el texto no ve la llamada de red.

**How to apply:** para toda guarda que impide enviar o guardar algo, la prueba cuenta las peticiones que salen (`page.on('request')` o `postDataJSON`) y no solo el estado. Si Vitest no la mata, no concluir que está cubierta hasta que una prueba de red la mate.

Relacionado: [[feedback_firma_fuera_de_la_interfaz]], [[feedback_contar_emisiones_por_origen]].

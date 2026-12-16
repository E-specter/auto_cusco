---
name: tohavetext-ya-coincide-sondear-conteo
description: Un toHaveText que ya coincide no espera al repintado que llega después (vista previa con debounce y red): para contar llamadas tras una edición, sondear el conteo con expect.poll
metadata:
  type: feedback
---

En T-HI-F22 (fase 4), la prueba «se llama en cada pintado del contador» leía `llamadasMedirLargoPrueba` después de un `toHaveText` que ya coincidía con el texto anterior. Ese `toHaveText` pasaba al instante; el contador se repinta solo cuando llega la vista previa (debounce y respuesta de red), así que la lectura caía antes del repintado. El dev vio el mismo número antes y después de la segunda edición.

**Why:** una aserción de texto que ya se cumple no espera nada. El efecto que se quiere medir (una llamada del gancho) ocurre en otro momento, y la cuenta se lee en el instante equivocado. La prueba no fallaba: era una aserción sin fuerza.

**How to apply:**
- Antes de leer un conteo de llamadas tras una acción, preguntar qué espera la prueba: si el texto ya coincide, no espera el repintado.
- Usar `await expect.poll(() => conteo(page), { message: '...' }).toBeGreaterThan(antes)`. El mensaje va como opción, no como segundo argumento (con cadena, la firma no lo acepta).
- Confirmarlo con la mutación que deja de llamar en cada pintado (M30 de T-HI-F22): debe matar la prueba.
- Relacionado: [[feedback_ausencia_espera_la_respuesta]] (esperar la respuesta antes de afirmar) y [[feedback_prueba_abrir_para_conteo]].

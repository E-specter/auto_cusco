---
name: retener-red-para-misma-tecla
description: Una prueba de «el conteo cambia en la misma tecla» retiene la vista previa y la validación con page.route; sin eso, la respuesta de la red repinta y la prueba pasa por la vía equivocada
metadata:
  type: feedback
---

Para probar que un contador (o cualquier repintado) cambia en la misma tecla, retén antes las peticiones que también lo pueden repintar (vista previa y validación) con `page.route`, y comprueba que la retención está activa (`pausadas(...) > 0`) antes de dar la prueba por buena.

**Why:** en T-HI-F22 (retoques r1), `medirLargo` debía repintar el contador al escribir, sin esperar la vista previa. Una prueba que espera el repintado con `toHaveText` pasa igual cuando llega la respuesta de la red, así que no distingue la vía inmediata de la lenta. Además, `expect.poll` sobre el conteo de llamadas sube también con respuestas de la red, salvo que estén retenidas.

**How to apply:**
- Registra la retención después de `montarApi` (ver [[feedback_e2e_page_route_tras_montarapi]]) para las rutas `**/api/texto-enriquecido/previsualizacion*` y `.../validacion*`. El handler guarda la `route` y no la responde.
- Para soltarla, `route.fallback()` pasa la petición a `montarApi`; envuélvelo en `.catch` porque una petición que la página canceló ya no se puede seguir.
- Usa `pressSequentially` para las teclas y un tiempo de espera corto y con nombre (`ESPERA_MISMA_TECLA_MS`). Con la red retenida, un conteo que no se repinta falla a esa espera, no a los 30 s.
- Al final, suelta las peticiones y comprueba que el anuncio no se repite con la respuesta (la respuesta repinta, pero no anuncia).
- Ver también [[feedback_tohavetext_ya_coincide_sondear_conteo]]: un `toHaveText` ya cumplido no espera el repintado.

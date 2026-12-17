---
name: feedback_anuncios_region_viva_por_texto
description: Cómo probar que un cambio de estado se anuncia una vez y que el primer pintado, repintar o cambiar de idioma no anuncian (región role=status)
metadata:
  type: feedback
---

Un anuncio es un cambio de texto no vacío de la región viva, no cada mutación del DOM. Se cuenta con un MutationObserver que guarda el último texto visto y empuja solo si cambia y no está vacío. En el navegador, el observador va en `addInitScript`, para que el primer pintado no se pierda.

**Why:** en P-2 (criterio 4 de «Antes de crear») el corte pide que el primer pintado, repintar con lo mismo y cambiar de idioma no anuncien. Un observador que cuenta cada mutación da falsos positivos al reescribir el mismo texto, y uno que empieza después del primer pintado no ve el primer anuncio.

**How to apply:**
- Repintar con lo mismo se prueba además con `innerHTML` igual antes y después (criterio 5 pide que el DOM no cambie). El texto de la región solo no basta.
- Cambiar de idioma y repintar también cuenta: el corte dice que no anuncia, así que una región que se reescribe en el nuevo idioma falla a propósito.
- Un criterio que dice «X o Y» (p. ej. «Supervisores: Listo» o «Todo listo para crear» al quedar todo listo): la prueba acepta una de las dos pero exige una sola vez, y la duda va al informe del coordinator.
- Los anuncios se leen con `expect.poll` después de una acción; el repintado por clic de DOM se lee directo después, porque la microtarea ya corrió.
- Ver también [[feedback_cambio_idioma_click_dom_conserva_foco]] para repintar sin mover el foco.

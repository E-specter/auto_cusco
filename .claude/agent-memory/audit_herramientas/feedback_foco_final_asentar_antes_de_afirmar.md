---
name: foco-final-asentar-antes-de-afirmar
description: Para el foco final de un «Ir al problema» en el editor: toBeFocused, una pausa mayor que el retardo de 500 ms del editor, y otro toBeFocused; así un foco de paso que cae al repintar no pasa
metadata:
  type: feedback
---

El editor valida y previsualiza con 500 ms de espera y repinta sus piezas. Un foco que llega al pulsar «Ir al problema» puede caer a `body` en ese repintado (ver [[project_repintar_panel_pierde_el_foco]]). Un `toBeFocused` con reintentos da por bueno el primer instante.

**Why:** T-HI-F33, fase 1 (2026-12-22). El criterio pide el foco final y no un foco de paso. La página no expone una señal de «editor estable», así que el spec espera la validación en el mismo flujo y deja asentar.

**How to apply:**
- `focoFinal(page, destino)`: `toBeFocused`, `waitForTimeout(PAUSA_ASENTAR_MS)` con PAUSA mayor que 500 ms, y `toBeFocused` otra vez. Documentar en el helper por qué hay pausa, porque la pausa es una espera fija.
- Para «dentro del editor» el mismo patrón con `expect.poll` de `el.contains(document.activeElement)`.
- En la fase 2, la mutación que quita el foco en el repintado debe matar la prueba: si no la mata, la pausa es demasiado corta o el foco no se mide en el momento correcto.
- Al reportar, decir que la espera es fija y por qué, y que la página no ofrece señal de estable.

Relacionado: [[feedback_espera_con_reintento_tapa_la_mutacion]], [[feedback_foco_en_contenedor_acepta_boton]].

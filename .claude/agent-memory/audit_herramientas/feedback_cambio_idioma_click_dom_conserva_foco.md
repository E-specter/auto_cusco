---
name: cambio-idioma-click-dom-conserva-foco
description: Para probar el foco al cambiar de idioma, disparar el botón [data-lang] con click() por DOM; un clic del ratón mueve el foco al botón antes del languagechange
metadata:
  type: feedback
---

Para probar que el foco se queda en el panel cuando cambia el idioma, el cambio se hace con
`page.evaluate(() => document.querySelector('[data-lang="en"]').click())` y no con `locator.click()`.
El clic de Playwright (y el del ratón) enfoca el botón antes de que llegue el `languagechange`, así
que el foco que se mide ya no es el del panel.

**Why:** en T-HI-F30 (fase 1, 2026-12-16) la prueba del criterio 7 necesitaba el foco dentro del panel
cuando el Shell llama a `setLanguage`. `click()` por DOM ejecuta el mismo manejador del Shell
(`setLanguage` → `languagechange`) sin mover el foco.

**How to apply:**
- Afirmar también `html[lang]` tras el cambio, para saber que `setLanguage` corrió.
- Para el criterio «el foco no se mueve» con el foco en un control de la cabecera, el mismo truco sirve:
  enfocar el control con `.focus()` y disparar el cambio por DOM.
- Para identificar un control que no debe repintarse, marcarlo con `setAttribute('data-marca', …)`
  (no asignar propiedades del parámetro: lo marca `no-param-reassign`).
- Para el control que sí se repinta, identificarlo por nombre en el idioma nuevo, por lugar entre los
  de su tipo (`nth`) y por su valor, no solo por «no cayó a body».

Relacionado: [[feedback_selector_etiqueta_por_idioma]], [[feedback_control_que_cambia_de_nombre]].

---
name: referencia-helpers-e2e-mowa-mes
description: Dónde están los helpers de arranque y de axe para las specs de la configuración de MOWA MES, y qué no se exporta
metadata:
  type: reference
---

- Arranque de la configuración con toda su API falsa: `montarConfiguracion(page, api)` en `frontend/e2e/api-falsa-speech-v2.ts`. Llama por dentro a `montarApiMowaMes` (de `api-falsa-mowa-mes.ts`) y a `montarApiSpeechV2`. Devuelve `{ v2, motor }`.
- Estado base de la API de MOWA MES: `apiMowaMes()` en `frontend/e2e/api-falsa-mowa-mes.ts`. Su `configuracion` trae `whatsapp_contacto: '900000999'` y límite 2 500 000.
- El helper de axe (`sinViolaciones` con `REGLAS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']`) es local en `frontend/e2e/accesibilidad.spec.ts`: **no se exporta**. Se copia en el spec propio (son unas 10 líneas), no se importa.
- La preferencia de tema e idioma se fija con `page.addInitScript` escribiendo `app:appearance` en localStorage (`{ theme, language }`), antes de `goto`.
- Los segmentos del speech se cuentan con `#mm-speech-v2 [data-segmento-botones] button` (seis en la fixture); es el ancla que no depende del idioma.
- El menú de secciones se localiza con `getByRole('navigation', { name: 'Secciones' })`; sus enlaces de herramientas están en `frontend/src/lib/navegacion.ts`.
- La config de Playwright (`frontend/playwright.config.ts`) arranca un `preview` propio; con `PLAYWRIGHT_PUERTO` cambia el puerto.

Verificar antes de usar: estos nombres son de la rama `mm-f14-f16` (base `main` cf40dfb). Si un helper cambia de nombre, buscarlo con grep.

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
- Cómo se llega a la configuración (rama `mm-b19`, T-MM-F20; en `mm-f14-f16` ya estaban): el encabezado es `Configuración de MOWA MES`; los paneles son `section.panel` con `aria-labelledby`, así que `getByRole('region', { name: 'Speech por segmento', exact: true })` los localiza. El selector de versiones es `#mm-version`; el editor, `#mm-speech-v2`.
- Idioma y tema son los botones de la barra: `button[data-lang="en"]` y `[data-theme-choice]`. La app escribe `html[data-theme]`.
- Campaña: `Campaña de MOWA MES` (h1), `getByLabel('Selección guardada')`, `getByLabel('WhatsApp de la campaña', { exact: true })`, botón `Crear campaña`. Un preview es `POST /mowa-mes/campanas/previsualizacion` y la creación es `POST /mowa-mes/campanas`; ambos quedan en `api.pedidos`.
- El número compartido de T-MM-B19 es `api.contacto = { whatsapp }` en `apiMowaMes()`, servido en `GET /contacto`; ya no es `configuracion.whatsapp_contacto`.

Verificar antes de usar: estos nombres son de la rama `mm-f14-f16` (base `main` cf40dfb). Si un helper cambia de nombre, buscarlo con grep.

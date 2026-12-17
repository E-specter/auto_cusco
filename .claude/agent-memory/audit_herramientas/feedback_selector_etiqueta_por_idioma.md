---
name: selector-etiqueta-por-idioma
description: En specs que cambian el idioma, la etiqueta de un control cambia con él; el getByLabel en español falla en la pasada en inglés, con timeout de 30 s
metadata:
  type: feedback
---

Una prueba en inglés que reutiliza un helper de la pasada en español no puede llamar al control por su etiqueta en español. En T-NUC-F6 el selector «Selección guardada» pasó a «Saved selection» con la UI en inglés, y `getByLabel('Selección guardada').selectOption(...)` esperó 30 s y falló por timeout, no por el código.

El título de la pantalla también cambia con el idioma: en T-HI-F28 `getByRole('heading', { name: 'Datos de contacto' })` no aparecía en la pasada en inglés («Contact details»), y la prueba caía en el `toBeVisible` de la carga, no en la aserción que la motivaba. Tomar el título también de un mapa por idioma.

**Why:** en la fase 3 de T-NUC-F6 la prueba de la muestra de MOWA MES en inglés falló por esto; el error parecía de la muestra y no lo era.

**How to apply:** en un helper que abre una pantalla con idioma variable, toma la etiqueta de un mapa por idioma (`{ es: 'Selección guardada', en: 'Saved selection' }`) o de las claves i18n del propio spec. Antes de culpar a la pantalla por un timeout de `selectOption` o de `click`, compara la etiqueta del control con el idioma de la prueba (`error-context.md` del fallo).

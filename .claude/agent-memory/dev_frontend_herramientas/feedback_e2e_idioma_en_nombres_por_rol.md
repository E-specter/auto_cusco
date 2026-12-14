---
name: e2e-idioma-en-nombres-por-rol
description: En una spec e2e, tras cambiar a inglés los botones y regiones por nombre ya no existen en español; usar [data-*] o clases para lo que cambia de idioma
metadata:
  type: feedback
---

Después de pulsar «EN» (o con `language: 'en'` en `app:appearance`), `getByRole('region', { name: 'Resumen de la versión' })`, `getByRole('button', { name: 'Subir sábana' })` y `Ver esta versión` dejan de encontrarse: los nombres pasan a «Version summary», «Upload sheet», «View this version».

**Why:** en T-NUC-F4 mi spec y la del audit (`cargas-cabeceras.spec.ts`, prueba 19) fallaron por esto, con timeout de 30 s y no con un mensaje claro.

**How to apply:** en pruebas que cambian de idioma, ubicar con `[data-summary]`, `.version__pick` (por posición) u otro `data-*`; o fijar el idioma en `app:appearance` y nombrar los botones en ese idioma (ver `BOTONES` en `e2e/api-falsa-cabeceras.ts`). Tampoco se puede cambiar de idioma con un diálogo modal abierto: el selector queda inerte.

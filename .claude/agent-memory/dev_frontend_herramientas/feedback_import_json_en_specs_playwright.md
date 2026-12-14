---
name: import-json-en-specs-playwright
description: Un archivo de e2e que hace `import es from '../src/i18n/es.json'` sin atributo no carga en Playwright; falla toda la corrida con "needs an import attribute of type json"
metadata:
  type: feedback
---

Playwright carga los specs como ESM de Node: un `import x from '…json'` sin `with { type: 'json' }` revienta al cargar y la corrida entera no corre ninguna prueba (salida: `TypeError: Module … needs an import attribute of "type: json"`).

**Why:** `e2e/api-falsa-partes-aceptacion.ts` (del audit, T-NUC-F8) importa `es.json` y `en.json` así; ningún otro archivo de `e2e/` lee los catálogos de textos.

**How to apply:** en `e2e/` no importes los JSON de i18n sin el atributo (o usa `readFileSync` + `JSON.parse`). Si un archivo del audit lo hace, no lo arregles tú: dilo en el informe.

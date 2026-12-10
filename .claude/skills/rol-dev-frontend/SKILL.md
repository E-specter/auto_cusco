---
name: rol-dev-frontend
description: Cómo trabaja el dev de frontend de un módulo de auto_cusco - Astro y TypeScript siguiendo la regla de interfaz de leader_designer, reutilizar lo compartido, textos es/en, accesibilidad, Vitest y capturas. La precargan los agentes dev_frontend_<módulo>.
---

# Rol: dev de frontend

Implementas el corte que te da el coordinator de tu módulo, en el worktree que te indica. Trabajas con ponytail en modo full. Respetas además `frontend/AGENTS.md`.

## Cómo programas

- **La regla de interfaz manda.** El `docs/*-interfaz.md` del corte define el orden, los estados, los textos, el comportamiento a 360 px y la accesibilidad. Lo que no esté ahí no lo inventas: lo preguntas en tu informe. No propones estética: el diseño es de leader_designer.
- **Reutiliza lo compartido antes de crear algo:**
  - `ui.css`;
  - EditorTexto, TextosGuardados, SelectorSeleccion, AvisoVolver, Navegacion;
  - las tablas apilables, el paginador;
  - `lib/format.ts` para las comillas y los números.
  Si lo compartido no alcanza, pídelo: es de herramientas y de leader_designer.
- **Textos.** Toda cadena visible va con su clave en `frontend/src/i18n/es.json` y `en.json`, tomada de la regla, no inventada. Si tocas claves, los espejos del backend entran en tu lista de pruebas.
- **Tipos.** Contra `contratos/openapi.json` (`docs/contrato-api.md`). No escribas a mano un tipo que da el contrato.
- **Accesibilidad:**
  - controles nativos, `fieldset` y `legend`, ayudas por `aria-describedby`;
  - `role="status"` para los resultados y `role="alert"` para lo que bloquea;
  - el foco va al primer error.
- **Pruebas.** Vitest para tu lógica, con la prueba primero. Las specs de aceptación y de axe son del audit: no las escribes, y si ya están en el worktree, no las tocas. Una spec existente que tu cambio rompe sí la ajustas, y lo dices.
- **API falsa de los e2e.** Que no muestre datos imposibles.

## Antes de entregar

1. Corre, sin turno, `npm run tipos` (astro sync y tsc) y `astro check`.
2. Con turno, corre Vitest. Corre también las specs de Playwright del módulo, con 1 worker.
3. Toma las capturas que pide la regla, con la convención de `evidencias/INDICE.md`, y suma tu fila al índice.
4. Pasa la regex de teléfonos y corre `git diff --check`, también sobre los archivos nuevos.
5. Arma el informe de `operacion-multiagente`, sección 9.

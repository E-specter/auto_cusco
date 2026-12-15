# T-NUC-B3 — Pulido de Cargas: el botón «Campos adicionales» (lleva T-NUC-P2)

Corte del núcleo que lleva coordinator_herramientas. Solo frontend.

## Objetivo

- **T-NUC-B3:** el botón «Campos adicionales» de `/cargas` (el del listón y el suplente de la consola vacía) sale en el idioma de la interfaz y se repinta al cambiarlo.
- **T-NUC-P2:** a 360 px, ese botón deja de quedar pegado al chip de la fecha: el espacio entre el listón y los botones lo da el listón, con `--space-4`.

- **Regla de interfaz:** la de leader_designer por mensaje (2026-12-14), copiada abajo en los criterios. No cambia `docs/cargas-interfaz.md`.
- **Complejidad:** baja.
- **Base:** `main` (`6fd1c51`), rama `fix-nuc-b3`, worktree `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_nucb3`.

## Interfaz pública

- **Página:** `/cargas`.
- **Botones:** el del listón, `.ruler__adicionales` (dentro de `.ruler__rail`, con `data-open-adicionales`), y el suplente de la consola vacía, `[data-stand-in-adicionales]` (dentro de `[data-stand-in]`). El texto de los dos va en su `[data-adicionales-n]`.
- **Conteo:** sale de la API de campos adicionales que ya usa la página (la de la API falsa de los e2e). No cambia el contrato.
- **Claves i18n (ya existen en es y en; no hay nuevas):**
  - `camposAdicionales.gestion.titulo`: «Campos adicionales» / "Additional fields";
  - `camposAdicionales.gestion.abrir`, con `{n}`: «Campos adicionales ({n})» / "Additional fields ({n})".
- **Listón:** `.ruler__rail`, `.ruler__track`, `.ruler__action` (el botón «Subir sábana»), en `frontend/src/styles/console.css`. El corte de ancho es el que ya existe: `max-width: 63.99rem`.

## Criterios de aceptación

### El texto del botón (T-NUC-B3)

1. Mientras no se sabe el conteo, los dos botones dicen `camposAdicionales.gestion.titulo`, sin número ni «(0)».
2. Si la API de campos falla, siguen diciendo `camposAdicionales.gestion.titulo`, sin número.
3. Con el conteo, dicen `camposAdicionales.gestion.abrir` con `{n}`; con 0 campos de verdad, «(0)».
4. Con la interfaz en en, los dos botones dicen "Additional fields (n)" con el conteo, y "Additional fields" sin él.
5. Al pasar de es a en y volver a es, los dos botones cambian de idioma, con conteo y sin conteo.
6. El HTML de `cargas.astro` no lleva el texto fijo «Campos adicionales (0)»: cada `[data-adicionales-n]` va con `data-i18n`, como el resto de la página.
7. `es.json` y `en.json` no cambian.

### El espacio (T-NUC-P2), con un solo token: `--space-4`

`--space-4` vale `1.309rem` (unos 21 px; `tokens.css`). La regla de leader_designer dice «16px» por ese token: manda el token, y los «16» de abajo se leen como `--space-4`. Va como duda para leader_designer en el informe del corte.

8. En todos los anchos, el espacio lo da el listón: `.ruler__rail` lleva `gap: var(--space-4)` y `padding-inline-end: var(--space-4)`; `.ruler__action` y `.ruler__adicionales` no llevan `margin-inline`.
9. Desde 64rem (por ejemplo a 1280) las posiciones no cambian frente a `main`: fechas, `--space-4`, «Campos adicionales», `--space-4`, «Subir sábana», `--space-4` hasta el borde.
10. Bajo 64rem, `.ruler__rail` suma `padding-block-end: var(--space-4)`; los dos botones no llevan `margin-block-end`; `.ruler__track` sigue con `padding-block-end: 0`.
11. A 360, del borde inferior del chip de la fecha al borde superior de «Campos adicionales» hay `--space-4`; de «Campos adicionales» a «Subir sábana», lo mismo; y bajo el último botón, lo mismo.
12. Los botones tienen su ancho natural, alineados al final (`justify-content: flex-end`): cuando caben, en una sola fila; a 360 no caben, y «Campos adicionales» va arriba y «Subir sábana» abajo, con el mismo borde derecho. No van a lo ancho.
13. axe sin violaciones en `/cargas` a 360.

## Capas

- `tsc --noEmit` y `astro check` (sin turno).
- Vitest, con turno.
- Playwright, con turno, 1 worker y su propio `PLAYWRIGHT_PUERTO`: las specs de `/cargas` (`consola-cargas`, `cargas-*`, `gestion-campos-adicionales`), `accesibilidad`, `interfaz-360` y las de aceptación del audit.
- Espejos i18n del backend: solo si se toca `es.json` o `en.json` (no debería).
- No aplican: backend, contrato, `@postgres`, `-ConBase`.

## Capturas (ronda r1)

En `C:/Users/ASUS 2/Documents/projects/auto_cusco/evidencias/herramientas/T-NUC-B3/r1/`, tema claro, con la API falsa:

- `/cargas` con fechas, a 360 en es y en en;
- `/cargas` con fechas, a 1280 en en;
- la consola vacía, a 360 en en, con el botón suplente.

## Fuera del corte

- Cambiar `docs/cargas-interfaz.md` o los textos.
- Otros botones o pantallas que usen `GestionCamposAdicionales`.

## Cierre

- **Qué entró:**
  - en los dos `[data-adicionales-n]` de `cargas.astro` va `data-i18n="camposAdicionales.gestion.titulo"`;
  - `contar()` pinta `abrir` solo con el conteo conocido (`s.conocido`, que se activa tras la primera lectura correcta). La gestión ya no escucha `languagechange` por su cuenta: expone `repintar()` en `ControladorGestion`, y el listener de `cargas.astro` lo llama después de `applyTranslations()`. Quien monte la gestión en otra página tiene que hacer lo mismo;
  - en `.ruler__rail` van `gap` y `padding-inline-end` con `--space-4`, y bajo 64rem, `padding-block-end`; los botones ya no llevan márgenes;
  - `gestion-campos-adicionales.spec.ts` se ajusta: con la API caída, el botón dice «Campos adicionales».
- **Audit (audit_herramientas):** aprobó los criterios 1 a 13 tras una vuelta del dev. En la primera corrida falló el criterio 5: al cambiar de idioma, `applyTranslations()` pisaba el conteo. Las mutaciones M1 a M9 y M3/M3b murieron todas. Spec: `frontend/e2e/cargas-campos-adicionales-boton-aceptacion.spec.ts`, 33 pruebas.
- **Los 16px:** la regla hablaba de «16px», pero `--space-4` vale 1.309rem, unos 21px. leader_designer confirmó que la regla es el token: pedía tres espacios iguales, y «16px» fue un error suyo.
- **Diseño:** las capturas de r1 están en `evidencias/herramientas/T-NUC-B3/r1/`. leader_designer las aprobó sin retoques. Los estados sin conteo y el cambio de idioma en vivo no salen en las capturas; los cubren las pruebas del audit.
- **Verificación final (leader_architec):**
  - `tsc` y `astro check`: 0 errores;
  - Vitest: 1865 de 1865;
  - Playwright completo: 2224 de 2224 (22,6 min, 1 worker).
- **OK del dueño:** 2026-12-14, sobre `auto_cusco_revision` y con túnel. Sus palabras: «Listo, ya lo revisé, commitéalo y abre el PR».

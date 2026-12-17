# T-HI-F30 — El enlace dentro de un aviso, el foco al cambiar de idioma y el verde de acción

Corte de frontend del módulo herramientas, en la entrega de integración (2026-12-16).

- **Reglas:** `interfaz-comun.md` §3.4, «Un enlace dentro de un aviso» y «El verde de acción como texto», con sus pruebas. El foco no tiene una regla propia: es el mismo error que T-HI-F24 corrigió en `repintarPiezas()`.
- **Complejidad:** normal. Sin contrato, sin migración y sin claves nuevas.
- **Base:** rama `hi-f30`, desde `entrega-integracion` `560b84c`, adelantada a `5ad4958` (con CO-1), en `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-f30`.

## Qué cambia

- **`styles/ui.css`:** `.notice a:not(.btn) { color: inherit; text-decoration: underline; }`, una sola vez, junto a `.notice`. Sale la regla de `styles/mowa-mes.css` para `[data-sin-whatsapp-texto] a` y `[data-falta-whatsapp-texto] a`.
- **`scripts/editor-texto.ts`:** `alCambiarIdioma` rehace el panel de la pieza abierta y el foco que estaba dentro cae a `body`. Se devuelve al control equivalente, con lo que ya hace `repintarPiezas()`.
  - `repintarPiezas()` busca el control por su nombre accesible. Al cambiar de idioma, ese nombre cambia: aquí el control se reconoce por su posición en el panel, que es la misma.
- **`styles/tokens.css` y `styles/columnas.css`:** el verde de acción cumple AA desde el token, solo en claro, con el valor de §3.4. Sale la mezcla que CO-1 puso en las filas de Columnas.

## Criterios de aceptación

**El enlace**

1. Un `<a>` dentro de un `.notice` de cada tono (info, advertencia, error y éxito) tiene el mismo color que el texto del aviso y va subrayado, en claro y en oscuro.
2. Ese enlace tiene al menos 4.5:1 sobre el fondo del aviso, en los cuatro tonos y los dos temas. Si uno no llega, se informa el valor medido y no se cambia ningún color: lo decide leader_designer.
3. Al pasar el puntero, el enlace conserva el color del aviso y el subrayado se separa, como los demás enlaces. Con el teclado, el foco se ve como siempre.
4. Un `.btn` dentro de un aviso se ve igual que fuera: mismo color, fondo y subrayado. Se comprueba también con «Volver a…» de `AvisoVolver`.
5. Un enlace fuera de un aviso no cambia.
6. Los dos avisos de la configuración de MOWA MES se ven como antes, sin la regla de `mowa-mes.css` (`mowa-mes-contacto-aceptacion.spec.ts` sigue en verde). Su enlace tiene el color del aviso y va subrayado.

**El foco**

7. Con el panel de una pieza abierto y el foco en uno de sus controles, al cambiar de idioma (el evento `languagechange`) el foco queda en el mismo control, con su nombre en el idioma nuevo. Vale para un botón, una lista y un campo de texto, y también cuando hay varios controles del mismo tipo.
8. Si el foco está fuera del panel (en el selector de idioma, en otro control de la página), no se mueve.
9. Sin panel abierto, cambiar de idioma no abre ninguno, ni mueve un foco que está fuera del editor.
10. `repintarPiezas()` sigue como está: las pruebas de T-HI-F22 y T-HI-F24 siguen en verde.

**El verde de acción**

11. `--color-accent-text` tiene al menos 4.5:1 sobre `--color-bg` y sobre `--color-surface`, en claro y en oscuro, medido en el navegador. En oscuro su valor no cambia.
12. «Agregar contenido» tiene al menos 4.5:1 sobre su fila en reposo, con el puntero en la fila, con el puntero en el botón y con la fila abierta, en los dos temas, y en todos esos estados su color es el del token.

## Capas

- Playwright (1 worker) de los criterios 1 a 12.
- **Las que ya existían de lo que se toca:** `editor-texto*.spec.ts` (completas), `hi-f2*-aceptacion.spec.ts`, `mowa-mes-contacto-aceptacion.spec.ts`, las de `AvisoVolver` (`herramientas-volver.spec.ts`, `hi-f28-*`), `accesibilidad.spec.ts`, las de Columnas (`co1-*`, `columnas*.spec.ts`) y las que miran un `.notice` con enlace.
- Vitest completo, `astro check` y `tsc --noEmit`. Los espejos i18n no aplican: no cambia ningún texto.
- Sin mutación obligatoria. Sin capturas (ciclo por entrega).

## Fuera del corte

- T-HI-F29 (pulido) y T-HI-B12 (bloqueada).
- El foco en la línea (una píldora o un tramo de texto) al cambiar de idioma: también cae a `body`, y ya pasaba antes. Se anota para leader_architec.

## Cierre

- **Worktree y rama:** `C:/Users/ASUS 2/Documents/projects/auto_cusco_wt_hi-f30`, `hi-f30`.
- **dev_frontend_herramientas,** en `frontend/`: `src/styles/{ui,mowa-mes,tokens,columnas}.css`, `src/scripts/editor-texto.ts`, `e2e/aviso-enlace.spec.ts`, `e2e/editor-texto-foco-idioma.spec.ts` y `e2e/verde-de-accion.spec.ts`.
- **audit_herramientas,** en `frontend/e2e/`: `hi-f30-contraste.ts` y `hi-f30-{enlace-aviso,foco-idioma,verde}-aceptacion.spec.ts`.
- **coordinator_herramientas:** este archivo.
- **Veredicto del audit:** aprobado. Los 12 criterios en verde.
- **Corridas:** Playwright, 484, 421, 373 y 322 en cuatro tandas, y 60 de las del corte tras ajustar la prueba del criterio 9, que era la única en rojo; Vitest completo, 2269; `tsc` y `astro check` sin errores.
- **Contraste del enlace en un aviso** (claro / oscuro): info 5.24 / 6.45; advertencia 7.58 / 7.07; error 5.86 / 5.44; éxito 4.64 / 8.32.
- **Contraste del verde de acción:** 5.52 y 5.17 en claro, 10.49 y 9.43 en oscuro, sobre el fondo y la superficie.
- **Roto a propósito:** 7 puntos, y 6 los detectan las pruebas. Quitar `text-decoration: underline` no cambia nada, porque el navegador ya subraya los enlaces; ponerlo en `none` sí se detecta.
- **Abierto:** al cambiar de idioma, el foco en la línea del editor (una píldora o un tramo de texto) también cae a `body`. Ya pasaba antes.
- **OK del dueño:** al cerrar la entrega.

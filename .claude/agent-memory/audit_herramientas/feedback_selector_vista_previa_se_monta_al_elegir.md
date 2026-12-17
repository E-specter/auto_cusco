---
name: selector-vista-previa-se-monta-al-elegir
description: En Columnas el selector de la vista previa se monta al elegir la muestra «real»; antes su enlace existe en la plantilla oculto. Afirmar la ausencia después de montar.
metadata:
  type: feedback
---

En `columnas.astro`, el `SelectorSeleccion` de `[data-previa-seleccion]` se monta con `montarSelector` solo cuando el analista elige `[data-muestra="real"]`. Hasta entonces, `[data-selector-editar]` está en la plantilla con `hidden` y no lo ha quitado nadie. `montarSelector` lo quita si la ruta no es vuelta válida.

**Why:** en P-2 (criterio 12) `toHaveCount(0)` sobre `[data-selector-editar]` al cargar Columnas falló con 1 elemento. El fallo no era de producto: el selector aún no se había montado.

**How to apply:** para probar que un control «no sale» en una pantalla con montaje diferido, dispara antes la acción que monta (aquí, el clic en `[data-muestra="real"]`) y afirma después. Con un elemento que existe oculto, usa `toBeHidden()`, no `toHaveCount(0)`. Ver [[feedback_aviso_siempre_montado_oculto]].

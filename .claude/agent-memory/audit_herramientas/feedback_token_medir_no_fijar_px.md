---
name: token-medir-no-fijar-px
description: Antes de afirmar un espacio en píxeles, leer el token: --space-4 es 1.309rem (20.944 px), no 16 px; la spec mide el token con una sonda
metadata:
  type: feedback
---

El corte T-NUC-B3 pedía «--space-4 = 16 px» y la spec lo fijó en 16. La escala real de `frontend/src/styles/tokens.css` es 0.309, 0.5, 0.809, 1.309, 2.118 rem: no hay token de 16 px (`--space-2` = 8 px, `--space-4` = 20.944 px con raíz de 16 px). El dev y el corte se basaron en una premisa falsa; el CSS que usaba el token estaba bien.

**Why:** en T-NUC-B3, 9 pruebas de espacio fallaron con 20.944 px contra 16 px, y el dev había dicho que su Playwright pasaba con mi spec. El número no era un defecto del código sino de la premisa.

**How to apply:** antes de escribir un número en píxeles en una spec o en un criterio, grep del token en `tokens.css`. En la spec, medir el token con una sonda (`div` con `paddingTop = 'var(--space-4)'` y `getComputedStyle`), no fijar el valor. Si el criterio escrito dice otro número, es un hallazgo para el coordinator: no se corrige en silencio.

Relacionado: [[feedback_mutacion_copia_y_alturas]].

---
name: desborde-scrollwidth-negativo
description: desbordeHorizontal devuelve scrollWidth - clientWidth, negativo cuando no hay desborde (-10 a 360 px): afirmar ≤ 0, nunca toBe(0)
metadata:
  type: feedback
---

`desbordeHorizontal` (e2e/p2-apoyo.ts) devuelve `document.documentElement.scrollWidth - clientWidth`. Sin desborde da un número negativo (en P-5-6 a 360 px daba -10), no 0. Un `toBe(0)` falla aunque la página no desborde.

**Why:** las 8 pruebas de axe de P-5-6 fallaron en la primera corrida con «Expected: 0, Received: -10». El criterio pide que nada desborde; no que la diferencia valga exactamente 0. Un valor positivo sí es desborde.

**How to apply:** `expect(await desbordeHorizontal(page)).toBeLessThanOrEqual(0)`, como hace p2 con su tolerancia. No escribir la expectativa a partir del comentario del helper («0 si no desborda»): medir antes de afirmar un valor exacto.

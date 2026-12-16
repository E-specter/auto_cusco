---
name: feedback-tsc-incluye-specs-y-orden-de-rutas
description: En el worktree de frontend, tsc --noEmit incluye e2e/ y tests/ (tsconfig "**/*"), así que un tsc limpio sí valida las specs; y una ruta de Playwright que retiene una respuesta debe registrarse después de la falsa y antes del goto (T-WM-F5 grupo B fase 1)
metadata:
  type: feedback
---

El `tsconfig.json` de `frontend/` tiene `"include": [".astro/types.d.ts", "**/*"]`: `npx tsc --noEmit` revisa también `e2e/` y `tests/`. Un tsc limpio con specs nuevas cuenta como comprobación de tipos de esas specs. Comprobado con `tsc --noEmit --listFiles`.

Playwright prueba primero la ruta registrada más tarde. Para retener una respuesta (la previsualización, la validación o una definición) hay que registrarla DESPUÉS de montar la falsa y ANTES de `page.goto`. Si se registra antes del montaje, la falsa contesta primero y la pausa no pausa nada. En el apoyo de T-WM-F5 grupo B, `abrir` tiene un gancho `antes` que corre en ese punto.

**Why:** en la fase 1 del grupo B, una pausa de la previsualización registrada antes del montaje no habría retenido nada, y la prueba del contador con la vista previa en pausa habría pasado sin medir lo que decía. El `tsc` limpio confirma tipos, no comportamiento.

**How to apply:** al escribir specs de WhatsMKT, pasar `tsc --noEmit` (capa de tipos) y `playwright test --list` antes de entregar; para una pausa o una validación con cota, usar el gancho posterior a la falsa. Relacionado con [[feedback-guion-con-fallback-a-la-falsa]].

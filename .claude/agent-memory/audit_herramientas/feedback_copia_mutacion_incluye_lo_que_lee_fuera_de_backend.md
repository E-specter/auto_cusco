---
name: copia-mutacion-incluye-lo-que-lee-fuera-de-backend
description: La copia de mutación de un corte de backend también necesita contratos/ y los tipos del frontend si sus pruebas los leen; si no, la línea base sale roja
metadata:
  type: feedback
---

Al armar la copia de mutación (`git worktree add --detach` desde el worktree del corte, más los archivos modificados y nuevos), no basta con copiar `backend/`. Las pruebas de contrato leen `contratos/openapi.json` y `frontend/src/lib/contrato-api.d.ts` con rutas relativas a la raíz del repo (`parents[2]`), y en la copia no existen.

**Why:** en la fase 2 de T-HI-B11 la línea base de la copia salió con 6 pruebas rojas (todas de `test_contacto_contrato_aceptacion.py`) y el lote de mutaciones no valía hasta corregirlo. Una línea base roja invalida cada «muerta» que se cuente después.

**How to apply:** antes de contar mutaciones, copiar también `contratos/` y `frontend/src/lib/contrato-api.d.ts` del worktree a la copia (los que aparecen en `git status`), y exigir línea base verde. Mismo criterio para cualquier prueba que lea un archivo por `parents[N]`. Relacionada: [[feedback_copia_mutacion_desde_el_worktree]].

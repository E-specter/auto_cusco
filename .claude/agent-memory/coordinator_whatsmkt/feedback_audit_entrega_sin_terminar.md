---
name: audit-entrega-sin-terminar
description: Al encargar la fase 2 del audit, exigir corridas en primer plano y espera activa del turno; si entrega con una corrida en segundo plano, esa corrida se corta
metadata:
  type: feedback
---

El encargo de la fase 2 dice: todo en primer plano y en tandas; si el turno está ocupado o falta memoria, reintentar `tomar` en un bucle; un turno ocupado no es motivo para entregar.

**Why:** en T-WM-F14 (2026-12-17) el audit entregó dos veces a medias. La primera dejó la corrida en segundo plano: al cerrarse el agente, sus procesos murieron con 0xC0000142 y el turno quedó tomado sin dueño.

**How to apply:** antes de relanzar, mirar si quedan procesos del worktree y soltar el turno solo si es de un agente propio ya cerrado. Pasarle al relevo lo ya sabido (fallos, hipótesis, copia de mutación). Al recibir el corte, mirar si `entrega-integracion` avanzó, adelantar la rama y repetir las capas sobre la base nueva.

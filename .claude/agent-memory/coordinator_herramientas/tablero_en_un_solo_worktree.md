---
name: tablero-en-un-solo-worktree
description: con varios cortes en paralelo, las filas de tareas.md y el README del módulo se editan en un solo worktree; y un «sigue como hoy» se comprueba contra HEAD antes de escribirlo
metadata:
  type: feedback
---

Con varios cortes del módulo en worktrees paralelos, edita `tareas.md` y `README.md` del módulo en **uno solo** de ellos, y dilo en el informe.

**Why:** las filas de B9, F23, F24 y F25 eran contiguas (2026-12-16): editarlas en dos ramas da un conflicto de fusión al leader en `entrega-integracion`.

**How to apply:** elige el worktree que se fusionará último o el de más cortes, y anota allí todas las filas.

Además, un criterio que dice «sigue como hoy: X» se comprueba contra HEAD antes de lanzar. En T-HI-F25, el criterio 4 decía «la frase general», y HEAD no la mostraba. El audit lo detectó en la fase 1 y costó corregir el criterio. Relacionado: [[premisa-con-lector-real]].

---
name: verde-en-fase-1-no-es-veredicto
description: En la fase 1 de un corte las pruebas se escriben mientras el dev programa en el mismo worktree; si pasan contra ese estado, no dicen nada hasta la mutacion de la fase 2
metadata:
  type: feedback
---

Las pruebas de aceptacion (fase 1) se escriben en paralelo con el dev, en el mismo worktree.
Cuando las corri en T-WM-F13, ya habia cambios del dev (modelos, repositorio, servicios, la
migracion nueva). 50 pruebas pasaron y 6 se saltaron, con un codigo a medio hacer.

**Why:** el criterio de la fase 1 era «fallaran o no importaran»; un verde no lo cumple, y
tampoco prueba que la prueba muerda. Solo la mutacion de la fase 2, rompiendo el
comportamiento en una copia, dice si una prueba protege algo. Un informe con «todo verde» en
fase 1 suena bien y no vale nada.

**How to apply:** en fase 1, informar el resultado tal cual, con el estado del worktree en el
momento de la corrida (que ya tenia cambios del dev), y dejar explicito que el veredicto es de
la fase 2. No dar por buena una prueba de invariante solo porque pasa: comprobar que la guarda
de «no vacio» (cuantos casos se ejercitaron) tambien pasa.

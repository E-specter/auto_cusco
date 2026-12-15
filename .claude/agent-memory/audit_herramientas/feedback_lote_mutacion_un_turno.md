---
name: lote-mutacion-un-turno
description: Un lote de mutaciones se corre con un solo turno de Playwright: línea base, luego una mutación por corrida con -g y restauración verificada por git diff; los logs van a Temp
metadata:
  type: feedback
---

Para varias roturas de una vez (T-NUC-M1, 14 mutaciones en 13 pruebas), un driver `node mutar.mjs` tomó el turno una sola vez, corrió la línea base de las pruebas afectadas y, si pasaba, aplicó cada mutación en la copia de mutación (worktree detached en HEAD con junctions), corrió `playwright test <spec> -g <título>` y restauró el archivo desde su respaldo en `Temp/`, comprobando con `git diff --quiet -- frontend/src` que la copia volvió a HEAD.

**Why:** tomar el turno 14 veces alarga la espera y deja la máquina ocupada en tandas; con un lote, el turno se toma una vez y se suelta al final (`tomar && { lote; soltar; }`). Así se evitan también los `soltar` ajenos de [[feedback_turno_soltar_solo_el_propio]].

**How to apply:**
- Cada ancla del reemplazo debe aparecer exactamente una vez (el driver aborta si no); normalizar CRLF antes de comparar y devolver CRLF al escribir.
- Pasar el spec como argumento posicional además de `-g`, para que un título repetido en otro spec no cuente.
- Los títulos con ««» o `|` van como alternancia en `-g`: `"2c: sin partes|6b: con"`, con `cmd`/`cli.js` directo, no `npx` dentro de `cmd /c` (el `|` lo partiría).
- Antes de borrar la copia: `rmdir` sin `/s` a cada junction, y solo después `git worktree remove --force`.
- Los logs van a `Temp/`, fuera de `test-results/` (ver [[feedback_log_fuera_de_test_results]]).

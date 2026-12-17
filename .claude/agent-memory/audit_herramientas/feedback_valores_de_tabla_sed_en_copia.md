---
name: valores-de-tabla-sed-en-copia
description: para sacar los contrastes medidos de unas specs sin tocar el worktree, inyectar un console.log con sed en la copia de mutación y restaurar después
metadata:
  type: feedback
---

Cuando una tabla del informe necesita los valores que mide una prueba (y la prueba solo los muestra si falla), no se añade el `console.log` al spec del worktree. Se inyecta con `sed` en la copia de mutación, que es desechable, y se restaura desde el worktree con `cp` y `cmp` al terminar.

**Why:** en T-HI-F30 el criterio 2 y los criterios 11 y 12 calculaban la razón de contraste, pero solo la imprimían en el mensaje de fallo. Dejar logs en el spec habría ensuciado el código entregado y obligado a volver a correr las pruebas de aceptación. La copia se borra al final, así que el cambio no sale de ella.

**How to apply:** en la copia, `sed -i 's/toBeGreaterThanOrEqual(CONTRASTE_MINIMO);/toBeGreaterThanOrEqual(CONTRASTE_MINIMO); console.log("RAZON " + test.info().title + " " + razon.toFixed(2));/'` sobre los specs. Antes, comprobar con `grep -n` que cada línea tiene la variable en ámbito. Correr en el mismo turno, en un paso aparte y después de restaurar. El log sale en el reporter de lista, con su línea RAZON. Ver [[feedback_lote_mutacion_un_turno]] y [[feedback_copia_mutacion_con_cambios_sin_commit]].

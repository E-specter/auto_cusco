---
name: copia-mutacion-con-archivos-nuevos
description: La copia de mutacion se arma con los archivos modificados del dev; una spec creada despues no entra y la corrida da cero pruebas. Verificar que la base pasa antes de leer fallos (T-WM-F12)
metadata:
  type: feedback
---

Armé la copia de mutación (worktree detached en `HEAD` más los archivos de `git status` del dev) antes de escribir mi spec de pantalla. La spec nueva no estaba en la copia, y la corrida dio `exit 1` con cero fallos listados: Playwright no encontró ningún test.

**Why:** el arnés solo buscaba líneas `FAILED` o `✘`, así que un «No tests found» parecía una mutación sin fallos. Lo vi porque el resumen de la corrida no tenía «passed».

**How to apply:** en el arnés, exigir la línea de base (`N passed`) antes de cualquier mutación y abortar si no aparece. Cada vez que se cree un archivo de prueba nuevo, copiarlo también a la copia de mutación. Al terminar, comparar el conteo de la copia con el del worktree. Relacionada: [[feedback_mutar_con_script_y_restaurar]].

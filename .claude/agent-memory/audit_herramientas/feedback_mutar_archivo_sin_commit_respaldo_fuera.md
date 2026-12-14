---
name: mutar-archivo-sin-commit-respaldo-fuera
description: Al mutar un archivo del dev con cambios sin commitear: respaldo fuera del worktree, restaurar por copia (nunca git checkout) y verificar el hash
metadata:
  type: feedback
---

Para mutar un archivo que el dev dejó modificado y sin commitear (p. ej. `cargas.astro` en T-NUC-F2), copia el original a una carpeta fuera del worktree (en `AppData/Local/Temp/<corte>/`), aplica cada mutación con un script que exige una sola coincidencia por cambio, y restaura copiando el respaldo, nunca con `git checkout`.

**Why:** `git checkout` del archivo tiraría el trabajo sin commitear del dev. En T-NUC-F2 el archivo tenía cambios del dev sin commit; el respaldo fue lo que permitió volver al hash de partida (631af93a) después de cada corrida.

**How to apply:** `node mutar.mjs respaldo`, luego `aplicar Fn` dentro del `tomar && corrida`, `restaurar` siempre (aunque falle la corrida, con `;`), y comparar `git hash-object` y `cmp` con la copia al final. Si el script avisa de una coincidencia que no es única, no mutes: el texto cambió y la mutación ya no prueba lo mismo.

Relacionado: [[feedback_mutaciones_crlf_y_rollback]] (CRLF en el reemplazo).

---
name: mutacion-textos-y-copia
description: Cómo romper a propósito una prueba de «ya no está el texto/clave» (quitar el marcador, dejar el texto) y dónde romper (copia desechable, no el worktree del dev)
metadata:
  type: feedback
---

Para probar que un aviso retirado no vuelve, la mutación que importa es reponer el aviso **con su texto y sin su marcador** (`data-pantallas-nuevas`). Si se repone con marcador, la prueba cae por el marcador y no sabemos si el chequeo de texto tiene dientes.

**Why:** en T-MM-F14 la mutación con marcador hizo fallar los criterios 1 y 2 por el contador del marcador. Sin marcador, los mismos criterios fallaron por el texto (español y inglés), así que se comprobó que el chequeo de texto funciona.

**How to apply:** en cualquier criterio «no queda rastro de X», hacer dos mutaciones: una con el marcador y otra solo con el texto. Para el texto en inglés, el diccionario debe llevar la clave repuesta, si no la página muestra la clave y la prueba pasa en vacío.

**Dónde romper:** rol-audit dice «en una copia, nunca en el worktree del dev». El coordinator de T-MM-F14 pidió hacerlo en el worktree con `cp` de respaldo. Elegí la copia: `git worktree add --detach <wt>_mut HEAD`, copiar los archivos de `git status`, y junctions con `mklink /J`. Al borrarla, primero `cmd /c rmdir` (sin `/s`) de cada junction, y solo después `git worktree remove --force`; si no, el borrado puede recorrer el `node_modules` real.

Ver también [[pruebas-de-ausencia]] y [[referencia-helpers-e2e-mowa-mes]].

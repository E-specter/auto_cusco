---
name: mutar-con-script-y-restaurar
description: Para romper a propósito, un script que aplica cada cambio en la copia de mutación exigiendo texto único, corre la prueba, restaura byte a byte desde el worktree del dev y compara al final
metadata:
  type: feedback
---

En T-WM-F8 hice las roturas con un script de Python (fuera del repo) sobre una copia de mutación (`git worktree add --detach … HEAD` más los archivos modificados copiados encima, con junction de `node_modules`). Cada rotura:

- exige que el texto viejo aparezca exactamente una vez (si no, aborta: una rotura ambigua no prueba nada);
- corre solo la prueba que cubre ese comportamiento, con turno;
- restaura el archivo desde el worktree del dev con `shutil.copyfile` y comprueba con `filecmp` (byte a byte, no `shallow`).

Al final se compara el diff del dev con la huella inicial y se quita la junction con `rmdir` sin `/s` antes de `git worktree remove --force`.

**Why:** editar a mano en la copia, sin comprobar la unicidad, deja roturas que no tocan lo que se cree y restauraciones que no son exactas. Con el script, cada fallo queda atado a un cambio con su texto exacto, y el informe puede nombrar la prueba que lo atrapó.

**How to apply:** en cualquier corte con mutaciones, separar las de Vitest (rápidas) de las de Playwright (cada corrida hace `npm run build`). Antes de empezar, comprobar que la copia es igual al worktree en los archivos a romper. Si una prueba cae que no era la esperada, mirar el nombre del fallo antes de dar la rotura por atrapada.

En la ronda r2 usé otra forma, con el mismo rigor: una copia desechable fuera del worktree (`git archive` de `HEAD` de frontend y contratos, los archivos modificados copiados encima, junction de `node_modules` al del repo principal), y la rotura con `Edit` en esa copia (texto único, o bloque de varias líneas). Como la copia se descarta, no hay restauración: se quita la junction con `rmdir` sin `/s`, luego la carpeta, y el worktree se compara por sha256 al final. Varias roturas pueden ir en una sola corrida si cada una cae en una prueba distinta y el mensaje del fallo lo muestra. Relacionado con [[evento-con-previa-retenida]]. Relacionado con [[feedback-specs-hook-patrones]] y [[feedback-probar-base-con-worktree-en-curso]].

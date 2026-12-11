---
name: mutacion-copia-y-alturas
description: Al romper a propósito en la copia _mut: resincronizarla tras cada retoque del dev, y no dar por probada una altura de botón con tolerancia de 1 px cuando el alto lo fija la fila
metadata:
  type: feedback
---

Tres trampas de la prueba de mutación en T-HI-F17.

1. **La copia `_mut` se queda vieja cuando el dev retoca.** Armé la copia antes de los retoques r2 y la serie corrió sobre código anterior. Antes de cualquier serie, comparar los archivos de la copia con el worktree (`cmp`) y copiar de nuevo los que difieran. Restaurar desde el worktree después de cada rotura deja el archivo bien, pero los que no se rompieron se quedan como estaban.

2. **Un alto que sale de la fila no lo mide `.btn`.** En Supervisores a 360 px, sin `min-block-size: 2.75rem` el botón mide 43.88 px, porque `.supervisores-fila__acciones` tiene `align-items: stretch` y la fila la fija el input. Con tolerancia de 1 px, C10 no ve la regla. Para saber de dónde sale una altura, medir `getBoundingClientRect` y `alignItems` del contenedor antes de decir que la prueba es fuerte.

3. **Las roturas no estaban escritas en ningún documento.** El coordinador pidió «M1 a M8» sin definirlas en `docs/`. Las definí a partir de los criterios y dejé la lista en el informe. Si el coordinador vuelve a pedirlas, pedir la lista primero o escribirla en el corte.

**Why:** en T-HI-F17 la serie inicial se hizo sobre código viejo (hubo que repetirla completa) y M8 sobrevivió por la tolerancia y el stretch, no por una prueba mala de la regla.

**How to apply:** antes de cada serie, `cmp` de la copia contra el worktree. Ante una rotura que sobrevive, medir antes de juzgar la prueba.

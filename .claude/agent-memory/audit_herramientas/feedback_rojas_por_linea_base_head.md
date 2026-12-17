---
name: rojas-por-linea-base-head
description: En fase 1 de un corte, las pruebas de aceptacion pueden pasar contra el WIP del dev; confirmar el rojo con una copia del HEAD del corte fuera del worktree
metadata:
  type: feedback
---

Las pruebas de aceptacion que escribo en fase 1 se corren en el mismo worktree donde el dev ya tiene cambios sin commitear. Si pasan, no prueban nada del corte: el feature ya esta ahi.

**Regla:** despues de la primera corrida, armo una copia del HEAD del corte fuera del worktree (`git -C <wt> archive HEAD backend contratos frontend/src/i18n | tar -x -C <tmp>`, en un directorio nuevo y vacio), copio alli mi archivo de prueba y lo corro. Lo esperado es que casi todo falle por la falta de implementacion.

**Why:** en T-NUC-F6 la primera corrida dio 19 pasan contra el WIP del dev; contra el HEAD dieron 18 fallan por el motivo correcto y 1 pasa (criterio 7, prueba de paso, por diseno). Sin la copia, el informe habria dicho «rojas» sin serlo.

**How to apply:** un criterio que pasa en la linea base es una prueba de paso: decirlo en el informe. Una prueba de negativo (no emite) sin control positivo en la misma version pasa en vacio: poner una fila que si debe emitir en el mismo archivo.

**Tambien:** no asumir en las aserciones lo que el corte dice de hoy («ya lleva su propia incidencia») sin verlo; las celdas vacias no emitian incidencia de columna en el codigo base. Asertar solo lo que el criterio exige.

**Tambien (T-HI-F28, 2026-12-16):** un grep de usos de una funcion en el worktree del corte trae tambien los tests que el dev ya escribio (`volver.test.ts` modificado), o sea su solucion. Para firmas y usos, usar el corte y la interfaz publica, no el worktree vivo. Y la corrida en el worktree deja de ser linea base en cuanto el dev toca archivos: en T-HI-F28, la primera corrida dio 27 pasan con el `volver.ts` del dev; contra la copia del HEAD, los criterios 1 y 2 fallan por el motivo correcto. Comprobar `git status` antes de llamar base a una corrida.

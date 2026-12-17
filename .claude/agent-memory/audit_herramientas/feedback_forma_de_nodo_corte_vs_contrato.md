---
name: forma-de-nodo-corte-vs-contrato
description: Un ejemplo de forma de nodo o de función en un corte puede no coincidir con el contrato real; contrastar con FuncionEntrada/NodoVariable de contrato-api.d.ts y con los specs antes de fijar la prueba
metadata:
  type: feedback
---

El corte T-HI-F22 (ronda 3) describía el resultado de `piezaAlInsertar` como `funciones: [{ funcion: 'mayusculas', argumentos: [] }]`. El contrato y todos los specs del editor usan `funciones: [{ nombre: 'mayusculas', args: [] }]` (`FuncionEntrada`). Si se escribe la prueba con la forma del corte, la aserción compara contra una forma que `expresion()` nunca devuelve.

**Why:** el ejemplo del corte se copió de un borrador; la forma que cuenta es la del contrato generado (`contrato-api.d.ts`) y la que ya usan los specs (`editor-texto.spec.ts`). Detectado al escribir la prueba de la ronda 3, 2026-12-15.

**How to apply:** antes de fijar una aserción sobre un nodo o una función, buscar la forma en `frontend/src/lib/contrato-api.d.ts` (`FuncionEntrada`, `NodoVariable…`) y en un spec que ya la use. Si el corte dice otra cosa, usar la del contrato y dejarlo como duda en el informe al coordinator. No corregir el corte desde el audit.

Relacionado: [[feedback_premisa_con_lector_real]] (la premisa se comprueba contra el lector real, no contra la descripción).

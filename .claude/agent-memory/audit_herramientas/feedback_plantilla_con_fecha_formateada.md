---
name: plantilla-con-fecha-formateada
description: En un texto con {fecha} que formatea la aplicación, la prueba busca lo que va antes y después de la fecha, no el formato; el formato de la fecha cambia con el idioma
metadata:
  type: feedback
---

Un texto de la aplicación con `{fecha}` (p. ej. «Esta es la versión vigente de la parte Preventiva del {fecha}.») no se afirma con la fecha escrita a mano: la fecha la formatea la aplicación con un formato que cambia por idioma. En español, las pruebas de la consola usan `dd/mm/aaaa` (p. ej. `14/09/2026` en las de MOWA MES); en inglés no lo tengo confirmado.

**Why:** en la fase 1 de T-NUC-F8 escribí las pruebas de V-4, V-13 y la eliminación con `{fecha}` en ambos idiomas. Fijar el formato habría dado un falso rojo en inglés y un falso verde si la fecha salía mal pero el resto coincidía.

**How to apply:**
- Helper `contienePlantilla(visible, plantilla, valores)` de `frontend/e2e/api-falsa-partes-aceptacion.ts`: sustituye los demás marcadores, parte la plantilla en `{fecha}` y busca el tramo de antes y el de después, en ese orden.
- Para español, si la fecha importa de verdad, afirma también el valor exacto `dd/mm/aaaa` en esa pantalla.
- Un `toHaveText` exacto solo sirve para textos sin `{fecha}`.
- Se confirma con una mutación que cambie la fecha que se muestra; si el aserto sigue en verde, es débil.

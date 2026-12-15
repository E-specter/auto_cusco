---
name: fecha-en-hueco-hasta-fin-de-linea
description: Al leer la fecha que va en el hueco {fecha} de un texto, el punto de la abreviatura en español («10 set. 2026») corta un límite que cuenta el punto final; leer hasta el fin de la línea
metadata:
  type: feedback
---

Un helper que toma el texto entre el antes y el después de `{fecha}` y lo corta en la primera aparición del después se equivoca en español: `formatDate` da «10 set. 2026», y el punto de «set.» se toma como fin de frase. Resultado: el hueco sale «10 set» sin año y la prueba roja contra el producto sin mutar.

**Why:** en T-NUC-M1 la prueba 18 (aviso de eliminar la vigente, `console.delete.vigenteWarning`) fortalecida con «el hueco trae el año y el día» falló en la línea base. El producto estaba bien; el helper cortaba en el punto de la abreviatura. El producto no se toca: la fecha va con año en `consola-cargas.spec.ts:248`.

**How to apply:** para un después que es solo un punto o una palabra común, buscar el último aparición dentro de la línea (`lastIndexOf` con el fin de línea), no la primera. Cuando una plantilla termina en punto, asumir que hay un punto antes. Comprobar el hueco con una mutación que quite la fecha (debe salir `{fecha}` o vacío) y con la línea base en verde antes de dar la prueba por fuerte.

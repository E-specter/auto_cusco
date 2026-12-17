---
name: toHaveClass con regex dispara el hook de patrones
description: En specs e2e, toHaveClass(/regex/) y toHaveText(/regex/) sin comentario bloquean el hook; leer classList por evaluate. El aviso del hook puede venir de un estado anterior.
metadata:
  type: feedback
---

En un spec e2e nuevo, una regex sin comentario encima (`toHaveClass(/tag--error/)`, `toHaveText(/^\d+ .../)`) hace que el hook de patrones de TypeScript bloquee con `require-regex-example`. Para una clase, usa un helper que lea `classList`:

`const llevaClase = (locator: Locator, clase: string) => locator.evaluate((el: Element, c: string) => el.classList.contains(c), clase);`

y en la prueba `await expect.poll(() => llevaClase(tag(page), CLASE)).toBe(true);`. Así no hace falta comentario ni regex.

**Why:** en la fase 3 de T-HI-F22 el hook marcó cinco regex, y al corregir las del `toHaveClass` el aviso siguió listando líneas que ya no existían. El hook informa del estado tras cada Edit, y a veces del anterior: antes de corregir una línea, mira el archivo con Grep.

**How to apply:** al escribir specs con clases o textos, prefiere cadenas, `classList` o `innerText` con `split`. Si una regex es inevitable, déjala comentada con lo que acepta, un texto que casa y uno que no. Antes de reaccionar a un aviso del hook, confirma con Grep que la línea sigue ahí.

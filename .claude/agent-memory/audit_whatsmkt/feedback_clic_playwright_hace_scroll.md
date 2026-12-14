---
name: clic-playwright-hace-scroll
description: Para probar que un control hace scrollIntoView al elegirse, despachar el evento click y no hacer clic: Playwright lleva el elemento a la vista por su cuenta y tapa la falta del scroll
metadata:
  type: feedback
---

Playwright hace `scrollIntoViewIfNeeded` antes de cada `click()`. En un `.segmented` desplazable a 360 px, una prueba que hace clic en la sexta opción y luego mira que quede entera dentro de la caja pasa aunque el componente no haga ningún scroll. En la auditoría de T-WM-F11 quitar el `llevarElAbiertoALaVista()` del clic no hacía fallar esa prueba.

**Why:** la rotura a propósito de la copia (F3a) es la única manera de ver que la prueba depende del scroll del componente y no del de Playwright. Sin esa rotura la prueba habría pasado en verde y no protegía nada (regla de «una prueba que no puede fallar»).

**How to apply:** cuando el criterio es «al elegir, el componente lleva la opción a la vista», usar `locator.dispatchEvent('click')` para disparar el manejador sin el scroll de Playwright, comprobar `aria-pressed` y luego que el elemento queda entero en la caja. Dejar un comentario que diga por qué no es un clic. Verificarlo rompiendo el scroll en una copia. Relacionado con [[mutar-con-script-y-restaurar]].

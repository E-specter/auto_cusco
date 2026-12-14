---
name: helper-pisa-viewport-de-la-prueba
description: Un helper de montaje que fija el viewport de escritorio pisa el setViewportSize de la prueba que lo llama; la prueba de 360 px corría a 1280 sin que nadie lo notara
metadata:
  type: feedback
---

En la spec de T-WM-F11, `montarConfigurado` empezaba con `page.setViewportSize(ANCHO_ESCRITORIO)`. Las pruebas de 360 px fijaban su viewport ANTES de llamar al helper, así que el helper lo sobrescribía: las tres pruebas de 360 px y las de axe a 360 px corrían a 1280. Pasaban en verde y no probaban nada del criterio 21.

**Why:** lo detectó una sonda que medía `innerWidth` (dio 1280 con la prueba de 360). Las pruebas daban verde y la cobertura era falsa; sin la sonda, el audit habría dado el criterio por cubierto.

**How to apply:** en un helper de montaje, no fijar el viewport en sitios donde la prueba puede necesitar otro; pasarlo como parámetro. Al escribir una prueba de ancho, comprobar `innerWidth` o `document.documentElement.clientWidth` dentro de la prueba, una vez. Verificar también que la prueba falla al romper el comportamiento a ese ancho (la rotura del scroll solo se vio en 360 real). Relacionado con [[clic-playwright-hace-scroll]] y [[orden-fakes-textos-guardados]].

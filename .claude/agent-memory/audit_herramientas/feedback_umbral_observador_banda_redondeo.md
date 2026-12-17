---
name: umbral-observador-banda-redondeo
description: Un IntersectionObserver con umbral 0,99 y otro con umbral 1 se distinguen solo en la banda [0,99, 1) alcanzada sin pasar por 1; un caso «a medias» lejos del umbral no los separa
metadata:
  type: feedback
---

Con el umbral del observador en 1 (y la comparación del callback en 0,99), un caso «a medias» de 20 px no mata la rotura: el callback inicial da «no a la vista» y, con las cifras parciales, el umbral 1 no dispara, así que el estado se queda igual que con 0,99. La diferencia aparece solo si las cifras entran en la banda [0,99, 1) sin llegar a 1: ahí con umbral 1 no hay callback y el estado queda stale.

**Why:** en P-5-6 criterio 3, la rotura «umbral 1» en `cartera.astro` pasó los tres casos existentes (1280, cifras enteras y a medias). Solo murió el caso nuevo al 99,5 %, con `toBeHidden` y la barra visible. La prueba del caso a medias no era débil por error de selector: no podía distinguir las dos versiones.

**How to apply:** para cualquier umbral de observer, la prueba de la banda entre el umbral y 1 se hace con un desplazamiento que deje la fracción visible justo bajo 1 (aquí 0,995), afirmando antes la premisa medida sobre la caja (`(min(bottom, innerHeight) - max(top, 0)) / height`, entre el umbral y 1). Si la premisa no se cumple, la prueba falla con su motivo y no pasa en vacío. Decir en el informe que la banda es una decisión de código (el comentario «0.99 absorbs rounding») y que el criterio no la fija.

---
name: turno-sondeo-acotado
description: Esperar el turno o la memoria en primer plano con bucles de ~140-150 s; un comando de más de 180 s el arnés lo pasa a segundo plano, contra lo que pide el coordinador
metadata:
  type: feedback
---

Un comando en primer plano que pasa de unos 180 s lo mueve el arnés a segundo plano, aunque se pida `timeout` alto. Un bucle `until tomar …; do sleep 30; done` con timeout de 600000 quedó así en T-WM-F8 y tuve que pararlo con TaskStop.

**Why:** el coordinador pidió nada en segundo plano. Con el turno ocupado, un bucle largo lo rompe; el sondeo acotado evita la pérdida de control.

**How to apply:** poner `fin=$((SECONDS+140))` y salir con `SIN_TURNO` al pasar ese tiempo; repetir la llamada. Un `tomar` rechazado por memoria (`Falta memoria`) cuenta igual: se reintenta. Antes de sondear, `turno.py estado` dice quién tiene el turno. Una entrada de turno que no es mía no se suelta ni se fuerza: se espera y se informa. Playwright necesita 4 GB libres y, con el turno del leader, la memoria bajó a ~3.7 GB durante varios minutos. Medido en la ronda r2 de T-WM-F8: la spec completa (48 pruebas, con su build del `webServer`) tardó unos 30 s, y `whatsmkt-campana` (43) unos 27 s; con turno libre no hizo falta partir las corridas. Partir solo si la corrida se acerca a ~150 s. Relacionado con [[probar-base-con-worktree-en-curso]].

---
name: arranque-fallido-espera-el-dialogo
description: Con un GET de arranque en error, el helper de apertura no debe esperar los controles que el arranque no pinta; esperar el diálogo de error primero (T-WM-B17 vuelta final)
metadata:
  type: feedback
---

Cuando la prueba fuerza un fallo de lectura de arranque (p. ej. `GET /contacto` en 500), la pantalla no pinta los segmentos ni la definición. Un helper de apertura que espera esos controles se cuelga antes de llegar a la aserción del diálogo.

**Why:** en T-WM-B17 el helper `abrir` esperaba `#wm-definicion` y los botones de segmento; con el error, esperaba algo que nunca llega y la prueba fallaba por timeout, no por el comportamiento que mide. El modelo aprobado es que un fallo de arranque muestra su diálogo y no pinta a medias.

**How to apply:** con una lectura de arranque forzada en error, saltar la espera de los controles (return temprano en el helper), afirmar primero `[data-dialog="error"]` visible y después lo oculto (aviso y texto de vista previa). Una prueba que mira lo oculto sin haber esperado el diálogo puede pasar en vacío. Para comprobar que la prueba muere si el arranque se traga el error, reemplazar la lectura por `.catch(() => ({ whatsapp: null }))` en una copia de mutación: la prueba debe fallar en el `toBeVisible` del diálogo.

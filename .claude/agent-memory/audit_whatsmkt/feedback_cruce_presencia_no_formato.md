---
name: cruce-presencia-no-formato
description: Una prueba de cruce de parámetros comprueba que el helper usa cada {parámetro}, no que el valor salga formateado; el formato lo cubre el e2e o una aserción aparte
metadata:
  type: feedback
---

En el corte T-WM-F7, la prueba de cruce (Vitest, `whatsmkt-cruce-codigos-adjunto.test.ts`) comprobaba solo que cada `{parámetro}` cambia la salida del helper. Al romper el helper para que mande el peso en bytes («2500000» en vez de «2,5 MB»), la prueba seguía en verde: el parámetro se usaba, pero mal formateado.

Lo que se corrigió: una aserción extra en la misma prueba, que el texto no muestre el número crudo en bytes (`pintado.includes(String(PESO_A))` debe ser falso). Con eso, la mutación cae en Vitest también.

**Why:** un cruce mide conexión (la clave y el parámetro están enlazados), no el formato. Son cosas distintas, y romper a propósito lo reveló.

**How to apply:** al escribir un cruce de parámetros, añadir una aserción de formato para cada tipo de valor que tenga formato (tamaños, fechas, números), o confiar en que haya un e2e que lo fije, y decirlo en el informe. Al romper a propósito, mirar qué capa cae: si ninguna, la prueba es débil. Relacionado con [[feedback-specs-hook-patrones]].

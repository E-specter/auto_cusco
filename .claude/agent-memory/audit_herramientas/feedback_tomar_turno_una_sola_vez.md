---
name: tomar-turno-una-sola-vez
description: Una llamada suelta de turno.py tomar concede el turno a mi nombre; un tomar encadenado después dice «ocupado por audit_herramientas» y no corre nada
metadata:
  type: feedback
---

Si ejecuto `turno.py tomar` en una llamada aparte (aunque sea para comprobar), el turno se concede a mi nombre y queda abierto. Un segundo `tomar --quien audit_herramientas` en la cadena siguiente falla con «Turno ocupado por audit_herramientas» y la corrida no arranca; y como la cadena es `tomar && {…; soltar}`, tampoco se suelta nada.

**Why:** en la fase 2 de P-5-6, un tomar suelto concedió el turno, el tomar de la cadena lo encontró ocupado por mí mismo y la corrida no se hizo. Hubo que soltar a mano antes de reintentar.

**How to apply:** una sola llamada `tomar && { correr; soltar; }` por tanda, sin tomar fuera de ella. Si un tomar concedió sin querer, soltar antes de volver a tomar. Y al esperar turno, el bucle de reintentos (`for … sleep 60`) toma solo cuando concede; no mezclarlo con otro tomar.
